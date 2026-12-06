import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardList,
  History,
  IndianRupee,
  Plus,
  Receipt,
  Users,
} from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { auditAPI, orderAPI, reportAPI } from '../../services/api';
import { formatDateTime, formatINR } from '../../utils/formatters';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [lowStockBooks, setLowStockBooks] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      reportAPI.summary(),
      orderAPI.listAll({ limit: 6 }),
      reportAPI.lowStock(),
      auditAPI.list({ limit: 6 }),
    ])
      .then(([sumRes, ordRes, lowRes, auditRes]) => {
        if (!active) return;
        setSummary(sumRes.data.summary);
        setRecentOrders(ordRes.data.orders || []);
        setLowStockBooks(lowRes.data.books || []);
        setRecentActivity(auditRes.data.logs || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) return <Loader label="Loading bookstore executive summary..." fullPage />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Dashboard</h1>
          <p className="page-subtitle">
            Unified Bookstore overview across Online sales, Walk-in POS billing, and inventory.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Button size="sm" onClick={() => navigate('/manage/books/new')}>
            <Plus size={15} />
            Add Book
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/manage/pos')}>
            <Receipt size={15} />
            POS Counter
          </Button>
          <Button size="sm" variant="secondary" onClick={() => navigate('/manage/reports')}>
            <BarChart3 size={15} />
            Sales Reports
          </Button>
        </div>
      </div>

      <section className="stats-grid">
        <div className="card stat-card">
          <div>
            <div className="stat-label">Total Sales Revenue</div>
            <div className="stat-value">{formatINR(summary?.totalSales || 0)}</div>
            <div className="stat-meta">
              Online {formatINR(summary?.onlineSales || 0)} &middot; POS{' '}
              {formatINR(summary?.posSales || 0)}
            </div>
          </div>
          <div className="stat-icon-box is-success">
            <IndianRupee size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Active Orders</div>
            <div className="stat-value">{summary?.totalOrders || 0}</div>
            <div className="stat-meta">
              {summary?.onlineOrders || 0} Online &middot; {summary?.posOrders || 0} POS
            </div>
          </div>
          <div className="stat-icon-box">
            <ClipboardList size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Active Catalogue</div>
            <div className="stat-value">{summary?.totalBooks || 0}</div>
            <div className="stat-meta">
              Stock Value: {formatINR(summary?.inventoryValue || 0)}
            </div>
          </div>
          <div className="stat-icon-box">
            <BookOpen size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Customers &amp; Staff</div>
            <div className="stat-value">{summary?.totalCustomers || 0}</div>
            <div className="stat-meta">
              {summary?.totalStaff || 0} staff/admin &middot; {summary?.totalUsers || 0} users
            </div>
          </div>
          <div className="stat-icon-box">
            <Users size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Low Stock Books</div>
            <div className="stat-value">{summary?.lowStockCount || 0}</div>
            <div className="stat-meta">{summary?.pendingOrders || 0} pending orders</div>
          </div>
          <div className="stat-icon-box is-warning">
            <AlertTriangle size={20} />
          </div>
        </div>
      </section>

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
            <h2 style={{ fontSize: '1rem' }}>Recent Orders (Online &amp; POS)</h2>
            <Link to="/manage/orders" style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}>
              View all &rarr;
            </Link>
          </div>
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Channel</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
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
            <h2 style={{ fontSize: '1rem' }}>Low Stock Watchlist</h2>
            <Link to="/manage/inventory" style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}>
              Inventory &rarr;
            </Link>
          </div>
          {lowStockBooks.length === 0 ? (
            <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--color-text-muted)' }}>
              No low-stock alerts right now.
            </div>
          ) : (
            <div className="table-wrapper" style={{ border: 'none' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Book Title</th>
                    <th>Stock</th>
                    <th>Threshold</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockBooks.slice(0, 6).map((b) => (
                    <tr key={b._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{b.title}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {b.categoryId?.name || '—'}
                        </div>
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

      <section className="card" style={{ marginTop: 'var(--space-5)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: 'var(--space-4) var(--space-5)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <History size={17} color="var(--color-primary)" />
            <h2 style={{ fontSize: '1rem' }}>Recent Activity</h2>
          </div>
          <Link to="/manage/audit-logs" style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}>
            Full Audit Log &rarr;
          </Link>
        </div>
        {recentActivity.length === 0 ? (
          <div style={{ padding: 'var(--space-5)', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            No recent system activity logged yet.
          </div>
        ) : (
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Actor</th>
                  <th>Details</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {recentActivity.map((log) => (
                  <tr key={log._id}>
                    <td>
                      <code style={{ fontSize: '0.8125rem' }}>{log.action}</code>
                    </td>
                    <td>
                      <StatusBadge label={log.entityType} />
                    </td>
                    <td>
                      {log.performedBy?.name || 'System'}{' '}
                      <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        ({log.performedByRole})
                      </span>
                    </td>
                    <td>{log.details || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

