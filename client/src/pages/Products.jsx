import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { ProductContext } from "../context/ProductContext";
import { Bouncy } from 'ldrs/react'
import 'ldrs/react/Bouncy.css'
import { Pencil, Trash, ArrowRightLeft, History } from "lucide-react";
import EditProductModal from "../components/EditProductModal";
import Delete from "../components/Delete";
import StockMovementModal from "../components/StockMovementModal";

const PRODUCTS_PER_PAGE = 10;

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

/**
 * Row/card action buttons shared by the desktop table and the mobile card
 * list, so the history/movement/edit/delete behaviour has a single source.
 */
function ProductActions({ product, onMovement, onEdit, onDelete }) {
  return (
    <>
      <Link
        className="table-action-btn"
        to={`/transactions?productId=${product.productId}&productName=${encodeURIComponent(product.productName)}`}
        aria-label={`View transaction history for ${product.productName}`}
        title="Transaction history"
      >
        <History size={15} />
      </Link>
      <button
        type="button"
        className="table-action-btn"
        aria-label={`Record stock movement for ${product.productName}`}
        onClick={() => onMovement(product)}
      >
        <ArrowRightLeft size={15} />
      </button>
      <button
        type="button"
        className="table-action-btn"
        aria-label={`Edit ${product.productName}`}
        onClick={() => onEdit(product)}
      >
        <Pencil size={15} />
      </button>
      <button
        type="button"
        className="table-action-btn"
        aria-label={`Delete ${product.productName}`}
        onClick={() => onDelete(product)}
      >
        <Trash size={15} />
      </button>
    </>
  );
}

