import { useState, useEffect, useCallback } from "react";
import {
  Page, Layout, Card, Text, Button, Badge, Modal, Select, TextField,
  Banner, Spinner, BlockStack, InlineStack, Box, Divider, EmptyState,
  InlineGrid, ButtonGroup, List,
} from "@shopify/polaris";
import { useApi } from "../hooks/useApi.js";

const ICONS = { aliexpress: "🛒", cjdropshipping: "📦", spocket: "🌐", dsers: "🔗", woocommerce: "🛍️", csv: "📊", custom_api: "⚡" };
const TONES = { aliexpress: "#ff6a00", cjdropshipping: "#1565c0", spocket: "#7b1fa2", woocommerce: "#7952b3", csv: "#388e3c", custom_api: "#f57c00" };

export default function Providers() {
  const { get, post, del } = useApi();
  const [catalog,  setCatalog]  = useState([]);
  const [connected, setConnected] = useState([]);
  const [addModal,  setAddModal]  = useState(false);
  const [prevModal, setPrevModal] = useState(false);
  const [selProvider, setSelProvider] = useState(null);
  const [activeConfig, setActiveConfig] = useState(null);
  const [creds,   setCreds]   = useState({});
  const [opts,    setOpts]    = useState({ defaultMargin: "75", autoSync: false });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saving,  setSaving]  = useState(false);
  const [prevProducts, setPrevProducts] = useState([]);
  const [prevLoading, setPrevLoading] = useState(false);
  const [importCount, setImportCount] = useState("20");
  const [importing, setImporting] = useState(false);
  const [banner,  setBanner]  = useState(null);

  const reload = useCallback(async () => {
    const [cat, conn] = await Promise.all([get("/providers/catalog").catch(() => []), get("/providers").catch(() => [])]);
    setCatalog(cat || []);
    setConnected(Array.isArray(conn) ? conn : []);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const openAdd = (prov) => { setSelProvider(prov); setCreds({}); setOpts({ defaultMargin: "75", autoSync: false }); setTestResult(null); setActiveConfig(null); setAddModal(true); };

  const testConn = async () => {
    setTesting(true);
    try {
      // Save first, then test
      const saved = await post("/providers", { provider: selProvider.key, label: selProvider.name, credentials: creds, defaultMargin: parseFloat(opts.defaultMargin) });
      setActiveConfig(saved);
      const result = await post(`/providers/${saved.id}/test`, {});
      setTestResult(result);
      if (!result.success) { await del(`/providers/${saved.id}`); setActiveConfig(null); }
      else reload();
    } catch (e) { setTestResult({ success: false, error: e.message }); }
    setTesting(false);
  };

  const saveConn = async () => {
    if (!activeConfig && !testResult?.success) { setBanner({ tone: "warning", msg: "Prueba la conexión primero" }); return; }
    setBanner({ tone: "success", msg: `✅ ${selProvider.name} conectado correctamente` });
    setAddModal(false);
    reload();
  };

  const openPreview = async (cfg) => {
    setActiveConfig(cfg); setPrevModal(true); setPrevProducts([]); setPrevLoading(true);
    try {
      const d = await get(`/providers/${cfg.id}/products?limit=12`);
      setPrevProducts(d.products || []);
    } catch (e) { setBanner({ tone: "critical", msg: e.message }); }
    setPrevLoading(false);
  };

  const doImport = async () => {
    setImporting(true);
    try {
      const r = await post(`/providers/${activeConfig.id}/import`, { limit: parseInt(importCount) });
      setBanner({ tone: "success", msg: `🚀 Importación iniciada (Job ${r.jobId}). Ve a Productos para seguir el progreso.` });
      setPrevModal(false);
    } catch (e) { setBanner({ tone: "critical", msg: e.message }); }
    setImporting(false);
  };

  return (
    <Page title="Mis Proveedores" subtitle="Conecta las APIs de tus proveedores de dropshipping"
      primaryAction={{ content: "+ Conectar Proveedor", onAction: () => setAddModal(true) }}>
      <Layout>
        {banner && <Layout.Section><Banner title={banner.msg} tone={banner.tone} onDismiss={() => setBanner(null)} /></Layout.Section>}

        {/* Connected */}
        {connected.length > 0 && (
          <Layout.Section>
            <Card title={`${connected.length} Proveedor${connected.length > 1 ? "es" : ""} Conectado${connected.length > 1 ? "s" : ""}`}>
              <BlockStack gap="0">
                {connected.map((c, i) => (
                  <div key={c.id}>
                    {i > 0 && <Divider />}
                    <Box padding="400">
                      <InlineStack align="space-between" blockAlign="center">
                        <InlineStack gap="300" blockAlign="center">
                          <div style={{ fontSize: 28, width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "#f0f4f8", borderRadius: 10 }}>
                            {ICONS[c.provider] || "🔌"}
                          </div>
                          <BlockStack gap="050">
                            <Text variant="bodyMd" fontWeight="semibold">{c.label}</Text>
                            <InlineStack gap="200">
                              <Badge tone="success">Conectado</Badge>
                              <Text variant="bodySm" tone="subdued">{c.totalImported} importados</Text>
                              <Badge tone="info">Margen: {c.defaultMargin}%</Badge>
                            </InlineStack>
                          </BlockStack>
                        </InlineStack>
                        <ButtonGroup>
                          <Button size="slim" onClick={() => openPreview(c)}>Ver Productos</Button>
                          <Button size="slim" tone="critical" onClick={() => del(`/providers/${c.id}`).then(reload)}>Desconectar</Button>
                        </ButtonGroup>
                      </InlineStack>
                    </Box>
                  </div>
                ))}
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        {/* Catalog */}
        <Layout.Section>
          <Card title="Proveedores Disponibles">
            <InlineGrid columns={{ xs: 1, sm: 2, md: 3 }} gap="300">
              {catalog.map(prov => {
                const isConn = connected.some(c => c.provider === prov.key);
                return (
                  <div key={prov.key} style={{ border: `1px solid ${isConn ? "#b7e1c4" : "#e1e3e5"}`, borderRadius: 10, padding: 16, background: isConn ? "#f6fff8" : "#fff" }}>
                    <BlockStack gap="300">
                      <InlineStack align="space-between">
                        <span style={{ fontSize: 26 }}>{ICONS[prov.key] || "🔌"}</span>
                        <Badge tone={isConn ? "success" : "info"}>{isConn ? "Conectado" : "Disponible"}</Badge>
                      </InlineStack>
                      <BlockStack gap="100">
                        <Text variant="bodyMd" fontWeight="semibold">{prov.name}</Text>
                        <Text variant="bodySm" tone="subdued">{prov.description}</Text>
                      </BlockStack>
                      {isConn
                        ? <Button size="slim" onClick={() => openPreview(connected.find(c => c.provider === prov.key))}>Ver Productos →</Button>
                        : <Button size="slim" onClick={() => openAdd(prov)}>Conectar</Button>
                      }
                    </BlockStack>
                  </div>
                );
              })}
            </InlineGrid>
          </Card>
        </Layout.Section>
      </Layout>

      {/* Connect Modal */}
      <Modal open={addModal} onClose={() => setAddModal(false)} title={`Conectar ${selProvider?.name || ""}`}
        primaryAction={{ content: testResult?.success ? "Guardar" : "Probar Conexión", onAction: testResult?.success ? saveConn : testConn, loading: testing || saving }}
        secondaryActions={[{ content: "Cancelar", onAction: () => setAddModal(false) }]}>
        <Modal.Section>
          {selProvider && (
            <BlockStack gap="400">
              <Banner tone="info">Credenciales encriptadas con AES-256-GCM. Nunca se comparten externamente.</Banner>
              {selProvider.fields?.map(f => (
                <TextField key={f.key} label={f.label} type={f.type === "textarea" ? "text" : f.type || "text"}
                  value={creds[f.key] || ""} onChange={v => setCreds(c => ({ ...c, [f.key]: v }))}
                  helpText={f.help} multiline={f.type === "textarea" ? 3 : undefined}
                  requiredIndicator={f.required} />
              ))}
              <Divider />
              <TextField label="Margen por defecto (%)" type="number" value={opts.defaultMargin}
                onChange={v => setOpts(o => ({ ...o, defaultMargin: v }))} min={5} max={99}
                helpText="Se aplica automáticamente al importar productos" />
              {testResult && (
                <Banner tone={testResult.success ? "success" : "critical"}>
                  {testResult.success ? `✅ ${testResult.message}` : `❌ ${testResult.error}`}
                </Banner>
              )}
            </BlockStack>
          )}
        </Modal.Section>
      </Modal>

      {/* Preview Modal */}
      <Modal open={prevModal} onClose={() => setPrevModal(false)} title={`Productos — ${activeConfig?.label}`} large
        primaryAction={{ content: `Importar ${importCount} productos a Shopify`, onAction: doImport, loading: importing }}
        secondaryActions={[{ content: "Cerrar", onAction: () => setPrevModal(false) }]}>
        <Modal.Section>
          <BlockStack gap="400">
            <InlineStack align="space-between" blockAlign="center">
              <TextField label="Cantidad" type="number" value={importCount} onChange={setImportCount} min={1} max={100} inline />
              <Badge tone="info">Margen: {activeConfig?.defaultMargin}%</Badge>
            </InlineStack>
            <Divider />
            {prevLoading
              ? <InlineStack align="center" gap="300"><Spinner /><Text>Cargando del proveedor...</Text></InlineStack>
              : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
                  {prevProducts.map((p, i) => {
                    const margin  = parseFloat(activeConfig?.defaultMargin || 75);
                    const selling = (p.cost / (1 - margin / 100)).toFixed(2);
                    return (
                      <div key={i} style={{ border: "1px solid #e1e3e5", borderRadius: 8, overflow: "hidden" }}>
                        <img src={p.images?.[0] || `https://picsum.photos/seed/${i * 7}/200/200`} alt={p.title}
                          style={{ width: "100%", height: 110, objectFit: "cover" }}
                          onError={e => { e.target.src = `https://picsum.photos/seed/${i}/200/200`; }} />
                        <div style={{ padding: "6px 8px" }}>
                          <Text variant="bodySm" fontWeight="semibold" truncate>{p.title}</Text>
                          <InlineStack align="space-between">
                            <Text variant="bodySm" tone="subdued">Costo: ${p.cost?.toFixed(2)}</Text>
                            <Text variant="bodySm" fontWeight="bold" tone="success">${selling}</Text>
                          </InlineStack>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            }
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
