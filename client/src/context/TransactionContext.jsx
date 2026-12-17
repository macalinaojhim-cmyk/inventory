import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { apiRequest } from "../services/api";
import { ProductContext } from "./ProductContext";

export const TransactionContext = createContext();

/** API values for POST /transactions. */
export const TRANSACTION_TYPES = {
  STOCK_IN: "STOCK_IN",
  STOCK_OUT: "STOCK_OUT",
};

/** Product IDs and quantities must be positive integers in this range. */
export const MAX_TRANSACTION_VALUE = 2147483647;

/**
 * GET /transactions (and GET /transactions/product/:id) return a bare array
 * ordered newest first. Wrapped shapes are accepted defensively, mirroring
 * ProductContext.toProductList.
 */
function toTransactionList(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.transactions)) {
    return data.transactions;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  return [];
}

function isPositiveInteger(value) {
  const number = Number(value);

  return Number.isInteger(number) && number >= 1 && number <= MAX_TRANSACTION_VALUE;
}

/**
 * A fetch() network failure (TypeError) is ambiguous: the POST may or may
 * not have reached the backend. Callers must never auto-retry in that case.
 * HTTP errors carry the backend's own `message` via apiRequest instead.
 */
function isAmbiguousNetworkError(error) {
  if (error instanceof TypeError) {
    return true;
  }

  return /failed to fetch|network|load failed|fetch/i.test(error?.message ?? "");
}

/**
 * TransactionProvider is nested INSIDE ProductProvider (see App.jsx) and
 * consumes ProductContext one-way to refresh product data after a
 * successful transaction. ProductContext never imports this module, so
 * there is no circular dependency.
 */
export function TransactionProvider({ children }) {
  const productContext = useContext(ProductContext);
  const refreshProducts = productContext?.refreshProducts ?? productContext?.getItems;
  const updateProductStock = productContext?.updateProductStock;

  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Ref guard against repeated submissions: state alone updates too late
  // to stop a fast double-click / double-submit.
  const submittingRef = useRef(false);

  const getTransactions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/transactions");
      const list = toTransactionList(data);

      setTransactions(list);

      return { success: true, data: list };
    } catch (err) {
      console.error("Error fetching transactions:", err);

      setError(err.message);

      return { success: false, message: err.message };
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getTransactions();
  }, [getTransactions]);

  /**
   * Transactions for a single product. Returns the list without replacing
   * the global history, so callers can show a per-product view.
   */
  const getProductTransactions = useCallback(async (productId) => {
    if (!isPositiveInteger(productId)) {
      return { success: false, message: "Invalid product id." };
    }

    try {
      const data = await apiRequest(`/transactions/product/${productId}`);
      const list = toTransactionList(data);

      return { success: true, data: list };
    } catch (err) {
      console.error("Error fetching product transactions:", err);

      return { success: false, message: err.message };
    }
  }, []);

  /** Refresh both transaction history and product data from the backend. */
  const refreshAll = useCallback(async () => {
    const [transactionsResult, productsResult] = await Promise.all([
      getTransactions(),
      typeof refreshProducts === "function"
        ? refreshProducts()
        : Promise.resolve({ success: true }),
    ]);

    return {
      success: Boolean(transactionsResult?.success && productsResult?.success),
      transactionsResult,
      productsResult,
    };
  }, [getTransactions, refreshProducts]);

  /**
   * Create a stock movement via POST /transactions.
   *
   * Accepts either addTransaction({ productId, type, quantity }) or
   * addTransaction(productId, type, quantity). `type` must be STOCK_IN or
   * STOCK_OUT; `productId` and `quantity` must be positive integers.
   *
   * On success the backend's updated `product.currentStock` is patched
   * into the product list, then both history and products are re-fetched
   * so the backend stays authoritative. On failure nothing is retried —
   * especially after an ambiguous network error, where a retry could
   * create a duplicate transaction. Callers should refresh (refreshAll)
   * before allowing another attempt.
   *
   * If the POST succeeds but the follow-up GETs fail, the result stays
   * `{ success: true }` with `refreshFailed: true` and a `warning` — a
   * successful transaction is never reported as failed because of a later
   * refresh error. Callers retry only the refresh, never the POST.
   */
  const addTransaction = useCallback(async (productIdOrPayload, typeArg, quantityArg) => {
    const payload =
      productIdOrPayload && typeof productIdOrPayload === "object"
        ? productIdOrPayload
        : { productId: productIdOrPayload, type: typeArg, quantity: quantityArg };

    const { productId, type, quantity } = payload;

    if (!isPositiveInteger(productId)) {
      return { success: false, message: "Invalid product id." };
    }

    if (type !== TRANSACTION_TYPES.STOCK_IN && type !== TRANSACTION_TYPES.STOCK_OUT) {
      return { success: false, message: "Invalid transaction type." };
    }

    if (!isPositiveInteger(quantity)) {
      return {
        success: false,
        message: `Quantity must be a positive whole number between 1 and ${MAX_TRANSACTION_VALUE}.`,
      };
    }

    if (submittingRef.current) {
      return { success: false, message: "A transaction is already in progress." };
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      const data = await apiRequest("/transactions", {
        method: "POST",
        body: JSON.stringify({
          productId: Number(productId),
          type,
          quantity: Number(quantity),
        }),
      });

      // Apply the backend's authoritative stock value immediately, then
      // re-fetch both lists to confirm server state.
      const updatedStock = data?.product?.currentStock;

      if (typeof updateProductStock === "function" && Number.isFinite(Number(updatedStock))) {
        updateProductStock(data?.productId ?? productId, Number(updatedStock));
      }

      const refreshResult = await refreshAll();

      if (!refreshResult?.success) {
        // The transaction WAS created — report it as such. The follow-up
        // GETs failed, so surface a warning and let the caller retry only
        // the refresh, never the POST.
        const failedParts = [
          refreshResult?.transactionsResult?.success === false ? "transaction history" : null,
          refreshResult?.productsResult?.success === false ? "product stock" : null,
        ].filter(Boolean);

        const warning =
          failedParts.length > 0
            ? ` The ${failedParts.join(" and ")} could not be refreshed. Retry the refresh to confirm the updated stock and history.`
            : " The stock and history could not be refreshed. Retry the refresh to confirm the updated stock and history.";

        return {
          success: true,
          data,
          refreshFailed: true,
          warning,
        };
      }

      return { success: true, data };
    } catch (err) {
      console.error("Error creating transaction:", err);

      setError(err.message);

      return {
        success: false,
        message: err.message,
        ambiguous: isAmbiguousNetworkError(err),
      };
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [refreshAll, updateProductStock]);

  return (
    <TransactionContext.Provider value={{
      transactions,
      loading,
      transactionsLoading: loading,
      error,
      transactionsError: error,
      submitting,
      getTransactions,
      refreshTransactions: getTransactions,
      getProductTransactions,
      addTransaction,
      refreshAll,
    }}>
      {children}
    </TransactionContext.Provider>
  );
}
