import { createContext, useCallback, useEffect, useState } from "react";
import { apiRequest } from "../services/api";
import { getProductMetrics, calculateROP } from "../utils/productMetrics";

export const ProductContext = createContext();

/**
 * GET /products is expected to return the product list. Depending on the
 * Express handler it may come back as a bare array or wrapped in an object,
 * so both shapes are accepted here instead of assuming one.
 */
function toProductList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.products)) {
    return data.products;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  return [];
}

/**
 * Only the fields that exist on the Prisma Product model are sent to the API.
 * Nothing else (no id, no derived values, no legacy PHP field names).
 *
 * PUT is treated as a full replace, so callers must pass the complete product.
 *
 * `currentStock` is deliberately NOT sent: new products always start with
 * zero stock, the backend ignores `currentStock` in PUT /products/:id, and
 * stock may only change through POST /transactions (see TransactionContext).
 * Product CRUD must never overwrite stock.
 */
function toProductPayload(product) {
  return {
    productName: product.productName,
    category: product.category,
    annualDemand: Number(product.annualDemand) || 0,
    costPerOrder: Number(product.costPerOrder) || 0,
    holdingCost: Number(product.holdingCost) || 0,
    leadTime: Number(product.leadTime) || 0,
  };
}

function sameId(a, b) {
  return String(a) === String(b);
}

export function ProductProvider({ children }) {
  const [productList, setProductList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Opening or closing the confirmation modal clears any previous error so
  // a message from one product is never shown for another product.
  const openDeleteModal = useCallback(() => {
    setDeleteError("");
    setDeleteModal(true);
  }, []);

  const closeDeleteModal = useCallback(() => {
    setDeleteModal(false);
    setDeleteError("");
  }, []);

  const [categories, setCategories] = useState([]);

  const getItems = useCallback(async () => {
    try {
      const data = await apiRequest("/products");

      setProductList(toProductList(data));

      return { success: true };
    } catch (error) {
      console.error("Error fetching products:", error);

      return { success: false, message: error.message };
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getItems();
  }, [getItems]);

  useEffect(() => {
    const uniqueCategories = [
      ...new Set(
        productList
          .map((product) => product.category)
          .filter((category) => Boolean(category))
      )
    ];

    setCategories(uniqueCategories);
  }, [productList]);

  async function addProduct(product) {
    try {
      const data = await apiRequest("/products", {
        method: "POST",
        body: JSON.stringify(toProductPayload(product)),
      });

      await getItems();

      return { success: true, data };
    } catch (error) {
      console.error("Error adding product:", error);

      return {
        success: false,
        message: error.message
      };
    }
  }

  async function editProduct(id, updatedProduct) {
    try {
      const data = await apiRequest(`/products/${id}`, {
        method: "PUT",
        body: JSON.stringify(toProductPayload(updatedProduct)),
      });

      await getItems();

      return { success: true, data };
    } catch (error) {
      console.error("Error editing product:", error);

      return {
        success: false,
        message: error.message
      };
    }
  }

  /**
   * Patch a single product's stock from an authoritative backend value
   * (e.g. `product.currentStock` in the POST /transactions response).
   * Used by TransactionContext after a successful movement; the product
   * list is then re-fetched from the server, which remains the source
   * of truth. This never writes stock through the product endpoints.
   */
  const updateProductStock = useCallback((productId, currentStock) => {
    const stock = Number(currentStock);

    if (!Number.isFinite(stock)) {
      return;
    }

    setProductList((currentProducts) =>
      currentProducts.map((product) =>
        sameId(product.productId, productId)
          ? { ...product, currentStock: stock }
          : product
      )
    );
  }, []);

  async function deleteProduct(id) {
    if (id === undefined || id === null || id === "") {
      console.error("deleteProduct called without a productId");

      return { success: false, message: "Missing product id." };
    }

    setDeleteError("");

    try {
      await apiRequest(`/products/${id}`, {
        method: "DELETE"
      });

      setProductList((currentProducts) =>
        currentProducts.filter((product) => !sameId(product.productId, id))
      );

      setDeleteModal(false);
      setDeleteError("");

      return { success: true };
    } catch (error) {
      // e.g. HTTP 409 "Cannot delete a product with existing transactions".
      // The product stays in the list and the delete modal stays open so
      // the caller (Delete component) can display the backend message.
      console.error("Error deleting product:", error);

      setDeleteError(error.message);

      return { success: false, message: error.message };
    }
  }

  function getTotalStocks(products) {
    return products.reduce((total, product) => {
      return total + (Number(product.currentStock) || 0);
    }, 0);
  }

  /** Products at or below their reorder point (ROP is derived, not stored). */
  function getLowStock(products = productList) {
    return products.filter((product) => {
      const stock = Number(product.currentStock) || 0;

      return stock <= calculateROP(product);
    });
  }

  function getStatus(product) {
    const stock = Number(product.currentStock) || 0;
    const reorderPoint = calculateROP(product);

    if (stock <= 0) {
      return (
        <span style={{
          backgroundColor: '#fee2e2',
          color: '#dc2626',
          padding: '5px 10px',
          borderRadius: '10px',
          fontSize: '12px',
          fontWeight: '500'
        }}>
          Out of Stock
        </span>
      );
    } else if (stock <= reorderPoint) {
      return (
        <span style={{
          backgroundColor: '#fef3c7',
          color: '#d97706',
          padding: '5px 10px',
          borderRadius: '10px',
          fontSize: '12px',
          fontWeight: '500'
        }}>
          Low Stock
        </span>
      );
    } else {
      return (
        <span style={{
          backgroundColor: '#dcfce7',
          color: '#16a34a',
          padding: '5px 10px',
          borderRadius: '10px',
          fontSize: '12px',
          fontWeight: '500'
        }}>
          In Stock
        </span>
      );
    }
  }

  function getStatusValue(product) {
    const stock = Number(product.currentStock) || 0;
    const reorderPoint = calculateROP(product);

    if (stock <= 0) {
      return "outOfStock";
    } else if (stock <= reorderPoint) {
      return "lowStock";
    } else {
      return "inStock";
    }
  }

  return (
    <ProductContext.Provider value={{
      addProduct, editProduct, productList,
      deleteProduct,
      categories,

      // Re-fetch products from the backend. TransactionContext uses this
      // (as `refreshProducts`) after a successful transaction so dashboard
      // totals and stock levels always reflect the server.
      getItems,
      refreshProducts: getItems,
      updateProductStock,

      getLowStock, getStatus, getStatusValue,
      getProductMetrics,

      deleteModal, setDeleteModal, openDeleteModal, closeDeleteModal, deleteError,
      getTotalStocks,
      loading
    }}>
      {children}
    </ProductContext.Provider>
  );
}
