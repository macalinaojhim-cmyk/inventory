import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bouncy } from 'ldrs/react'
import 'ldrs/react/Bouncy.css'
import { TransactionContext, TRANSACTION_TYPES } from "../context/TransactionContext";
import { ProductContext } from "../context/ProductContext";
import "../style/transactions.css";

const TRANSACTIONS_PER_PAGE = 10;

function getPageNumbers(current, total, span = 1) {
  const pages = [];
  const start = Math.max(1, current - span);
  const end = Math.min(total, current + span);

  if (start > 1) pages.push(1);
  if (start > 2) pages.push("...");

  for (let page = start; page <= end; page++) {
    pages.push(page);
  }

  if (end < total - 1) pages.push("...");
  if (end < total) pages.push(total);

  return pages;
}

function formatDateTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Transactions() {
  const { transactions, loading, error, getTransactions, getProductTransactions } = useContext(TransactionContext);
  const { productList } = useContext(ProductContext);
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Per-product history: /transactions?productId=1 (linked from Products).
  const productIdParam = searchParams.get("productId");
  const productNameParam = searchParams.get("productName") ?? "";

  // Separate loading/error state for the product-specific history so it is
  // never conflated with the global transaction loading/error.
  const [productTransactions, setProductTransactions] = useState(null);
  const [productTransactionsLoading, setProductTransactionsLoading] = useState(false);
  const [productTransactionsError, setProductTransactionsError] = useState("");

  // Request-ID guard: only the latest per-product fetch may update state, so
  // a slow response for a previously selected product can never overwrite
  // the history of the newly selected one.
  const productRequestRef = useRef(0);

  const loadProductTransactions = useCallback(async (productId) => {
    const requestId = ++productRequestRef.current;
    const isLatest = () => productRequestRef.current === requestId;

    // Clear stale results/errors from the previously selected product
    // before fetching the new one.
    setProductTransactions(null);
    setProductTransactionsError("");
    setProductTransactionsLoading(true);

    let result;

    try {
      result = await getProductTransactions(productId);
    } finally {
      // If a newer request has started, leave its loading state alone.
      if (isLatest()) {
        setProductTransactionsLoading(false);
      }
    }

    if (!isLatest()) {
      return;
    }

    if (result?.success) {
      setProductTransactions(result.data);
      setProductTransactionsError("");
    } else {
      setProductTransactions(null);
      setProductTransactionsError(result?.message ?? "Failed to load product transactions.");
    }
  }, [getProductTransactions]);

  useEffect(() => {
    if (!productIdParam) {
      // Leaving the product filter invalidates any in-flight request and
      // drops all per-product results/state.
      productRequestRef.current += 1;
      setProductTransactions(null);
      setProductTransactionsError("");
      setProductTransactionsLoading(false);
      return;
    }

    loadProductTransactions(productIdParam);
  }, [productIdParam, loadProductTransactions]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, typeFilter, productIdParam]);

  const productNameForFilter = useMemo(() => {
    if (!productIdParam) {
      return "";
    }

    if (productNameParam) {
      return productNameParam;
    }

    const product = (productList ?? []).find(
      (item) => String(item.productId) === String(productIdParam)
    );

    return product?.productName ?? "";
  }, [productIdParam, productNameParam, productList]);

  // When a productId is requested, use the dedicated per-product fetch;
  // otherwise use the full history from context. Filtering and pagination
  // are client-side because the backend returns the complete list.
  const sourceTransactions = productIdParam
    ? (productTransactions ?? [])
    : (Array.isArray(transactions) ? transactions : []);

  const query = search.trim().toLowerCase();

  const filteredTransactions = sourceTransactions.filter((transaction) => {
    const productName = transaction.product?.productName ?? transaction.productName ?? "";

    const matchesSearch =
      query === "" || productName.toLowerCase().includes(query);

    const matchesType =
      typeFilter === "" || transaction.type === typeFilter;

    return matchesSearch && matchesType;
  });

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / TRANSACTIONS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  const pageStart = (page - 1) * TRANSACTIONS_PER_PAGE;
  const pageEnd = Math.min(pageStart + TRANSACTIONS_PER_PAGE, filteredTransactions.length);
  const paginatedTransactions = filteredTransactions.slice(pageStart, pageEnd);

  const isProductFilterActive = Boolean(productIdParam);

  // Loading/error for the view actually being shown.
  const displayLoading = isProductFilterActive
    ? productTransactionsLoading
    : loading;

  const displayError = isProductFilterActive
    ? productTransactionsError
    : error;

  function clearProductFilter() {
    setSearchParams({});
  }

  /**
   * Retry must target the selected product's history when a product filter
   * is active; otherwise it re-fetches the global history.
   */
  function handleRetry() {
    if (isProductFilterActive) {
      loadProductTransactions(productIdParam);
    } else {
      getTransactions();
    }
  }

  return (
    <div>
      <div className="heading">
        <h1>Transactions</h1>
      </div>

      <div className="products-table">
        <div className="table-nav">
          <input
            type="text"
            placeholder="Search Product"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="table-filter">
            <select
              name="type-filter"
              id="type-filter"
              aria-label="Filter by transaction type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Types</option>
              <option value={TRANSACTION_TYPES.STOCK_IN}>Stock In</option>
              <option value={TRANSACTION_TYPES.STOCK_OUT}>Stock Out</option>
            </select>
          </div>
        </div>

        {isProductFilterActive && (
          <div className="transactions-product-filter">
            <p>
              Showing transactions for{" "}
              <strong>{productNameForFilter || `product #${productIdParam}`}</strong>
            </p>
            <button type="button" className="cancel-btn" onClick={clearProductFilter}>
              Show all transactions
            </button>
          </div>
        )}

        <div className="products-table-table">
          {displayLoading ? (
            <div className="loading">
              <Bouncy
                size="45"
                speed="1.75"
                color="black"
              />
            </div>
          ) : displayError ? (
            <div className="transactions-state">
              <p className="movement-error">{displayError}</p>
              <button type="button" onClick={handleRetry}>
                Retry
              </button>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>

              <tbody>
                {paginatedTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="4">
                      {sourceTransactions.length === 0
                        ? "No transactions recorded yet."
                        : "No transactions match your filters."}
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((transaction) => {
                    const isStockIn = transaction.type === TRANSACTION_TYPES.STOCK_IN;
                    const productName = transaction.product?.productName ?? transaction.productName ?? "Unknown product";

                    return (
                      <tr key={transaction.transactionId}>
                        <td className="product-name">{productName}</td>
                        <td>
                          <span className={`transaction-type-badge ${isStockIn ? "stock-in" : "stock-out"}`}>
                            {isStockIn ? "Stock In" : "Stock Out"}
                          </span>
                        </td>
                        <td className={isStockIn ? "transaction-quantity-positive" : "transaction-quantity-negative"}>
                          {isStockIn ? `+${transaction.quantity}` : `-${transaction.quantity}`}
                        </td>
                        <td>{formatDateTime(transaction.createdAt)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {filteredTransactions.length > 0 && (
          <div className="table-pagination">
            <p className="pagination-info">
              Showing {pageStart + 1}-{pageEnd} of {filteredTransactions.length} transactions
            </p>

            <div className="pagination-controls">
              <button
                type="button"
                onClick={() => setCurrentPage(page - 1)}
                disabled={page === 1}
              >
                Prev
              </button>

              {getPageNumbers(page, totalPages).map((pageNumber, index) =>
                pageNumber === "..." ? (
                  <span key={`gap-${index}`} className="ellipsis">...</span>
                ) : (
                  <button
                    key={pageNumber}
                    type="button"
                    className={pageNumber === page ? "active" : ""}
                    onClick={() => setCurrentPage(pageNumber)}
                  >
                    {pageNumber}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setCurrentPage(page + 1)}
                disabled={page === totalPages}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <p style={{ marginTop: "16px" }}>
        <Link to="/products">Back to Products</Link>
      </p>
    </div>
  );
}

export default Transactions;
