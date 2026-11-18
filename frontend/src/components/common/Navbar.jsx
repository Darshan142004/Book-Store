import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  LogOut,
  Menu,
  ShieldCheck,
  ShoppingCart,
  Store,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import Button from './Button';
import './Navbar.css';

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isAuthenticated, isAdmin, isStaff, logout } = useAuth();
  const { totalCount } = useCart();
  const navigate = useNavigate();

  const closeMenu = () => setMobileMenuOpen(false);

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate('/');
  };

  const dashboardPath = isAdmin
    ? '/admin/dashboard'
    : isStaff
      ? '/staff/dashboard'
      : '/customer/dashboard';

  const showCart = !isAdmin && !isStaff;

  return (
    <header className="site-navbar no-print">
      <div className="container navbar-inner">
        <Link to="/" className="navbar-brand" onClick={closeMenu}>
          <span className="navbar-logo-mark" aria-hidden="true">
            <BookOpen size={18} strokeWidth={2.2} />
          </span>
          <span className="navbar-brand-text">
            <span className="navbar-title">PageTurner</span>
            <span className="navbar-tag">Bookstore</span>
          </span>
        </Link>

        <nav className="navbar-links" aria-label="Main navigation">
          <NavLink to="/" end className="navbar-link">
            Home
          </NavLink>
          <NavLink to="/catalog" className="navbar-link">
            Book Catalogue
          </NavLink>
          {(isAdmin || isStaff) && (
            <NavLink to="/manage/pos" className="navbar-link">
              POS Billing
            </NavLink>
          )}
          {isAuthenticated && (
            <NavLink to={dashboardPath} className="navbar-link">
              {isAdmin ? 'Admin Console' : isStaff ? 'Staff Desk' : 'My Account'}
            </NavLink>
          )}
        </nav>

        <div className="navbar-actions">
          {showCart && (
            <Link to="/cart" className="navbar-cart-link" aria-label="Shopping Cart">
              <ShoppingCart size={18} />
              <span>Cart</span>
              {totalCount > 0 && <span className="navbar-cart-count">{totalCount}</span>}
            </Link>
          )}

          {isAuthenticated ? (
            <div className="navbar-user-group">
              <Link to={dashboardPath} className="navbar-user-chip">
                {isAdmin ? (
                  <ShieldCheck size={15} />
                ) : isStaff ? (
                  <Store size={15} />
                ) : (
                  <User size={15} />
                )}
                <span>{user.name}</span>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut size={15} />
                Logout
              </Button>
            </div>
          ) : (
            <div className="navbar-auth-group">
              <Link to="/login" className="navbar-login-link">
                Login
              </Link>
              <Button size="sm" onClick={() => navigate('/register')}>
                Register
              </Button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="navbar-mobile-toggle"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="navbar-mobile-drawer">
          <div className="container navbar-mobile-inner">
            <NavLink to="/" end className="navbar-mobile-link" onClick={closeMenu}>
              Home
            </NavLink>
            <NavLink to="/catalog" className="navbar-mobile-link" onClick={closeMenu}>
              Book Catalogue
            </NavLink>
            {showCart && (
              <NavLink to="/cart" className="navbar-mobile-link" onClick={closeMenu}>
                Shopping Cart ({totalCount})
              </NavLink>
            )}
            {isAuthenticated ? (
              <>
                <NavLink
                  to={dashboardPath}
                  className="navbar-mobile-link"
                  onClick={closeMenu}
                >
                  {isAdmin ? 'Admin Console' : isStaff ? 'Staff Desk' : 'Customer Dashboard'}
                </NavLink>
                <div className="navbar-mobile-footer">
                  <span className="navbar-mobile-user">
                    Signed in as {user.name} ({user.role})
                  </span>
                  <Button variant="secondary" size="sm" fullWidth onClick={handleLogout}>
                    <LogOut size={15} />
                    Logout
                  </Button>
                </div>
              </>
            ) : (
              <div className="navbar-mobile-auth">
                <Button
                  variant="outline"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    closeMenu();
                    navigate('/login');
                  }}
                >
                  Login
                </Button>
                <Button
                  size="sm"
                  fullWidth
                  onClick={() => {
                    closeMenu();
                    navigate('/register');
                  }}
                >
                  Register
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

