import { useContext } from "react"
import { ProductContext } from "../context/ProductContext"


export default function Delete({id}){
    const {setDeleteModal, deleteProduct} = useContext(ProductContext);

    async function handleDelete() {
        const result = await deleteProduct(id);

        if (!result?.success) {
            alert(result?.message ?? "Failed to delete product");
        }
    }

    return(
        <div>
            <div className="delete-modal">
                <div className="delete-modal-content">
                    <h3>Delete?</h3>
                    <div>
                        <button onClick={handleDelete} >Yes</button>
                        <button onClick={() => setDeleteModal(false)}>No</button>
                    </div>
                </div>
            </div>
        </div>
    )
}
