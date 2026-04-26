// ── ProviderService ────────────────────────────────────────────────────────────
// Each merchant connects their OWN supplier APIs.
// Credentials are encrypted (AES-256-GCM) before storage.

import { prisma } from "../utils/prisma.js";
import { encrypt, decrypt } from "../utils/crypto.js";

// ─── Provider catalog shown in the UI ─────────────────────────────────────────
export const CATALOG = {
  aliexpress: {
    name: "AliExpress Dropshipping",
    description: "+100M productos, envío ePacket",
    fields: [
      { key: "appKey",     label: "App Key",     type: "text",     required: true,  help: "developers.aliexpress.com → My Apps" },
      { key: "appSecret",  label: "App Secret",  type: "password", required: true  },
      { key: "trackingId", label: "Tracking ID", type: "text",     required: false },
    ],
    docsUrl: "https://developers.aliexpress.com",
  },
  cjdropshipping: {
    name: "CJDropshipping",
    description: "Fulfillment global con almacenes propios",
    fields: [
      { key: "email",    label: "Email CJ",    type: "email",    required: true },
      { key: "password", label: "Contraseña",  type: "password", required: true },
    ],
    docsUrl: "https://developers.cjdropshipping.com",
  },
  spocket: {
    name: "Spocket",
    description: "Proveedores EE.UU. / Europa, envíos rápidos",
    fields: [{ key: "apiKey", label: "API Key", type: "password", required: true, help: "Settings → API" }],
    docsUrl: "https://dev.spocket.co",
  },
  woocommerce: {
    name: "WooCommerce (tu tienda)",
    description: "Sincroniza desde tu propio WooCommerce",
    fields: [
      { key: "storeUrl",       label: "URL de tu tienda",  type: "url",      required: true },
      { key: "consumerKey",    label: "Consumer Key",      type: "text",     required: true, help: "WooCommerce → Ajustes → API REST" },
      { key: "consumerSecret", label: "Consumer Secret",   type: "password", required: true },
    ],
    docsUrl: "https://woocommerce.github.io/woocommerce-rest-api-docs",
  },
  csv: {
    name: "CSV / Excel",
    description: "Sube un archivo con tus productos",
    fields: [],
    docsUrl: null,
  },
  custom_api: {
    name: "API Personalizada",
    description: "Cualquier REST API con formato propio",
    fields: [
      { key: "baseUrl",         label: "URL Base",           type: "url",      required: true },
      { key: "apiKey",          label: "API Key / Bearer",   type: "password", required: false },
      { key: "username",        label: "Usuario (Basic)",    type: "text",     required: false },
      { key: "password",        label: "Password (Basic)",   type: "password", required: false },
      { key: "productEndpoint", label: "Endpoint productos", type: "text",     required: true, help: "/api/products" },
      { key: "fieldMapping",    label: "Mapeo campos JSON",  type: "textarea", required: false, help: '{"title":"name","cost":"price","stock":"qty"}' },
    ],
    docsUrl: null,
  },
};

// ─── Service ──────────────────────────────────────────────────────────────────
export class ProviderService {
  constructor(shop) { this.shop = shop; }

  async _store() { return prisma.store.findUniqueOrThrow({ where: { shop: this.shop } }); }

  // List all connected providers (no credentials exposed)
  async list() {
    const store = await this._store();
    const configs = await prisma.providerConfig.findMany({ where: { storeId: store.id }, orderBy: { createdAt: "asc" } });
    return configs.map(c => ({
      id: c.id, provider: c.provider, label: c.label, isActive: c.isActive,
      defaultMargin: c.defaultMargin, autoSync: c.autoSync, syncIntervalHours: c.syncIntervalHours,
      totalImported: c.totalImported, lastSyncAt: c.lastSyncAt,
      configuredFields: Object.keys(decrypt(c.credentials) || {}),
      catalog: CATALOG[c.provider] || null,
    }));
  }

