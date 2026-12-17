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
    const [warning, setWarning] = useState("");
    // Two distinct blocked states:
    // - `confirmedSubmitted`: the POST is confirmed successful, so this exact
    //   movement must never be submitted again (permanent guard, even if the
    //   follow-up refresh fails). Only a Done/success view is offered.
    // - `awaitingVerification`: the POST outcome is ambiguous (network). The
    //   user may refresh and then record a NEW movement.
    const [confirmedSubmitted, setConfirmedSubmitted] = useState(false);
    const [awaitingVerification, setAwaitingVerification] = useState(false);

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
        } else if (isStockIn && currentStock + amount > MAX_TRANSACTION_VALUE) {
            // Backend rejects overflow (HTTP 409) when the projected stock
            // would exceed the maximum allowed integer.
            validationError = `Stock-in would exceed the maximum stock of ${MAX_TRANSACTION_VALUE}. Current stock is ${currentStock}.`;
        }
    }

    const busy = saving || refreshing;
    const movementLocked = confirmedSubmitted || awaitingVerification;
    const canSubmit = !busy && !movementLocked && hasPositiveIntegerQuantity && !validationError;

    async function handleSubmit(e) {
        e.preventDefault();

        if (submittingRef.current || busy || movementLocked) {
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

        if (isStockIn && currentStock + amount > MAX_TRANSACTION_VALUE) {
            setError(`Stock-in would exceed the maximum stock of ${MAX_TRANSACTION_VALUE}. Current stock is ${currentStock}.`);
            return;
        }

        submittingRef.current = true;
        setSaving(true);
        setError("");
        setWarning("");

        try {
            const result = await addTransaction({
                productId: product.productId,
                type: transactionType,
                quantity: amount,
            });

            if (result?.success) {
                // The transaction is CONFIRMED created. Lock this movement
                // permanently — it must never be resubmitted.
                setConfirmedSubmitted(true);

                if (result?.refreshFailed) {
                    // Transaction succeeded but stock/history could not be
                    // re-fetched. Keep the modal open; the user can retry the
                    // refresh, then Done. Do not re-enable submission.
                    setWarning(result?.warning ?? "The transaction was recorded, but stock and history could not be refreshed.");
                    return;
                }

                // Transaction succeeded and stock/history refreshed: close.
                onClose();
                return;
            }

            // Failure (validation, insufficient stock, overflow, network):
            // show the backend message and refresh stock + history before
            // allowing another attempt. Never auto-retry the POST — after
            // an ambiguous network failure a retry could duplicate it.
            const backendMessage = result?.message ?? "Failed to record stock movement.";

            setRefreshing(true);

            let refreshResult;

            try {
                refreshResult = await refreshAll();
            } catch (refreshError) {
                console.error("Error refreshing stock and history:", refreshError);
            } finally {
                setRefreshing(false);
            }

            if (!refreshResult?.success) {
                // Do NOT claim stock and history were refreshed when the
                // refresh itself failed.
                setError(
                    `${backendMessage} Stock and transaction history could not be refreshed, so the displayed values may be outdated. Check the product stock and transaction history, then retry the refresh.`
                );
                setAwaitingVerification(true);

                return;
            }

            if (result?.ambiguous) {
                // POST outcome unknown — block another submission until the
                // user has refreshed and can verify the result.
                setError(
                    `${backendMessage} The request outcome is unknown. Stock and history were refreshed; verify them before recording another movement.`
                );
                setAwaitingVerification(true);

                return;
            }

            // Confirmed failure (e.g. insufficient stock): the movement was
            // NOT created, so the user may correct and resubmit.
            setError(`${backendMessage} Stock and history have been refreshed.`);
        } finally {
            submittingRef.current = false;
            setSaving(false);
        }
    }

    /**
     * Dedicated refresh: re-fetches only stock + history (never the POST).
     * When the transaction was already confirmed, a successful refresh shows
     * the success confirmation (Done). Otherwise it clears the verification
     * gate so the user can record a new movement.
     */
    async function handleRefresh() {
        if (busy) {
            return;
        }

        setRefreshing(true);
        setError("");

        try {
            const refreshResult = await refreshAll();

            if (refreshResult?.success) {
                setAwaitingVerification(false);
                setError("");
                setWarning("");
            } else {
                setError("Stock and history could not be refreshed. Please try again before recording another movement.");
            }
        } catch (refreshError) {
            console.error("Error refreshing stock and history:", refreshError);

            setError("Stock and history could not be refreshed. Please try again before recording another movement.");
        } finally {
            setRefreshing(false);
        }
    }

    const showSuccessConfirmation = confirmedSubmitted && !refreshing && !warning;

    return (
        <div className="edit-modal-overlay">
            <div className="edit-modal">
                <div className="no-edit">
                    <h2>Stock Movement</h2>
                    <h3>{product.productName}</h3>
                </div>
                <div className="modal-content">
                    <div className="edit-product-form">
                        {showSuccessConfirmation ? (
                            <div className="movement-success" role="status">
                                <p className="movement-success-title">Movement recorded successfully.</p>
                                <p className="movement-current-stock">
                                    Stock and transaction history have been refreshed.
                                </p>
                                <div className="btn-container">
                                    <button type="button" className="add-btn" onClick={onClose}>Done</button>
                                </div>
                            </div>
                        ) : (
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
                                                setWarning("");
                                            }}
                                            disabled={busy || movementLocked}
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
                                                setWarning("");
                                            }}
                                            placeholder="0"
                                            disabled={busy || movementLocked}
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

                                {confirmedSubmitted && (
                                    <p className="movement-success-title" role="status">
                                        Movement recorded successfully. This movement will not be submitted again.
                                    </p>
                                )}

                                {awaitingVerification && (
                                    <p className="movement-warning" role="status">
                                        Verify the refreshed stock and transaction history before recording another movement.
                                    </p>
                                )}

                                {validationError && !error && !warning && <p className="movement-error">{validationError}</p>}
                                {warning && <p className="movement-warning">{warning}</p>}
                                {error && <p className="movement-error">{error}</p>}
                                {refreshing && <p className="movement-current-stock">Refreshing stock and history&hellip;</p>}

                                <div className="btn-container">
                                    <button type="submit" className="add-btn" disabled={!canSubmit}>
                                        {saving ? "Saving..." : refreshing ? "Refreshing..." : "Record Movement"}
                                    </button>
                                    <button
                                        type="button"
                                        className="cancel-btn"
                                        onClick={handleRefresh}
                                        disabled={busy}
                                    >
                                        {refreshing ? "Refreshing..." : "Refresh Stock & History"}
                                    </button>
                                    <button type="button" className="cancel-btn" onClick={onClose} disabled={busy}>Cancel</button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
