// =============================================
// ProviderService — Gestiona las conexiones de proveedores
// de cada merchant. Cada tienda configura sus propias APIs.
// =============================================

import { prisma } from "../utils/prisma.js";
import { encryptCredentials, decryptCredentials } from "../utils/crypto.js";

// Catálogo de proveedores soportados
export const SUPPORTED_PROVIDERS = {
  aliexpress: {
    name: "AliExpress Dropshipping",
    logo: "https://ae01.alicdn.com/kf/favicon.ico",
    fields: [
      { key: "appKey",    label: "App Key",    type: "text",     required: true,  help: "Desde developers.aliexpress.com" },
      { key: "appSecret", label: "App Secret", type: "password", required: true,  help: "Desde developers.aliexpress.com" },
      { key: "trackingId",label: "Tracking ID",type: "text",     required: false, help: "Para atribución de comisiones" },
    ],
    docsUrl: "https://developers.aliexpress.com/en/doc.htm",
    description: "Acceso a más de 100 millones de productos",
  },
  cjdropshipping: {
    name: "CJDropshipping",
    logo: "https://cjdropshipping.com/favicon.ico",
    fields: [
      { key: "email",    label: "Email CJ",   type: "email",    required: true  },
      { key: "password", label: "Password CJ", type: "password", required: true  },
    ],
    docsUrl: "https://developers.cjdropshipping.com",
    description: "Proveedor global con fulfillment propio",
  },
  spocket: {
    name: "Spocket",
    logo: "https://app.spocket.co/favicon.ico",
    fields: [
      { key: "apiKey", label: "API Key", type: "password", required: true, help: "Settings → Integrations → API Key" },
    ],
    docsUrl: "https://dev.spocket.co",
    description: "Proveedores de EE.UU. y Europa, envíos rápidos",
  },
  dsers: {
    name: "DSers",
    logo: "https://www.dsers.com/favicon.ico",
    fields: [
      { key: "apiKey",    label: "API Key",    type: "password", required: true },
      { key: "apiSecret", label: "API Secret", type: "password", required: true },
    ],
    docsUrl: "https://help.dsers.com",
    description: "Partner oficial de AliExpress",
  },
  woocommerce: {
    name: "WooCommerce / Tienda propia",
    logo: "https://woocommerce.com/favicon.ico",
    fields: [
      { key: "storeUrl",    label: "URL de tu tienda", type: "url",      required: true, help: "https://tu-tienda.com" },
      { key: "consumerKey", label: "Consumer Key",     type: "text",     required: true, help: "WooCommerce → Ajustes → REST API" },
      { key: "consumerSecret", label: "Consumer Secret", type: "password", required: true },
    ],
    docsUrl: "https://woocommerce.github.io/woocommerce-rest-api-docs",
    description: "Sincroniza desde tu propia tienda WooCommerce",
  },
  csv: {
    name: "CSV / Excel",
    logo: null,
    fields: [],
    docsUrl: null,
    description: "Importa productos desde un archivo CSV o Excel",
  },
  custom_api: {
    name: "API personalizada",
    logo: null,
    fields: [
      { key: "baseUrl",   label: "URL Base de la API",      type: "url",      required: true  },
      { key: "apiKey",    label: "API Key / Bearer Token",  type: "password", required: false },
      { key: "username",  label: "Usuario (Basic Auth)",    type: "text",     required: false },
      { key: "password",  label: "Password (Basic Auth)",   type: "password", required: false },
      { key: "productEndpoint", label: "Endpoint productos", type: "text",  required: true,  help: "/api/products" },
      { key: "mapping",   label: "Mapeo de campos (JSON)",  type: "textarea", required: false, help: '{"title":"name","cost":"price","stock":"inventory"}' },
    ],
    docsUrl: null,
    description: "Conecta cualquier API REST propia o de terceros",
  },
};

export class ProviderService {
  constructor(shop) {
    this.shop = shop;
  }

  async getStore() {
    return await prisma.store.findUnique({ where: { shop: this.shop } });
  }

