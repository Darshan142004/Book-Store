import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Printer } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { orderAPI } from '../../services/api';
import { formatDate, formatINR } from '../../utils/formatters';

export default function BillingInvoices() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebounce(search, 200);

  useEffect(() => {
    let active = true;
    orderAPI
      .listAll({
        search: debouncedSearch,
        paymentStatus: paymentFilter,
        limit: 50,
      })
      .then(({ data }) => {
        if (active) setOrders(data.orders || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load billing ledger.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, paymentFilter, showToast]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Billing &amp; Invoices</h1>
          <p className="page-subtitle">
            Audit itemized INR bills, tax snapshots, payment methods, and print customer invoices.
          </p>
        </div>
      </div>

      <div className="toolbar-row">
        <div style={{ width: '100%', maxWidth: '320px' }}>
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search invoice # or order #..."
          />
        </div>

        <div className="tabs-bar">
          {['All', 'Paid', 'Pending', 'Refund Pending', 'Partially Refunded', 'Refunded'].map((st) => (
            <button
              key={st}
              type="button"
              className={`tab-btn ${paymentFilter === st ? 'is-active' : ''}`}
              onClick={() => setPaymentFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Loader label="Loading invoices..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No invoices found"
          description="Invoices generated from online and POS orders will appear here."
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Order #</th>
                <th>Channel</th>
                <th>Customer</th>
                <th>Subtotal</th>
                <th>Tax</th>
                <th>Grand Total</th>
                <th>Payment</th>
                <th>Print</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order._id}>
                  <td style={{ fontWeight: 600 }}>{order.invoiceNumber}</td>
                  <td>
                    <Link
                      to={`/manage/orders/${order._id}`}
                      style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                    >
                      {order.orderNumber}
                    </Link>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {formatDate(order.createdAt)}
                    </div>
                  </td>
                  <td>
                    <StatusBadge label={order.orderSource} />
                  </td>
                  <td>{order.customerId?.name || '—'}</td>
                  <td>{formatINR(order.subtotal)}</td>
                  <td>
                    {formatINR(order.taxAmount)}{' '}
                    <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      ({order.taxRate}%)
                    </span>
                  </td>
                  <td style={{ fontWeight: 700 }}>{formatINR(order.grandTotal)}</td>
                  <td>
                    <div>
                      <StatusBadge label={order.paymentStatus} />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {order.paymentMethod}
                    </div>
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/manage/orders/${order._id}/invoice`)}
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
      )}
    </div>
  );
}
