import { useState, useEffect, useCallback } from "react";
import {
  Page, Layout, Card, ResourceList, ResourceItem, Text,
  Button, Badge, Modal, Select, TextField, Banner, Spinner,
  BlockStack, InlineStack, Box, Divider, EmptyState,
  DataTable, Thumbnail, ProgressBar, Icon, Tooltip,
  ActionList, Popover, ButtonGroup, InlineGrid,
} from "@shopify/polaris";
import {
  CheckIcon,
  AlertCircleIcon,
  RefreshIcon,
  DeleteIcon
} from "@shopify/polaris-icons";
import { useApi } from "../hooks/useApi.js";

const PROVIDER_ICONS = {
  aliexpress:     { emoji: "🛒", color: "#ff6a00", bg: "#fff3e0" },
  cjdropshipping: { emoji: "📦", color: "#1976d2", bg: "#e3f2fd" },
  spocket:        { emoji: "🌐", color: "#7b1fa2", bg: "#f3e5f5" },
  dsers:          { emoji: "🔗", color: "#c62828", bg: "#ffebee" },
  woocommerce:    { emoji: "🛍️", color: "#7952b3", bg: "#f0ebff" },
  csv:            { emoji: "📊", color: "#388e3c", bg: "#e8f5e9" },
  custom_api:     { emoji: "⚡", color: "#f57c00", bg: "#fff8e1" },
};

