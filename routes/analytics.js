import express from "express";
import { prisma } from "../utils/prisma.js";

const router = express.Router();

// Obtener resumen de analíticas de la tienda
router.get("/summary", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const store = await prisma.store.findUniqueOrThrow({ where: { shop } });

        // Total ventas (agregado de productos)
        const productStats = await prisma.product.aggregate({
            where: { storeId: store.id },
            _sum: { salesCount: true },
            _count: { id: true }
        });

        // Analíticas diarias (últimos 30 días)
        const analytics = await prisma.analytics.findMany({
            where: { storeId: store.id },
            orderBy: { date: "desc" },
            take: 30
        });

        res.json({
            totalProducts: productStats._count.id,
            totalSales: productStats._sum.salesCount || 0,
            dailyStats: analytics
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