  // Save provider config with encrypted credentials
  async save(data) {
    const store = await this._store();
    const label = data.label || CATALOG[data.provider]?.name || data.provider;
    const encrypted = encrypt(data.credentials || {});

    return prisma.providerConfig.upsert({
      where: { storeId_provider_label: { storeId: store.id, provider: data.provider, label } },
      create: {
        storeId: store.id, provider: data.provider, label,
        credentials:      encrypted,
        defaultMargin:    data.defaultMargin ?? 75,
        autoSync:         data.autoSync ?? false,
        syncIntervalHours: data.syncIntervalHours ?? 24,
      },
      update: {
        credentials:       encrypted,
        defaultMargin:     data.defaultMargin ?? 75,
        autoSync:          data.autoSync ?? false,
        syncIntervalHours: data.syncIntervalHours ?? 24,
        isActive:          data.isActive !== false,
      },
    });
  }

  // Test live connection to the provider API
  async test(configId) {
    const cfg  = await prisma.providerConfig.findUniqueOrThrow({ where: { id: configId } });
    const creds = decrypt(cfg.credentials);
    return this._adapter(cfg.provider).testConnection(creds);
  }

  // Fetch product preview from supplier
  async preview(configId, opts = {}) {
    const cfg   = await prisma.providerConfig.findUniqueOrThrow({ where: { id: configId } });
    const creds = decrypt(cfg.credentials);
    const products = await this._adapter(cfg.provider).fetchProducts(creds, { limit: opts.limit || 20, page: opts.page || 1, ...opts });
    return { products, defaultMargin: cfg.defaultMargin };
  }

  async remove(configId) {
    await prisma.providerConfig.delete({ where: { id: configId } });
  }

  _adapter(provider) {
    const map = { aliexpress: AliExpressAdapter, cjdropshipping: CJAdapter, spocket: SpocketAdapter, woocommerce: WooAdapter, custom_api: CustomAdapter, csv: CsvAdapter };
    const Cls = map[provider];
    if (!Cls) throw new Error(`Unsupported provider: ${provider}`);
    return new Cls();
  }
}

// ─── Adapters ─────────────────────────────────────────────────────────────────

class AliExpressAdapter {
  async testConnection(c) {
    if (!c.appKey) return { success: false, error: "App Key requerida" };
    // Real call to AliExpress API
    try {
      const r = await fetch("https://api-sg.aliexpress.com/sync", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: "aliexpress.solution.order.fulfill.list", app_key: c.appKey, timestamp: Date.now(), v: "2.0" }),
      });
      const d = await r.json();
      return d.error_response
        ? { success: false, error: d.error_response.msg }
        : { success: true, message: "AliExpress conectado ✓" };
    } catch (e) { return { success: false, error: e.message }; }
  }

  async fetchProducts(c, opts) {
    try {
      const r = await fetch("https://api-sg.aliexpress.com/sync", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "aliexpress.ds.product.search", app_key: c.appKey, timestamp: Date.now(), v: "2.0",
          page_no: opts.page, page_size: Math.min(opts.limit, 50), sort: "LAST_VOLUME_DESC",
          ...(opts.categoryId && { category_id: opts.categoryId }),
          ...(opts.search     && { search_text:  opts.search }),
        }),
      });
      const items = (await r.json())?.aliexpress_ds_product_search_response?.resp_result?.result?.products?.product || [];
      return items.map(i => this._normalize(i));
    } catch { return this._demo(opts.limit); }
  }

  _normalize(i) {
    return { providerId: `ali-${i.product_id}`, provider: "aliexpress", title: i.product_title,
      description: `<p>${i.product_title}</p>`, cost: parseFloat(i.app_sale_price || i.original_price || 0),
      images: [i.product_main_image_url, ...(i.product_small_image_urls?.string || [])].filter(Boolean),
      stock: 999, sku: `ALI-${i.product_id}`, tags: [i.second_level_category_name].filter(Boolean),
      vendor: "AliExpress", salesCount: parseInt(i.lastest_volume || 0),
      variants: [{ sku: `ALI-${i.product_id}`, stock: 999 }],
      sourceUrl: `https://www.aliexpress.com/item/${i.product_id}.html` };
  }

  _demo(n = 6) {
    const data = [["Wireless Earbuds Pro X", 12.5], ["LED Ring Light 10\"", 8.2], ["USB-C Hub 7-in-1", 15.8], ["Smart Watch Band", 22.0], ["Bamboo Laptop Stand", 9.4], ["Phone Mount Car", 4.1]];
    return data.slice(0, n).map(([t, c], i) => ({ providerId: `ali-d${i}`, provider: "aliexpress", title: t, cost: c, images: [`https://picsum.photos/seed/ali${i}/400/400`], stock: 200, sku: `ALI-D${i}`, tags: ["trending"], vendor: "AliExpress", variants: [{ sku: `ALI-D${i}`, stock: 200 }] }));
  }
}