export default function ProvidersPage() {
  const { get, post, del, loading } = useApi();
  const [catalog, setCatalog] = useState([]);
  const [connected, setConnected] = useState([]);
  const [addModal, setAddModal] = useState(false);
  const [previewModal, setPreviewModal] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [activeConfig, setActiveConfig] = useState(null);
  const [credentials, setCredentials] = useState({});
  const [configOptions, setConfigOptions] = useState({ defaultMargin: "75", autoSync: false, syncIntervalHours: "24" });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewProducts, setPreviewProducts] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [banner, setBanner] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importCount, setImportCount] = useState("20");

  const load = useCallback(async () => {
    try {
      const [cat, conns] = await Promise.all([
        get("/providers/catalog"),
        get("/providers"),
      ]);
      setCatalog(cat || []);
      setConnected(conns || []);
    } catch (err) {
      console.error("Load error:", err);
    }
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const openAdd = (provider) => {
    setSelectedProvider(provider);
    setCredentials({});
    setConfigOptions({ defaultMargin: "75", autoSync: false, syncIntervalHours: "24" });
    setTestResult(null);
    setAddModal(true);
  };

  const testConnection = async () => {
    setSaving(true);
    setTesting(true);
    setTestResult(null);
    try {
      const saved = await post("/providers", {
        provider: selectedProvider.key,
        label: selectedProvider.name,
        credentials,
        defaultMargin: parseFloat(configOptions.defaultMargin),
        autoSync: configOptions.autoSync,
      });
      const result = await post(`/providers/${saved.id}/test`, {});
      setTestResult(result);
      if (!result.success) {
        await del(`/providers/${saved.id}`);
      } else {
        setActiveConfig(saved);
      }
    } catch (err) {
      setTestResult({ success: false, error: err.message });
    } finally {
      setSaving(false);
      setTesting(false);
    }
  };

  const saveProvider = async () => {
    if (!testResult?.success && !activeConfig) {
      setBanner({ status: "warning", message: "Prueba la conexión primero antes de guardar" });
      return;
    }
    setSaving(true);
    try {
      if (!activeConfig) {
        await post("/providers", {
          provider: selectedProvider.key,
          label: selectedProvider.name,
          credentials,
          defaultMargin: parseFloat(configOptions.defaultMargin),
          autoSync: configOptions.autoSync,
          syncIntervalHours: parseInt(configOptions.syncIntervalHours),
        });
      }
      setBanner({ status: "success", message: `✅ ${selectedProvider.name} conectado exitosamente` });
      setAddModal(false);
      load();
    } catch (err) {
      setBanner({ status: "critical", message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const openPreview = async (config) => {
    setActiveConfig(config);
    setPreviewModal(true);
    setPreviewProducts([]);
    setLoadingPreview(true);
    try {
      const data = await get(`/providers/${config.id}/products?limit=12`);
      setPreviewProducts(data.products || []);
    } catch (err) {
      setBanner({ status: "critical", message: err.message });
    } finally {
      setLoadingPreview(false);
    }
  };

  const importProducts = async () => {
    setImporting(true);
    try {
      const result = await post(`/providers/${activeConfig.id}/import`, {
        limit: parseInt(importCount),
      });
      setBanner({ status: "success", message: `🚀 Importación iniciada (Job: ${result.jobId}). Los productos aparecerán en tu tienda en minutos.` });
      setPreviewModal(false);
    } catch (err) {
      setBanner({ status: "critical", message: err.message });
    } finally {
      setImporting(false);
    }
  };

  const deleteProvider = async (id) => {
    try {
      await del(`/providers/${id}`);
      load();
    } catch (err) {
      setBanner({ status: "critical", message: err.message });
    }
  };

  return (
    <Page
      title="Mis Proveedores"
      subtitle="Conecta las APIs de tus proveedores. Cada tienda gestiona sus propias integraciones."
      primaryAction={{ content: "Conectar Proveedor", onAction: () => setAddModal(true) }}
    >
      <Layout>
        {banner && (
          <Layout.Section>
            <Banner title={banner.message} tone={banner.status} onDismiss={() => setBanner(null)} />
          </Layout.Section>
        )}

        {connected.length > 0 && (
          <Layout.Section>
            <Card className="premium-card">
              <Box padding="400">
                <Text variant="headingMd" as="h2">
                  {connected.length} Proveedor{connected.length > 1 ? "es" : ""} Conectado{connected.length > 1 ? "s" : ""}
                </Text>
              </Box>
              <BlockStack gap="0">
                {connected.map((c, i) => {
                  const icon = PROVIDER_ICONS[c.provider] || { emoji: "🔌", color: "#666", bg: "#f5f5f5" };
                  return (
                    <div key={c.id}>
                      {i > 0 && <Divider />}
                      <Box padding="400">
                        <InlineStack align="space-between" blockAlign="center">
                          <InlineStack gap="400" blockAlign="center">
                            <div style={{
                              width: 44, height: 44, borderRadius: 10, background: icon.bg,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              fontSize: 22,
                            }}>
                              {icon.emoji}
                            </div>
                            <BlockStack gap="050">
                              <Text variant="bodyMd" fontWeight="semibold">{c.label}</Text>
                              <InlineStack gap="200">
                                <Badge tone="success">● Conectado</Badge>
                                <Text variant="bodySm" tone="subdued">{c.totalImported || 0} productos</Text>
                              </InlineStack>
                            </BlockStack>
                          </InlineStack>

                          <InlineStack gap="200">
                            <Badge tone="info">Margen: {c.defaultMargin}%</Badge>
                            <ButtonGroup>
                              <Button size="slim" onClick={() => openPreview(c)}>Ver Productos</Button>
                              <Button size="slim" tone="critical" onClick={() => deleteProvider(c.id)}>Desconectar</Button>
                            </ButtonGroup>
                          </InlineStack>
                        </InlineStack>
                      </Box>
                    </div>
                  );
                })}
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        <Layout.Section>
          <Card className="premium-card">
            <Box padding="400">
               <Text variant="headingMd" as="h2">Proveedores Disponibles</Text>
            </Box>
            <Box padding="400">
              <InlineGrid columns={3} gap="400">
                {catalog.map((provider) => {
                  const icon = PROVIDER_ICONS[provider.key] || { emoji: "🔌", color: "#666", bg: "#f5f5f5" };
                  const isConnected = connected.some(c => c.provider === provider.key);
                  return (
                    <div key={provider.key} style={{
                      border: "1px solid #e1e3e5",
                      borderRadius: 10, padding: 16,
                      background: isConnected ? "#f6fff8" : "#fff",
                      cursor: "pointer",
                    }}
                      onClick={() => !isConnected && openAdd(provider)}
                    >
                      <BlockStack gap="300">
                        <InlineStack align="space-between">
                          <div style={{
                            width: 40, height: 40, borderRadius: 8, background: icon.bg,
                            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20,
                          }}>
                            {icon.emoji}
                          </div>
                          {isConnected ? <Badge tone="success">Conectado</Badge> : <Badge tone="info">Disponible</Badge>}
                        </InlineStack>
                        <BlockStack gap="100">
                          <Text variant="bodyMd" fontWeight="semibold">{provider.name}</Text>
                          <Text variant="bodySm" tone="subdued">{provider.description}</Text>
                        </BlockStack>
                        {!isConnected ? (
                          <Button size="slim" onClick={(e) => { e.stopPropagation(); openAdd(provider); }}>Conectar</Button>
                        ) : (
                          <Button size="slim" onClick={(e) => { e.stopPropagation(); openPreview(connected.find(c => c.provider === provider.key)); }}>
                            Ver Productos →
                          </Button>
                        )}
                      </BlockStack>
                    </div>
                  );
                })}
              </InlineGrid>
            </Box>
          </Card>
        </Layout.Section>
      </Layout>

      <Modal
        open={addModal}
        onClose={() => { setAddModal(false); setTestResult(null); setActiveConfig(null); }}
        title={`Conectar ${selectedProvider?.name || "Proveedor"}`}
        primaryAction={{
          content: testResult?.success ? "Guardar Conexión" : "Probar Conexión",
          onAction: testResult?.success ? saveProvider : testConnection,
          loading: saving || testing,
        }}
        secondaryActions={[{ content: "Cancelar", onAction: () => setAddModal(false) }]}
      >
        <Modal.Section>
          {selectedProvider && (
            <BlockStack gap="400">
              <Banner tone="info">
                <Text>Estas credenciales se encriptan con AES-256 y nunca se comparten.</Text>
              </Banner>
              {selectedProvider.fields?.map(field => (
                <TextField
                  key={field.key}
                  label={field.label}
                  type={field.type === "password" ? "password" : "text"}
                  value={credentials[field.key] || ""}
                  onChange={val => setCredentials(c => ({ ...c, [field.key]: val }))}
                  helpText={field.help}
                  multiline={field.type === "textarea" ? 3 : undefined}
                />
              ))}
              <Divider />
              <InlineGrid columns={2} gap="300">
                <TextField
                  label="Margen (%)"
                  type="number"
                  value={configOptions.defaultMargin}
                  onChange={val => setConfigOptions(o => ({ ...o, defaultMargin: val }))}
                />
                <TextField
                  label="Sync (horas)"
                  type="number"
                  value={configOptions.syncIntervalHours}
                  onChange={val => setConfigOptions(o => ({ ...o, syncIntervalHours: val }))}
                />
              </InlineGrid>
              {testResult && (
                <Banner tone={testResult.success ? "success" : "critical"}>
                  {testResult.success ? `✅ ${testResult.message}` : `❌ ${testResult.error}`}
                </Banner>
              )}
            </BlockStack>
          )}
        </Modal.Section>
      </Modal>

      <Modal
        open={previewModal}
        onClose={() => setPreviewModal(false)}
        title={`Productos de ${activeConfig?.label}`}
        large
        primaryAction={{
          content: `Importar ${importCount} productos`,
          onAction: importProducts,
          loading: importing,
        }}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <TextField label="Cantidad" type="number" value={importCount} onChange={setImportCount} />
            <Divider />
            {loadingPreview ? (
              <Box padding="600"><InlineStack align="center"><Spinner size="small" /></InlineStack></Box>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
                {previewProducts.map((p, i) => (
                  <div key={i} style={{ border: "1px solid #e1e3e5", borderRadius: 8, overflow: "hidden" }}>
                    <img src={p.images?.[0]} alt={p.title} style={{ width: "100%", height: 120, objectFit: "cover" }} />
                    <div style={{ padding: 8 }}>
                      <Text variant="bodySm" fontWeight="semibold" truncate>{p.title}</Text>
                      <Text variant="bodySm" tone="success">${(p.cost / (1 - (activeConfig?.defaultMargin || 75) / 100)).toFixed(2)}</Text>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
