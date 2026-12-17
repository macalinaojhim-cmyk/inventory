import { useContext, useRef, useState } from "react";
import { ProductContext } from "../context/ProductContext";
import { TransactionContext, TRANSACTION_TYPES, MAX_TRANSACTION_VALUE } from "../context/TransactionContext";

/** Accept legacy "STOCK IN" / "STOCK OUT" labels as well as API values. */
function normalizeType(value) {
  if (value === "STOCK OUT" || value === TRANSACTION_TYPES.STOCK_OUT) {
    return TRANSACTION_TYPES.STOCK_OUT;
  }

  return TRANSACTION_TYPES.STOCK_IN;
}

function isPositiveInteger(value) {
  const number = Number(value);

  return Number.isInteger(number) && number >= 1 && number <= MAX_TRANSACTION_VALUE;
}

export default function StockMovementModal({ product, defaultType = TRANSACTION_TYPES.STOCK_IN, suggestedQuantity, onClose }) {
    const { productList } = useContext(ProductContext);
    const { addTransaction, refreshAll } = useContext(TransactionContext);

    const [transactionType, setTransactionType] = useState(() => normalizeType(defaultType));
    const [quantity, setQuantity] = useState(() =>
        isPositiveInteger(suggestedQuantity) ? String(suggestedQuantity) : ""
    );
    const [saving, setSaving] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    // Ref guard so a fast double-submit cannot fire two POSTs before
    // the `saving` state has re-rendered.
    const submittingRef = useRef(false);

    const isStockIn = transactionType === TRANSACTION_TYPES.STOCK_IN;

    // Prefer the live product from ProductContext so the displayed stock
    // updates after a refresh; fall back to the snapshot passed in.
    const liveProduct = (productList ?? []).find(
        (item) => String(item.productId) === String(product?.productId)
    );
    const currentStock = Number((liveProduct ?? product)?.currentStock) || 0;

    const amount = Number(quantity);
    const hasPositiveIntegerQuantity = isPositiveInteger(quantity);
    const projectedStock = hasPositiveIntegerQuantity
        ? (isStockIn ? currentStock + amount : currentStock - amount)
        : null;

    let validationError = "";

    if (quantity !== "" && quantity !== null && quantity !== undefined) {
        if (!hasPositiveIntegerQuantity) {
            validationError = `Enter a positive whole number between 1 and ${MAX_TRANSACTION_VALUE}.`;
        } else if (!isStockIn && amount > currentStock) {
            validationError = `Stock-out quantity cannot exceed current stock (${currentStock}).`;
        }
    }

    const busy = saving || refreshing;
    const canSubmit = !busy && hasPositiveIntegerQuantity && !validationError;

    async function handleSubmit(e) {
        e.preventDefault();

        if (submittingRef.current || busy) {
            return;
        }

        if (!hasPositiveIntegerQuantity) {
            setError(`Enter a positive whole number between 1 and ${MAX_TRANSACTION_VALUE}.`);
            return;
        }

        if (!isStockIn && amount > currentStock) {
            setError(`Stock-out quantity cannot exceed current stock (${currentStock}).`);
            return;
        }

        submittingRef.current = true;
        setSaving(true);
        setError("");

        try {
            const result = await addTransaction({
                productId: product.productId,
                type: transactionType,
                quantity: amount,
            });

            if (result?.success) {
                // Close only after successful transaction creation.
                onClose();
                return;
            }

            // Failure (validation, insufficient stock, overflow, network):
            // show the backend message and refresh stock + history before
            // allowing another attempt. Never auto-retry the POST — after
            // an ambiguous network failure a retry could duplicate it.
            const backendMessage = result?.message ?? "Failed to record stock movement.";
            const refreshNotice = result?.ambiguous
                ? " The request outcome is unknown, so stock and history have been refreshed. Please check them before trying again."
                : " Stock and history have been refreshed.";

            setError(`${backendMessage}${refreshNotice}`);

            setRefreshing(true);

            try {
                await refreshAll();
            } catch (refreshError) {
                console.error("Error refreshing stock and history:", refreshError);
            } finally {
                setRefreshing(false);
            }
        } finally {
            submittingRef.current = false;
            setSaving(false);
        }
    }

    return (
        <div className="edit-modal-overlay">
            <div className="edit-modal">
                <div className="no-edit">
                    <h2>Stock Movement</h2>
                    <h3>{product.productName}</h3>
                </div>
                <div className="modal-content">
                    <div className="edit-product-form">
                        <form onSubmit={handleSubmit} noValidate>
                            <div className="edit-fields-grid">
                                <div className="edit-field">
                                    <label htmlFor="movement-type">Type</label>
                                    <select
                                        id="movement-type"
                                        value={transactionType}
                                        onChange={(e) => {
                                            setTransactionType(e.target.value);
                                            setError("");
                                        }}
                                        disabled={busy}
                                    >
                                        <option value={TRANSACTION_TYPES.STOCK_IN}>Stock In</option>
                                        <option value={TRANSACTION_TYPES.STOCK_OUT}>Stock Out</option>
                                    </select>
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="movement-quantity">Quantity</label>
                                    <input
                                        id="movement-quantity"
                                        type="number"
                                        min="1"
                                        max={MAX_TRANSACTION_VALUE}
                                        step="1"
                                        inputMode="numeric"
                                        value={quantity}
                                        onChange={(e) => {
                                            setQuantity(e.target.value);
                                            setError("");
                                        }}
                                        placeholder="0"
                                        disabled={busy}
                                        required
                                    />
                                </div>
                            </div>

                            <p className="movement-current-stock">
                                Current stock: <strong>{currentStock}</strong> units
                                {projectedStock !== null && (
                                    <> &rarr; Projected stock: <strong>{projectedStock}</strong> units</>
                                )}
                            </p>

                            {validationError && !error && <p className="movement-error">{validationError}</p>}
                            {error && <p className="movement-error">{error}</p>}
                            {refreshing && <p className="movement-current-stock">Refreshing stock and history&hellip;</p>}

                            <div className="btn-container">
                                <button type="submit" className="add-btn" disabled={!canSubmit}>
                                    {saving ? "Saving..." : refreshing ? "Refreshing..." : "Record Movement"}
                                </button>
                                <button type="button" className="cancel-btn" onClick={onClose} disabled={busy}>Cancel</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
