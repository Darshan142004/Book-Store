import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Eye, Printer } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { orderAPI } from '../../services/api';
import { formatDateTime, formatINR } from '../../utils/formatters';

export default function ManageOrders() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [sourceFilter, setSourceFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebounce(search, 200);

  useEffect(() => {
    let active = true;
    orderAPI
      .listAll({
        orderSource: sourceFilter,
        orderStatus: statusFilter,
        search: debouncedSearch,
        limit: 50,
      })
      .then(({ data }) => {
        if (active) setOrders(data.orders || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load orders.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sourceFilter, statusFilter, debouncedSearch, showToast]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Order Management</h1>
          <p className="page-subtitle">
            Process online orders, inspect POS counter sales, handle cancellations, and approve returns.
          </p>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="tabs-bar">
          {['All', 'Online', 'POS'].map((ch) => (
            <button
              key={ch}
              type="button"
              className={`tab-btn ${sourceFilter === ch ? 'is-active' : ''}`}
              onClick={() => setSourceFilter(ch)}
            >
              {ch === 'All' ? 'All Channels' : ch}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
          <div style={{ width: '240px' }}>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Order # or Invoice #..."
            />
          </div>

          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by order status"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Packed">Packed</option>
            <option value="Shipped">Shipped</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Loader label="Loading orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No orders found"
          description="No Online or POS orders match your active filter criteria."
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order / Invoice</th>
                <th>Channel</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order._id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{order.orderNumber}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {order.invoiceNumber}
                    </div>
                  </td>
                  <td>
                    <StatusBadge label={order.orderSource} />
                  </td>
                  <td>
                    <div>{order.customerId?.name || '—'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      By {order.createdBy?.name}
                    </div>
                  </td>
                  <td>{formatDateTime(order.createdAt)}</td>
                  <td style={{ fontWeight: 600 }}>{formatINR(order.grandTotal)}</td>
                  <td>
                    <div>
                      <StatusBadge label={order.paymentStatus} />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {order.paymentMethod}
                    </div>
                  </td>
                  <td>
                    <StatusBadge label={order.orderStatus} />
                  </td>
                  <td>
                    <div className="table-actions-cell">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/manage/orders/${order._id}`)}
                      >
                        <Eye size={14} />
                        Manage
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/manage/orders/${order._id}/invoice`)}
                      >
                        <Printer size={14} />
                        Invoice
                      </Button>
                    </div>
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
