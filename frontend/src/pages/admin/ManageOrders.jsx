import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ClipboardList, Eye, Printer } from 'lucide-react';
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
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const initialSource = searchParams.get('source');
  const [orders, setOrders] = useState([]);
  const [sourceFilter, setSourceFilter] = useState(
    initialSource && ['Online', 'POS'].includes(initialSource) ? initialSource : 'All'
  );
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebounce(search, 200);

  useEffect(() => {
    let active = true;
    orderAPI
      .listAll({
        orderSource: sourceFilter,
        orderStatus: statusFilter,
        search: debouncedSearch,
        page,
        limit: 20,
      })
      .then(({ data }) => {
        if (!active) return;
        setOrders(data.orders || []);
        setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 });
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
  }, [sourceFilter, statusFilter, debouncedSearch, page, showToast]);

  const handleSourceChange = (ch) => {
    setSourceFilter(ch);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (ch === 'All') {
      next.delete('source');
    } else {
      next.set('source', ch);
    }
    setSearchParams(next, { replace: true });
  };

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
              onClick={() => handleSourceChange(ch)}
            >
              {ch === 'All' ? 'All Channels' : ch}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
          <div style={{ width: '240px' }}>
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Order # or Invoice #..."
            />
          </div>

          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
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

      {!loading && pagination.totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 'var(--space-3)',
            marginTop: 'var(--space-5)',
          }}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft size={16} />
            Previous
          </Button>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
            Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong>
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <ChevronRight size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}
