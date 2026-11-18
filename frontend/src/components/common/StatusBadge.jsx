import './StatusBadge.css';

const VARIANT_MAP = {
  // Stock & Book Status
  'In Stock': 'badge-success',
  'Low Stock': 'badge-warning',
  'Out of Stock': 'badge-danger',
  Active: 'badge-success',
  Archived: 'badge-neutral',
  Inactive: 'badge-neutral',
  Suspended: 'badge-danger',
  Blocked: 'badge-danger',

  // Orders & Channels
  Online: 'badge-info',
  POS: 'badge-warm',
  'Walk-in': 'badge-warm',
  Pending: 'badge-warning',
  Confirmed: 'badge-info',
  Packed: 'badge-info',
  Shipped: 'badge-info',
  Delivered: 'badge-success',
  Cancelled: 'badge-danger',

  // Payments & Returns
  Paid: 'badge-success',
  'Refund Pending': 'badge-warning',
  'Partially Refunded': 'badge-warning',
  Refunded: 'badge-neutral',
  Requested: 'badge-warning',
  Completed: 'badge-success',
  Rejected: 'badge-danger',

  // Inventory Types
  RESTOCK: 'badge-success',
  SALE: 'badge-info',
  CANCELLATION_RESTORE: 'badge-warning',
  RETURN: 'badge-warning',
  ADJUSTMENT: 'badge-neutral',
  DAMAGE: 'badge-danger',

  // Roles
  admin: 'badge-info',
  staff: 'badge-warm',
  customer: 'badge-neutral',
};

export default function StatusBadge({ label, className = '' }) {
  const variant = VARIANT_MAP[label] || 'badge-neutral';
  return <span className={`status-badge ${variant} ${className}`}>{label}</span>;
}