function Products() {
  const [showModal, setShowModal] = useState(false);
  const { productList, addProduct, loading, categories, getStatus, getStatusValue, deleteModal, openDeleteModal, getProductMetrics } = useContext(ProductContext);

  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("Others");
  const [annualDemand, setAnnualDemand] = useState(0);
  const [leadTime, setLeadTime] = useState(0);
  const [costPerOrder, setCostPerOrder] = useState(0);
  const [holdingCost, setHoldingCost] = useState(0);
  // New products always start at zero stock; stock changes only through
  // POST /transactions (StockMovementModal), never through product CRUD.
  // The add form therefore has no stock input.

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [editRow, setEditRow] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [movementRow, setMovementRow] = useState(null);

  const categoryOptions = [...new Set(["Others", ...categories])];

  const query = search.trim().toLowerCase();

  const filteredProducts = productList.filter((product) => {
    const matchesSearch =
      query === "" ||
      product.productName.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query);

    const matchesCategory =
      categoryFilter === "" || product.category === categoryFilter;

    const matchesStatus =
      statusFilter === "" || getStatusValue(product) === statusFilter;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  const pageStart = (page - 1) * PRODUCTS_PER_PAGE;
  const pageEnd = Math.min(pageStart + PRODUCTS_PER_PAGE, filteredProducts.length);
  const paginatedProducts = filteredProducts.slice(pageStart, pageEnd);

  async function handleSubmit(e) {
  e.preventDefault();

  const newProduct = {
    productName,
    category,
    annualDemand: Number(annualDemand),
    leadTime: Number(leadTime),
    costPerOrder: Number(costPerOrder),
    holdingCost: Number(holdingCost),
  };

  const result = await addProduct(newProduct);

  if (!result?.success) {
    alert(result?.message ?? "Failed to add product");
    return;
  }

  setProductName("");
  setCategory("Others");
  setAnnualDemand(0);
  setLeadTime(0);
  setCostPerOrder(0);
  setHoldingCost(0);

  setShowModal(false);
}

  return (
    <div>
      <div className="heading">
        <h1>Products</h1>
        <button onClick={() => setShowModal(true)}>Add Product</button>
      </div>


      <div className="products-table products-list">
        <div className="table-nav">
          <input
            type="text"
            placeholder="Search Product"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />

          <div className="table-filter">
            <select
              name="category-filter"
              id="category-filter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categoryOptions.map((categ) => (
                <option key={categ} value={categ}>
                  {categ}
                </option>
              ))}
            </select>

            <select
              name="status-filter"
              id="status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="">All Status</option>
              <option value="inStock">In Stock</option>
              <option value="lowStock">Low Stock</option>
              <option value="outOfStock">Out of Stock</option>
            </select>
          </div>
        </div>

        <div className="products-table-table">
          {loading ? (
            <div className="loading">
              <Bouncy
                size="45"
                speed="1.75"
                color="black"
              />
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th>Category</th>
                  <th>Stock</th>
                  <th>Daily Demand</th>
                  <th>Lead Time</th>
                  <th>Ordering Cost</th>
                  <th>Holding Cost</th>
                  <th>EOQ</th>
                  <th>EOI</th>
                  <th>ROP</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {paginatedProducts.length === 0 ? (
                  <tr>
                    <td colSpan="12">No products found.</td>
                  </tr>
                ) : (
                  paginatedProducts.map((product) => {
                    const metrics = getProductMetrics(product);

                    return (
                        <tr key={product.productId}>
                          <td className="product-name">{product.productName}</td>
                          <td>
                            <span className="category-badge">{product.category}</span>
                          </td>
                          <td>{product.currentStock}</td>
                          <td>{Number(metrics.dailyDemand.toFixed(2))}</td>
                          <td>{product.leadTime} days</td>
                          <td>₱{Number(product.costPerOrder).toLocaleString()}</td>
                          <td>₱{Number(product.holdingCost).toLocaleString()}</td>
                          <td>{metrics.eoq}</td>
                          <td>{metrics.eoi}</td>
                          <td>{metrics.rop}</td>
                          <td>
                            {getStatus(product)}
                          </td>
                          <td>
                            <ProductActions
                              product={product}
                              onMovement={setMovementRow}
                              onEdit={setEditRow}
                              onDelete={(item) => {
                                setDeleteId(item.productId);
                                openDeleteModal();
                              }}
                            />
                          </td>
                        </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Compact card list shown instead of the wide table on ≤768px. */}
        <div className="product-card-list">
          {loading ? (
            <div className="loading">
              <Bouncy
                size="45"
                speed="1.75"
                color="black"
              />
            </div>
          ) : paginatedProducts.length === 0 ? (
            <p className="product-card-empty">No products found.</p>
          ) : (
            paginatedProducts.map((product) => {
              const metrics = getProductMetrics(product);

              return (
                <article className="product-card" key={product.productId}>
                  <div className="product-card-top">
                    <span className="product-card-name">{product.productName}</span>
                    <span className="category-badge">{product.category}</span>
                  </div>

                  <div>{getStatus(product)}</div>

                  <dl className="product-card-stats">
                    <div>
                      <dt>Stock</dt>
                      <dd>{product.currentStock}</dd>
                    </div>
                    <div>
                      <dt>Daily Demand</dt>
                      <dd>{Number(metrics.dailyDemand.toFixed(2))}</dd>
                    </div>
                    <div>
                      <dt>Lead Time</dt>
                      <dd>{product.leadTime} days</dd>
                    </div>
                    <div>
                      <dt>Ordering Cost</dt>
                      <dd>₱{Number(product.costPerOrder).toLocaleString()}</dd>
                    </div>
                    <div>
                      <dt>Holding Cost</dt>
                      <dd>₱{Number(product.holdingCost).toLocaleString()}</dd>
                    </div>
                    <div>
                      <dt>EOQ</dt>
                      <dd>{metrics.eoq}</dd>
                    </div>
                    <div>
                      <dt>EOI</dt>
                      <dd>{metrics.eoi}</dd>
                    </div>
                    <div>
                      <dt>ROP</dt>
                      <dd>{metrics.rop}</dd>
                    </div>
                  </dl>

                  <div className="product-card-actions">
                    <ProductActions
                      product={product}
                      onMovement={setMovementRow}
                      onEdit={setEditRow}
                      onDelete={(item) => {
                        setDeleteId(item.productId);
                        openDeleteModal();
                      }}
                    />
                  </div>
                </article>
              );
            })
          )}
        </div>

        {filteredProducts.length > 0 && (
          <div className="table-pagination">
            <p className="pagination-info">
              Showing {pageStart + 1}-{pageEnd} of {filteredProducts.length} products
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





      {movementRow && (
        <StockMovementModal
          product={movementRow}
          onClose={() => setMovementRow(null)}
        />
      )}

      {editRow && (
        <EditProductModal
          product={editRow}
          onClose={() => setEditRow(null)}
        />
      )}

      {deleteModal && (
        <Delete id={deleteId} />
      )}

      {showModal && (
        <div className="add-product-modal">
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2>Add Product</h2>
                <p>Enter the product information below.</p>
              </div>

              <button
                type="button"
                className="close-btn"
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form">
                <div className="form-group">
                  <label htmlFor="product-productName">Product Name</label>
                  <input
                    id="product-productName"
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Enter product name"
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="category">Category</label>
                    <select
                      id="category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      required
                    >
                      {categoryOptions.map((categ) => (
                        <option key={categ} value={categ}>{categ}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="annual-demand">Annual Demand</label>
                    <input
                      id="annual-demand"
                      type="number"
                      value={annualDemand}
                      onChange={(e) => setAnnualDemand(e.target.value)}
                      placeholder="0"
                      min="0"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="lead-time">Lead Time (days)</label>
                    <input
                      id="lead-time"
                      type="number"
                      value={leadTime}
                      onChange={(e) => setLeadTime(e.target.value)}
                      placeholder="0"
                      min="0"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="cost-per-order">Cost per Order</label>
                    <input
                      id="cost-per-order"
                      type="number"
                      value={costPerOrder}
                      onChange={(e) => setCostPerOrder(e.target.value)}
                      placeholder="1.4"
                      min="0"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="holding-cost">Holding Cost</label>
                    <input
                      id="holding-cost"
                      type="number"
                      value={holdingCost}
                      onChange={(e) => setHoldingCost(e.target.value)}
                      placeholder="0.5"
                      min="0"
                      required
                    />
                  </div>

                </div>


              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="add-btn">
                  Add Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Products;
