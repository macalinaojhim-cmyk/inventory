import { useContext, useState } from "react";
import { ProductContext } from "../context/ProductContext";

export default function EditProductModal({ product, onClose }) {
    const { categories, editProduct } = useContext(ProductContext);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const categoryOptions = [
        ...new Set(["Others", ...categories, product?.category].filter(Boolean))
    ];

    async function handleSubmit(e) {
        e.preventDefault();

        const formData = new FormData(e.target);

        // Stock is never edited here: the backend ignores currentStock in
        // PUT /products/:id and stock only changes via POST /transactions.
        const updatedProduct = {
            productName: formData.get("productName"),
            category: formData.get("category"),
            annualDemand: Number(formData.get("annualDemand")),
            leadTime: Number(formData.get("leadTime")),
            costPerOrder: Number(formData.get("costPerOrder")),
            holdingCost: Number(formData.get("holdingCost"))
        };

        setSaving(true);
        setError("");

        try {
            const result = await editProduct(product.productId, updatedProduct);

            if (result?.success) {
                onClose();
            } else {
                setError(result?.message ?? "Failed to update product");
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="edit-modal-overlay">
            <div className="edit-modal">
                <div className="no-edit">
                    <h2>Edit Product</h2>
                    <h3>{product.productName}</h3>
                </div>
                <div className="modal-content">
                    <div className="edit-product-form">
                        <form onSubmit={handleSubmit}>
                            <div className="edit-fields-grid">
                                <div className="edit-field">
                                    <label htmlFor="edit-productName">Name</label>
                                    <input id="edit-productName" type="text" name="productName" defaultValue={product.productName} required disabled={saving} />
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="edit-category">Category</label>
                                    <select id="edit-category" className="edit-select" name="category" defaultValue={product.category} required disabled={saving}>
                                        {categoryOptions.map((categ) => (
                                            <option key={categ} value={categ}>
                                                {categ}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="edit-currentStock">Current Stock (read-only)</label>
                                    <input id="edit-currentStock" type="number" value={product.currentStock ?? 0} disabled readOnly />
                                    <p className="movement-current-stock">Stock is managed through stock movements and cannot be edited here.</p>
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="edit-annualDemand">Annual Demand</label>
                                    <input id="edit-annualDemand" type="number" name="annualDemand" defaultValue={product.annualDemand} min="0" required disabled={saving} />
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="edit-leadTime">Lead Time (days)</label>
                                    <input id="edit-leadTime" type="number" name="leadTime" defaultValue={product.leadTime} min="0" required disabled={saving} />
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="edit-costPerOrder">Cost per Order</label>
                                    <input id="edit-costPerOrder" type="number" name="costPerOrder" defaultValue={product.costPerOrder} min="0" required disabled={saving} />
                                </div>

                                <div className="edit-field">
                                    <label htmlFor="edit-holdingCost">Holding Cost</label>
                                    <input id="edit-holdingCost" type="number" name="holdingCost" defaultValue={product.holdingCost} min="0" required disabled={saving} />
                                </div>
                            </div>

                            {error && <p className="movement-error">{error}</p>}

                            <div className="btn-container">
                                <button type="submit" className="add-btn" disabled={saving}>
                                    {saving ? "Saving..." : "Save Changes"}
                                </button>
                                <button type="button" className="cancel-btn" onClick={onClose} disabled={saving}>Cancel</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
