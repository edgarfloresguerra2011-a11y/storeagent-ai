import { Page, Layout, Card, ResourceList, ResourceItem, Text, Badge, InlineStack, BlockStack, Box, TextField, Button, Icon, Banner } from "@shopify/polaris";
import { SaveIcon, RefreshIcon } from "@shopify/polaris-icons";
import { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";

export default function PricingPage() {
  const { get, post, del, loading } = useApi();
  const [rules, setRules] = useState([]);
  const [newRule, setNewRule] = useState({ name: "", margin: "25", type: "percent" });

  const load = useCallback(async () => {
    const data = await get("/pricing/rules");
    setRules(data || []);
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const saveRule = async () => {
    await post("/pricing/rules", newRule);
    setNewRule({ name: "", margin: "25", type: "percent" });
    load();
  };

  const syncPrices = async () => {
     await post("/pricing/recalculate", {});
  };

  return (
    <Page 
      title="Reglas de Precios" 
      subtitle="Define cómo se calculan tus precios de venta automáticamente."
      primaryAction={{ content: "Sincronizar Precios en Shopify", onAction: syncPrices }}
    >
      <Layout>
        <Layout.Section variant="oneThird">
          <Card title="Nueva Regla" className="premium-card">
             <Box padding="400">
                <BlockStack gap="400">
                  <TextField label="Nombre de la regla" value={newRule.name} onChange={val => setNewRule({...newRule, name: val})} />
                  <TextField label="Margen (%)" type="number" value={newRule.margin} onChange={val => setNewRule({...newRule, margin: val})} />
                  <Button variant="primary" icon={SaveIcon} onClick={saveRule}>Crear Regla</Button>
                </BlockStack>
             </Box>
          </Card>
        </Layout.Section>

        <Layout.Section>
          <Card padding="0" className="premium-card">
            <ResourceList
              resourceName={{ singular: "regla", plural: "reglas" }}
              items={rules}
              renderItem={(item) => (
                <ResourceItem id={item.id}>
                  <InlineStack align="space-between" blockAlign="center">
                    <BlockStack gap="050">
                      <Text variant="bodyMd" fontWeight="bold">{item.name}</Text>
                      <Text variant="bodySm" tone="subdued">Margen: {item.margin}%</Text>
                    </BlockStack>
                    <Button tone="critical" onClick={() => del(`/pricing/rules/${item.id}`).then(load)}>Eliminar</Button>
                  </InlineStack>
                </ResourceItem>
              )}
            />
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
