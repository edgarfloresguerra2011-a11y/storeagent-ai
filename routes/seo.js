import express from "express";
import { SeoService } from "../services/SeoService.js";
import { prisma } from "../utils/prisma.js";

const router = express.Router();

// Obtener auditoría SEO de la tienda
router.get("/audit", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new SeoService();
    try {
        const audit = await service.auditStore(shop);
        res.json(audit);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Optimizar un producto individualmente
router.post("/optimize/:id", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new SeoService();
    try {
        const result = await service.optimizeProduct(req.params.id, shop);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Optimizar productos en lote
router.post("/batch-optimize", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new SeoService();
    try {
        const { productIds } = req.body;
        if (!productIds || !Array.isArray(productIds)) {
            return res.status(400).json({ error: "productIds array is required" });
        }
        const results = await service.batchOptimize(productIds, shop);
        res.json(results);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
