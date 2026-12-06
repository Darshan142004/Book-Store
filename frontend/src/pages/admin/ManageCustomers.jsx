import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, UserPlus, Users, X } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { customerAPI } from '../../services/api';
import { formatDate, formatINR, getApiErrorMessage } from '../../utils/formatters';

export default function ManageCustomers() {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebounce(search, 200);

  const [walkInModal, setWalkInModal] = useState(false);
  const [walkInForm, setWalkInForm] = useState({ name: '', phone: '', email: '' });
  const [savingWalkIn, setSavingWalkIn] = useState(false);

  const [detailData, setDetailData] = useState(null);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    customerAPI
      .list({
        search: debouncedSearch,
        customerType: typeFilter,
      })
      .then(({ data }) => {
        if (active) setCustomers(data.customers || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load customers.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, typeFilter, reloadTick, showToast]);

  const loadCustomers = () => setReloadTick((t) => t + 1);

  const handleRegisterWalkIn = async (e) => {
    e.preventDefault();
    if (!walkInForm.name.trim() || (!walkInForm.phone.trim() && !walkInForm.email.trim())) {
      showToast('Provide customer name and phone or email.', 'error');
      return;
    }

    setSavingWalkIn(true);
    try {
      const { data } = await customerAPI.createOrReuseWalkIn({
        name: walkInForm.name.trim(),
        phone: walkInForm.phone.trim() || undefined,
        email: walkInForm.email.trim() || undefined,
      });
      showToast(data.message, data.reused ? 'info' : 'success');
      setWalkInModal(false);
      setWalkInForm({ name: '', phone: '', email: '' });
      loadCustomers();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to save customer.'), 'error');
    } finally {
      setSavingWalkIn(false);
    }
  };

  const handleViewHistory = async (customerId) => {
    try {
      const { data } = await customerAPI.getById(customerId);
      setDetailData(data);
    } catch {
      showToast('Failed to load customer history.', 'error');
    }
  };

  const handleToggleStatus = async (customer) => {
    const nextStatus = customer.status === 'Active' ? 'Blocked' : 'Active';
    try {
      await customerAPI.update(customer._id, { status: nextStatus });
      showToast(`Customer marked ${nextStatus}.`, 'success');
      loadCustomers();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update customer status.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Customers &amp; Walk-in Lookup</h1>
          <p className="page-subtitle">
            Manage online shoppers and walk-in counter buyers with automatic phone/email deduplication.
          </p>
        </div>
        <Button size="sm" onClick={() => setWalkInModal(true)}>
          <UserPlus size={15} />
          Register Walk-in Customer
        </Button>
      </div>

      <div className="toolbar-row">
        <div style={{ width: '100%', maxWidth: '340px' }}>
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search name, phone, or email..."
          />
        </div>

        <div className="tabs-bar">
          {['All', 'Online', 'Walk-in'].map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab-btn ${typeFilter === tab ? 'is-active' : ''}`}
              onClick={() => setTypeFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Loader label="Loading customers..." />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers found"
          description="Register a walk-in customer or adjust your search."
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Type</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((cust) => (
                <tr key={cust._id}>
                  <td style={{ fontWeight: 600 }}>{cust.name}</td>
                  <td>{cust.phone || '—'}</td>
                  <td>{cust.email || '—'}</td>
                  <td>
                    <StatusBadge label={cust.customerType} />
                  </td>
                  <td>
                    <StatusBadge label={cust.status} />
                  </td>
                  <td>{formatDate(cust.createdAt)}</td>
                  <td>
                    <div className="table-actions-cell">
                      <Button size="sm" variant="outline" onClick={() => handleViewHistory(cust._id)}>
                        <Eye size={14} />
                        Orders
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleToggleStatus(cust)}>
                        {cust.status === 'Active' ? 'Block' : 'Unblock'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {walkInModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Register Walk-in Customer</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setWalkInModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRegisterWalkIn}>
              <div className="modal-body">
                <p className="form-hint" style={{ marginBottom: 'var(--space-4)' }}>
                  If a customer already exists with this phone number or email, the existing
                  profile is reused automatically without duplication.
                </p>
                <div className="form-group">
                  <label htmlFor="walk-name" className="form-label form-label-required">
                    Full Name
                  </label>
                  <input
                    id="walk-name"
                    className="form-input"
                    value={walkInForm.name}
                    onChange={(e) => setWalkInForm((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="walk-phone" className="form-label form-label-required">
                    Phone Number
                  </label>
                  <input
                    id="walk-phone"
                    className="form-input"
                    value={walkInForm.phone}
                    onChange={(e) => setWalkInForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="walk-email" className="form-label">
                    Email (Optional)
                  </label>
                  <input
                    id="walk-email"
                    type="email"
                    className="form-input"
                    value={walkInForm.email}
                    onChange={(e) => setWalkInForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <Button type="button" variant="secondary" onClick={() => setWalkInModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={savingWalkIn}>
                  Save Customer
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailData && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: '620px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Orders &mdash; {detailData.customer.name}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setDetailData(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 'var(--space-3)',
                  padding: 'var(--space-3)',
                  backgroundColor: 'var(--color-bg)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: 'var(--space-4)',
                  fontSize: '0.8125rem',
                }}
              >
                <div>
                  <span style={{ color: 'var(--color-text-muted)', display: 'block' }}>Phone</span>
                  <strong>{detailData.customer.phone || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-text-muted)', display: 'block' }}>Email</span>
                  <strong>{detailData.customer.email || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-text-muted)', display: 'block' }}>Type &amp; Status</span>
                  <StatusBadge label={detailData.customer.customerType} />{' '}
                  <StatusBadge label={detailData.customer.status} />
                </div>
              </div>

              {detailData.orders.length === 0 ? (
                <p style={{ color: 'var(--color-text-muted)' }}>No orders recorded yet.</p>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Channel</th>
                        <th>Date</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailData.orders.map((o) => (
                        <tr key={o._id}>
                          <td>
                            <Link
                              to={`/manage/orders/${o._id}`}
                              style={{ fontWeight: 600, color: 'var(--color-primary)' }}
                              onClick={() => setDetailData(null)}
                            >
                              {o.orderNumber}
                            </Link>
                          </td>
                          <td>
                            <StatusBadge label={o.orderSource} />
                          </td>
                          <td>{formatDate(o.createdAt)}</td>
                          <td style={{ fontWeight: 600 }}>{formatINR(o.grandTotal)}</td>
                          <td>
                            <StatusBadge label={o.orderStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <Button variant="secondary" onClick={() => setDetailData(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
