import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Printer, RotateCcw, X, XCircle } from 'lucide-react';
import Button from '../../components/common/Button';
import ConfirmModal from '../../components/common/ConfirmModal';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../hooks/useToast';
import { orderAPI } from '../../services/api';
import { formatDateTime, formatINR, getApiErrorMessage } from '../../utils/formatters';

export default function ManageOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nextStatus, setNextStatus] = useState('');
  const [markCodPaid, setMarkCodPaid] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [cancelModal, setCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [inspectReturn, setInspectReturn] = useState(null);
  const [itemConditions, setItemConditions] = useState({});
  const [staffNotes, setStaffNotes] = useState('');
  const [processingReturn, setProcessingReturn] = useState(false);

  const [walkInReturnModal, setWalkInReturnModal] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [returnReason, setReturnReason] = useState('');

  useEffect(() => {
    let active = true;
    orderAPI
      .getById(id)
      .then(({ data }) => {
        if (!active) return;
        setOrder(data.order);
        setNextStatus(data.order.orderStatus);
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

  if (loading) return <Loader label="Loading order..." fullPage />;
  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="The requested order does not exist."
        actionLabel="Back to Orders"
        onAction={() => navigate('/manage/orders')}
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
  const canCreateReturn =
    order.orderStatus === 'Delivered' &&
    order.items.some((item) => getMaxReturnable(item) > 0);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    setUpdatingStatus(true);
    try {
      const { data } = await orderAPI.updateStatus(order._id, {
        orderStatus: nextStatus,
        markPaid: markCodPaid,
      });
      setOrder(data.order);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to update status.'), 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    try {
      const { data } = await orderAPI.cancel(order._id, {
        reason: 'Cancelled by store staff',
      });
      setOrder(data.order);
      setCancelModal(false);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to cancel order.'), 'error');
    } finally {
      setCancelling(false);
    }
  };

  const openInspectReturn = (ret) => {
    const initialConditions = {};
    for (const item of ret.items) {
      initialConditions[item.bookId] = 'Resalable';
    }
    setItemConditions(initialConditions);
    setStaffNotes('');
    setInspectReturn(ret);
  };

  const handleProcessReturn = async (action) => {
    if (!inspectReturn) return;
    setProcessingReturn(true);
    try {
      const { data } = await orderAPI.processReturn(order._id, inspectReturn._id, {
        action,
        itemConditions,
        staffNotes,
      });
      setOrder(data.order);
      setInspectReturn(null);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to process return.'), 'error');
    } finally {
      setProcessingReturn(false);
    }
  };

  const handleCreateReturn = async (e) => {
    e.preventDefault();
    const selectedItems = Object.entries(returnQuantities)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([bookId, qty]) => ({ bookId, quantity: Number(qty) }));

    if (selectedItems.length === 0 || returnReason.trim().length < 5) {
      showToast('Select quantities and provide a return reason.', 'error');
      return;
    }

    setProcessingReturn(true);
    try {
      const { data } = await orderAPI.requestReturn(order._id, {
        items: selectedItems,
        reason: returnReason,
      });
      setOrder(data.order);
      setWalkInReturnModal(false);
      showToast('Return request created. Inspect items below to complete restock/refund.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to create return.'), 'error');
    } finally {
      setProcessingReturn(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => navigate('/manage/orders')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          background: 'transparent',
          border: 'none',
          color: 'var(--color-text-secondary)',
          cursor: 'pointer',
          marginBottom: 'var(--space-4)',
          padding: 0,
        }}
      >
        <ArrowLeft size={15} />
        Back to Orders
      </button>

      <div className="page-header">
        <div>
          <h1 className="page-title">
            {order.orderNumber} <StatusBadge label={order.orderSource} />
          </h1>
          <p className="page-subtitle">
            Invoice {order.invoiceNumber} &middot; {formatDateTime(order.createdAt)} &middot; Created
            by {order.createdBy?.name} ({order.createdBy?.role})
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/manage/orders/${order._id}/invoice`)}
          >
            <Printer size={15} />
            Print Invoice
          </Button>
          {canCancel && (
            <Button size="sm" variant="danger" onClick={() => setCancelModal(true)}>
              <XCircle size={15} />
              Cancel Order
            </Button>
          )}
          {canCreateReturn && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const init = {};
                order.items.forEach((i) => {
                  init[i.bookId] = 0;
                });
                setReturnQuantities(init);
                setReturnReason('');
                setWalkInReturnModal(true);
              }}
            >
              <RotateCcw size={15} />
              Initiate Return
            </Button>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 'var(--space-5)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div className="card card-padded">
          <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>Customer &amp; Payment</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.875rem' }}>
            <div>
              Customer: <strong>{order.customerId?.name}</strong> ({order.customerId?.customerType})
            </div>
            <div>
              Contact: {order.customerId?.phone || '—'} &middot; {order.customerId?.email || '—'}
            </div>
            <div>
              Payment: <strong>{order.paymentMethod}</strong> &middot;{' '}
              <StatusBadge label={order.paymentStatus} />
            </div>
            <div>
              Status: <StatusBadge label={order.orderStatus} />
            </div>
            <div style={{ fontSize: '1.0625rem', fontWeight: 700, color: 'var(--color-primary)', marginTop: '0.25rem' }}>
              Grand Total: {formatINR(order.grandTotal)}
            </div>
          </div>
        </div>

        <div className="card card-padded">
          <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>Update Order Status</h2>
          {order.orderStatus === 'Cancelled' ? (
            <div className="alert alert-danger">
              <span>Cancelled orders are locked and stock has been restored.</span>
            </div>
          ) : (
            <form onSubmit={handleStatusUpdate}>
              <div className="form-group">
                <label htmlFor="ord-status-select" className="form-label">
                  Order Status
                </label>
                <select
                  id="ord-status-select"
                  className="form-select"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                >
                  <option value="Pending">Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Packed">Packed</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                </select>
              </div>
              {order.paymentMethod === 'COD' && order.paymentStatus === 'Pending' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', marginBottom: 'var(--space-3)' }}>
                  <input
                    type="checkbox"
                    checked={markCodPaid}
                    onChange={(e) => setMarkCodPaid(e.target.checked)}
                  />
                  <span>Mark COD payment as Paid when Delivered</span>
                </label>
              )}
              <Button type="submit" size="sm" loading={updatingStatus}>
                Update Status
              </Button>
            </form>
          )}
        </div>
      </div>

      <div className="table-wrapper" style={{ marginBottom: 'var(--space-5)' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Book Title</th>
              <th>ISBN</th>
              <th>Unit Price</th>
              <th>Qty</th>
              <th>Returned Qty</th>
              <th>Line Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, idx) => (
              <tr key={`${item.bookId}-${idx}`}>
                <td style={{ fontWeight: 600 }}>{item.titleSnapshot}</td>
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
          <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)' }}>
            Returns &amp; Refund Workflow
          </h2>
          {order.returns.map((ret) => (
            <div
              key={ret._id}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 'var(--space-3)',
                padding: 'var(--space-3) var(--space-4)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                marginBottom: 'var(--space-2)',
              }}
            >
              <div style={{ fontSize: '0.875rem' }}>
                <div>
                  <strong>{ret.returnNumber}</strong> &middot; <StatusBadge label={ret.status} />
                </div>
                <div style={{ color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                  Reason: {ret.reason} &middot; Refund: {formatINR(ret.refundAmount)}
                </div>
              </div>
              {ret.status === 'Requested' && (
                <Button size="sm" onClick={() => openInspectReturn(ret)}>
                  Inspect &amp; Process
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={cancelModal}
        title="Cancel Order"
        message={`Cancel ${order.orderNumber} and restore stock to inventory?`}
        confirmLabel="Cancel Order"
        loading={cancelling}
        onConfirm={handleCancel}
        onCancel={() => setCancelModal(false)}
      />

      {inspectReturn && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel">
            <div className="modal-header">
              <h2 className="modal-title">Inspect Return {inspectReturn.returnNumber}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setInspectReturn(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="form-hint" style={{ marginBottom: 'var(--space-4)' }}>
                Resalable books are returned to sellable stock. Damaged books are logged in
                InventoryTransactions without increasing sellable stock.
              </p>

              {inspectReturn.items.map((item) => (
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
                      Qty: {item.quantity}
                    </div>
                  </div>
                  <select
                    className="form-select"
                    style={{ width: '160px' }}
                    value={itemConditions[item.bookId] || 'Resalable'}
                    onChange={(e) =>
                      setItemConditions((prev) => ({ ...prev, [item.bookId]: e.target.value }))
                    }
                  >
                    <option value="Resalable">Resalable (Restock)</option>
                    <option value="Damaged">Damaged (No Restock)</option>
                  </select>
                </div>
              ))}

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="ret-staff-notes" className="form-label">
                  Inspection Notes
                </label>
                <input
                  id="ret-staff-notes"
                  className="form-input"
                  value={staffNotes}
                  onChange={(e) => setStaffNotes(e.target.value)}
                  placeholder="Condition verification & refund notes..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <Button
                variant="danger"
                loading={processingReturn}
                onClick={() => handleProcessReturn('Reject')}
              >
                Reject Return
              </Button>
              <Button
                variant="success"
                loading={processingReturn}
                onClick={() => handleProcessReturn('Complete')}
              >
                <Check size={15} />
                Complete Return &amp; Refund
              </Button>
            </div>
          </div>
        </div>
      )}

      {walkInReturnModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel">
            <div className="modal-header">
              <h2 className="modal-title">Initiate Delivered Order Return</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setWalkInReturnModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateReturn}>
              <div className="modal-body">
                {order.items.map((item) => {
                  const maxQty = getMaxReturnable(item);
                  if (maxQty <= 0) return null;
                  return (
                    <div
                      key={item.bookId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 'var(--space-3)',
                      }}
                    >
                      <span style={{ fontSize: '0.875rem' }}>
                        <strong>{item.titleSnapshot}</strong> (max {maxQty})
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={maxQty}
                        className="form-input"
                        style={{ width: '80px' }}
                        value={returnQuantities[item.bookId] ?? 0}
                        onChange={(e) =>
                          setReturnQuantities((p) => ({
                            ...p,
                            [item.bookId]: Math.min(maxQty, Math.max(0, Number(e.target.value))),
                          }))
                        }
                      />
                    </div>
                  );
                })}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="staff-ret-reason" className="form-label form-label-required">
                    Return Reason
                  </label>
                  <textarea
                    id="staff-ret-reason"
                    className="form-textarea"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <Button type="button" variant="secondary" onClick={() => setWalkInReturnModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={processingReturn}>
                  Create Return
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
