// ── PricingService ─────────────────────────────────────────────────────────────
// Calculates selling prices from cost using margin rules.
// Supports psychological pricing (×.99), per-category/provider overrides,
// and auto-syncing updated prices back to Shopify.

import { prisma } from "../utils/prisma.js";
import { ShopifyService } from "./ShopifyService.js";

export class PricingService {
  constructor(shop) { this.shop = shop; }

  async _store() { return prisma.store.findUniqueOrThrow({ where: { shop: this.shop } }); }

  // ── Best active rule for a given context ─────────────────────────────────
  async getRule({ provider, category } = {}) {
    const store = await this._store();
    const rules = await prisma.pricingRule.findMany({
      where: { storeId: store.id, isActive: true },
      orderBy: { priority: "desc" },
    });
    // Priority: specific match > global
    return (
      rules.find(r => r.scope === "provider"  && r.scopeValue === provider)  ||
      rules.find(r => r.scope === "category"  && r.scopeValue === category)  ||
      rules.find(r => r.scope === "global")  ||
      { marginPct: 75, minMarginPct: 20, roundPsych: true }
    );
  }

  // ── Core price formula ────────────────────────────────────────────────────
  // Formula: selling = cost / (1 - margin%)
  // Psychological: round up to next ×.99
  calcPrice(costRaw, rule) {
    const cost   = parseFloat(costRaw);
    const margin = parseFloat(rule?.marginPct ?? 75);
    if (!cost || cost <= 0) return { sellingPrice: 9.99, compareAtPrice: null, marginPercent: 0 };

    let price = cost / (1 - margin / 100);

    if (rule?.roundPsych !== false) {
      price = Math.ceil(price) - 0.01;   // → X.99
      if (price < cost * 1.1) price = Math.ceil(price * 10) / 10 + 0.89; // safety floor
    } else {
      price = Math.round(price * 100) / 100;
    }

    const compareAt = Math.round(price * 1.35 * 100) / 100;  // "was" price shown crossed out
    const realMargin = ((price - cost) / price) * 100;

    return {
      sellingPrice:  +price.toFixed(2),
      compareAtPrice: +compareAt.toFixed(2),
      marginPercent:  +realMargin.toFixed(1),
    };
  }

  // ── Simulate table (for frontend slider preview) ──────────────────────────
  simulate(costs, rule) {
    return costs.map(cost => ({ cost, ...this.calcPrice(cost, rule) }));
  }

  // ── Persist a new / updated pricing rule ─────────────────────────────────
  async upsertRule(data) {
    const store = await this._store();
    const payload = {
      storeId:      store.id,
      name:         data.name || "Global Rule",
      scope:        data.scope || "global",
      scopeValue:   data.scopeValue ?? null,
      marginPct:    data.marginPct ?? 75,
      minMarginPct: data.minMarginPct ?? 20,
      roundPsych:   data.roundPsych !== false,
      autoUpdate:   data.autoUpdate !== false,
      priority:     data.priority ?? 0,
      isActive:     true,
    };
    if (data.id) return prisma.pricingRule.update({ where: { id: data.id }, data: payload });
    return prisma.pricingRule.create({ data: payload });
  }

  // ── Bulk recalculate all active products and push to Shopify ─────────────
  async recalculateAll() {
    const store   = await this._store();
    const rule    = await this.getRule();
    const shopify = new ShopifyService(this.shop, store.accessToken);
    const products = await prisma.product.findMany({ where: { storeId: store.id, status: "active" } });

    let updated = 0;
    for (const p of products) {
      try {
        const priced = this.calcPrice(p.costPrice, rule);
        await prisma.product.update({ where: { id: p.id }, data: priced });

        if (p.shopifyId) {
          const variantIds = await shopify.getVariantIds(p.shopifyId);
          for (const vid of variantIds) {
            await shopify.updateVariantPrice(vid, priced.sellingPrice, priced.compareAtPrice);
          }
        }
        updated++;
      } catch (err) {
        console.error(`Price update failed for ${p.id}:`, err.message);
      }
    }
    return { updated, total: products.length };
  }
}