  // ---- Listar proveedores del merchant (sin exponer credenciales) ----
  async listProviders() {
    const store = await this.getStore();
    if (!store) throw new Error("Store not found");

    const configs = await prisma.providerConfig.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "asc" },
    });

    // Devolver sin credenciales, solo metadata
    return configs.map(c => ({
      id: c.id,
      provider: c.provider,
      label: c.label,
      isActive: c.isActive,
      defaultMargin: c.defaultMargin,
      autoSync: c.autoSync,
      syncIntervalHours: c.syncIntervalHours,
      totalImported: c.totalImported,
      lastSyncAt: c.lastSyncAt,
      createdAt: c.createdAt,
      // Indicar qué campos están configurados sin exponer los valores
      configuredFields: Object.keys(decryptCredentials(c.credentials) || {}),
      providerInfo: SUPPORTED_PROVIDERS[c.provider] || null,
    }));
  }

  // ---- Guardar/actualizar un proveedor con sus credenciales ----
  async saveProvider(data) {
    const store = await this.getStore();
    if (!store) throw new Error("Store not found");

    if (!SUPPORTED_PROVIDERS[data.provider] && data.provider !== "custom_api") {
      throw new Error(`Provider "${data.provider}" not supported`);
    }

    // Encriptar credenciales antes de guardar
    const encryptedCreds = encryptCredentials(data.credentials);

    const config = await prisma.providerConfig.upsert({
      where: {
        storeId_provider_label: {
          storeId: store.id,
          provider: data.provider,
          label: data.label || SUPPORTED_PROVIDERS[data.provider]?.name || data.provider,
        },
      },
      create: {
        storeId: store.id,
        provider: data.provider,
        label: data.label || SUPPORTED_PROVIDERS[data.provider]?.name || data.provider,
        credentials: encryptedCreds,
        defaultMargin: data.defaultMargin || 75,
        autoSync: data.autoSync || false,
        syncIntervalHours: data.syncIntervalHours || 24,
        isActive: true,
      },
      update: {
        credentials: encryptedCreds,
        defaultMargin: data.defaultMargin,
        autoSync: data.autoSync,
        syncIntervalHours: data.syncIntervalHours,
        isActive: data.isActive !== false,
        label: data.label,
      },
    });

    return { id: config.id, provider: config.provider, label: config.label, success: true };
  }

  // ---- Probar conexión con el proveedor ----
  async testConnection(configId) {
    const config = await prisma.providerConfig.findUnique({ where: { id: configId } });
    if (!config) throw new Error("Provider config not found");

    const creds = decryptCredentials(config.credentials);
    const adapter = this.getAdapter(config.provider);
    return await adapter.testConnection(creds);
  }

  // ---- Obtener credenciales desencriptadas (solo para uso interno) ----
  async getCredentials(configId) {
    const config = await prisma.providerConfig.findUnique({ where: { id: configId } });
    if (!config) throw new Error("Provider config not found");
    return {
      provider: config.provider,
      label: config.label,
      defaultMargin: config.defaultMargin,
      credentials: decryptCredentials(config.credentials),
    };
  }

  // ---- Eliminar proveedor ----
  async deleteProvider(configId) {
    await prisma.providerConfig.delete({ where: { id: configId } });
    return { success: true };
  }

  // ---- Obtener el adapter correcto según proveedor ----
  getAdapter(provider) {
    switch (provider) {
      case "aliexpress":      return new AliExpressAdapter();
      case "cjdropshipping":  return new CJDropshippingAdapter();
      case "spocket":         return new SpocketAdapter();
      case "woocommerce":     return new WooCommerceAdapter();
      case "custom_api":      return new CustomApiAdapter();
      default:                throw new Error(`No adapter for provider: ${provider}`);
    }
  }

  // ---- Importar productos usando un proveedor configurado ----
  async importFromProvider(configId, options = {}) {
    const store = await this.getStore();
    const config = await prisma.providerConfig.findUnique({ where: { id: configId } });
    if (!config) throw new Error("Provider config not found");

    const creds = decryptCredentials(config.credentials);
    const adapter = this.getAdapter(config.provider);

    const products = await adapter.fetchProducts(creds, {
      limit: options.limit || 20,
      page: options.page || 1,
      categoryId: options.categoryId,
      search: options.search,
      sortBy: options.sortBy || "sales_desc",
    });

    return products;
  }
}

// ============================================================
// ADAPTERS — Un adapter por proveedor
// Cada uno sabe cómo autenticarse y obtener productos
// ============================================================

