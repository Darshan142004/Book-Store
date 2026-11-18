import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import BookCover from '../../components/books/BookCover';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { orderAPI } from '../../services/api';
import { computeCartTotals, formatINR } from '../../utils/formatters';

export default function Cart() {
  const { items, updateQuantity, removeItem, clearCart } = useCart();
  const { isAuthenticated, isCustomer } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [taxRate, setTaxRate] = useState(5);

  useEffect(() => {
    orderAPI
      .config()
      .then((res) => {
        if (res.data?.config?.taxRate !== undefined) {
          setTaxRate(res.data.config.taxRate);
        }
      })
      .catch(() => {});
  }, []);

  const isInsideCustomerLayout = location.pathname.startsWith('/customer');
  const totals = computeCartTotals(items, taxRate, 0);

  const handleCheckout = () => {
    if (!isAuthenticated) {
      navigate('/login', {
        state: {
          from: '/customer/checkout',
          notice: 'Please sign in with your customer account to complete checkout.',
        },
      });
      return;
    }

    if (!isCustomer) {
      navigate('/manage/pos');
      return;
    }

    navigate('/customer/checkout');
  };

  const wrapperClass = isInsideCustomerLayout ? '' : 'container';
  const wrapperStyle = isInsideCustomerLayout
    ? {}
    : { paddingTop: 'var(--space-6)', paddingBottom: 'var(--space-10)' };

  return (
    <div className={wrapperClass} style={wrapperStyle}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Shopping Cart</h1>
          <p className="page-subtitle">
            Review selected books, update quantities, and proceed to online checkout.
          </p>
        </div>
        {items.length > 0 && (
          <Button size="sm" variant="ghost" onClick={clearCart}>
            Clear Cart
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your shopping cart is empty"
          description="Browse our bookstore catalogue to add books to your cart."
          actionLabel="Browse Books"
          onAction={() => navigate('/catalog')}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 'var(--space-6)',
            alignItems: 'start',
          }}
        >
          <div className="card" style={{ gridColumn: 'span 1' }}>
            {items.map((item) => (
              <div
                key={item.bookId}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-4)',
                  padding: 'var(--space-4)',
                  borderBottom: '1px solid var(--color-border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: '200px', flex: 1 }}>
                  <div style={{ width: '56px', height: '74px', flexShrink: 0, overflow: 'hidden', borderRadius: 'var(--radius-sm)' }}>
                    <BookCover src={item.coverImage} title={item.title} />
                  </div>
                  <div>
                    <Link
                      to={`/books/${item.bookId}`}
                      style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                    >
                      {item.title}
                    </Link>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                      {item.author} &middot; ISBN {item.isbn}
                    </div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, marginTop: '0.25rem' }}>
                      {formatINR(item.effectivePrice)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      border: '1px solid var(--color-border-strong)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.bookId, item.quantity - 1)}
                      aria-label={`Decrease ${item.title} quantity`}
                      style={{ padding: '0.375rem 0.5rem', background: 'transparent', border: 'none', cursor: 'pointer' }}
                    >
                      <Minus size={14} />
                    </button>
                    <span style={{ padding: '0 0.625rem', fontWeight: 600, fontSize: '0.875rem' }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={item.quantity >= item.stockQuantity}
                      onClick={() => updateQuantity(item.bookId, item.quantity + 1)}
                      aria-label={`Increase ${item.title} quantity`}
                      style={{ padding: '0.375rem 0.5rem', background: 'transparent', border: 'none', cursor: 'pointer' }}
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <div style={{ minWidth: '88px', textAlign: 'right', fontWeight: 700 }}>
                    {formatINR(item.effectivePrice * item.quantity)}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.bookId)}
                    aria-label={`Remove ${item.title}`}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--color-danger-text)',
                      cursor: 'pointer',
                      padding: '0.25rem',
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="card card-padded" style={{ maxWidth: '420px', width: '100%' }}>
            <h2 style={{ fontSize: '1.0625rem', fontWeight: 600, marginBottom: 'var(--space-4)' }}>
              Order Summary
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-secondary)' }}>
                <span>Subtotal</span>
                <span>{formatINR(totals.subtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-secondary)' }}>
                <span>Estimated Tax ({taxRate}%)</span>
                <span>{formatINR(totals.taxAmount)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 'var(--space-2)',
                  paddingTop: 'var(--space-3)',
                  borderTop: '1px solid var(--color-border-strong)',
                  fontSize: '1.125rem',
                  fontWeight: 700,
                  color: 'var(--color-primary)',
                }}
              >
                <span>Grand Total</span>
                <span>{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            <div style={{ marginTop: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <Button variant="primary" size="lg" fullWidth onClick={handleCheckout}>
                <span>Proceed to Checkout</span>
                <ArrowRight size={17} />
              </Button>
              <Button variant="outline" size="md" fullWidth onClick={() => navigate('/catalog')}>
                Continue Shopping
              </Button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

