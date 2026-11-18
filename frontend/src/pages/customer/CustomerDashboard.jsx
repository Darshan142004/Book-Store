import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, IndianRupee, PackageCheck, ShoppingCart, Truck } from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { orderAPI } from '../../services/api';
import { formatDate, formatINR } from '../../utils/formatters';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const { totalCount } = useCart();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    orderAPI
      .myOrders()
      .then((res) => {
        if (active) setOrders(res.data.orders || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeOrdersCount = orders.filter(
    (o) => !['Delivered', 'Cancelled'].includes(o.orderStatus)
  ).length;
  const totalSpent = orders
    .filter((o) => o.orderStatus !== 'Cancelled')
    .reduce((sum, o) => sum + o.grandTotal, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome, {user?.name}</h1>
          <p className="page-subtitle">
            Manage your shopping cart, track online deliveries, and download invoices.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Button size="sm" variant="outline" onClick={() => navigate('/catalog')}>
            <BookOpen size={15} />
            Browse Books
          </Button>
          <Button size="sm" onClick={() => navigate('/customer/cart')}>
            <ShoppingCart size={15} />
            Cart ({totalCount})
          </Button>
        </div>
      </div>

      <section className="stats-grid" aria-label="Customer overview">
        <div className="card stat-card">
          <div>
            <div className="stat-label">Total Orders</div>
            <div className="stat-value">{orders.length}</div>
            <div className="stat-meta">Online purchases</div>
          </div>
          <div className="stat-icon-box">
            <PackageCheck size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">In Progress</div>
            <div className="stat-value">{activeOrdersCount}</div>
            <div className="stat-meta">Pending to Shipped</div>
          </div>
          <div className="stat-icon-box is-warning">
            <Truck size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Items in Cart</div>
            <div className="stat-value">{totalCount}</div>
            <div className="stat-meta">Ready for checkout</div>
          </div>
          <div className="stat-icon-box">
            <ShoppingCart size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Total Spent</div>
            <div className="stat-value">{formatINR(totalSpent)}</div>
            <div className="stat-meta">Excluding cancelled orders</div>
          </div>
          <div className="stat-icon-box is-success">
            <IndianRupee size={20} />
          </div>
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
          <h2 style={{ fontSize: '1rem', fontWeight: 600 }}>Recent Orders</h2>
          <Link
            to="/customer/orders"
            style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)' }}
          >
            View all orders &rarr;
          </Link>
        </div>

        {loading ? (
          <Loader label="Loading your orders..." />
        ) : orders.length === 0 ? (
          <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
            You haven&apos;t placed an online order yet.{' '}
            <Link to="/catalog" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
              Explore the book catalogue
            </Link>
            .
          </div>
        ) : (
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 5).map((order) => (
                  <tr key={order._id}>
                    <td>
                      <Link
                        to={`/customer/orders/${order._id}`}
                        style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td style={{ fontWeight: 600 }}>{formatINR(order.grandTotal)}</td>
                    <td>
                      <StatusBadge label={order.paymentStatus} />
                    </td>
                    <td>
                      <StatusBadge label={order.orderStatus} />
                    </td>
                    <td>
                      <div className="table-actions-cell">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/customer/orders/${order._id}`)}
                        >
                          Track
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/customer/orders/${order._id}/invoice`)}
                        >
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
      </section>
    </div>
  );
}

