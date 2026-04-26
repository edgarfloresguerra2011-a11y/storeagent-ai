import { Page, Layout, Card, Text, BlockStack, InlineStack, Box, Button, Badge, Banner, ProgressBar, ResourceList, ResourceItem, Thumbnail, Icon } from "@shopify/polaris";
import { MagicIcon, CheckIcon, AlertCircleIcon, RefreshIcon } from "@shopify/polaris-icons";
import { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";

export default function SeoPage() {
  const { get, post, loading } = useApi();
  const [products, setProducts] = useState([]);
  const [optimizing, setOptimizing] = useState(false);
  const [progress, setProgress] = useState(0);

  const load = useCallback(async () => {
    const data = await get("/products");
    setProducts(data || []);
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const runAudit = async () => {
     // Auditoría general
     await post("/seo/audit", {});
     load();
  };

  const optimizeAll = async () => {
    setOptimizing(true);
    setProgress(0);
    const toOptimize = products.filter(p => (p.seoScore || 0) < 80).map(p => p.id);
    
    // Optimizamos en bloques para mostrar progreso
    let done = 0;
    for (const id of toOptimize) {
      await post("/seo/optimize", { productId: id });
      done++;
      setProgress(Math.round((done / toOptimize.length) * 100));
      if (done % 5 === 0) load(); // Refresh every 5
    }
    setOptimizing(false);
    load();
  };

  const scoreColor = (score) => {
    if (score >= 80) return "success";
    if (score >= 50) return "attention";
    return "critical";
  };

  return (
    <Page 
      title="Optimización SEO con IA" 
      subtitle="Mejora tus títulos y descripciones automáticamente usando Gemini 1.5 Flash."
      primaryAction={{ 
        content: "Optimizar Todo", 
        icon: MagicIcon, 
        onAction: optimizeAll, 
        loading: optimizing,
        disabled: products.length === 0
      }}
      secondaryActions={[{ content: "Auditar Tienda", onAction: runAudit }]}
    >
      <Layout>
        {optimizing && (
          <Layout.Section>
            <Card className="premium-card">
              <Box padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between">
                    <Text variant="headingSm">Optimizando catálogo...</Text>
                    <Text variant="bodyMd">{progress}%</Text>
                  </InlineStack>
                  <ProgressBar progress={progress} tone="primary" />
                </BlockStack>
              </Box>
            </Card>
          </Layout.Section>
        )}

        <Layout.Section>
          <Card padding="0" className="premium-card">
            <ResourceList
              resourceName={{ singular: "producto", plural: "productos" }}
              items={products}
              renderItem={(item) => {
                const { id, title, seoScore, images } = item;
                const score = seoScore || 0;
                
                return (
                  <ResourceItem id={id} media={<Thumbnail source={images?.[0] || ""} size="small" />}>
                    <InlineStack align="space-between" blockAlign="center">
                      <BlockStack gap="050">
                        <Text variant="bodyMd" fontWeight="bold">{title}</Text>
                        <InlineStack gap="200">
                           <Text variant="bodySm" tone="subdued">Score actual:</Text>
                           <Badge tone={scoreColor(score)}>{score}%</Badge>
                        </InlineStack>
                      </BlockStack>
                      
                      {score < 80 ? (
                        <Button size="slim" icon={MagicIcon} onClick={() => post("/seo/optimize", { productId: id }).then(load)}>
                          Mejorar con IA
                        </Button>
                      ) : (
                        <Badge tone="success"><Icon source={CheckIcon} /> Optimizado</Badge>
                      )}
                    </InlineStack>
                  </ResourceItem>
                );
              }}
            />
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
