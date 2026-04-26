import { useState, useEffect, useCallback } from "react";
import {
  Page, Layout, Card, ResourceList, ResourceItem, Text,
  Button, Badge, Modal, Select, TextField, Banner, Spinner,
  BlockStack, InlineStack, Box, Divider, EmptyState,
  DataTable, Thumbnail, ProgressBar, Icon, Tooltip,
  ActionList, Popover, ButtonGroup, InlineGrid,
} from "@shopify/polaris";
import { CheckIcon, AlertCircleIcon, RefreshIcon, DeleteIcon } from "@shopify/polaris-icons";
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
    const [cat, conns] = await Promise.all([
      get("/providers/catalog"),
      get("/providers"),
    ]);
    setCatalog(cat || []);
    setConnected(conns || []);
  }, []);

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
      // Primero guardar temporalmente para hacer el test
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
        // Si falló, borrar el config temporal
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
    await del(`/providers/${id}`);
    load();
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

        {/* Proveedores conectados */}
        {connected.length > 0 && (
          <Layout.Section>
            <Card title={`${connected.length} Proveedor${connected.length > 1 ? "es" : ""} Conectado${connected.length > 1 ? "s" : ""}`}>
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
                                <Badge tone="success">
                                  <InlineStack gap="100">
                                    <span>●</span> Conectado
                                  </InlineStack>
                                </Badge>
                                <Text variant="bodySm" tone="subdued">{c.totalImported} productos importados</Text>
                                {c.lastSyncAt && (
                                  <Text variant="bodySm" tone="subdued">
                                    Último sync: {new Date(c.lastSyncAt).toLocaleDateString()}
                                  </Text>
                                )}
                              </InlineStack>
                            </BlockStack>
                          </InlineStack>

                          <InlineStack gap="200">
                            <Badge tone="info">Margen: {c.defaultMargin}%</Badge>
                            {c.autoSync && <Badge>Auto-sync</Badge>}
                            <ButtonGroup>
                              <Button size="slim" onClick={() => openPreview(c)}>
                                Ver Productos
                              </Button>
                              <Button size="slim" tone="critical" onClick={() => deleteProvider(c.id)}>
                                Desconectar
                              </Button>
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

        {/* Catálogo de proveedores disponibles */}
        <Layout.Section>
          <Card title="Proveedores Disponibles">
            <InlineGrid columns={3} gap="300">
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
                        {isConnected
                          ? <Badge tone="success">Conectado</Badge>
                          : <Badge tone="info">Disponible</Badge>
                        }
                      </InlineStack>
                      <BlockStack gap="100">
                        <Text variant="bodyMd" fontWeight="semibold">{provider.name}</Text>
                        <Text variant="bodySm" tone="subdued">{provider.description}</Text>
                      </BlockStack>
                      {!isConnected && (
                        <Button size="slim" onClick={() => openAdd(provider)}>Conectar</Button>
                      )}
                      {isConnected && (
                        <Button size="slim" onClick={() => openPreview(connected.find(c => c.provider === provider.key))}>
                          Ver Productos →
                        </Button>
                      )}
                    </BlockStack>
                  </div>
                );
              })}
            </InlineGrid>
          </Card>
        </Layout.Section>
      </Layout>

      {/* Modal: Conectar proveedor */}
      <Modal
        open={addModal}
        onClose={() => { setAddModal(false); setTestResult(null); setActiveConfig(null); }}
        title={`Conectar ${selectedProvider?.name || "Proveedor"}`}
        primaryAction={{
          content: testResult?.success ? "Guardar Conexión" : "Probar Conexión",
          onAction: testResult?.success ? saveProvider : testConnection,
          loading: saving || testing,
        }}
        secondaryActions={[
          { content: "Cancelar", onAction: () => setAddModal(false) },
          ...(selectedProvider?.docsUrl ? [{ content: "Ver Documentación", url: selectedProvider.docsUrl, external: true }] : []),
        ]}
      >
        <Modal.Section>
          {selectedProvider && (
            <BlockStack gap="400">
              <Banner tone="info">
                <Text>Estas credenciales se encriptan con AES-256 y nunca se comparten. Solo se usan para importar productos a tu tienda Shopify.</Text>
              </Banner>

              {selectedProvider.fields?.map(field => (
                <TextField
                  key={field.key}
                  label={field.label}
                  type={field.type === "password" ? "password" : field.type === "textarea" ? "text" : "text"}
                  value={credentials[field.key] || ""}
                  onChange={val => setCredentials(c => ({ ...c, [field.key]: val }))}
                  helpText={field.help}
                  multiline={field.type === "textarea" ? 3 : undefined}
                  requiredIndicator={field.required}
                />
              ))}

              <Divider />
              <Text variant="headingSm">Configuración de importación</Text>

              <InlineGrid columns={2} gap="300">
                <TextField
                  label="Margen de ganancia por defecto (%)"
                  type="number"
                  value={configOptions.defaultMargin}
                  onChange={val => setConfigOptions(o => ({ ...o, defaultMargin: val }))}
                  min={5} max={99}
                  helpText="Se aplicará al calcular precios de venta"
                />
                <TextField
                  label="Sync automático cada (horas)"
                  type="number"
                  value={configOptions.syncIntervalHours}
                  onChange={val => setConfigOptions(o => ({ ...o, syncIntervalHours: val }))}
                  min={1} max={168}
                  helpText="Para mantener stock actualizado"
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

      {/* Modal: Preview + Importar productos */}
      <Modal
        open={previewModal}
        onClose={() => setPreviewModal(false)}
        title={`Productos de ${activeConfig?.label}`}
        large
        primaryAction={{
          content: `Importar ${importCount} productos a Shopify`,
          onAction: importProducts,
          loading: importing,
        }}
        secondaryActions={[{ content: "Cerrar", onAction: () => setPreviewModal(false) }]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <InlineStack align="space-between" blockAlign="center">
              <TextField
                label="Cantidad a importar"
                type="number"
                value={importCount}
                onChange={setImportCount}
                min={1} max={100}
                inline
              />
              <Badge tone="info">Margen aplicado: {activeConfig?.defaultMargin}%</Badge>
            </InlineStack>
            <Divider />
            {loadingPreview ? (
              <Box padding="600">
                <InlineStack align="center" gap="300">
                  <Spinner size="small" />
                  <Text>Cargando productos del proveedor...</Text>
                </InlineStack>
              </Box>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
                {previewProducts.map((p, i) => (
                  <div key={i} style={{ border: "1px solid #e1e3e5", borderRadius: 8, overflow: "hidden" }}>
                    <img
                      src={p.images?.[0] || `https://picsum.photos/seed/${i}/200/200`}
                      alt={p.title}
                      style={{ width: "100%", height: 120, objectFit: "cover" }}
                      onError={e => { e.target.src = `https://picsum.photos/seed/${i}/200/200`; }}
                    />
                    <div style={{ padding: 8 }}>
                      <Text variant="bodySm" fontWeight="semibold" truncate>{p.title}</Text>
                      <InlineStack align="space-between">
                        <Text variant="bodySm" tone="subdued">Costo: ${p.cost?.toFixed(2)}</Text>
                        <Text variant="bodySm" fontWeight="bold" tone="success">
                          Venta: ${(p.cost / (1 - (activeConfig?.defaultMargin || 75) / 100)).toFixed(2)}
                        </Text>
                      </InlineStack>
                      {p.salesCount > 0 && (
                        <Text variant="bodySm" tone="subdued">{p.salesCount} ventas</Text>
                      )}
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