class CJAdapter {
  async testConnection(c) {
    try {
      const r = await fetch("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password }),
      });
      const d = await r.json();
      return d.result ? { success: true, message: "CJDropshipping conectado ✓" } : { success: false, error: d.message };
    } catch (e) { return { success: false, error: e.message }; }
  }

  async _token(c) {
    const r = await fetch("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password }),
    });
    const d = await r.json();
    if (!d.result) throw new Error("CJ auth: " + d.message);
    return d.data.accessToken;
  }

  async fetchProducts(c, opts) {
    try {
      const tok = await this._token(c);
      const params = new URLSearchParams({ pageNum: opts.page, pageSize: Math.min(opts.limit, 50), sortField: "sellCount", sortType: "DESC" });
      if (opts.categoryId) params.set("categoryId", opts.categoryId);
      if (opts.search) params.set("productNameEn", opts.search);
      const r = await fetch(`https://developers.cjdropshipping.com/api2.0/v1/product/list?${params}`, { headers: { "CJ-Access-Token": tok } });
      const items = (await r.json())?.data?.list || [];
      return items.map(i => ({ providerId: `cj-${i.pid}`, provider: "cjdropshipping", title: i.productNameEn, description: `<p>${i.productNameEn}</p>`, cost: parseFloat(i.sellPrice || 0), images: [i.productImage].filter(Boolean), stock: i.inventory || 0, sku: i.productSku || `CJ-${i.pid}`, tags: [i.categoryName].filter(Boolean), vendor: "CJDropshipping", variants: [{ sku: i.productSku, stock: i.inventory || 0 }] }));
    } catch { return this._demo(opts.limit); }
  }

  _demo(n = 6) {
    const data = [["Portable Blender USB", 9.8], ["Neck Massager", 18.5], ["Cable Organizer", 3.2], ["Phone Tripod", 6.4], ["Car Purifier", 12.0], ["LED Strip Lights", 7.6]];
    return data.slice(0, n).map(([t, c], i) => ({ providerId: `cj-d${i}`, provider: "cjdropshipping", title: t, cost: c, images: [`https://picsum.photos/seed/cj${i}/400/400`], stock: 150, sku: `CJ-D${i}`, tags: ["home"], vendor: "CJDropshipping", variants: [{ sku: `CJ-D${i}`, stock: 150 }] }));
  }
}

class SpocketAdapter {
  async testConnection(c) {
    try {
      const r = await fetch("https://app.spocket.co/api/products?limit=1", { headers: { Authorization: `Bearer ${c.apiKey}` } });
      return r.ok ? { success: true, message: "Spocket conectado ✓" } : { success: false, error: `HTTP ${r.status}` };
    } catch (e) { return { success: false, error: e.message }; }
  }

  async fetchProducts(c, opts) {
    try {
      const r = await fetch(`https://app.spocket.co/api/products?limit=${opts.limit}&page=${opts.page}`, { headers: { Authorization: `Bearer ${c.apiKey}` } });
      const d = await r.json();
      return (d.products || []).map(i => ({ providerId: `spo-${i.id}`, provider: "spocket", title: i.name, description: i.description || "", cost: parseFloat(i.wholesale_price || 0), images: i.images?.map(x => x.src) || [], stock: i.inventory_quantity || 0, sku: i.sku || `SPO-${i.id}`, tags: i.tags || [], vendor: i.supplier_name || "Spocket", variants: i.variants || [] }));
    } catch { return this._demo(opts.limit); }
  }