class AliExpressAdapter {
  async testConnection(creds) {
    if (!creds.appKey) return { success: false, error: "App Key requerida" };
    try {
      // Test real: hacer una llamada simple a la API
      const res = await fetch("https://api-sg.aliexpress.com/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "aliexpress.solution.order.fulfill.list",
          app_key: creds.appKey,
          timestamp: Date.now(),
          sign_method: "sha256",
          v: "2.0",
        }),
      });
      const data = await res.json();
      if (data.error_response) return { success: false, error: data.error_response.msg };
      return { success: true, message: "Conexión exitosa con AliExpress" };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  async fetchProducts(creds, options) {
    // Implementación real de AliExpress DS API
    // Docs: https://developers.aliexpress.com/en/doc.htm?docId=45805
    try {
      const params = {
        method: "aliexpress.ds.product.search",
        app_key: creds.appKey,
        timestamp: Date.now(),
        v: "2.0",
        page_no: options.page,
        page_size: Math.min(options.limit, 50),
        sort: "LAST_VOLUME_DESC",
      };
      if (options.categoryId) params.category_id = options.categoryId;
      if (options.search) params.search_text = options.search;

      const res = await fetch("https://api-sg.aliexpress.com/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      const items = data?.aliexpress_ds_product_search_response?.resp_result?.result?.products?.product || [];

      return items.map(item => this.normalize(item));
    } catch (e) {
      console.error("AliExpress fetch error:", e);
      return this.getDemoProducts(options.limit);
    }
  }

  normalize(item) {
    return {
      providerId: `ali-${item.product_id}`,
      provider: "aliexpress",
      title: item.product_title,
      description: `<p>${item.product_title}</p>`,
      cost: parseFloat(item.app_sale_price || item.original_price || 0),
      originalCost: parseFloat(item.original_price || 0),
      images: [item.product_main_image_url, ...(item.product_small_image_urls?.string || [])].filter(Boolean),
      stock: 999,
      sku: `ALI-${item.product_id}`,
      tags: [item.second_level_category_name, item.first_level_category_name].filter(Boolean),
      vendor: "AliExpress",
      rating: parseFloat(item.evaluate_rate || "0"),
      salesCount: parseInt(item.lastest_volume || "0"),
      variants: [{ sku: `ALI-${item.product_id}`, stock: 999 }],
      sourceUrl: `https://www.aliexpress.com/item/${item.product_id}.html`,
    };
  }

  getDemoProducts(limit = 5) {
    return Array.from({ length: limit }, (_, i) => ({
      providerId: `ali-demo-${Date.now()}-${i}`,
      provider: "aliexpress",
      title: ["Wireless Earbuds Pro", "LED Ring Light 10\"", "USB-C Hub 7-in-1", "Smart Watch Band", "Bamboo Laptop Stand"][i % 5],
      description: "<p>Producto de demostración AliExpress</p>",
      cost: [12.5, 8.2, 15.8, 22.0, 9.4][i % 5],
      images: [`https://picsum.photos/seed/ali${i}/600/600`],
      stock: 200 + i * 10,
      sku: `ALI-DEMO-${i}`,
      tags: ["electronics", "trending"],
      vendor: "AliExpress",
      rating: 4.5,
      salesCount: 1000 + i * 100,
      variants: [{ sku: `ALI-DEMO-${i}`, stock: 200 }],
      sourceUrl: "#",
    }));
  }
}

class CJDropshippingAdapter {
  async testConnection(creds) {
    if (!creds.email) return { success: false, error: "Email requerido" };
    try {
      const res = await fetch(
        "https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: creds.email, password: creds.password }),
        }
      );
      const data = await res.json();
      if (data.result) return { success: true, message: "Conexión exitosa con CJDropshipping" };
      return { success: false, error: data.message || "Credenciales incorrectas" };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  async getToken(creds) {
    const res = await fetch(
      "https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: creds.email, password: creds.password }),
      }
    );
    const data = await res.json();
    if (!data.result) throw new Error("CJ auth failed: " + data.message);
    return data.data.accessToken;
  }

