import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PackageCheck } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { orderAPI } from '../../services/api';
import { formatDate, formatINR } from '../../utils/formatters';

const STATUS_TABS = ['All', 'Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState('All');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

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

  const visibleOrders = useMemo(() => {
    if (activeTab === 'All') return orders;
    return orders.filter((o) => o.orderStatus === activeTab);
  }, [orders, activeTab]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Orders</h1>
          <p className="page-subtitle">
            Track order status, verify pending online payments, and print invoices.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/catalog')}>
          Shop More Books
        </Button>
      </div>

      <div className="toolbar-row">
        <div className="tabs-bar" role="tablist" aria-label="Filter orders by status">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`tab-btn ${activeTab === tab ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Loader label="Loading your orders..." />
      ) : visibleOrders.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="No orders in this view"
          description="Your matching online bookstore orders will appear here."
          actionLabel="Browse Books"
          onAction={() => navigate('/catalog')}
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Invoice #</th>
                <th>Date</th>
                <th>Items</th>
                <th>Grand Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => (
                <tr key={order._id}>
                  <td>
                    <Link
                      to={`/customer/orders/${order._id}`}
                      style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                    >
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td>{order.invoiceNumber}</td>
                  <td>{formatDate(order.createdAt)}</td>
                  <td>{order.items.reduce((s, i) => s + i.quantity, 0)} book(s)</td>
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
                        Details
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
    </div>
  );
}

