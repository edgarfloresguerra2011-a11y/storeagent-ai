import { Page, Layout, Card, Text, BlockStack, InlineStack, Box, Button, Badge, Banner, Divider, EmptyState, List } from "@shopify/polaris";
import { SparklesIcon, PlusIcon } from "@shopify/polaris-icons";
import { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";

export default function UpsellPage() {
  const { get, post, loading } = useApi();
  const [products, setProducts] = useState([]);
  const [strategies, setStrategies] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);

  useEffect(() => {
    get("/products").then(setProducts).catch(() => {});
  }, [get]);

  const generate = async (product) => {
    setSelectedProduct(product);
    try {
      const data = await post("/upsell/strategies", { productId: product.id });
      setStrategies(data.strategies);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <Page 
      title="Estrategias de Upsell (IA Premium)" 
      subtitle="Genera ofertas cruzadas y ventas adicionales inteligentes usando Claude 3.5 Sonnet."
    >
      <Layout>
        <Layout.Section variant="oneThird">
          <Card title="Elegir Producto" padding="0" className="premium-card">
             <Box padding="400">
               <Text variant="headingSm">Selecciona un producto base</Text>
             </Box>
             <div style={{ maxHeight: "500px", overflowY: "auto" }}>
                {products.map(p => (
                  <div key={p.id} 
                    style={{ 
                      padding: "12px 16px", cursor: "pointer", 
                      background: selectedProduct?.id === p.id ? "#f0ebff" : "transparent"
                    }}
                    onClick={() => generate(p)}
                  >
                    <InlineStack align="space-between" blockAlign="center">
                       <Text variant="bodyMd" truncate>{p.title}</Text>
                       {selectedProduct?.id === p.id && <Badge tone="info">Seleccionado</Badge>}
                    </InlineStack>
                  </div>
                ))}
             </div>
          </Card>
        </Layout.Section>

        <Layout.Section>
          {strategies ? (
            <BlockStack gap="400" className="animate-fade-in">
              <Card className="premium-card">
                 <Box padding="500">
                    <BlockStack gap="400">
                       <InlineStack align="space-between">
                          <Text variant="headingLg">Estrategia Premium</Text>
                          <Badge tone="magic"><SparklesIcon style={{width:16}} /> Claude AI</Badge>
                       </InlineStack>
                       <Divider />
                       
                       <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                          <Box background="bg-surface-secondary" padding="400" borderRadius="200">
                             <BlockStack gap="200">
                                <Text fontWeight="bold">Venta Adicional (Upsell)</Text>
                                <Text variant="bodyMd">{strategies.upsell.title}</Text>
                                <Text tone="success" fontWeight="bold">Precio Sugerido: ${strategies.upsell.actualPrice}</Text>
                                <Text variant="bodySm" tone="subdued">{strategies.upsell.reason}</Text>
                             </BlockStack>
                          </Box>

                          <Box background="bg-surface-secondary" padding="400" borderRadius="200">
                             <BlockStack gap="200">
                                <Text fontWeight="bold">Venta Cruzada (Cross-sell)</Text>
                                {strategies.crossSell?.map((s, i) => (
                                  <div key={i}>
                                     <Text variant="bodyMd">• {s.productSuggestion}</Text>
                                     <Text variant="bodySm" tone="subdued">{s.reason}</Text>
                                  </div>
                                ))}
                             </BlockStack>
                          </Box>
                       </div>
                       
                       <Box background="bg-surface-brand-selected" padding="400" borderRadius="200">
                          <BlockStack gap="100">
                             <Text fontWeight="bold">Bundle / Paquete</Text>
                             <Text variant="bodyMd">{strategies.bundle.title}</Text>
                             <Text variant="bodySm">Descuento sugerido: {strategies.bundle.discountPct}%</Text>
                          </BlockStack>
                       </Box>

                       <InlineStack align="end">
                          <Button variant="primary" icon={PlusIcon}>Aplicar Estrategia</Button>
                       </InlineStack>
                    </BlockStack>
                 </Box>
              </Card>
            </BlockStack>
          ) : (
            <Card className="premium-card">
              <EmptyState
                heading="Sin Estrategia Generada"
                action={{ content: "Selecciona un producto" }}
                image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
              >
                <p>Selecciona un producto de la izquierda para que Claude AI analice su mercado y genere tácticas de venta de alta conversión.</p>
              </EmptyState>
            </Card>
          )}
        </Layout.Section>
      </Layout>
    </Page>
  );
}
