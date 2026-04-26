import express from "express";
import { prisma } from "../utils/prisma.js";

const router = express.Router();

// Obtener info de la tienda actual
router.get("/me", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const store = await prisma.store.findUniqueOrThrow({
            where: { shop },
            select: { shop: true, plan: true, isActive: true, createdAt: true }
        });
        res.json(store);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Actualizar configuración de la tienda
router.patch("/me", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const store = await prisma.store.update({
            where: { shop },
            data: req.body
        });
        res.json(store);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
