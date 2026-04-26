// ── UpsellService ──────────────────────────────────────────────────────────────
import { prisma } from "../utils/prisma.js";
import { AiProvider } from "../utils/AiProvider.js";

export class UpsellService {
  constructor(shop) {
    this.shop = shop;
    this.ai = new AiProvider();
  }

  async _store() { return prisma.store.findUniqueOrThrow({ where: { shop: this.shop } }); }

  async generateStrategies(productId) {
    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });

    const system = "Eres experto en CRO para ecommerce Shopify. Responde SOLO con JSON válido.";
    const prompt = `Producto: ${product.title} — $${product.sellingPrice} (costo $${product.costPrice})
Genera estrategias de venta en español:
{
  "upsell":   { "title": "", "offer": "", "priceMultiplier": 1.4, "reason": "" },
  "downsell": { "title": "", "offer": "", "priceMultiplier": 0.65, "reason": "" },
  "crossSell": [{ "productSuggestion": "", "reason": "", "frequency": "" }],
  "bundle":   { "title": "", "items": [], "discountPct": 20, "urgencyText": "" },
  "emailRecovery": { "subject": "", "headline": "" }
}`;

    // Usamos Claude para estrategias estratégicas de alta calidad
    const strategies = await this.ai.generateJson(system, prompt, "claude");

    const price = parseFloat(product.sellingPrice);
    if (strategies.upsell) strategies.upsell.actualPrice = (price * strategies.upsell.priceMultiplier).toFixed(2);
    if (strategies.downsell) strategies.downsell.actualPrice = (price * strategies.downsell.priceMultiplier).toFixed(2);

    return { productId, product: product.title, strategies };
  }

  async saveRule(data) {
    const store = await this._store();
    return prisma.upsellRule.create({
      data: {
        storeId: store.id,
        productId: data.productId,
        type: data.type,
        title: data.title,
        offerText: data.offerText || "",
        discountPct: data.discountPct,
        offerPrice: data.offerPrice,
        triggerType: data.triggerType || "cart",
        relatedProductIds: data.relatedProductIds || [],
      }
    });
  }

  async getStats() {
    const store = await this._store();
    const rules = await prisma.upsellRule.findMany({ where: { storeId: store.id }, orderBy: { revenue: "desc" } });
    const total = rules.reduce((a, r) => ({ imp: a.imp + r.impressions, conv: a.conv + r.conversions, rev: a.rev + parseFloat(r.revenue) }), { imp: 0, conv: 0, rev: 0 });
    return { totalRules: rules.length, ...total, convRate: total.imp ? ((total.conv / total.imp) * 100).toFixed(1) : 0, topRules: rules.slice(0, 5) };
  }

  async track(ruleId, type, revenue = 0) {
    await prisma.upsellRule.update({ where: { id: ruleId }, data: type === "conversion" ? { conversions: { increment: 1 }, revenue: { increment: revenue } } : { impressions: { increment: 1 } } });
  }
}
