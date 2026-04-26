// ── ImportService ──────────────────────────────────────────────────────────────
// THE CORE ENGINE.
// 1. Fetches products from merchant's configured supplier (via ProviderService)
// 2. Calculates prices (PricingService)
// 3. Creates products in the merchant's Shopify store (ShopifyService)
// 4. Saves records to our DB
// 5. Queues SEO optimization in background (SeoService via Bull)

import { prisma } from "../utils/prisma.js";
import { ShopifyService } from "./ShopifyService.js";
import { PricingService  } from "./PricingService.js";
import { ProviderService } from "./ProviderService.js";
import { getSeoQueue     } from "../utils/queues.js";

export class ImportService {
  constructor(shop) { this.shop = shop; }

  async _store() { return prisma.store.findUniqueOrThrow({ where: { shop: this.shop } }); }

  // ── Create a job record and enqueue it ────────────────────────────────────
  async createJob(config) {
    const store = await this._store();
    const job = await prisma.importJob.create({
      data: { storeId: store.id, provider: config.providerConfigId ? "from_config" : config.provider, status: "pending", config },
    });
    const { getImportQueue } = await import("../utils/queues.js");
    await getImportQueue()?.add("run", { shop: this.shop, jobId: job.id });
    return job;
  }

  // ── Worker entry-point (called by Bull) ───────────────────────────────────
  async processJob(jobId, bullJob) {
    const job   = await prisma.importJob.findUniqueOrThrow({ where: { id: jobId } });
    const store = await this._store();
    const cfg   = job.config;

    await prisma.importJob.update({ where: { id: jobId }, data: { status: "running", startedAt: new Date() } });

    try {
      // ── Step 1: fetch raw products from supplier ────────────────────────
      bullJob.progress(5);
      let rawProducts = [];

      if (cfg.providerConfigId) {
        // Merchant's own configured supplier
        const provSvc = new ProviderService(this.shop);
        const result  = await provSvc.preview(cfg.providerConfigId, { limit: cfg.limit || 20, page: cfg.page || 1, categoryId: cfg.categoryId, search: cfg.search });
        rawProducts   = result.products;
      } else if (cfg.csvData) {
        rawProducts = this._parseCSV(cfg.csvData);
      } else {
        throw new Error("Either providerConfigId or csvData is required");
      }

      await prisma.importJob.update({ where: { id: jobId }, data: { totalItems: rawProducts.length } });
      bullJob.progress(15);

      // ── Step 2: pricing rule for this supplier ──────────────────────────
      const pricingSvc = new PricingService(this.shop);
      const rule       = await pricingSvc.getRule({ provider: cfg.provider });

      // Override margin if the ProviderConfig has a specific default
      let effectiveRule = rule;
      if (cfg.providerConfigId) {
        const pc = await prisma.providerConfig.findUnique({ where: { id: cfg.providerConfigId } });
        if (pc?.defaultMargin) effectiveRule = { ...rule, marginPct: pc.defaultMargin };
      }

      // ── Step 3: Shopify setup ───────────────────────────────────────────
      const shopify    = new ShopifyService(this.shop, store.accessToken);
      const locationId = await shopify.getPrimaryLocationId();
      const seoQueue   = getSeoQueue();

      let imported = 0, failed = 0;
      const errors = [];

      // ── Step 4: loop — price → Shopify → DB → queue SEO ────────────────
      for (let i = 0; i < rawProducts.length; i++) {
        const raw = rawProducts[i];
        bullJob.progress(15 + Math.floor((i / rawProducts.length) * 75));

        try {
          // Skip duplicates
          const existing = await prisma.product.findFirst({
            where: { storeId: store.id, providerRef: raw.providerId },
          });
          if (existing?.shopifyId) { imported++; continue; }

          // Calculate price
          const priced = pricingSvc.calcPrice(raw.cost, effectiveRule);

          // Build Shopify payload
          const shopifyPayload = {
            title:           raw.title,
            descriptionHtml: raw.description || `<p>${raw.title}</p>`,
            vendor:          raw.vendor      || "StoreAgent",
            productType:     raw.category    || "",
            tags:            raw.tags        || [],
            images:          raw.images      || [],
            sku:             raw.sku,
            locationId,
            sellingPrice:    priced.sellingPrice,
            compareAtPrice:  priced.compareAtPrice,
            variants: (raw.variants || []).map(v => ({
              sku:   v.sku || raw.sku || `SA-${Date.now()}-${i}`,
              stock: v.stock ?? raw.stock ?? 0,
              price: priced.sellingPrice,
            })),
          };

          // ── Push to Shopify ───────────────────────────────────────────
          const shopifyProduct = await shopify.createProduct(shopifyPayload);

          // ── Save to our DB ────────────────────────────────────────────
          const saved = await prisma.product.upsert({
            where:  { storeId_providerRef: { storeId: store.id, providerRef: raw.providerId } },
            create: {
              storeId:          store.id,
              shopifyId:        shopifyProduct.id,
              providerRef:      raw.providerId,
              provider:         raw.provider || "unknown",
              providerConfigId: cfg.providerConfigId || null,
              title:            raw.title,
              descriptionHtml:  raw.description || "",
              costPrice:        raw.cost,
              sellingPrice:     priced.sellingPrice,
              compareAtPrice:   priced.compareAtPrice,
              marginPercent:    priced.marginPercent,
              images:           raw.images || [],
              variants:         shopifyPayload.variants,
              tags:             raw.tags || [],
              vendor:           raw.vendor || "",
              status:           "active",
              shopifyStatus:    "published",
              lastSyncAt:       new Date(),
            },
            update: {
              shopifyId:     shopifyProduct.id,
              sellingPrice:  priced.sellingPrice,
              lastSyncAt:    new Date(),
            },
          });

          // ── Queue SEO optimization (staggered 3s apart) ──────────────
          await seoQueue?.add("optimize", { productId: saved.id, shop: this.shop }, { delay: (i + 1) * 3000 });

          imported++;
        } catch (err) {
          failed++;
          errors.push({ index: i, title: raw.title, error: err.message });
          console.error(`Import error [${i}] ${raw.title}:`, err.message);
        }

        // Update progress counters in DB
        await prisma.importJob.update({ where: { id: jobId }, data: { processed: i + 1, imported, failed } });
      }

      // ── Update ProviderConfig import count ──────────────────────────────
      if (cfg.providerConfigId) {
        await prisma.providerConfig.update({ where: { id: cfg.providerConfigId }, data: { totalImported: { increment: imported }, lastSyncAt: new Date() } });
      }

      await prisma.importJob.update({ where: { id: jobId }, data: { status: "completed", completedAt: new Date(), errors: errors.length ? errors : null } });
      bullJob.progress(100);
      return { imported, failed, total: rawProducts.length };

    } catch (err) {
      await prisma.importJob.update({ where: { id: jobId }, data: { status: "failed", errors: { fatal: err.message } } });
      throw err;
    }
  }

  // ── Parse CSV text into normalized product objects ────────────────────────
  _parseCSV(csvText) {
    const lines   = csvText.trim().split("\n");
    const headers = lines[0].split(",").map(h => h.trim().replace(/^"|"$/g, "").toLowerCase());
    return lines.slice(1)
      .map((line, i) => {
        const vals = line.split(",").map(v => v.trim().replace(/^"|"$/g, ""));
        const row  = Object.fromEntries(headers.map((h, j) => [h, vals[j] || ""]));
        return {
          providerId:  `csv-${Date.now()}-${i}`,
          provider:    "csv",
          title:       row.title || row.name || `Producto ${i + 1}`,
          description: row.description || row.body_html || "",
          cost:        parseFloat(row.cost || row.price || 0),
          images:      row.image_url || row.image ? [row.image_url || row.image] : [],
          stock:       parseInt(row.stock || row.inventory || 0),
          sku:         row.sku || `CSV-${i}`,
          tags:        row.tags ? row.tags.split("|") : [],
          vendor:      row.vendor || "CSV Import",
          variants:    [{ sku: row.sku || `CSV-${i}`, stock: parseInt(row.stock || 0) }],
        };
      })
      .filter(p => p.title && p.cost > 0);
  }
}
