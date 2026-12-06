import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Info, LogIn, ShieldCheck, Store, User } from 'lucide-react';
import Button from '../../components/common/Button';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { authAPI } from '../../services/api';
import { getApiErrorMessage } from '../../utils/formatters';
import { validateLoginForm } from '../../utils/validators';
import './Auth.css';

function getRoleRedirect(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'staff') return '/staff/dashboard';
  return '/customer/dashboard';
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoRoleLoading, setDemoRoleLoading] = useState('');

  const { login, demoLogin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectNotice = location.state?.notice;
  const redirectTarget = location.state?.from;

  useEffect(() => {
    let active = true;
    authAPI
      .demoStatus()
      .then(({ data }) => {
        if (active) setDemoEnabled(Boolean(data?.demoEnabled));
      })
      .catch(() => {
        if (active) setDemoEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    const validationErrors = validateLoginForm({ email, password });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const data = await login({ email, password });
      showToast(`Signed in as ${data.user.name}.`, 'success');
      if (redirectTarget && data.user.role === 'customer') {
        navigate(redirectTarget, { replace: true });
      } else {
        navigate(getRoleRedirect(data.user.role), { replace: true });
      }
    } catch (err) {
      setAuthError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (role) => {
    setAuthError('');
    setDemoRoleLoading(role);
    try {
      const data = await demoLogin(role);
      showToast(`Signed in as ${data.user.name} (${data.user.role}).`, 'success');
      if (redirectTarget && data.user.role === 'customer') {
        navigate(redirectTarget, { replace: true });
      } else {
        navigate(getRoleRedirect(data.user.role), { replace: true });
      }
    } catch (err) {
      setAuthError(getApiErrorMessage(err, `Demo ${role} login failed.`));
    } finally {
      setDemoRoleLoading('');
    }
  };

  return (
    <div className="auth-page">
      <div className="container auth-container">
        <div className="auth-card card">
          <div className="auth-header">
            <h1 className="auth-title">Sign in to PageTurner</h1>
            <p className="auth-subtitle">
              Access your customer orders or bookstore staff &amp; admin console.
            </p>
          </div>

          {redirectNotice && (
            <div className="alert alert-info auth-alert">
              <Info size={16} />
              <span>{redirectNotice}</span>
            </div>
          )}

          {authError && (
            <div className="alert alert-danger auth-alert" role="alert">
              <AlertCircle size={16} />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label htmlFor="login-email" className="form-label form-label-required">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                className={`form-input ${errors.email ? 'is-invalid' : ''}`}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
                placeholder="you@example.com"
                autoComplete="email"
              />
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="login-password" className="form-label form-label-required">
                Password
              </label>
              <div className="password-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-input ${errors.password ? 'is-invalid' : ''}`}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                  }}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {errors.password && <span className="form-error">{errors.password}</span>}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={Boolean(demoRoleLoading)}
            >
              <LogIn size={17} />
              Login
            </Button>
          </form>

          {demoEnabled && (
            <div className="demo-login-box" aria-label="Quick Demo Login">
              <div className="demo-login-header">Quick Demo Login</div>
              <div className="demo-login-actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={demoRoleLoading === 'admin'}
                  disabled={submitting || (Boolean(demoRoleLoading) && demoRoleLoading !== 'admin')}
                  onClick={() => handleDemoLogin('admin')}
                >
                  <ShieldCheck size={14} />
                  Login as Admin
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={demoRoleLoading === 'staff'}
                  disabled={submitting || (Boolean(demoRoleLoading) && demoRoleLoading !== 'staff')}
                  onClick={() => handleDemoLogin('staff')}
                >
                  <Store size={14} />
                  Login as Staff
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={demoRoleLoading === 'customer'}
                  disabled={
                    submitting || (Boolean(demoRoleLoading) && demoRoleLoading !== 'customer')
                  }
                  onClick={() => handleDemoLogin('customer')}
                >
                  <User size={14} />
                  Login as Customer
                </Button>
              </div>
            </div>
          )}

          <p className="auth-footer-text">
            New customer?{' '}
            <Link to="/register" className="auth-link">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

