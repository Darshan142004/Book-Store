import { useEffect, useState } from 'react';
import { Boxes, PlusCircle, X } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { bookAPI, inventoryAPI } from '../../services/api';
import { formatDateTime, getApiErrorMessage } from '../../utils/formatters';

export default function ManageInventory() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('stock');
  const [search, setSearch] = useState('');
  const [ledgerType, setLedgerType] = useState('All');
  const debouncedSearch = useDebounce(search, 200);

  const [books, setBooks] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [adjustModal, setAdjustModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const req =
      activeTab === 'ledger'
        ? inventoryAPI.transactions({ type: ledgerType, limit: 50 }).then(({ data }) => {
            if (active) setTransactions(data.transactions || []);
          })
        : bookAPI
            .list({
              search: debouncedSearch,
              stockStatus: activeTab === 'low' ? 'lowStock' : undefined,
              status: 'Active',
              limit: 50,
              sort: 'stockAsc',
            })
            .then(({ data }) => {
              if (active) setBooks(data.books || []);
            });

    req
      .catch(() => {
        if (active) showToast('Failed to load inventory data.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, debouncedSearch, ledgerType, reloadTick, showToast]);

  const loadData = () => setReloadTick((t) => t + 1);

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustModal) return;
    const qty = Number(adjustModal.quantity);
    if (!Number.isInteger(qty) || qty === 0) {
      showToast('Quantity must be a non-zero integer.', 'error');
      return;
    }

    setSaving(true);
    try {
      const { data } = await inventoryAPI.adjust({
        bookId: adjustModal.book._id,
        type: adjustModal.type,
        quantity: qty,
        reason: adjustModal.reason,
      });
      showToast(data.message, 'success');
      setAdjustModal(null);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to adjust inventory.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory Management</h1>
          <p className="page-subtitle">
            Monitor shelf stock, restock titles, log damaged copies, and audit every movement.
          </p>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="tabs-bar" role="tablist">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'stock' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('stock')}
          >
            All Stock
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'low' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('low')}
          >
            Low Stock Alerts
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'ledger' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('ledger')}
          >
            Inventory Ledger
          </button>
        </div>

        {activeTab !== 'ledger' ? (
          <div style={{ width: '100%', maxWidth: '320px' }}>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Filter books by title or ISBN..."
            />
          </div>
        ) : (
          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={ledgerType}
            onChange={(e) => setLedgerType(e.target.value)}
            aria-label="Filter ledger by transaction type"
          >
            <option value="All">All Movements</option>
            <option value="SALE">SALE</option>
            <option value="RESTOCK">RESTOCK</option>
            <option value="ADJUSTMENT">ADJUSTMENT</option>
            <option value="DAMAGE">DAMAGE</option>
            <option value="RETURN">RETURN</option>
            <option value="CANCELLATION_RESTORE">CANCELLATION_RESTORE</option>
          </select>
        )}
      </div>

      {loading ? (
        <Loader label="Loading inventory..." />
      ) : activeTab === 'ledger' ? (
        transactions.length === 0 ? (
          <EmptyState icon={Boxes} title="No inventory transactions" description="Stock movements will appear here." />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Book</th>
                  <th>Type</th>
                  <th>Change</th>
                  <th>Before &rarr; After</th>
                  <th>Reference / Reason</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx._id}>
                    <td>{formatDateTime(tx.createdAt)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{tx.bookId?.title || 'Deleted Book'}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {tx.bookId?.isbn}
                      </div>
                    </td>
                    <td>
                      <StatusBadge label={tx.type} />
                    </td>
                    <td
                      style={{
                        fontWeight: 700,
                        color:
                          tx.quantityChange > 0
                            ? 'var(--color-success-text)'
                            : tx.quantityChange < 0
                              ? 'var(--color-danger-text)'
                              : 'var(--color-text-muted)',
                      }}
                    >
                      {tx.quantityChange > 0 ? `+${tx.quantityChange}` : tx.quantityChange}
                    </td>
                    <td>
                      {tx.previousStock} &rarr; <strong>{tx.newStock}</strong>
                    </td>
                    <td>
                      <div>{tx.reason}</div>
                      {tx.orderId && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {tx.orderId.orderNumber} ({tx.orderId.orderSource})
                        </div>
                      )}
                    </td>
                    <td>{tx.performedBy?.name || 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : books.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title={activeTab === 'low' ? 'No low-stock books' : 'No matching books'}
          description="All matching titles are adequately stocked."
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Book Title</th>
                <th>ISBN</th>
                <th>Category</th>
                <th>Current Stock</th>
                <th>Threshold</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {books.map((book) => {
                const stockLabel =
                  book.stockQuantity <= 0
                    ? 'Out of Stock'
                    : book.stockQuantity <= book.lowStockThreshold
                      ? 'Low Stock'
                      : 'In Stock';
                return (
                  <tr key={book._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{book.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {book.author}
                      </div>
                    </td>
                    <td>{book.isbn}</td>
                    <td>{book.categoryId?.name || '—'}</td>
                    <td>
                      <strong style={{ fontSize: '1rem' }}>{book.stockQuantity}</strong>
                    </td>
                    <td>{book.lowStockThreshold}</td>
                    <td>
                      <StatusBadge label={stockLabel} />
                    </td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setAdjustModal({
                            book,
                            type: 'RESTOCK',
                            quantity: '10',
                            reason: '',
                          })
                        }
                      >
                        <PlusCircle size={14} />
                        Adjust Stock
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {adjustModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Adjust Stock: {adjustModal.book.title}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setAdjustModal(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAdjustSubmit}>
              <div className="modal-body">
                <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginBottom: 'var(--space-4)' }}>
                  Current Stock: <strong>{adjustModal.book.stockQuantity} unit(s)</strong>
                </p>

                <div className="form-group">
                  <label htmlFor="inv-type" className="form-label">
                    Movement Type
                  </label>
                  <select
                    id="inv-type"
                    className="form-select"
                    value={adjustModal.type}
                    onChange={(e) => setAdjustModal((p) => ({ ...p, type: e.target.value }))}
                  >
                    <option value="RESTOCK">RESTOCK (Add Units)</option>
                    <option value="ADJUSTMENT">ADJUSTMENT (+ or - Count Correction)</option>
                    <option value="DAMAGE">DAMAGE (Deduct Damaged Copies)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="inv-qty" className="form-label form-label-required">
                    Quantity {adjustModal.type === 'ADJUSTMENT' ? '(use - for deduction)' : ''}
                  </label>
                  <input
                    id="inv-qty"
                    type="number"
                    className="form-input"
                    value={adjustModal.quantity}
                    onChange={(e) => setAdjustModal((p) => ({ ...p, quantity: e.target.value }))}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="inv-reason" className="form-label">
                    Reason / Supplier Note
                  </label>
                  <input
                    id="inv-reason"
                    className="form-input"
                    value={adjustModal.reason}
                    onChange={(e) => setAdjustModal((p) => ({ ...p, reason: e.target.value }))}
                    placeholder="e.g., Supplier batch #412 or shelf audit"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <Button type="button" variant="secondary" onClick={() => setAdjustModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Record Stock Update
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
