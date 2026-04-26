import { Page, Layout, Card, ResourceList, ResourceItem, Text, Badge, Thumbnail, InlineStack, BlockStack, Box, TextField, Button, Icon, Tooltip } from "@shopify/polaris";
import { SearchIcon, FilterIcon, RefreshIcon } from "@shopify/polaris-icons";
import { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";

export default function ProductsPage() {
  const { get, loading } = useApi();
  const [products, setProducts] = useState([]);
  const [searchValue, setSearchValue] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await get("/products");
      setProducts(data || []);
    } catch (err) {
      console.error(err);
    }
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const filteredProducts = products.filter(p => 
    p.title.toLowerCase().includes(searchValue.toLowerCase()) || 
    p.vendor?.toLowerCase().includes(searchValue.toLowerCase())
  );

  return (
    <Page 
      title="Productos" 
      subtitle="Gestiona los productos importados y su estado de sincronización."
      primaryAction={{ content: "Recargar", icon: RefreshIcon, onAction: load, loading }}
    >
      <Layout>
        <Layout.Section>
          <Card padding="0" className="premium-card">
             <Box padding="400">
                <TextField
                  label="Buscar productos"
                  labelHidden
                  value={searchValue}
                  onChange={setSearchValue}
                  prefix={<Icon source={SearchIcon} />}
                  placeholder="Filtrar por título o proveedor..."
                  autoComplete="off"
                />
             </Box>
            <ResourceList
              resourceName={{ singular: "producto", plural: "productos" }}
              items={filteredProducts}
              loading={loading}
              renderItem={(item) => {
                const { id, title, vendor, sellingPrice, status, seoScore, images } = item;
                const media = (
                  <Thumbnail
                    source={images?.[0] || ""}
                    alt={title}
                    size="small"
                  />
                );

                return (
                  <ResourceItem
                    id={id}
                    media={media}
                    accessibilityLabel={`Detalles de ${title}`}
                  >
                    <InlineStack align="space-between" blockAlign="center">
                      <BlockStack gap="050">
                        <Text variant="bodyMd" fontWeight="bold">{title}</Text>
                        <Text variant="bodySm" tone="subdued">{vendor}</Text>
                      </BlockStack>
                      
                      <InlineStack gap="400" blockAlign="center">
                        <Text variant="bodyMd" fontWeight="semibold">${sellingPrice}</Text>
                        <Badge tone={status === "published" ? "success" : "info"}>
                          {status === "published" ? "Publicado" : "Borrador"}
                        </Badge>
                        <Tooltip content="Score SEO basado en calidad de meta-datos">
                           <Badge tone={seoScore > 80 ? "success" : seoScore > 50 ? "attention" : "warning"}>
                             SEO: {seoScore}%
                           </Badge>
                        </Tooltip>
                      </InlineStack>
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
