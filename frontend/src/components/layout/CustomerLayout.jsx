import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import Button from '../common/Button';
import './DashboardLayout.css';

export default function CustomerLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const { totalCount } = useCart();
  const navigate = useNavigate();

  const closeSidebar = () => setSidebarOpen(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="dashboard-shell">
      {sidebarOpen && (
        <div
          className="dashboard-backdrop no-print"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside className={`dashboard-sidebar no-print ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="sidebar-header">
          <Link to="/" className="sidebar-brand" onClick={closeSidebar}>
            <span className="sidebar-brand-mark" aria-hidden="true">
              <BookOpen size={17} />
            </span>
            <div>
              <div className="sidebar-brand-title">PageTurner</div>
              <div className="sidebar-brand-sub">Customer Account</div>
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

        <nav className="sidebar-nav" aria-label="Customer navigation">
          <NavLink to="/customer/dashboard" className="sidebar-link" onClick={closeSidebar}>
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/catalog" className="sidebar-link" onClick={closeSidebar}>
            <BookOpen size={18} />
            <span>Book Catalogue</span>
          </NavLink>
          <NavLink to="/customer/cart" className="sidebar-link" onClick={closeSidebar}>
            <ShoppingCart size={18} />
            <span>Shopping Cart</span>
            {totalCount > 0 && <span className="sidebar-badge">{totalCount}</span>}
          </NavLink>
          <NavLink to="/customer/orders" className="sidebar-link" onClick={closeSidebar}>
            <PackageCheck size={18} />
            <span>My Orders</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <Link to="/" className="sidebar-link" onClick={closeSidebar}>
            <Home size={18} />
            <span>Storefront Home</span>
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
            <span className="topbar-role-label">Customer Portal</span>
          </div>

          <div className="topbar-right">
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/customer/cart')}
            >
              <ShoppingCart size={15} />
              Cart ({totalCount})
            </Button>
            <div className="topbar-user">
              <span className="topbar-avatar">
                <User size={15} />
              </span>
              <div className="topbar-user-info">
                <span className="topbar-user-name">{user?.name}</span>
                <span className="topbar-user-meta">{user?.email}</span>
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

