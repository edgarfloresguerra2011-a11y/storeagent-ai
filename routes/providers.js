import express from "express";
import { ProviderService, CATALOG } from "../services/ProviderService.js";
import { ImportService } from "../services/ImportService.js";

const router = express.Router();

// Listar catálogo de proveedores disponibles
router.get("/catalog", async (req, res) => {
    const providers = Object.entries(CATALOG).map(([key, val]) => ({
        key,
        ...val
    }));
    res.json(providers);
});

// Listar proveedores conectados por la tienda
router.get("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new ProviderService(shop);
    try {
        const list = await service.list();
        res.json(list);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Conectar/Actualizar un proveedor
router.post("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new ProviderService(shop);
    try {
        const config = await service.save(req.body);
        res.json(config);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Probar conexión de un proveedor
router.post("/:id/test", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new ProviderService(shop);
    try {
        const result = await service.test(req.params.id);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Eliminar conexión de un proveedor
router.delete("/:id", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new ProviderService(shop);
    try {
        await service.remove(req.params.id);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Previsualizar productos de un proveedor
router.get("/:id/products", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new ProviderService(shop);
    try {
        const preview = await service.preview(req.params.id, req.query);
        res.json(preview);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Iniciar importación de productos
router.post("/:id/import", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const importService = new ImportService(shop);
    try {
        const job = await importService.createJob({
            providerConfigId: req.params.id,
            ...req.body
        });
        res.json({ jobId: job.id, status: job.status });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
