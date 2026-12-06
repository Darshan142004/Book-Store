import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Printer,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import Button from '../../components/common/Button';
import ConfirmModal from '../../components/common/ConfirmModal';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../hooks/useToast';
import { orderAPI } from '../../services/api';
import { formatDateTime, formatINR, getApiErrorMessage } from '../../utils/formatters';

const TIMELINE_STEPS = ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];

export default function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  useEffect(() => {
    let active = true;
    orderAPI
      .getById(id)
      .then(({ data }) => {
        if (active) setOrder(data.order);
      })
      .catch(() => {
        if (active) setOrder(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <Loader label="Loading order details..." fullPage />;

  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="The requested order could not be loaded."
        actionLabel="Back to My Orders"
        onAction={() => navigate('/customer/orders')}
      />
    );
  }

  const pendingReturnQtyByBook = {};
  for (const ret of order.returns || []) {
    if (ret.status === 'Requested' || ret.status === 'Approved') {
      for (const ri of ret.items || []) {
        pendingReturnQtyByBook[ri.bookId] =
          (pendingReturnQtyByBook[ri.bookId] || 0) + ri.quantity;
      }
    }
  }

  const getMaxReturnable = (item) =>
    Math.max(0, item.quantity - item.returnedQuantity - (pendingReturnQtyByBook[item.bookId] || 0));

  const canCancel = ['Pending', 'Confirmed', 'Packed'].includes(order.orderStatus);
  const canVerifyOnlinePayment =
    order.orderSource === 'Online' &&
    order.paymentMethod === 'Online' &&
    order.paymentStatus === 'Pending' &&
    order.orderStatus !== 'Cancelled';
  const canRequestReturn =
    order.orderStatus === 'Delivered' &&
    order.items.some((item) => getMaxReturnable(item) > 0);

  const currentStepIdx = TIMELINE_STEPS.indexOf(order.orderStatus);

  const handleVerifyPayment = async () => {
    setVerifying(true);
    try {
      const { data } = await orderAPI.verifyPayment(order._id, {
        verificationToken: order.paymentVerificationToken,
        outcome: 'SUCCESS',
      });
      setOrder(data.order);
      showToast('Simulated online payment verified.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Payment verification failed.'), 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleCancelOrder = async () => {
    setCancelling(true);
    try {
      const { data } = await orderAPI.cancel(order._id, { reason: 'Cancelled by customer' });
      setOrder(data.order);
      setCancelModalOpen(false);
      showToast('Order cancelled and stock restored.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to cancel order.'), 'error');
    } finally {
      setCancelling(false);
    }
  };

  const openReturnModal = () => {
    const initial = {};
    for (const item of order.items) {
      initial[item.bookId] = 0;
    }
    setReturnQuantities(initial);
    setReturnReason('');
    setReturnModalOpen(true);
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    const selectedItems = Object.entries(returnQuantities)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([bookId, qty]) => ({ bookId, quantity: Number(qty) }));

    if (selectedItems.length === 0) {
      showToast('Select at least 1 unit to return.', 'error');
      return;
    }
    if (returnReason.trim().length < 5) {
      showToast('Please provide a reason (at least 5 characters).', 'error');
      return;
    }

    setSubmittingReturn(true);
    try {
      const { data } = await orderAPI.requestReturn(order._id, {
        items: selectedItems,
        reason: returnReason,
      });
      setOrder(data.order);
      setReturnModalOpen(false);
      showToast('Return request submitted for store review.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to submit return request.'), 'error');
    } finally {
      setSubmittingReturn(false);
    }
  };

  return (
    <div>
      <Link
        to="/customer/orders"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.875rem',
          color: 'var(--color-text-secondary)',
          marginBottom: 'var(--space-4)',
        }}
      >
        <ArrowLeft size={15} />
        Back to My Orders
      </Link>

      <div className="page-header">
        <div>
          <h1 className="page-title">Order {order.orderNumber}</h1>
          <p className="page-subtitle">
            Invoice {order.invoiceNumber} &middot; Placed {formatDateTime(order.createdAt)}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          {canVerifyOnlinePayment && (
            <Button size="sm" variant="success" loading={verifying} onClick={handleVerifyPayment}>
              <CreditCard size={15} />
              Verify Simulated Payment
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/customer/orders/${order._id}/invoice`)}
          >
            <Printer size={15} />
            Print Invoice
          </Button>
          {canCancel && (
            <Button size="sm" variant="danger" onClick={() => setCancelModalOpen(true)}>
              <XCircle size={15} />
              Cancel Order
            </Button>
          )}
          {canRequestReturn && (
            <Button size="sm" variant="secondary" onClick={openReturnModal}>
              <RotateCcw size={15} />
              Request Return
            </Button>
          )}
        </div>
      </div>

      {/* Order Status Timeline */}
      {order.orderStatus !== 'Cancelled' ? (
        <div className="card card-padded" style={{ marginBottom: 'var(--space-5)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', justifyContent: 'space-between' }}>
            {TIMELINE_STEPS.map((step, index) => {
              const reached = index <= currentStepIdx;
              return (
                <div
                  key={step}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.875rem',
                    fontWeight: reached ? 600 : 400,
                    color: reached ? 'var(--color-success-text)' : 'var(--color-text-muted)',
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>{step}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="alert alert-danger" style={{ marginBottom: 'var(--space-5)' }}>
          <XCircle size={17} />
          <span>
            This order was cancelled{order.cancelReason ? `: ${order.cancelReason}` : '.'}
          </span>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 'var(--space-5)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div className="card card-padded">
          <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>Payment &amp; Billing</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.875rem' }}>
            <div>
              Method: <strong>{order.paymentMethod}</strong>
            </div>
            <div>
              Payment Status: <StatusBadge label={order.paymentStatus} />
            </div>
            <div>
              Order Status: <StatusBadge label={order.orderStatus} />
            </div>
            <div>
              Subtotal: {formatINR(order.subtotal)} &middot; Tax ({order.taxRate}%):{' '}
              {formatINR(order.taxAmount)}
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-primary)' }}>
              Grand Total: {formatINR(order.grandTotal)}
            </div>
          </div>
        </div>

        <div className="card card-padded">
          <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>Shipping Details</h2>
          {order.shippingAddress ? (
            <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
              <div>{order.shippingAddress.street}</div>
              <div>
                {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                {order.shippingAddress.postalCode}
              </div>
              <div>Phone: {order.shippingAddress.phone}</div>
            </div>
          ) : (
            <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
              Counter pickup order.
            </p>
          )}
        </div>
      </div>

      <div className="table-wrapper" style={{ marginBottom: 'var(--space-5)' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Book</th>
              <th>ISBN</th>
              <th>Unit Price</th>
              <th>Qty</th>
              <th>Returned</th>
              <th>Line Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, idx) => (
              <tr key={`${item.bookId}-${idx}`}>
                <td>
                  <div style={{ fontWeight: 600 }}>{item.titleSnapshot}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    {item.authorSnapshot}
                  </div>
                </td>
                <td>{item.isbnSnapshot}</td>
                <td>{formatINR(item.unitPrice)}</td>
                <td>{item.quantity}</td>
                <td>{item.returnedQuantity}</td>
                <td style={{ fontWeight: 600 }}>{formatINR(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {order.returns && order.returns.length > 0 && (
        <div className="card card-padded">
          <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>Return Requests</h2>
          {order.returns.map((ret) => (
            <div
              key={ret._id}
              style={{
                padding: 'var(--space-3)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                marginBottom: 'var(--space-2)',
                fontSize: '0.875rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{ret.returnNumber}</strong>
                <StatusBadge label={ret.status} />
              </div>
              <div style={{ color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                Reason: {ret.reason} &middot; Refund: {formatINR(ret.refundAmount)}
              </div>
              {ret.staffNotes && (
                <div style={{ color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                  Store Note: {ret.staffNotes}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={cancelModalOpen}
        title="Cancel Order"
        message={`Are you sure you want to cancel ${order.orderNumber}? Stock will be restored automatically.`}
        confirmLabel="Confirm Cancellation"
        loading={cancelling}
        onConfirm={handleCancelOrder}
        onCancel={() => setCancelModalOpen(false)}
      />

      {returnModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel">
            <div className="modal-header">
              <h2 className="modal-title">Request Return</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setReturnModalOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitReturn}>
              <div className="modal-body">
                {order.items.map((item) => {
                  const maxReturnable = getMaxReturnable(item);
                  if (maxReturnable <= 0) return null;
                  return (
                    <div
                      key={item.bookId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 'var(--space-3)',
                        marginBottom: 'var(--space-3)',
                      }}
                    >
                      <div style={{ fontSize: '0.875rem' }}>
                        <strong>{item.titleSnapshot}</strong>
                        <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>
                          Max returnable: {maxReturnable}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={maxReturnable}
                        className="form-input"
                        style={{ width: '80px' }}
                        value={returnQuantities[item.bookId] ?? 0}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({
                            ...prev,
                            [item.bookId]: Math.min(maxReturnable, Math.max(0, Number(e.target.value))),
                          }))
                        }
                      />
                    </div>
                  );
                })}

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="ret-reason" className="form-label form-label-required">
                    Return Reason
                  </label>
                  <textarea
                    id="ret-reason"
                    className="form-textarea"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Explain why you are returning these books..."
                  />
                </div>
              </div>
              <div className="modal-footer">
                <Button type="button" variant="secondary" onClick={() => setReturnModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={submittingReturn}>
                  Submit Return Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
