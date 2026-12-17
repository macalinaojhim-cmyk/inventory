import Sidebar from "./components/Sidebar"
import Dashboard from "./pages/Dashboard"
import Products from "./pages/Products"
import Transactions from "./pages/Transactions"
import { BrowserRouter, Routes, Route } from "react-router-dom"
import { ProductProvider } from "./context/ProductContext"
import { TransactionProvider } from "./context/TransactionContext"
import { UserContext } from "./context/UserContext"
import { useContext, useEffect, useState } from "react";
import Login from "./pages/Login"
import { Bouncy } from 'ldrs/react'
import { Menu, X } from "lucide-react"

function App() {

  const { isLoggedIn, loading } = useContext(UserContext);

  // Mobile navigation drawer state (only visible below the 768px breakpoint).
  const [navOpen, setNavOpen] = useState(false);

  // Close the mobile drawer when Escape is pressed.
  useEffect(() => {
    if (!navOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setNavOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navOpen]);

  // Prevent background scrolling while the mobile drawer is open.
  useEffect(() => {
    if (!navOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [navOpen]);

  if (loading) {
    return <div className="loading">
      <Bouncy
        size="45"
        speed="1.75"
        color="black"
      />
    </div>;
  }

  if (!isLoggedIn) {
    return <Login />;
  }

  return (
    <ProductProvider>
      {/* TransactionProvider consumes ProductContext (one-way), so it must
          be nested inside ProductProvider and never vice versa. */}
      <TransactionProvider>
      <BrowserRouter>
        <div className="content">
          <button
            type="button"
            className="nav-toggle"
            onClick={() => setNavOpen((open) => !open)}
            aria-label={navOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={navOpen}
            aria-controls="app-sidebar"
          >
            {navOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          {/* Backdrop overlay for the mobile navigation drawer. */}
          <div
            className={`nav-overlay${navOpen ? " is-open" : ""}`}
            onClick={() => setNavOpen(false)}
            aria-hidden="true"
          />

          <aside id="app-sidebar" className={navOpen ? "is-open" : ""}>
            <Sidebar onClose={() => setNavOpen(false)} />
          </aside>

          <main>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/products" element={<Products />} />
              <Route path="/transactions" element={<Transactions />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
      </TransactionProvider>
    </ProductProvider>
  );
}

export default App