// ── StoreAgent AI — Backend Entry Point ───────────────────────────────────────
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { shopifyApp } from "@shopify/shopify-app-express";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import { ApiVersion, DeliveryMethod } from "@shopify/shopify-api";
import { prisma } from "./utils/prisma.js";
import { setupQueues } from "./utils/queues.js";
import { setupCrons } from "./utils/crons.js";


// ── Route imports ──────────────────────────────────────────────────────────────
import productsRouter from "./routes/products.js";
import providersRouter from "./routes/providers.js";
import seoRouter from "./routes/seo.js";
import pricingRouter from "./routes/pricing.js";
import upsellRouter from "./routes/upsell.js";
import analyticsRouter from "./routes/analytics.js";
import storesRouter from "./routes/stores.js";

const PORT = process.env.PORT || 3000;

// ── Shopify app config ─────────────────────────────────────────────────────────
const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET,
  appUrl: process.env.SHOPIFY_APP_URL,
  hostName: process.env.SHOPIFY_APP_URL?.replace("https://", ""),
  scopes: process.env.SHOPIFY_SCOPES?.split(","),
  apiVersion: ApiVersion.October24, // Usando una versión estable conocida
  sessionStorage: new PrismaSessionStorage(prisma),
  isEmbeddedApp: true,
  future: { unstable_newEmbeddedAuthStrategy: true },
  webhooks: {
    APP_UNINSTALLED: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/api/webhooks/app",
      callback: async (_topic, shop) => {
        await prisma.store.updateMany({ where: { shop }, data: { isActive: false } });
        console.log(`App uninstalled: ${shop}`);
      },
    },
    PRODUCTS_DELETE: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/api/webhooks/products",
      callback: async (_topic, shop, body) => {
        const parsed = JSON.parse(body);
        await prisma.product.updateMany({
          where: { shopifyId: `gid://shopify/Product/${parsed.id}` },
          data: { status: "archived" },
        });
      },
    },
    ORDERS_CREATE: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/api/webhooks/orders",
      callback: async (_topic, shop, body) => {
        // Increment sales counts when an order is created
        const parsed = JSON.parse(body);
        for (const lineItem of parsed.line_items || []) {
          if (lineItem.product_id) {
            await prisma.product.updateMany({
              where: { shopifyId: `gid://shopify/Product/${lineItem.product_id}` },
              data: { salesCount: { increment: lineItem.quantity } },
            });
          }
        }
      },
    },
  },
});

const app = express();

// ── Webhooks (raw body, before JSON middleware) ────────────────────────────────
app.post("/api/webhooks/*",
  express.raw({ type: "application/json" }),
  shopify.processWebhooks({ webhookHandlers: shopify.config.webhooks })
);

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(morgan("dev"));
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://cdn.shopify.com"],
      frameSrc: ["https://*.myshopify.com", "https://admin.shopify.com"],
      connectSrc: ["'self'", "https://api.anthropic.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
    },
  },
}));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cors({
  origin: [process.env.SHOPIFY_APP_URL, /\.myshopify\.com$/, "https://admin.shopify.com"],
  credentials: true,
}));

// ── Shopify OAuth ──────────────────────────────────────────────────────────────
app.get(shopify.config.auth.path, shopify.auth.begin());
app.get(shopify.config.auth.callbackPath,
  shopify.auth.callback(),
  async (req, res, next) => {
    // Persist / update store after OAuth
    try {
      const { shop, accessToken } = res.locals.shopify.session;
      await prisma.store.upsert({
        where: { shop },
        create: { shop, accessToken, plan: "starter" },
        update: { accessToken, isActive: true },
      });
      // Register webhooks on first install / re-install
      await shopify.api.webhooks.register({ session: res.locals.shopify.session });
    } catch (err) { console.error("Post-auth error:", err); }
    next();
  },
  shopify.redirectToShopifyOrAppRoot()
);

// ── Health check (Railway / uptime monitors) ───────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok", version: "1.0.0" }));

// ── Protected API (all routes require valid Shopify session) ──────────────────
app.use("/api/*", shopify.validateAuthenticatedSession());

app.use("/api/stores", storesRouter);
app.use("/api/providers", providersRouter);
app.use("/api/products", productsRouter);
app.use("/api/seo", seoRouter);
app.use("/api/pricing", pricingRouter);
app.use("/api/upsell", upsellRouter);
app.use("/api/analytics", analyticsRouter);

// ── Serve React app (production) ───────────────────────────────────────────────
if (process.env.NODE_ENV === "production") {
  const { default: serveStatic } = await import("serve-static");
  app.use(shopify.cspHeaders());
  app.use(serveStatic("../frontend/dist", { index: false }));
  app.use("/*", shopify.ensureInstalledOnShop(), (_req, res) => {
    res.sendFile(new URL("../../frontend/dist/index.html", import.meta.url).pathname);
  });
} else {
  // Dev: redirect to Vite dev server
  app.use("/*", shopify.ensureInstalledOnShop(), (_req, res) => {
    res.status(200).set("Content-Type", "text/html")
      .send(`<script>window.location="http://localhost:5173${_req.originalUrl}"</script>`);
  });
}

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || "Internal Server Error",
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
});

// ── Boot ───────────────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
  console.log(`\n🚀  StoreAgent AI  ·  port ${PORT}  ·  ${process.env.NODE_ENV}`);
  await setupQueues().catch(e => console.warn("Redis not available, queues disabled:", e.message));
  await setupCrons();
});

export { shopify };
export default app;
