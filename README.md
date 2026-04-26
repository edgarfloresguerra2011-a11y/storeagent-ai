# 🚀 StoreAgent AI — Shopify App

## Inicio rápido (10 minutos)

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables
cp backend/.env.example backend/.env
# Editar backend/.env con tus credenciales

# 3. Migrar base de datos
npm run db:migrate

# 4. Levantar en desarrollo
npm run dev
# Backend: http://localhost:3000
# Frontend: http://localhost:5173

# 5. Túnel para Shopify
npx ngrok http 3000
# Pegar la URL en SHOPIFY_APP_URL del .env
```

## Variables de entorno requeridas

| Variable | Dónde obtenerla |
|----------|----------------|
| SHOPIFY_API_KEY | partners.shopify.com → Apps → Client ID |
| SHOPIFY_API_SECRET | partners.shopify.com → Apps → Client Secret |
| ANTHROPIC_API_KEY | console.anthropic.com → API Keys |
| DATABASE_URL | Railway PostgreSQL → Connection string |
| REDIS_URL | Railway Redis → Connection string |
| ENCRYPTION_KEY | Cualquier string aleatorio ≥32 chars |

## Flujo del merchant

1. Instala la app desde Shopify App Store
2. Va a **Mis Proveedores** → conecta AliExpress / CJDropshipping / WooCommerce / etc.
3. Hace clic en **Ver Productos** → previsualiza el catálogo de su proveedor
4. Hace clic en **Importar** → los productos llegan a su tienda Shopify con precios calculados
5. SEO se optimiza automáticamente con Claude AI en background

## Deploy en Railway

```bash
npm install -g @railway/cli
railway login
railway up
```
