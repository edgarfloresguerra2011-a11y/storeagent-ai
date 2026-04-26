import { BrowserRouter, Routes, Route } from "react-router-dom";
import { NavMenu } from "@shopify/app-bridge-react";
import Dashboard from "./pages/Dashboard.jsx";
import ProvidersPage from "./pages/ProvidersPage.jsx";
import ProductsPage from "./pages/ProductsPage.jsx";
import SeoPage from "./pages/SeoPage.jsx";
import UpsellPage from "./pages/UpsellPage.jsx";
import PricingPage from "./pages/PricingPage.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <NavMenu>
        <a href="/" rel="home">Dashboard</a>
        <a href="/providers">Proveedores</a>
        <a href="/products">Productos</a>
        <a href="/pricing">Precios</a>
        <a href="/seo">SEO</a>
        <a href="/upsell">Upsell</a>
      </NavMenu>

      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/providers" element={<ProvidersPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/seo" element={<SeoPage />} />
        <Route path="/upsell" element={<UpsellPage />} />
        <Route path="/pricing" element={<PricingPage />} />
      </Routes>
    </BrowserRouter>
  );
}

function Placeholder({ title }) {
  return (
    <div style={{ padding: "40px", textAlign: "center" }}>
      <h1>{title}</h1>
      <p>Próximamente...</p>
    </div>
  );
}
