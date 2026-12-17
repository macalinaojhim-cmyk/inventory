import Sidebar from "./components/Sidebar"
import Dashboard from "./pages/Dashboard"
import Products from "./pages/Products"
import Transactions from "./pages/Transactions"
import { BrowserRouter, Routes, Route } from "react-router-dom"
import { ProductProvider } from "./context/ProductContext"
import { TransactionProvider } from "./context/TransactionContext"
import { UserContext } from "./context/UserContext"
import { useContext } from "react";
import Login from "./pages/Login"
import { Bouncy } from 'ldrs/react'

function App() {

  const { isLoggedIn, loading } = useContext(UserContext);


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
          <aside>
            <Sidebar />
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