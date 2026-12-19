import { AnimatePresence } from "framer-motion";
import { lazy, Suspense } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Skeleton } from "./components/ui";
import Login from "./pages/Login";
import Products from "./pages/Products";
import NewProduct from "./pages/NewProduct";
import ProductPage from "./pages/ProductPage";
import Settings from "./pages/Settings";

// The public sample page is the only page creators see; keep it in its own chunk.
const PublicSample = lazy(() => import("./pages/PublicSample"));
const PublicCharter = lazy(() => import("./pages/PublicCharter"));
const PublicInterview = lazy(() => import("./pages/PublicInterview"));

function TopBar() {
  const { me } = useAuth();
  return (
    <header className="topbar">
      <div className="wrap topbar-in">
        <NavLink to="/" className="brand" aria-label="Forge Products home">
          <span className="brand-mark">F</span>
          <span className="hide-sm">Forge Products</span>
        </NavLink>
        <nav className="nav">
          <NavLink to="/" end>Products</NavLink>
          {me?.admin && <NavLink to="/all">All products</NavLink>}
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </div>
    </header>
  );
}

function Loading() {
  return (
    <div className="wrap page stack">
      <Skeleton h={36} w="40%" />
      <Skeleton h={90} />
      <Skeleton h={90} />
    </div>
  );
}

export default function App() {
  const { me, loading } = useAuth();
  const loc = useLocation();

  if (/^\/(s|c|i)\//.test(loc.pathname)) {
    return (
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/s/:token" element={<PublicSample />} />
          <Route path="/c/:token" element={<PublicCharter />} />
          <Route path="/i/:token" element={<PublicInterview />} />
        </Routes>
      </Suspense>
    );
  }

  if (loading) return <div className="shell"><Loading /></div>;
  if (!me) return <Login />;

  return (
    <div className="shell">
      <TopBar />
      <AnimatePresence mode="wait">
        <Routes location={loc} key={loc.pathname}>
          <Route path="/" element={<Products scope="mine" />} />
          <Route path="/all" element={me.admin ? <Products scope="all" /> : <Navigate to="/" replace />} />
          <Route path="/new" element={<NewProduct />} />
          <Route path="/p/:id" element={<ProductPage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </div>
  );
}
