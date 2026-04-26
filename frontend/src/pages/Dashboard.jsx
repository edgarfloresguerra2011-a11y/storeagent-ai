import { Page, Layout, Card, Text, BlockStack, InlineStack, Box, Badge, Divider, Button } from "@shopify/polaris";
import { useApi } from "../hooks/useApi.js";
import { useState, useEffect } from "react";

export default function Dashboard() {
  const { get } = useApi();
  const [stats, setStats] = useState({ totalSales: 0, orderCount: 0, activeProducts: 0 });

  useEffect(() => {
    get("/analytics/summary").then(setStats).catch(() => {});
  }, [get]);

  return (
    <Page>
      <Layout>
        {/* Hero Section */}
        <Layout.Section>
          <div className="hero-banner animate-fade-in">
            <BlockStack gap="400">
              <Text variant="heading2xl" as="h1">
                Bienvenido a <span className="gradient-text" style={{ filter: "brightness(1.5)" }}>StoreAgent AI</span>
              </Text>
              <Text variant="bodyLg" as="p">
                Tu asistente inteligente para dropshipping y SEO. Empieza conectando un proveedor o optimizando tus productos.
              </Text>
              <InlineStack gap="300">
                <Button variant="primary" size="large" url="/providers">Conectar Proveedor</Button>
                <Button size="large" url="/seo">Optimizar SEO</Button>
              </InlineStack>
            </BlockStack>
          </div>
        </Layout.Section>

        {/* Stats Grid */}
        <Layout.Section>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "24px" }} className="animate-fade-in">
            <StatsCard title="Ventas Totales" value={`$${stats.totalSales || "0.00"}`} trend="+12%" />
            <StatsCard title="Pedidos" value={stats.orderCount || 0} trend="+5%" />
            <StatsCard title="Productos Activos" value={stats.activeProducts || 0} />
          </div>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <Card className="premium-card">
            <Box padding="400">
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Estado del Sistema</Text>
                <Divider />
                <StatusItem label="IA Core (Gemini/DeepSeek)" status="Online" />
                <StatusItem label="Sincronización de Stock" status="Activa" />
                <StatusItem label="Procesador SEO" status="En espera" />
              </BlockStack>
            </Box>
          </Card>
        </Layout.Section>

        <Layout.Section>
           <Card className="premium-card">
              <Box padding="400">
                 <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Actividad Reciente</Text>
                    <Text tone="subdued">No hay actividad reciente para mostrar.</Text>
                 </BlockStack>
              </Box>
           </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

function StatsCard({ title, value, trend }) {
  return (
    <Card className="premium-card">
      <Box padding="500">
        <BlockStack gap="200">
          <InlineStack align="space-between">
            <Text variant="bodySm" tone="subdued">{title}</Text>
            {trend && <Badge tone="success">{trend}</Badge>}
          </InlineStack>
          <Text variant="headingLg" as="p" fontWeight="bold">{value}</Text>
        </BlockStack>
      </Box>
    </Card>
  );
}

function StatusItem({ label, status }) {
  return (
    <InlineStack align="space-between">
      <Text as="span" variant="bodyMd">{label}</Text>
      <Badge tone="success">{status}</Badge>
    </InlineStack>
  );
}
