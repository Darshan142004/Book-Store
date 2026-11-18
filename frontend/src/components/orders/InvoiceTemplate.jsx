import { formatDateTime, formatINR } from '../../utils/formatters';
import StatusBadge from '../common/StatusBadge';
import './Invoice.css';

export default function InvoiceTemplate({ order, storeConfig }) {
  if (!order) return null;

  const storeName = storeConfig?.storeName || 'PageTurner Bookstore';
  const storeAddress = storeConfig?.storeAddress || '12 College Road, Academic Enclave, Bengaluru';
  const storePhone = storeConfig?.storePhone || '';
  const storeGstin = storeConfig?.storeGstin || '';

  return (
    <div className="invoice-sheet card">
      <header className="invoice-header">
        <div>
          <h1 className="invoice-store-name">{storeName}</h1>
          <p className="invoice-store-meta">{storeAddress}</p>
          {storePhone && <p className="invoice-store-meta">Phone: {storePhone}</p>}
          {storeGstin && <p className="invoice-store-meta">Tax Reg: {storeGstin}</p>}
        </div>

        <div className="invoice-meta-right">
          <div className="invoice-heading">TAX INVOICE</div>
          <div className="invoice-ref-line">
            <span>Invoice No:</span> <strong>{order.invoiceNumber}</strong>
          </div>
          <div className="invoice-ref-line">
            <span>Order No:</span> <strong>{order.orderNumber}</strong>
          </div>
          <div className="invoice-ref-line">
            <span>Date:</span> {formatDateTime(order.createdAt)}
          </div>
          <div className="invoice-ref-line">
            <span>Channel:</span> <StatusBadge label={order.orderSource} />
          </div>
        </div>
      </header>

      <section className="invoice-parties">
        <div>
          <div className="invoice-party-label">Billed To</div>
          <div className="invoice-party-name">{order.customerId?.name || 'Customer'}</div>
          {order.customerId?.phone && (
            <div className="invoice-party-meta">Phone: {order.customerId.phone}</div>
          )}
          {order.customerId?.email && (
            <div className="invoice-party-meta">Email: {order.customerId.email}</div>
          )}
          {order.shippingAddress && (
            <div className="invoice-party-meta">
              Ship to: {order.shippingAddress.street}, {order.shippingAddress.city},{' '}
              {order.shippingAddress.state} - {order.shippingAddress.postalCode}
            </div>
          )}
        </div>

        <div className="invoice-payment-box">
          <div className="invoice-party-label">Payment &amp; Status</div>
          <div className="invoice-party-meta">
            Method: <strong>{order.paymentMethod}</strong>
          </div>
          <div className="invoice-party-meta" style={{ marginTop: '0.25rem' }}>
            Payment: <StatusBadge label={order.paymentStatus} />
          </div>
          <div className="invoice-party-meta" style={{ marginTop: '0.25rem' }}>
            Order Status: <StatusBadge label={order.orderStatus} />
          </div>
          {order.paymentReference && (
            <div className="invoice-party-meta" style={{ marginTop: '0.25rem' }}>
              Ref: {order.paymentReference}
            </div>
          )}
          {order.paymentSimulated && (
            <div className="invoice-sim-note">Simulated academic payment verification</div>
          )}
        </div>
      </section>

      <div className="invoice-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Book Title &amp; Author</th>
              <th>ISBN</th>
              <th style={{ textAlign: 'right' }}>Unit Price</th>
              <th style={{ textAlign: 'center' }}>Qty</th>
              <th style={{ textAlign: 'right' }}>Line Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, idx) => (
              <tr key={`${item.bookId}-${idx}`}>
                <td>{idx + 1}</td>
                <td>
                  <div style={{ fontWeight: 600 }}>{item.titleSnapshot}</div>
                  {item.authorSnapshot && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {item.authorSnapshot}
                    </div>
                  )}
                  {item.returnedQuantity > 0 && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-warning-text)' }}>
                      Returned: {item.returnedQuantity} unit(s)
                    </div>
                  )}
                </td>
                <td>{item.isbnSnapshot || '—'}</td>
                <td style={{ textAlign: 'right' }}>{formatINR(item.unitPrice)}</td>
                <td style={{ textAlign: 'center' }}>{item.quantity}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>
                  {formatINR(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="invoice-summary-row">
        <div className="invoice-notes">
          {order.notes && (
            <>
              <div className="invoice-party-label">Order Notes</div>
              <p>{order.notes}</p>
            </>
          )}
          <p className="invoice-footer-disclaimer">
            Currency: INR (&#8377;) &middot; Processed by {order.createdBy?.name || 'System'} (
            {order.createdBy?.role || 'user'}).
          </p>
        </div>

        <div className="invoice-totals-box">
          <div className="invoice-total-line">
            <span>Subtotal</span>
            <span>{formatINR(order.subtotal)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="invoice-total-line">
              <span>Discount</span>
              <span>- {formatINR(order.discountAmount)}</span>
            </div>
          )}
          <div className="invoice-total-line">
            <span>Configured Tax ({order.taxRate}%)</span>
            <span>{formatINR(order.taxAmount)}</span>
          </div>
          <div className="invoice-total-line is-grand">
            <span>Grand Total</span>
            <span>{formatINR(order.grandTotal)}</span>
          </div>
        </div>
      </section>
    </div>
  );
}

