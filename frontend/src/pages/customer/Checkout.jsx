import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, CreditCard, ShieldCheck, ShoppingBag } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { orderAPI } from '../../services/api';
import { computeCartTotals, formatINR, getApiErrorMessage } from '../../utils/formatters';
import { validateShippingAddress } from '../../utils/validators';

export default function Checkout() {
  const { customer } = useAuth();
  const { items, clearCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [taxRate, setTaxRate] = useState(5);
  const [addressEdits, setAddressEdits] = useState({});
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [idempotencyKey] = useState(() => `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [pendingOnlineOrder, setPendingOnlineOrder] = useState(null);
  const [paymentSimError, setPaymentSimError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const shippingAddress = {
    street: addressEdits.street ?? customer?.address?.street ?? '',
    city: addressEdits.city ?? customer?.address?.city ?? '',
    state: addressEdits.state ?? customer?.address?.state ?? '',
    postalCode: addressEdits.postalCode ?? customer?.address?.postalCode ?? '',
    phone: addressEdits.phone ?? customer?.phone ?? '',
  };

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

  if (items.length === 0 && !pendingOnlineOrder) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="No items ready for checkout"
        description="Add books to your cart before proceeding to online checkout."
        actionLabel="Browse Catalogue"
        onAction={() => navigate('/catalog')}
      />
    );
  }

  const totals = computeCartTotals(items, taxRate, 0);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const addrErrors = validateShippingAddress(shippingAddress);
    setErrors(addrErrors);
    if (Object.keys(addrErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { data } = await orderAPI.placeOnline({
        items: items.map((i) => ({ bookId: i.bookId, quantity: i.quantity })),
        shippingAddress,
        paymentMethod,
        notes,
        idempotencyKey,
      });

      clearCart();
      if (paymentMethod === 'Online') {
        setPendingOnlineOrder(data.order);
        showToast('Order created. Complete simulated payment verification.', 'info');
      } else {
        showToast(`Order ${data.order.orderNumber} placed successfully.`, 'success');
        navigate(`/customer/orders/${data.order._id}`, { replace: true });
      }
    } catch (err) {
      setSubmitError(getApiErrorMessage(err, 'Unable to place order.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulatedPaymentVerify = async (outcome) => {
    if (!pendingOnlineOrder) return;
    setPaymentSimError('');
    setVerifying(true);
    try {
      const { data } = await orderAPI.verifyPayment(pendingOnlineOrder._id, {
        verificationToken: pendingOnlineOrder.paymentVerificationToken,
        outcome,
      });
      showToast('Simulated payment verified and order confirmed.', 'success');
      navigate(`/customer/orders/${data.order._id}`, { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Simulated payment verification declined.');
      setPaymentSimError(msg);
      showToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  if (pendingOnlineOrder) {
    return (
      <div className="card card-padded" style={{ maxWidth: '580px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: 'var(--space-3)' }}>
          <CreditCard size={22} color="var(--color-primary)" />
          <h1 style={{ fontSize: '1.375rem' }}>Simulated Online Payment Verification</h1>
        </div>

        <div className="alert alert-warning" style={{ marginBottom: 'var(--space-4)' }}>
          <ShieldCheck size={17} />
          <span>
            Academic Simulation Notice: No real payment gateway is charged. Payment remains{' '}
            <strong>Pending</strong> on the server until verified below.
          </span>
        </div>

        {paymentSimError && (
          <div className="alert alert-danger" style={{ marginBottom: 'var(--space-4)' }} role="alert">
            <AlertCircle size={17} />
            <span>{paymentSimError}</span>
          </div>
        )}

        <div
          style={{
            padding: 'var(--space-4)',
            backgroundColor: 'var(--color-bg)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            marginBottom: 'var(--space-5)',
            fontSize: '0.9375rem',
          }}
        >
          <div>
            Order Number: <strong>{pendingOnlineOrder.orderNumber}</strong>
          </div>
          <div>
            Invoice Number: <strong>{pendingOnlineOrder.invoiceNumber}</strong>
          </div>
          <div style={{ marginTop: '0.35rem', fontSize: '1.125rem', color: 'var(--color-primary)' }}>
            Amount Payable: <strong>{formatINR(pendingOnlineOrder.grandTotal)}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <Button
            variant="success"
            loading={verifying}
            onClick={() => handleSimulatedPaymentVerify('SUCCESS')}
          >
            <CheckCircle2 size={16} />
            Simulate Payment Success
          </Button>
          <Button
            variant="danger"
            disabled={verifying}
            onClick={() => handleSimulatedPaymentVerify('FAILED')}
          >
            Simulate Failure
          </Button>
          <Button
            variant="outline"
            disabled={verifying}
            onClick={() => navigate(`/customer/orders/${pendingOnlineOrder._id}`)}
          >
            Pay Later (Keep Pending)
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Online Checkout</h1>
          <p className="page-subtitle">
            Enter your delivery address and select a payment method to confirm your order.
          </p>
        </div>
      </div>

      {submitError && (
        <div className="alert alert-danger" style={{ marginBottom: 'var(--space-4)' }}>
          <AlertCircle size={17} />
          <span>{submitError}</span>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 'var(--space-6)',
          alignItems: 'start',
        }}
      >
        <form id="checkout-form" className="card card-padded" onSubmit={handlePlaceOrder} noValidate>
          <h2 style={{ fontSize: '1.0625rem', marginBottom: 'var(--space-4)' }}>
            Shipping Address
          </h2>

          <div className="form-group">
            <label htmlFor="ship-street" className="form-label form-label-required">
              Street Address
            </label>
            <input
              id="ship-street"
              className={`form-input ${errors.street ? 'is-invalid' : ''}`}
              value={shippingAddress.street}
              onChange={(e) => {
                setAddressEdits((p) => ({ ...p, street: e.target.value }));
                setErrors((p) => ({ ...p, street: '' }));
              }}
              placeholder="House/Flat No., Street, Landmark"
            />
            {errors.street && <span className="form-error">{errors.street}</span>}
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="ship-city" className="form-label form-label-required">
                City
              </label>
              <input
                id="ship-city"
                className={`form-input ${errors.city ? 'is-invalid' : ''}`}
                value={shippingAddress.city}
                onChange={(e) => {
                  setAddressEdits((p) => ({ ...p, city: e.target.value }));
                  setErrors((p) => ({ ...p, city: '' }));
                }}
              />
              {errors.city && <span className="form-error">{errors.city}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="ship-state" className="form-label form-label-required">
                State
              </label>
              <input
                id="ship-state"
                className={`form-input ${errors.state ? 'is-invalid' : ''}`}
                value={shippingAddress.state}
                onChange={(e) => {
                  setAddressEdits((p) => ({ ...p, state: e.target.value }));
                  setErrors((p) => ({ ...p, state: '' }));
                }}
              />
              {errors.state && <span className="form-error">{errors.state}</span>}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="ship-postal" className="form-label form-label-required">
                PIN / Postal Code
              </label>
              <input
                id="ship-postal"
                className={`form-input ${errors.postalCode ? 'is-invalid' : ''}`}
                value={shippingAddress.postalCode}
                onChange={(e) => {
                  setAddressEdits((p) => ({ ...p, postalCode: e.target.value }));
                  setErrors((p) => ({ ...p, postalCode: '' }));
                }}
              />
              {errors.postalCode && <span className="form-error">{errors.postalCode}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="ship-phone" className="form-label form-label-required">
                Delivery Contact Phone
              </label>
              <input
                id="ship-phone"
                className={`form-input ${errors.phone ? 'is-invalid' : ''}`}
                value={shippingAddress.phone}
                onChange={(e) => {
                  setAddressEdits((p) => ({ ...p, phone: e.target.value }));
                  setErrors((p) => ({ ...p, phone: '' }));
                }}
              />
              {errors.phone && <span className="form-error">{errors.phone}</span>}
            </div>
          </div>

          <h2 style={{ fontSize: '1.0625rem', marginTop: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
            Payment Method
          </h2>

          <div className="form-grid-2" style={{ marginBottom: 'var(--space-4)' }}>
            <label
              className="card"
              style={{
                padding: 'var(--space-3)',
                cursor: 'pointer',
                borderColor: paymentMethod === 'COD' ? 'var(--color-primary)' : 'var(--color-border)',
                backgroundColor: paymentMethod === 'COD' ? 'var(--color-primary-light)' : 'var(--color-surface)',
              }}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="COD"
                checked={paymentMethod === 'COD'}
                onChange={() => setPaymentMethod('COD')}
                style={{ marginRight: '0.5rem' }}
              />
              <strong>Cash on Delivery (COD)</strong>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                Pay when your books arrive.
              </div>
            </label>

            <label
              className="card"
              style={{
                padding: 'var(--space-3)',
                cursor: 'pointer',
                borderColor: paymentMethod === 'Online' ? 'var(--color-primary)' : 'var(--color-border)',
                backgroundColor: paymentMethod === 'Online' ? 'var(--color-primary-light)' : 'var(--color-surface)',
              }}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="Online"
                checked={paymentMethod === 'Online'}
                onChange={() => setPaymentMethod('Online')}
                style={{ marginRight: '0.5rem' }}
              />
              <strong>Online Payment (Demo)</strong>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                Simulated server verification flow.
              </div>
            </label>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="order-notes" className="form-label">
              Delivery Notes (Optional)
            </label>
            <input
              id="order-notes"
              className="form-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Call before delivery"
            />
          </div>
        </form>

        <aside className="card card-padded">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: 'var(--space-4)' }}>Order Summary</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
            {items.map((item) => (
              <div
                key={item.bookId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.875rem',
                  gap: 'var(--space-2)',
                }}
              >
                <span>
                  {item.title} &times; {item.quantity}
                </span>
                <strong>{formatINR(item.effectivePrice * item.quantity)}</strong>
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
              <span>Subtotal</span>
              <span>{formatINR(totals.subtotal)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
              <span>Configured Tax ({taxRate}%)</span>
              <span>{formatINR(totals.taxAmount)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 'var(--space-3)',
                paddingTop: 'var(--space-3)',
                borderTop: '1px solid var(--color-border-strong)',
                fontSize: '1.125rem',
                fontWeight: 700,
                color: 'var(--color-primary)',
              }}
            >
              <span>Total Payable</span>
              <span>{formatINR(totals.grandTotal)}</span>
            </div>
          </div>

          <Button
            type="submit"
            form="checkout-form"
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            style={{ marginTop: 'var(--space-5)' }}
          >
            Place Order ({formatINR(totals.grandTotal)})
          </Button>
        </aside>
      </div>
    </div>
  );
}

