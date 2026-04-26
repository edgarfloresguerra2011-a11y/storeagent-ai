import express from "express";
import { PricingService } from "../services/PricingService.js";
import { prisma } from "../utils/prisma.js";

const router = express.Router();

// Obtener todas las reglas de precios de la tienda
router.get("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const store = await prisma.store.findUniqueOrThrow({ where: { shop } });
        const rules = await prisma.pricingRule.findMany({
            where: { storeId: store.id },
            orderBy: { priority: "desc" },
        });
        res.json(rules);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Crear o actualizar una regla de precios
router.post("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new PricingService(shop);
    try {
        const rule = await service.upsertRule(req.body);
        res.json(rule);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Eliminar una regla de precios
router.delete("/:id", async (req, res) => {
    try {
        await prisma.pricingRule.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Recalcular precios masivamente y sincronizar con Shopify
router.post("/recalculate", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    const service = new PricingService(shop);
    try {
        const result = await service.recalculateAll();
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
