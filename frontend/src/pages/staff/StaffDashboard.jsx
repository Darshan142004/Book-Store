import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Boxes, ClipboardList, Receipt, Users } from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { inventoryAPI, orderAPI } from '../../services/api';
import { formatDateTime, formatINR } from '../../utils/formatters';

export default function StaffDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [lowStockBooks, setLowStockBooks] = useState([]);
  const [staffSummary, setStaffSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      orderAPI.listAll({ limit: 8 }),
      inventoryAPI.lowStock(),
      orderAPI.staffSummary(),
    ])
      .then(([ordersRes, lowRes, sumRes]) => {
        if (!active) return;
        setOrders(ordersRes.data.orders || []);
        setLowStockBooks(lowRes.data.books || []);
        setStaffSummary(sumRes.data.summary || null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const pendingOnlineOrders =
    staffSummary?.pendingOnlineOrders ??
    orders.filter(
      (o) => o.orderSource === 'Online' && ['Pending', 'Confirmed', 'Packed'].includes(o.orderStatus)
    ).length;
  const posCount =
    staffSummary?.totalPosOrders ?? orders.filter((o) => o.orderSource === 'POS').length;
  const lowStockCount = staffSummary?.lowStockCount ?? lowStockBooks.length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Staff Counter Desk &mdash; {user?.name}</h1>
          <p className="page-subtitle">
            Process walk-in POS sales, manage customer lookups, restock shelves, and fulfill orders.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Button size="sm" onClick={() => navigate('/manage/pos')}>
            <Receipt size={15} />
            New POS Sale
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/manage/customers')}>
            <Users size={15} />
            Customer Lookup
          </Button>
        </div>
      </div>

      <section className="stats-grid">
        <div className="card stat-card">
          <div>
            <div className="stat-label">POS Sales</div>
            <div className="stat-value">{posCount}</div>
            <div className="stat-meta">Completed counter bills</div>
          </div>
          <div className="stat-icon-box is-success">
            <Receipt size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Pending Online Orders</div>
            <div className="stat-value">{pendingOnlineOrders}</div>
            <div className="stat-meta">Need packing or dispatch</div>
          </div>
          <div className="stat-icon-box">
            <ClipboardList size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Low Stock Alerts</div>
            <div className="stat-value">{lowStockCount}</div>
            <div className="stat-meta">Needs restock review</div>
          </div>
          <div className="stat-icon-box is-warning">
            <AlertTriangle size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Quick Access</div>
            <div style={{ marginTop: '0.4rem' }}>
              <Button size="sm" variant="secondary" onClick={() => navigate('/manage/inventory')}>
                <Boxes size={14} />
                Restock Inventory
              </Button>
            </div>
          </div>
          <div className="stat-icon-box">
            <Boxes size={20} />
          </div>
        </div>
      </section>

      {loading ? (
        <Loader label="Loading counter workspace..." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5)' }}>
          <section className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 'var(--space-4) var(--space-5)',
                borderBottom: '1px solid var(--color-border)',
              }}
            >
              <h2 style={{ fontSize: '1rem' }}>Recent Orders</h2>
              <Link to="/manage/orders" style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}>
                Manage all &rarr;
              </Link>
            </div>
            <div className="table-wrapper" style={{ border: 'none' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Source</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 6).map((order) => (
                    <tr key={order._id}>
                      <td>
                        <Link
                          to={`/manage/orders/${order._id}`}
                          style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                        >
                          {order.orderNumber}
                        </Link>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {formatDateTime(order.createdAt)}
                        </div>
                      </td>
                      <td>
                        <StatusBadge label={order.orderSource} />
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatINR(order.grandTotal)}</td>
                      <td>
                        <StatusBadge label={order.orderStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 'var(--space-4) var(--space-5)',
                borderBottom: '1px solid var(--color-border)',
              }}
            >
              <h2 style={{ fontSize: '1rem' }}>Low Stock Titles</h2>
              <Link to="/manage/inventory" style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}>
                Restock &rarr;
              </Link>
            </div>
            {lowStockBooks.length === 0 ? (
              <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                All active titles are above low-stock thresholds.
              </div>
            ) : (
              <div className="table-wrapper" style={{ border: 'none' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Book</th>
                      <th>Stock</th>
                      <th>Threshold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStockBooks.slice(0, 6).map((b) => (
                      <tr key={b._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{b.title}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{b.isbn}</div>
                        </td>
                        <td>
                          <StatusBadge label={b.stockQuantity <= 0 ? 'Out of Stock' : 'Low Stock'} />{' '}
                          <strong style={{ marginLeft: '0.35rem' }}>{b.stockQuantity}</strong>
                        </td>
                        <td>{b.lowStockThreshold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