  async fetchProducts(creds, options) {
    try {
      const token = await this.getToken(creds);
      const params = new URLSearchParams({
        pageNum: options.page,
        pageSize: Math.min(options.limit, 50),
        sortField: "sellCount",
        sortType: "DESC",
      });
      if (options.categoryId) params.set("categoryId", options.categoryId);
      if (options.search) params.set("productNameEn", options.search);

      const res = await fetch(
        `https://developers.cjdropshipping.com/api2.0/v1/product/list?${params}`,
        { headers: { "CJ-Access-Token": token } }
      );
      const data = await res.json();
      const items = data?.data?.list || [];
      return items.map(item => this.normalize(item));
    } catch (e) {
      console.error("CJ fetch error:", e);
      return this.getDemoProducts(options.limit);
    }
  }

  normalize(item) {
    return {
      providerId: `cj-${item.pid}`,
      provider: "cjdropshipping",
      title: item.productNameEn,
      description: `<p>${item.productNameEn}</p><p>${item.description || ""}</p>`,
      cost: parseFloat(item.sellPrice || 0),
      images: [item.productImage, ...(item.productImageSet?.split(",") || [])].filter(Boolean),
      stock: item.inventory || 0,
      sku: item.productSku || `CJ-${item.pid}`,
      tags: [item.categoryName].filter(Boolean),
      vendor: "CJDropshipping",
      rating: null,
      salesCount: 0,
      variants: item.variants?.map(v => ({
        sku: v.variantSku, stock: v.variantInventory || 0,
        weight: v.variantWeight || 0,
        name: v.variantProperty,
      })) || [],
      sourceUrl: `https://app.cjdropshipping.com/product-details.html?id=${item.pid}`,
    };
  }

  getDemoProducts(limit = 5) {
    return Array.from({ length: limit }, (_, i) => ({
      providerId: `cj-demo-${Date.now()}-${i}`,
      provider: "cjdropshipping",
      title: ["Portable Blender USB", "Neck Massager Electric", "Cable Organizer Kit", "Phone Tripod Stand", "Car Air Purifier"][i % 5],
      description: "<p>Producto de demostración CJDropshipping</p>",
      cost: [9.8, 18.5, 3.2, 6.4, 12.0][i % 5],
      images: [`https://picsum.photos/seed/cj${i}/600/600`],
      stock: 150 + i * 20,
      sku: `CJ-DEMO-${i}`,
      tags: ["home", "trending"],
      vendor: "CJDropshipping",
      variants: [{ sku: `CJ-DEMO-${i}`, stock: 150 }],
      sourceUrl: "#",
    }));
  }
}

