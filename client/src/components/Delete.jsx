import { useContext, useState } from "react"
import { ProductContext } from "../context/ProductContext"


export default function Delete({id}){
    const {setDeleteModal, deleteProduct, deleteError } = useContext(ProductContext);
    const [error, setError] = useState("");
    const [deleting, setDeleting] = useState(false);

    async function handleDelete() {
        if (deleting) {
            return;
        }

        setDeleting(true);
        setError("");

        try {
            const result = await deleteProduct(id);

            if (!result?.success) {
                // e.g. HTTP 409 "Cannot delete a product with existing
                // transactions". Keep the modal open and keep the product
                // in the list — only show the backend message.
                setError(result?.message ?? deleteError ?? "Failed to delete product");
            }
        } finally {
            setDeleting(false);
        }
    }

    const displayedError = error || deleteError;

    return(
        <div>
            <div className="delete-modal">
                <div className="delete-modal-content">
                    <h3>Delete?</h3>
                    {displayedError && <p className="movement-error" role="alert">{displayedError}</p>}
                    <div>
                        <button onClick={handleDelete} disabled={deleting}>{deleting ? "Deleting..." : "Yes"}</button>
                        <button onClick={() => setDeleteModal(false)} disabled={deleting}>No</button>
                    </div>
                </div>
            </div>
        </div>
    )
}
