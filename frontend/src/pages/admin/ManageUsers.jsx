import { useEffect, useState } from 'react';
import { UserPlus, Users, X } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { userAPI } from '../../services/api';
import { formatDate, getApiErrorMessage } from '../../utils/formatters';

export default function ManageUsers() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebounce(search, 200);

  const [createModal, setCreateModal] = useState(false);
  const [formState, setFormState] = useState({ name: '', email: '', password: '', role: 'staff' });
  const [saving, setSaving] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    userAPI
      .list({ role: roleFilter, search: debouncedSearch })
      .then(({ data }) => {
        if (active) setUsers(data.users || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load user accounts.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [roleFilter, debouncedSearch, reloadTick, showToast]);

  const loadUsers = () => setReloadTick((t) => t + 1);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.email.trim() || formState.password.length < 6) {
      showToast('Name, valid email, and password (6+ chars) are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const { data } = await userAPI.createStaffOrAdmin(formState);
      showToast(data.message, 'success');
      setCreateModal(false);
      setFormState({ name: '', email: '', password: '', role: 'staff' });
      loadUsers();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to create account.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await userAPI.update(u._id, { status: nextStatus });
      showToast(`Account ${u.email} marked ${nextStatus}.`, 'success');
      loadUsers();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update status.'), 'error');
    }
  };

  const handleRoleChange = async (u, nextRole) => {
    try {
      await userAPI.update(u._id, { role: nextRole });
      showToast(`Updated ${u.name}'s role to ${nextRole}.`, 'success');
      loadUsers();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update role.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Staff &amp; User Management</h1>
          <p className="page-subtitle">
            Create counter staff or administrator accounts and manage user access.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateModal(true)}>
          <UserPlus size={15} />
          Add Staff / Admin
        </Button>
      </div>

      <div className="toolbar-row">
        <div style={{ width: '100%', maxWidth: '320px' }}>
          <SearchBar value={search} onChange={setSearch} placeholder="Search name or email..." />
        </div>

        <div className="tabs-bar">
          {['All', 'admin', 'staff', 'customer'].map((role) => (
            <button
              key={role}
              type="button"
              className={`tab-btn ${roleFilter === role ? 'is-active' : ''}`}
              onClick={() => setRoleFilter(role)}
            >
              {role === 'All' ? 'All Roles' : role.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Loader label="Loading user accounts..." />
      ) : users.length === 0 ? (
        <EmptyState icon={Users} title="No users found" description="Adjust your search or role filter." />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u._id === currentUser?.id;
                return (
                  <tr key={u._id}>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        className="form-select"
                        style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.8125rem' }}
                        value={u.role}
                        disabled={isSelf}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        aria-label={`Role for ${u.name}`}
                      >
                        <option value="customer">customer</option>
                        <option value="staff">staff</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td>
                      <StatusBadge label={u.status} />
                    </td>
                    <td>{formatDate(u.createdAt)}</td>
                    <td>
                      <Button
                        size="sm"
                        variant={u.status === 'Active' ? 'outline' : 'secondary'}
                        disabled={isSelf}
                        onClick={() => handleToggleStatus(u)}
                      >
                        {u.status === 'Active' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {createModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Create Staff / Admin Account</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setCreateModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateUser}>
              <div className="modal-body">
                <div className="form-group">
                  <label htmlFor="u-name" className="form-label form-label-required">
                    Full Name
                  </label>
                  <input
                    id="u-name"
                    className="form-input"
                    value={formState.name}
                    onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="u-email" className="form-label form-label-required">
                    Email
                  </label>
                  <input
                    id="u-email"
                    type="email"
                    className="form-input"
                    value={formState.email}
                    onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="u-pass" className="form-label form-label-required">
                    Initial Password
                  </label>
                  <input
                    id="u-pass"
                    type="password"
                    className="form-input"
                    value={formState.password}
                    onChange={(e) => setFormState((p) => ({ ...p, password: e.target.value }))}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="u-role" className="form-label">
                    Role
                  </label>
                  <select
                    id="u-role"
                    className="form-select"
                    value={formState.role}
                    onChange={(e) => setFormState((p) => ({ ...p, role: e.target.value }))}
                  >
                    <option value="staff">Staff (POS &amp; Order Desk)</option>
                    <option value="admin">Admin (Full Store Access)</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <Button type="button" variant="secondary" onClick={() => setCreateModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Create User
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
