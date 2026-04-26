import express from "express";
import { prisma } from "../utils/prisma.js";
import { ShopifyService } from "../services/ShopifyService.js";

const router = express.Router();

// Listar productos importados
router.get("/", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const store = await prisma.store.findUniqueOrThrow({ where: { shop } });
        const products = await prisma.product.findMany({
            where: { storeId: store.id },
            orderBy: { createdAt: "desc" },
        });
        res.json(products);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Obtener detalles de un producto
router.get("/:id", async (req, res) => {
    try {
        const product = await prisma.product.findUniqueOrThrow({
            where: { id: req.params.id }
        });
        res.json(product);
    } catch (error) {
        res.status(404).json({ error: "Producto no encontrado" });
    }
});

// Actualizar estado de un producto (pausar/activar)
router.patch("/:id", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const product = await prisma.product.findUniqueOrThrow({ where: { id: req.params.id } });
        const store = await prisma.store.findUniqueOrThrow({ where: { shop } });

        const newStatus = req.body.status; // "active" | "archived" | "draft"

        // Update in Shopify if needed
        if (product.shopifyId) {
            const shopify = new ShopifyService(shop, store.accessToken);
            const gid = product.shopifyId;
            await shopify.gql(`#graphql
        mutation productUpdate($input: ProductInput!) {
          productUpdate(input: $input) {
            product { id status }
            userErrors { message }
          }
        }`, {
                input: { id: gid, status: newStatus.toUpperCase() }
            });
        }

        const updated = await prisma.product.update({
            where: { id: req.params.id },
            data: { status: newStatus }
        });

        res.json(updated);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Eliminar producto
router.delete("/:id", async (req, res) => {
    const { shop } = res.locals.shopify.session;
    try {
        const product = await prisma.product.findUniqueOrThrow({ where: { id: req.params.id } });
        const store = await prisma.store.findUniqueOrThrow({ where: { shop } });

        if (product.shopifyId) {
            const shopify = new ShopifyService(shop, store.accessToken);
            await shopify.deleteProduct(product.shopifyId);
        }

        await prisma.product.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
