import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  FolderTree,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  ShieldCheck,
  Store,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import Button from '../common/Button';
import './DashboardLayout.css';

export default function OperationsLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const closeSidebar = () => setSidebarOpen(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const homeDashboardPath = isAdmin ? '/admin/dashboard' : '/staff/dashboard';

  return (
    <div className="dashboard-shell">
      {sidebarOpen && (
        <div
          className="dashboard-backdrop no-print"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        className={`dashboard-sidebar ops-sidebar no-print ${sidebarOpen ? 'is-open' : ''}`}
      >
        <div className="sidebar-header">
          <Link to={homeDashboardPath} className="sidebar-brand" onClick={closeSidebar}>
            <span className="sidebar-brand-mark" aria-hidden="true">
              <Store size={17} />
            </span>
            <div>
              <div className="sidebar-brand-title">PageTurner</div>
              <div className="sidebar-brand-sub">
                {isAdmin ? 'Admin Console' : 'Staff POS Desk'}
              </div>
            </div>
          </Link>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={closeSidebar}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Operations navigation">
          <NavLink to={homeDashboardPath} className="sidebar-link" onClick={closeSidebar}>
            <LayoutDashboard size={18} />
            <span>{isAdmin ? 'Admin Dashboard' : 'Staff Dashboard'}</span>
          </NavLink>

          <NavLink to="/manage/pos" className="sidebar-link" onClick={closeSidebar}>
            <Receipt size={18} />
            <span>POS Billing</span>
          </NavLink>

          <NavLink to="/manage/orders" className="sidebar-link" onClick={closeSidebar}>
            <ClipboardList size={18} />
            <span>Orders</span>
          </NavLink>

          <NavLink to="/manage/invoices" className="sidebar-link" onClick={closeSidebar}>
            <FileSpreadsheet size={18} />
            <span>Billing &amp; Invoices</span>
          </NavLink>

          <NavLink to="/manage/inventory" className="sidebar-link" onClick={closeSidebar}>
            <Boxes size={18} />
            <span>Inventory</span>
          </NavLink>

          <NavLink to="/manage/customers" className="sidebar-link" onClick={closeSidebar}>
            <Users size={18} />
            <span>Customers</span>
          </NavLink>

          {isAdmin && (
            <>
              <div className="sidebar-section-label">Administration</div>
              <NavLink to="/manage/books" className="sidebar-link" onClick={closeSidebar}>
                <BookOpen size={18} />
                <span>Manage Books</span>
              </NavLink>
              <NavLink to="/manage/categories" className="sidebar-link" onClick={closeSidebar}>
                <FolderTree size={18} />
                <span>Categories</span>
              </NavLink>
              <NavLink to="/manage/users" className="sidebar-link" onClick={closeSidebar}>
                <UserCog size={18} />
                <span>Staff &amp; Users</span>
              </NavLink>
              <NavLink to="/manage/reports" className="sidebar-link" onClick={closeSidebar}>
                <BarChart3 size={18} />
                <span>Sales Reports</span>
              </NavLink>
              <NavLink to="/manage/audit-logs" className="sidebar-link" onClick={closeSidebar}>
                <History size={18} />
                <span>Audit Logs</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <Link to="/" className="sidebar-link" onClick={closeSidebar}>
            <Home size={18} />
            <span>Storefront</span>
          </Link>
          <button type="button" className="sidebar-logout-btn" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="dashboard-main-col">
        <header className="dashboard-topbar no-print">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <span className="topbar-role-label ops-role-label">
              {isAdmin ? <ShieldCheck size={15} /> : <Store size={15} />}
              {isAdmin ? 'Administrator Operations' : 'Counter Staff Operations'}
            </span>
          </div>

          <div className="topbar-right">
            <Button size="sm" variant="primary" onClick={() => navigate('/manage/pos')}>
              <Receipt size={15} />
              Open POS
            </Button>
            <div className="topbar-user">
              <span className="topbar-avatar ops-avatar">
                {isAdmin ? <ShieldCheck size={15} /> : <Store size={15} />}
              </span>
              <div className="topbar-user-info">
                <span className="topbar-user-name">{user?.name}</span>
                <span className="topbar-user-meta">{user?.role?.toUpperCase()}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="dashboard-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

