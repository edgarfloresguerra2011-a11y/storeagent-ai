// ── SeoService ─────────────────────────────────────────────────────────────────
// Uses AI (Gemini 1.5 Flash by default for max efficiency)
// Writes results back to our DB and syncs to Shopify Admin API.

import { prisma } from "../utils/prisma.js";
import { ShopifyService } from "./ShopifyService.js";
import { AiProvider } from "../utils/AiProvider.js";

export class SeoService {
  constructor() {
    this.ai = new AiProvider();
  }

  // ── Optimize a single product ─────────────────────────────────────────────
  async optimizeProduct(productId, shop) {
    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    const store = await prisma.store.findUniqueOrThrow({ where: { shop } });

    // Forzamos "gemini" para SEO masivo por ser el más barato
    const seo = await this._generateWithAi(product, "gemini");
    const score = this._score(seo);

    // Persist to DB
    await prisma.product.update({
      where: { id: productId },
      data: {
        titleSeo: seo.title,
        descriptionSeo: seo.descriptionHtml,
        metaTitle: seo.metaTitle,
        metaDescription: seo.metaDescription,
        keywords: seo.keywords || [],
        seoScore: score,
      },
    });

    // Push to Shopify if already published
    if (product.shopifyId) {
      const shopify = new ShopifyService(shop, store.accessToken);
      await shopify.updateProductSeo(product.shopifyId, seo).catch(console.error);
    }

    return { ...seo, score };
  }

  // ── Batch optimize (rate-limited) ─────────────────────────────────────────
  async batchOptimize(productIds, shop) {
    const results = [];
    for (const id of productIds) {
      try {
        const r = await this.optimizeProduct(id, shop);
        results.push({ id, success: true, score: r.score });
      } catch (err) {
        results.push({ id, success: false, error: err.message });
      }
      // Delay mínimo para no saturar memoria/base de datos
      await new Promise(r => setTimeout(r, 200));
    }
    return results;
  }

  // ── AI Generation Call ────────────────────────────────────────────────────
  async _generateWithAi(product, provider) {
    const system = `Eres un experto en SEO para ecommerce Shopify.
Optimizas fichas de producto para aparecer en Google Shopping, Google Search y búsquedas de Shopify.
Responde ÚNICAMENTE con JSON válido.`;

    const prompt = `Producto: ${product.title}
Precio: $${product.sellingPrice}
Descripción actual: ${(product.descriptionHtml || "").replace(/<[^>]+>/g, "").slice(0, 300)}
Proveedor: ${product.vendor || product.provider}
Tags: ${(product.tags || []).join(", ") || "ninguno"}

Genera este JSON:
{
  "title": "Título SEO ≤70 chars con keyword principal",
  "metaTitle": "Meta title Google ≤60 chars",
  "metaDescription": "Meta description con CTA ≤160 chars",
  "descriptionHtml": "Descripción HTML: párrafo intro, <ul> con 4 beneficios, párrafo de confianza. ≤250 palabras",
  "keywords": ["8 keywords long-tail en español"],
  "altText": "Alt text descriptivo para imagen principal"
}`;

    return await this.ai.generateJson(system, prompt, provider);
  }

  // ── SEO Score 0-100 ───────────────────────────────────────────────────────
  _score(seo) {
    let s = 0;
    if (seo.title) s += 15;
    if (seo.title?.length >= 30 && seo.title?.length <= 70) s += 10;
    if (seo.metaDescription) s += 15;
    if (seo.metaDescription?.length >= 100) s += 10;
    if (seo.keywords?.length >= 5) s += 20;
    if (seo.descriptionHtml?.includes("<ul>")) s += 15;
    if (seo.descriptionHtml?.length > 400) s += 10;
    if (seo.altText?.length > 10) s += 5;
    return Math.min(s, 100);
  }
}
