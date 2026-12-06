import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Minus, Plus, Printer, Receipt, Trash2, UserPlus } from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { bookAPI, customerAPI, orderAPI } from '../../services/api';
import { computeCartTotals, formatDateTime, formatINR, getApiErrorMessage } from '../../utils/formatters';
import './POSBilling.css';

export default function POSBilling() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [bookSearch, setBookSearch] = useState('');
  const [books, setBooks] = useState([]);
  const [loadingBooks, setLoadingBooks] = useState(true);
  const debouncedBookSearch = useDebounce(bookSearch, 200);

  const [taxRate, setTaxRate] = useState(5);
  const [billItems, setBillItems] = useState([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');

  const [customerMode, setCustomerMode] = useState('existing');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [walkIn, setWalkIn] = useState({ name: '', phone: '', email: '' });

  const [submitting, setSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [recentPosOrders, setRecentPosOrders] = useState([]);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `pos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );

  const fetchCatalog = useCallback(async () => {
    try {
      const { data } = await bookAPI.list({
        search: debouncedBookSearch,
        status: 'Active',
        limit: 24,
      });
      setBooks(data.books || []);
    } catch {
      showToast('Failed to load books for POS.', 'error');
    } finally {
      setLoadingBooks(false);
    }
  }, [debouncedBookSearch, showToast]);

  const fetchCustomers = useCallback(async (q = '') => {
    try {
      const { data } = await customerAPI.list({ search: q });
      const list = data.customers || [];
      setCustomers(list);
      setSelectedCustomerId((prev) => {
        if (list.length === 0) return '';
        if (prev && list.some((c) => c._id === prev)) return prev;
        return list[0]._id;
      });
    } catch {
      // ignore initial lookup error
    }
  }, []);

  const fetchRecentPosOrders = useCallback(async () => {
    try {
      const { data } = await orderAPI.listAll({ orderSource: 'POS', limit: 6 });
      setRecentPosOrders(data.orders || []);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    let active = true;
    bookAPI
      .list({
        search: debouncedBookSearch,
        status: 'Active',
        limit: 24,
      })
      .then(({ data }) => {
        if (active) setBooks(data.books || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load books for POS.', 'error');
      })
      .finally(() => {
        if (active) setLoadingBooks(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedBookSearch, showToast]);

  useEffect(() => {
    let active = true;
    orderAPI
      .config()
      .then((res) => {
        if (active && res.data?.config?.taxRate !== undefined) {
          setTaxRate(res.data.config.taxRate);
        }
      })
      .catch(() => {});

    customerAPI
      .list({ search: '' })
      .then(({ data }) => {
        if (!active) return;
        const list = data.customers || [];
        setCustomers(list);
        if (list.length > 0) {
          setSelectedCustomerId((prev) => prev || list[0]._id);
        }
      })
      .catch(() => {});

    orderAPI
      .listAll({ orderSource: 'POS', limit: 6 })
      .then(({ data }) => {
        if (active) setRecentPosOrders(data.orders || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const addBookToBill = (book) => {
    if (book.stockQuantity <= 0) {
      showToast(`"${book.title}" is out of stock.`, 'error');
      return;
    }

    const effectivePrice =
      book.discountPrice !== null && book.discountPrice !== undefined
        ? book.discountPrice
        : book.price;

    setBillItems((prev) => {
      const existing = prev.find((item) => item.bookId === book._id);
      if (existing) {
        if (existing.quantity >= book.stockQuantity) {
          showToast(`Maximum available stock (${book.stockQuantity}) reached.`, 'info');
          return prev;
        }
        return prev.map((item) =>
          item.bookId === book._id
            ? { ...item, quantity: item.quantity + 1, stockQuantity: book.stockQuantity }
            : item
        );
      }
      return [
        ...prev,
        {
          bookId: book._id,
          title: book.title,
          isbn: book.isbn,
          effectivePrice,
          stockQuantity: book.stockQuantity,
          quantity: 1,
        },
      ];
    });
  };

  const updateBillQty = (bookId, nextQty) => {
    if (nextQty < 1) {
      setBillItems((prev) => prev.filter((item) => item.bookId !== bookId));
      return;
    }
    setBillItems((prev) =>
      prev.map((item) =>
        item.bookId === bookId
          ? { ...item, quantity: Math.min(item.stockQuantity, nextQty) }
          : item
      )
    );
  };

  const totals = computeCartTotals(billItems, taxRate, discountAmount);

  const handleCompleteSale = async (e) => {
    e.preventDefault();
    if (billItems.length === 0) {
      showToast('Add at least one book to complete a POS sale.', 'error');
      return;
    }

    if (customerMode === 'existing' && !selectedCustomerId) {
      showToast('Select an existing customer or switch to Walk-in registration.', 'error');
      return;
    }

    if (customerMode === 'walkin') {
      if (!walkIn.name.trim() || !walkIn.phone.trim()) {
        showToast('Enter customer name and phone number for walk-in billing.', 'error');
        return;
      }
    }

    if (Number(discountAmount) < 0) {
      showToast('Discount amount cannot be negative.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        items: billItems.map((i) => ({ bookId: i.bookId, quantity: i.quantity })),
        paymentMethod,
        paymentReference,
        discountAmount: Number(discountAmount) || 0,
        notes,
        idempotencyKey,
        ...(customerMode === 'existing'
          ? { customerId: selectedCustomerId }
          : {
              walkInCustomer: {
                name: walkIn.name.trim(),
                phone: walkIn.phone.trim(),
                email: walkIn.email.trim() || undefined,
              },
            }),
      };

      const { data } = await orderAPI.placePOS(payload);
      setCompletedOrder(data.order);
      setBillItems([]);
      setDiscountAmount(0);
      setPaymentReference('');
      setNotes('');
      setWalkIn({ name: '', phone: '', email: '' });
      setIdempotencyKey(`pos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      await Promise.all([fetchCatalog(), fetchCustomers(''), fetchRecentPosOrders()]);
      showToast(`POS sale ${data.order.orderNumber} completed!`, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to complete POS sale.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">POS Counter Billing</h1>
          <p className="page-subtitle">
            Fast physical store billing using live shared inventory and instant INR invoices.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => navigate('/manage/orders?source=POS')}>
          <ClipboardList size={15} />
          POS Order History
        </Button>
      </div>

      {completedOrder && (
        <div className="alert alert-success" style={{ marginBottom: 'var(--space-5)', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={18} />
            <span>
              Sale <strong>{completedOrder.orderNumber}</strong> completed &middot; Invoice{' '}
              <strong>{completedOrder.invoiceNumber}</strong> &middot;{' '}
              <strong>{formatINR(completedOrder.grandTotal)}</strong> ({completedOrder.paymentMethod})
            </span>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => navigate(`/manage/orders/${completedOrder._id}/invoice`)}
          >
            <Printer size={14} />
            Print Invoice
          </Button>
        </div>
      )}

      <div className="pos-grid">
        {/* Left: Fast Book Picker */}
        <section className="card pos-catalog-panel">
          <div className="pos-panel-header">
            <h2 style={{ fontSize: '1rem' }}>Select Books</h2>
            <div style={{ marginTop: 'var(--space-2)' }}>
              <SearchBar
                value={bookSearch}
                onChange={setBookSearch}
                placeholder="Scan or search title, author, ISBN..."
              />
            </div>
          </div>

          {loadingBooks ? (
            <Loader label="Searching inventory..." />
          ) : (
            <div className="pos-book-list">
              {books.map((book) => {
                const effectivePrice =
                  book.discountPrice !== null && book.discountPrice !== undefined
                    ? book.discountPrice
                    : book.price;
                return (
                  <div key={book._id} className="pos-book-row">
                    <div className="pos-book-info">
                      <div className="pos-book-title">{book.title}</div>
                      <div className="pos-book-meta">
                        {book.author} &middot; ISBN {book.isbn}
                      </div>
                      <div className="pos-book-tags">
                        <span className="pos-book-price">{formatINR(effectivePrice)}</span>
                        <StatusBadge
                          label={
                            book.stockQuantity <= 0
                              ? 'Out of Stock'
                              : book.stockQuantity <= book.lowStockThreshold
                                ? 'Low Stock'
                                : 'In Stock'
                          }
                        />
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {book.stockQuantity} left
                        </span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={book.stockQuantity > 0 ? 'outline' : 'secondary'}
                      disabled={book.stockQuantity <= 0}
                      onClick={() => addBookToBill(book)}
                    >
                      <Plus size={14} />
                      Add
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Customer + Counter Bill + Payment */}
        <section className="card pos-bill-panel">
          <form onSubmit={handleCompleteSale}>
            <div className="pos-panel-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                <h2 style={{ fontSize: '1rem' }}>Counter Bill</h2>
                <div className="tabs-bar">
                  <button
                    type="button"
                    className={`tab-btn ${customerMode === 'existing' ? 'is-active' : ''}`}
                    onClick={() => setCustomerMode('existing')}
                  >
                    Existing Customer
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${customerMode === 'walkin' ? 'is-active' : ''}`}
                    onClick={() => setCustomerMode('walkin')}
                  >
                    <UserPlus size={13} style={{ display: 'inline', marginRight: '4px' }} />
                    Walk-in
                  </button>
                </div>
              </div>

              {customerMode === 'existing' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Filter customers by name or phone..."
                    value={customerSearch}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      fetchCustomers(e.target.value);
                    }}
                  />
                  <select
                    className="form-select"
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    aria-label="Select customer"
                  >
                    <option value="">-- Choose Customer --</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.phone || c.email}) [{c.customerType}]
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="pos-walkin-grid">
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Walk-in Customer Name *"
                    value={walkIn.name}
                    onChange={(e) => setWalkIn((p) => ({ ...p, name: e.target.value }))}
                  />
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Phone Number * (reuses match)"
                    value={walkIn.phone}
                    onChange={(e) => setWalkIn((p) => ({ ...p, phone: e.target.value }))}
                  />
                  <input
                    type="email"
                    className="form-input"
                    placeholder="Email (optional)"
                    value={walkIn.email}
                    onChange={(e) => setWalkIn((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
              )}
            </div>

            <div className="pos-bill-items">
              {billItems.length === 0 ? (
                <div className="pos-bill-empty">
                  Click &ldquo;Add&rdquo; on any book from the left list to start billing.
                </div>
              ) : (
                billItems.map((item) => (
                  <div key={item.bookId} className="pos-bill-line">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{item.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {formatINR(item.effectivePrice)} &times; {item.quantity}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <button
                        type="button"
                        className="pos-qty-btn"
                        onClick={() => updateBillQty(item.bookId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={13} />
                      </button>
                      <span style={{ minWidth: '22px', textAlign: 'center', fontWeight: 600 }}>
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        className="pos-qty-btn"
                        disabled={item.quantity >= item.stockQuantity}
                        onClick={() => updateBillQty(item.bookId, item.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    <div style={{ minWidth: '78px', textAlign: 'right', fontWeight: 600, fontSize: '0.875rem' }}>
                      {formatINR(item.effectivePrice * item.quantity)}
                    </div>

                    <button
                      type="button"
                      onClick={() => updateBillQty(item.bookId, 0)}
                      aria-label="Remove line"
                      style={{ background: 'transparent', border: 'none', color: 'var(--color-danger-text)', cursor: 'pointer' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pos-bill-footer">
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="pos-discount" className="form-label">
                    Counter Discount (&#8377;)
                  </label>
                  <input
                    id="pos-discount"
                    type="number"
                    min="0"
                    step="1"
                    className="form-input"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="pos-payment" className="form-label">
                    Payment Method
                  </label>
                  <select
                    id="pos-payment"
                    className="form-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>

              {paymentMethod !== 'Cash' && (
                <div className="form-group">
                  <label htmlFor="pos-ref" className="form-label">
                    {paymentMethod} Reference / Transaction ID
                  </label>
                  <input
                    id="pos-ref"
                    className="form-input"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder={`Enter ${paymentMethod} slip or reference`}
                  />
                </div>
              )}

              <div className="pos-totals-box">
                <div className="pos-total-row">
                  <span>Subtotal</span>
                  <span>{formatINR(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="pos-total-row">
                    <span>Discount</span>
                    <span>- {formatINR(totals.discountAmount)}</span>
                  </div>
                )}
                <div className="pos-total-row">
                  <span>Configured Tax ({taxRate}%)</span>
                  <span>{formatINR(totals.taxAmount)}</span>
                </div>
                <div className="pos-total-row is-grand">
                  <span>Grand Total</span>
                  <span>{formatINR(totals.grandTotal)}</span>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={billItems.length === 0}
              >
                <Receipt size={17} />
                Complete Counter Sale ({formatINR(totals.grandTotal)})
              </Button>
            </div>
          </form>
        </section>
      </div>

      {recentPosOrders.length > 0 && (
        <section className="card" style={{ marginTop: 'var(--space-6)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'var(--space-4) var(--space-5)',
              borderBottom: '1px solid var(--color-border)',
            }}
          >
            <h2 style={{ fontSize: '1rem' }}>Recent POS Counter Sales</h2>
            <Link
              to="/manage/orders?source=POS"
              style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}
            >
              View all POS orders &rarr;
            </Link>
          </div>
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order / Invoice</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Payment</th>
                  <th>Total</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentPosOrders.map((ord) => (
                  <tr key={ord._id}>
                    <td>
                      <Link
                        to={`/manage/orders/${ord._id}`}
                        style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                      >
                        {ord.orderNumber}
                      </Link>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {ord.invoiceNumber}
                      </div>
                    </td>
                    <td>{ord.customerId?.name || 'Walk-in'}</td>
                    <td>{formatDateTime(ord.createdAt)}</td>
                    <td>
                      {ord.paymentMethod} &middot; <StatusBadge label={ord.paymentStatus} />
                    </td>
                    <td style={{ fontWeight: 600 }}>{formatINR(ord.grandTotal)}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/manage/orders/${ord._id}/invoice`)}
                      >
                        <Printer size={14} />
                        Invoice
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