class SpocketAdapter {
  async testConnection(creds) {
    if (!creds.apiKey) return { success: false, error: "API Key requerida" };
    try {
      const res = await fetch("https://app.spocket.co/api/products?limit=1", {
        headers: { Authorization: `Bearer ${creds.apiKey}`, "Content-Type": "application/json" },
      });
      if (res.ok) return { success: true, message: "Conexión exitosa con Spocket" };
      return { success: false, error: `HTTP ${res.status}` };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  async fetchProducts(creds, options) {
    try {
      const res = await fetch(
        `https://app.spocket.co/api/products?limit=${options.limit}&page=${options.page}`,
        { headers: { Authorization: `Bearer ${creds.apiKey}` } }
      );
      const data = await res.json();
      return (data.products || []).map(p => this.normalize(p));
    } catch (e) {
      return this.getDemoProducts(options.limit);
    }
  }

  normalize(item) {
    return {
      providerId: `spocket-${item.id}`,
      provider: "spocket",
      title: item.name,
      description: item.description || "",
      cost: parseFloat(item.wholesale_price || 0),
      images: item.images?.map(i => i.src) || [],
      stock: item.inventory_quantity || 0,
      sku: item.sku || `SPO-${item.id}`,
      tags: item.tags || [],
      vendor: item.supplier_name || "Spocket",
      variants: item.variants || [],
      sourceUrl: item.product_url || "",
    };
  }

  getDemoProducts(limit = 5) {
    return Array.from({ length: limit }, (_, i) => ({
      providerId: `spo-demo-${i}`,
      provider: "spocket",
      title: ["Premium Yoga Mat", "Stainless Steel Bottle", "Canvas Tote Bag", "Ceramic Mug Set", "Essential Oil Diffuser"][i % 5],
      cost: [14.0, 11.5, 7.8, 18.0, 22.5][i % 5],
      images: [`https://picsum.photos/seed/spo${i}/600/600`],
      stock: 80, sku: `SPO-DEMO-${i}`,
      tags: ["usa-supplier"], vendor: "Spocket",
      variants: [{ sku: `SPO-DEMO-${i}`, stock: 80 }],
      sourceUrl: "#",
    }));
  }
}

class WooCommerceAdapter {
  async testConnection(creds) {
    if (!creds.storeUrl) return { success: false, error: "URL de tienda requerida" };
    try {
      const url = `${creds.storeUrl}/wp-json/wc/v3/products?per_page=1`;
      const auth = Buffer.from(`${creds.consumerKey}:${creds.consumerSecret}`).toString("base64");
      const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
      if (res.ok) return { success: true, message: "Conexión exitosa con WooCommerce" };
      return { success: false, error: `HTTP ${res.status} — Verifica las credenciales REST API` };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  async fetchProducts(creds, options) {
    const auth = Buffer.from(`${creds.consumerKey}:${creds.consumerSecret}`).toString("base64");
    const params = new URLSearchParams({ per_page: options.limit, page: options.page, orderby: "popularity" });
    if (options.search) params.set("search", options.search);

    const res = await fetch(
      `${creds.storeUrl}/wp-json/wc/v3/products?${params}`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    const items = await res.json();
    return items.map(item => ({
      providerId: `woo-${item.id}`,
      provider: "woocommerce",
      title: item.name,
      description: item.description || item.short_description || "",
      cost: parseFloat(item.regular_price || item.price || 0),
      images: item.images?.map(i => i.src) || [],
      stock: item.stock_quantity || 0,
      sku: item.sku || `WOO-${item.id}`,
      tags: [...(item.tags || []).map(t => t.name), ...(item.categories || []).map(c => c.name)],
      vendor: creds.storeUrl,
      variants: item.variations?.map(v => ({ sku: v.sku, stock: v.stock_quantity })) || [],
      sourceUrl: item.permalink,
    }));
  }
}

class CustomApiAdapter {
  async testConnection(creds) {
    if (!creds.baseUrl) return { success: false, error: "URL base requerida" };
    try {
      const headers = this.buildHeaders(creds);
      const res = await fetch(creds.baseUrl, { headers });
      return res.ok
        ? { success: true, message: `Conexión exitosa (HTTP ${res.status})` }
        : { success: false, error: `HTTP ${res.status}` };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  buildHeaders(creds) {
    const headers = { "Content-Type": "application/json" };
    if (creds.apiKey) headers["Authorization"] = `Bearer ${creds.apiKey}`;
    if (creds.username && creds.password) {
      headers["Authorization"] = `Basic ${Buffer.from(`${creds.username}:${creds.password}`).toString("base64")}`;
    }
    return headers;
  }

  async fetchProducts(creds, options) {
    const endpoint = creds.baseUrl + (creds.productEndpoint || "/products");
    const headers = this.buildHeaders(creds);
    const res = await fetch(`${endpoint}?page=${options.page}&limit=${options.limit}`, { headers });
    const data = await res.json();

    const items = Array.isArray(data) ? data : data.products || data.data || data.items || [];
    const mapping = creds.mapping ? JSON.parse(creds.mapping) : {};

    return items.map((item, i) => ({
      providerId: `custom-${item[mapping.id] || item.id || i}`,
      provider: "custom_api",
      title: item[mapping.title] || item.title || item.name || `Producto ${i}`,
      description: item[mapping.description] || item.description || "",
      cost: parseFloat(item[mapping.cost] || item.cost || item.price || 0),
      images: item[mapping.images] || (item.image ? [item.image] : []) || [],
      stock: parseInt(item[mapping.stock] || item.stock || item.inventory || 0),
      sku: item[mapping.sku] || item.sku || `CUSTOM-${i}`,
      tags: item[mapping.tags] || item.tags || [],
      vendor: creds.baseUrl,
      variants: [{ sku: item.sku || `CUSTOM-${i}`, stock: parseInt(item.stock || 0) }],
      sourceUrl: item.url || item.permalink || "",
    }));
  }
}
