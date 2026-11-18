import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import EmptyState from './components/common/EmptyState';
import Loader from './components/common/Loader';
import ProtectedRoute from './components/common/ProtectedRoute';
import CustomerLayout from './components/layout/CustomerLayout';
import OperationsLayout from './components/layout/OperationsLayout';
import PublicLayout from './components/layout/PublicLayout';

// Public Pages
import BookCatalog from './pages/public/BookCatalog';
import BookDetails from './pages/public/BookDetails';
import Home from './pages/public/Home';
import Login from './pages/public/Login';
import Register from './pages/public/Register';

// Lazy-loaded Portal Pages
const Cart = lazy(() => import('./pages/customer/Cart'));
const Checkout = lazy(() => import('./pages/customer/Checkout'));
const CustomerDashboard = lazy(() => import('./pages/customer/CustomerDashboard'));
const InvoicePage = lazy(() => import('./pages/customer/InvoicePage'));
const MyOrders = lazy(() => import('./pages/customer/MyOrders'));
const OrderDetails = lazy(() => import('./pages/customer/OrderDetails'));

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AuditLogs = lazy(() => import('./pages/admin/AuditLogs'));
const BillingInvoices = lazy(() => import('./pages/admin/BillingInvoices'));
const BookForm = lazy(() => import('./pages/admin/BookForm'));
const ManageBooks = lazy(() => import('./pages/admin/ManageBooks'));
const ManageCategories = lazy(() => import('./pages/admin/ManageCategories'));
const ManageCustomers = lazy(() => import('./pages/admin/ManageCustomers'));
const ManageInventory = lazy(() => import('./pages/admin/ManageInventory'));
const ManageOrderDetail = lazy(() => import('./pages/admin/ManageOrderDetail'));
const ManageOrders = lazy(() => import('./pages/admin/ManageOrders'));
const ManageUsers = lazy(() => import('./pages/admin/ManageUsers'));
const SalesReports = lazy(() => import('./pages/admin/SalesReports'));
const POSBilling = lazy(() => import('./pages/staff/POSBilling'));
const StaffDashboard = lazy(() => import('./pages/staff/StaffDashboard'));

function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="container" style={{ paddingTop: 'var(--space-10)', paddingBottom: 'var(--space-10)' }}>
      <EmptyState
        icon={BookOpen}
        title="Page not found"
        description="The page you requested does not exist in PageTurner Bookstore."
        actionLabel="Return Home"
        onAction={() => navigate('/')}
      />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Loader label="Loading page..." fullPage />}>
      <Routes>
        {/* Public Storefront */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<BookCatalog />} />
          <Route path="/books/:id" element={<BookDetails />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Protected Customer Portal */}
        <Route
          path="/customer"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <CustomerLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<CustomerDashboard />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders" element={<MyOrders />} />
          <Route path="orders/:id" element={<OrderDetails />} />
          <Route path="orders/:id/invoice" element={<InvoicePage />} />
        </Route>

        {/* Protected Staff Dashboard */}
        <Route
          path="/staff"
          element={
            <ProtectedRoute allowedRoles={['staff', 'admin']}>
              <OperationsLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<StaffDashboard />} />
        </Route>

        {/* Protected Admin Dashboard */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <OperationsLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
        </Route>

        {/* Protected Back-Office & POS Routes */}
        <Route
          path="/manage"
          element={
            <ProtectedRoute allowedRoles={['admin', 'staff']}>
              <OperationsLayout />
            </ProtectedRoute>
          }
        >
          <Route path="pos" element={<POSBilling />} />
          <Route path="orders" element={<ManageOrders />} />
          <Route path="orders/:id" element={<ManageOrderDetail />} />
          <Route path="orders/:id/invoice" element={<InvoicePage />} />
          <Route path="invoices" element={<BillingInvoices />} />
          <Route path="inventory" element={<ManageInventory />} />
          <Route path="customers" element={<ManageCustomers />} />

          {/* Admin-Only Management Routes */}
          <Route
            path="books"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <ManageBooks />
              </ProtectedRoute>
            }
          />
          <Route
            path="books/new"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <BookForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="books/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <BookForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="categories"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <ManageCategories />
              </ProtectedRoute>
            }
          />
          <Route
            path="users"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <ManageUsers />
              </ProtectedRoute>
            }
          />
          <Route
            path="reports"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <SalesReports />
              </ProtectedRoute>
            }
          />
          <Route
            path="audit-logs"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AuditLogs />
              </ProtectedRoute>
            }
          />
        </Route>
      </Routes>
    </Suspense>
  );
}
