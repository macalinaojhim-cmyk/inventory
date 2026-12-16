import { createContext, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

export const ProductContext = createContext();

export function ProductProvider({ children }) {
  const [productList, setProductList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteModal, setDeleteModal] = useState(false);

  const [categories, setCategories] = useState([]);

  const getItems = async () => {
  try {
    const data = await apiRequest("/products");

    setProductList(data);

  } catch (error) {
    console.error("Error fetching products:", error);
  } finally {
    setLoading(false);
  }
};

  useEffect(() => {
    getItems();
  }, []);

  useEffect(() => {
    const uniqueCategories = [
      ...new Set(productList.map((product) => product.category))
    ];

    setCategories(uniqueCategories);
  }, [productList]);

  async function editProduct(id, updatedProduct) {
  try {
    const data = await apiRequest(`/products/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        productName: updatedProduct.productName,
        category: updatedProduct.category,
        annualDemand: updatedProduct.annualDemand,
        costPerOrder: updatedProduct.costPerOrder,
        holdingCost: updatedProduct.holdingCost,
        leadTime: updatedProduct.leadTime,
        currentStock: updatedProduct.currentStock
      })
    });

    await getItems();

    return data;

  } catch (error) {
    console.error("Error editing product:", error);

    return {
      success: false,
      message: error.message
    };
  }
}

  async function addProduct(product) {
  try {
    const data = await apiRequest("/products", {
      method: "POST",
      body: JSON.stringify({
        productName: product.productName,
        category: product.category,
        annualDemand: product.annualDemand,
        costPerOrder: product.costPerOrder,
        holdingCost: product.holdingCost,
        leadTime: product.leadTime
      })
    });

    await getItems();

    return data;

  } catch (error) {
    console.error("Error adding product:", error);

    return {
      success: false,
      message: error.message
    };
  }
}

  async function deleteProduct(id) {
    try {
      const response = await fetch(
        "http://localhost/inventory/server/deleteProduct.php",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: `id=${id}`,
        }
      );

      const data = await response.json();

      console.log(data);

      setProductList((currentProducts) =>
        currentProducts.filter((product) => product.id !== id)
      );

      setDeleteModal(false);

    } catch (error) {
      console.error(error);
    }
  }

  function getTotalStocks(products) {
    return products.reduce((total, product) => {
      return total + Number(product.currentStock);
    }, 0);
  }

  function getLowStock() {
    return productList.filter(
      (product) => Number(product.currentStock) <= product.rop
    );
  }


  function getStatus(product) {
    const stock = Number(product.currentStock);
    const reorderPoint = Number(product.rop);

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

  function getStatusValue(product){
    const stock = Number(product.currentStock);
    const reorderPoint = Number(product.rop);

    if(stock===0){
      return "outOfStock";
    }else if (stock <= reorderPoint){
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

      transactions,
      getTransactions, addTransaction,

      getLowStock, getStatus, getStatusValue,

      deleteModal, setDeleteModal,
      getTotalStocks,
      loading
    }}>
      {children}
    </ProductContext.Provider>
  );
}