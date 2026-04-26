// =============================================
// Providers Routes — Gestión de proveedores por merchant
// =============================================

import { Router } from "express";
import { ProviderService, SUPPORTED_PROVIDERS } from "../services/ProviderService.js";
import { ImportService } from "../services/ImportService.js";
import { z } from "zod";

const router = Router();

// ---- GET /api/providers/catalog — Lista de proveedores soportados ----
router.get("/catalog", async (req, res, next) => {
  try {
    // Devolver el catálogo con info de cada proveedor (sin credenciales)
    const catalog = Object.entries(SUPPORTED_PROVIDERS).map(([key, info]) => ({
      key,
      name: info.name,
      description: info.description,
      logo: info.logo,
      docsUrl: info.docsUrl,
      fields: info.fields,
    }));
    res.json(catalog);
  } catch (err) { next(err); }
});

// ---- GET /api/providers — Proveedores configurados por este merchant ----
router.get("/", async (req, res, next) => {
  try {
    const shop = res.locals.shopify.session.shop;
    const service = new ProviderService(shop);
    const providers = await service.listProviders();
    res.json(providers);
  } catch (err) { next(err); }
});

// ---- POST /api/providers — Conectar nuevo proveedor ----
router.post("/", async (req, res, next) => {
  try {
    const schema = z.object({
      provider: z.string(),
      label: z.string().optional(),
      credentials: z.record(z.string()).optional().default({}),
      defaultMargin: z.number().min(0).max(99).optional().default(75),
      autoSync: z.boolean().optional().default(false),
      syncIntervalHours: z.number().min(1).max(168).optional().default(24),
    });

    const data = schema.parse(req.body);
    const shop = res.locals.shopify.session.shop;
    const service = new ProviderService(shop);
    const result = await service.saveProvider(data);
    res.json(result);
  } catch (err) { next(err); }
});

// ---- POST /api/providers/:id/test — Probar conexión ----
router.post("/:id/test", async (req, res, next) => {
  try {
    const shop = res.locals.shopify.session.shop;
    const service = new ProviderService(shop);
    const result = await service.testConnection(req.params.id);
    res.json(result);
  } catch (err) { next(err); }
});

// ---- PUT /api/providers/:id — Actualizar configuración ----
router.put("/:id", async (req, res, next) => {
  try {
    const shop = res.locals.shopify.session.shop;
    const service = new ProviderService(shop);
    const result = await service.saveProvider({ ...req.body, id: req.params.id });
    res.json(result);
  } catch (err) { next(err); }
});

// ---- DELETE /api/providers/:id — Desconectar proveedor ----
router.delete("/:id", async (req, res, next) => {
  try {
    const shop = res.locals.shopify.session.shop;
    const service = new ProviderService(shop);
    await service.deleteProvider(req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ---- GET /api/providers/:id/products — Previsualizar productos del proveedor ----
router.get("/:id/products", async (req, res, next) => {
  try {
    const shop = res.locals.shopify.session.shop;
    const service = new ProviderService(shop);
    const products = await service.importFromProvider(req.params.id, {
      limit: parseInt(req.query.limit) || 20,
      page: parseInt(req.query.page) || 1,
      categoryId: req.query.categoryId,
      search: req.query.search,
    });
    res.json({ products, count: products.length });
  } catch (err) { next(err); }
});

// ---- POST /api/providers/:id/import — Importar productos a Shopify ----
router.post("/:id/import", async (req, res, next) => {
  try {
    const schema = z.object({
      productIds: z.array(z.string()).optional(), // null = importar todos
      limit: z.number().optional().default(20),
      page: z.number().optional().default(1),
      categoryId: z.string().optional(),
      search: z.string().optional(),
    });

    const options = schema.parse(req.body);
    const shop = res.locals.shopify.session.shop;

    const importService = new ImportService(shop);
    const job = await importService.createImportJob({
      provider: "from_config",
      providerConfigId: req.params.id,
      ...options,
    });

    res.json({ jobId: job.id, status: job.status });
  } catch (err) { next(err); }
});

export default router;
