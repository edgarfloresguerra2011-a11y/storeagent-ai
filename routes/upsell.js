import express from "express";
import { prisma } from "../utils/prisma.js";
import { UpsellService } from "../services/UpsellService.js";

const router = express.Router();

// Listar reglas de upsell
router.get("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const store = await prisma.store.findUniqueOrThrow({ where: { shop } });
        const rules = await prisma.upsellRule.findMany({
            where: { storeId: store.id },
            orderBy: { createdAt: "desc" },
        });
        res.json(rules);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Obtener estadísticas de upsell
router.get("/stats", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new UpsellService(shop);
    try {
        const stats = await service.getStats();
        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Generar estrategias de IA para un producto
router.get("/strategies/:productId", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new UpsellService(shop);
    try {
        const strategies = await service.generateStrategies(req.params.productId);
        res.json(strategies);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Crear regla de upsell (usando el servicio)
router.post("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new UpsellService(shop);
    try {
        const rule = await service.saveRule(req.body);
        res.json(rule);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Trackear impresión o conversión
router.post("/track/:id", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new UpsellService(shop);
    try {
        const { type, revenue } = req.body; // type: "impression" | "conversion"
        await service.track(req.params.id, type, revenue);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Eliminar regla de upsell
router.delete("/:id", async (req, res) => {
    try {
        await prisma.upsellRule.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