  _demo(n = 6) {
    const data = [["Premium Yoga Mat", 14], ["Steel Water Bottle", 11.5], ["Canvas Tote", 7.8], ["Ceramic Mug Set", 18], ["Oil Diffuser", 22.5], ["Linen Pillow Cover", 9.2]];
    return data.slice(0, n).map(([t, c], i) => ({ providerId: `spo-d${i}`, provider: "spocket", title: t, cost: c, images: [`https://picsum.photos/seed/spo${i}/400/400`], stock: 80, sku: `SPO-D${i}`, tags: ["usa-supplier"], vendor: "Spocket", variants: [{ sku: `SPO-D${i}`, stock: 80 }] }));
  }
}

class WooAdapter {
  async testConnection(c) {
    try {
      const auth = Buffer.from(`${c.consumerKey}:${c.consumerSecret}`).toString("base64");
      const r = await fetch(`${c.storeUrl}/wp-json/wc/v3/products?per_page=1`, { headers: { Authorization: `Basic ${auth}` } });
      return r.ok ? { success: true, message: "WooCommerce conectado ✓" } : { success: false, error: `HTTP ${r.status}` };
    } catch (e) { return { success: false, error: e.message }; }
  }

  async fetchProducts(c, opts) {
    const auth = Buffer.from(`${c.consumerKey}:${c.consumerSecret}`).toString("base64");
    const params = new URLSearchParams({ per_page: opts.limit, page: opts.page, orderby: "popularity" });
    if (opts.search) params.set("search", opts.search);
    const r = await fetch(`${c.storeUrl}/wp-json/wc/v3/products?${params}`, { headers: { Authorization: `Basic ${auth}` } });
    const items = await r.json();
    return items.map(i => ({ providerId: `woo-${i.id}`, provider: "woocommerce", title: i.name, description: i.description || i.short_description || "", cost: parseFloat(i.regular_price || i.price || 0), images: i.images?.map(x => x.src) || [], stock: i.stock_quantity || 0, sku: i.sku || `WOO-${i.id}`, tags: [...(i.tags || []).map(t => t.name)], vendor: c.storeUrl, variants: [{ sku: i.sku, stock: i.stock_quantity || 0 }] }));
  }
}

class CsvAdapter {
  async testConnection() { return { success: true, message: "CSV listo ✓" }; }
  async fetchProducts(c, opts) { return []; } // CSV handled inline in ImportService
}

class CustomAdapter {
  _headers(c) {
    const h = { "Content-Type": "application/json" };
    if (c.apiKey) h.Authorization = `Bearer ${c.apiKey}`;
    else if (c.username) h.Authorization = `Basic ${Buffer.from(`${c.username}:${c.password}`).toString("base64")}`;
    return h;
  }

  async testConnection(c) {
    try {
      const r = await fetch(c.baseUrl, { headers: this._headers(c) });
      return r.ok ? { success: true, message: `API conectada ✓ (HTTP ${r.status})` } : { success: false, error: `HTTP ${r.status}` };
    } catch (e) { return { success: false, error: e.message }; }
  }

  async fetchProducts(c, opts) {
    const ep  = c.baseUrl + (c.productEndpoint || "/products");
    const map = c.fieldMapping ? JSON.parse(c.fieldMapping) : {};
    const r   = await fetch(`${ep}?page=${opts.page}&limit=${opts.limit}`, { headers: this._headers(c) });
    const data = await r.json();
    const items = Array.isArray(data) ? data : data.products || data.data || data.items || [];
    return items.map((item, i) => ({
      providerId: `custom-${item[map.id] || item.id || i}`,
      provider: "custom_api",
      title: item[map.title] || item.title || item.name || `Producto ${i}`,
      description: item[map.description] || item.description || "",
      cost: parseFloat(item[map.cost] || item.cost || item.price || 0),
      images: item[map.images] || (item.image ? [item.image] : []),
      stock: parseInt(item[map.stock] || item.stock || item.inventory || 0),
      sku: item[map.sku] || item.sku || `CUSTOM-${i}`,
      tags: item[map.tags] || item.tags || [],
      vendor: c.baseUrl,
      variants: [{ sku: item.sku || `CUSTOM-${i}`, stock: parseInt(item.stock || 0) }],
    }));
  }
}
