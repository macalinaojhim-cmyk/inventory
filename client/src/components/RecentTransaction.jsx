import { Clock, PackagePlus, PackageMinus } from "lucide-react"
import { useContext } from "react";
import { Link } from "react-router-dom";
import { Bouncy } from 'ldrs/react'
import 'ldrs/react/Bouncy.css'
import { TransactionContext, TRANSACTION_TYPES } from "../context/TransactionContext";


export default function RecentTransaction() {
    const { transactions, loading, error, getTransactions } = useContext(TransactionContext)

    const items = (Array.isArray(transactions) ? transactions : []).slice(0, 5);

    function formatDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return value;
        }

        return date.toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
    }

    return (
        <div className="transactions">
            <div className="transaction-header">
                <Clock size={30} />
                <h2>Recent Transactions</h2>
                <Link to="/transactions" className="view-all-prod-btn" style={{ marginLeft: "auto" }}>View All</Link>
            </div>
            <div className="recent-transact-content">
                {loading ? (
                    <div className="loading">
                        <Bouncy size="45" speed="1.75" color="black" />
                    </div>
                ) : error ? (
                    <div className="transaction-empty">
                        <p>{error}</p>
                        <button type="button" onClick={() => getTransactions()}>Retry</button>
                    </div>
                ) : items.length === 0 ? (
                    <p className="transaction-empty">No transactions recorded yet.</p>
                ) : (
                    items.map((transac) => {
                        const isStockIn = transac.type === TRANSACTION_TYPES.STOCK_IN;
                        const productName = transac.product?.productName ?? transac.productName ?? "Unknown product";

                        return (
                            <div className="transactions-item" key={transac.transactionId}>
                                <div className="transaction-left">
                                    <div className="transaction-logo">
                                        {isStockIn
                                            ? <PackagePlus size={20} color="#16a34a" />
                                            : <PackageMinus size={20} color="#dc2626" />}
                                    </div>
                                    <div className="type-item-name">
                                        <p className={isStockIn ? "stock-in" : "stock-out"}>
                                            {isStockIn ? "Stock In" : "Stock Out"}
                                        </p>
                                        <p className="transaction-product">{productName}</p>
                                        <p className="transaction-quantity">
                                            {isStockIn ? "+" : "-"} {transac.quantity} units
                                        </p>
                                    </div>
                                </div>
                                <div className="date">
                                    {formatDate(transac.createdAt)}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
