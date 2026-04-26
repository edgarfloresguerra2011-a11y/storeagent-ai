// ── ShopifyService ─────────────────────────────────────────────────────────────
// Wraps every Shopify GraphQL Admin API call used by the app.
// API version: 2025-01  (January 2025 — latest stable)

export class ShopifyService {
  constructor(shop, accessToken) {
    this.url = `https://${shop}/admin/api/2025-01/graphql.json`;
    this.headers = { "Content-Type": "application/json", "X-Shopify-Access-Token": accessToken };
  }

  async gql(query, variables = {}) {
    const res = await fetch(this.url, { method: "POST", headers: this.headers, body: JSON.stringify({ query, variables }) });
    if (!res.ok) throw new Error(`Shopify HTTP ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));
    return json.data;
  }

  // ── Create product ────────────────────────────────────────────────────────
  async createProduct(p) {
    const data = await this.gql(`#graphql
      mutation productCreate($input: ProductInput!, $media: [CreateMediaInput!]) {
        productCreate(input: $input, media: $media) {
          product {
            id title handle status
            variants(first: 10) { nodes { id price compareAtPrice } }
          }
          userErrors { field message }
        }
      }`, {
      input: {
        title:           p.title,
        descriptionHtml: p.descriptionHtml || "",
        vendor:          p.vendor || "StoreAgent",
        productType:     p.productType || "",
        tags:            p.tags || [],
        status:          "ACTIVE",
        seo: { title: p.metaTitle || p.title, description: p.metaDescription || "" },
        variants: (p.variants || [{ sku: p.sku, stock: 0 }]).map(v => ({
          price:            String(p.sellingPrice),
          compareAtPrice:   p.compareAtPrice ? String(p.compareAtPrice) : null,
          sku:              v.sku || `SA-${Date.now()}`,
          inventoryQuantities: [{ availableQuantity: v.stock || 0, locationId: p.locationId }],
        })),
      },
      media: (p.images || []).slice(0, 8).map((url, i) => ({
        originalSource: url, mediaContentType: "IMAGE", alt: `${p.title} ${i + 1}`,
      })),
    });

    const { product, userErrors } = data.productCreate;
    if (userErrors?.length) throw new Error(userErrors.map(e => e.message).join(", "));
    return product;
  }

  // ── Update product SEO fields ─────────────────────────────────────────────
  async updateProductSeo(shopifyId, seo) {
    const data = await this.gql(`#graphql
      mutation productUpdate($input: ProductInput!) {
        productUpdate(input: $input) {
          product { id title }
          userErrors { field message }
        }
      }`, {
      input: {
        id:              shopifyId,
        title:           seo.title,
        descriptionHtml: seo.descriptionHtml,
        tags:            seo.keywords || [],
        seo: { title: seo.metaTitle, description: seo.metaDescription },
      },
    });
    const { userErrors } = data.productUpdate;
    if (userErrors?.length) throw new Error(userErrors.map(e => e.message).join(", "));
    return data.productUpdate.product;
  }

  // ── Update variant price ──────────────────────────────────────────────────
  async updateVariantPrice(variantId, price, compareAtPrice) {
    const data = await this.gql(`#graphql
      mutation productVariantUpdate($input: ProductVariantInput!) {
        productVariantUpdate(input: $input) {
          productVariant { id price compareAtPrice }
          userErrors { field message }
        }
      }`, {
      input: { id: variantId, price: String(price), compareAtPrice: compareAtPrice ? String(compareAtPrice) : null },
    });
    return data.productVariantUpdate.productVariant;
  }

  // ── Get all variant IDs for a product ─────────────────────────────────────
  async getVariantIds(shopifyProductId) {
    const data = await this.gql(`#graphql
      query($id: ID!) { product(id: $id) { variants(first: 20) { nodes { id } } } }
    `, { id: shopifyProductId });
    return data.product?.variants?.nodes?.map(v => v.id) || [];
  }

  // ── Get primary location ID ───────────────────────────────────────────────
  async getPrimaryLocationId() {
    const data = await this.gql(`#graphql
      query { locations(first: 1) { nodes { id name } } }
    `);
    return data.locations.nodes[0]?.id;
  }

  // ── Pause out-of-stock active products ────────────────────────────────────
  async pauseOutOfStock() {
    const data = await this.gql(`#graphql
      query { products(first: 250, query: "status:active") {
        nodes { id totalInventory }
      }}
    `);
    const toUpdate = data.products.nodes.filter(p => p.totalInventory <= 0);
    for (const p of toUpdate) {
      await this.gql(`#graphql
        mutation($input: ProductInput!) { productUpdate(input: $input) { product { id } userErrors { message } } }
      `, { input: { id: p.id, status: "DRAFT" } });
    }
    return toUpdate.length;
  }

  // ── Delete product ────────────────────────────────────────────────────────
  async deleteProduct(shopifyId) {
    await this.gql(`#graphql
      mutation($input: ProductDeleteInput!) { productDelete(input: $input) { deletedProductId userErrors { message } } }
    `, { input: { id: shopifyId } });
  }
}
