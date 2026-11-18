const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return inrFormatter.format(0);
  return inrFormatter.format(num);
}

export function toPaise(rupees) {
  return Math.round((Number(rupees || 0) + Number.EPSILON) * 100);
}

export function fromPaise(paise) {
  return Math.round(paise) / 100;
}

export function computeCartTotals(items, taxRatePercent = 5, discountRupees = 0) {
  const subtotalPaise = items.reduce(
    (sum, item) => sum + toPaise(item.effectivePrice) * item.quantity,
    0
  );
  const discountPaise = Math.min(subtotalPaise, Math.max(0, toPaise(discountRupees || 0)));
  const taxablePaise = subtotalPaise - discountPaise;
  const taxPaise = Math.round((taxablePaise * Number(taxRatePercent || 0)) / 100);
  const grandTotalPaise = taxablePaise + taxPaise;

  return {
    subtotal: fromPaise(subtotalPaise),
    discountAmount: fromPaise(discountPaise),
    taxAmount: fromPaise(taxPaise),
    grandTotal: fromPaise(grandTotalPaise),
  };
}

export function formatDate(dateString) {
  if (!dateString) return '—';
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateString) {
  if (!dateString) return '—';
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function truncateText(text, maxLength = 95) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}...`;
}

export function getApiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.message || err?.message || fallback;
}

export function getBookStockLabel(book) {
  if (!book || book.stockQuantity <= 0) return 'Out of Stock';
  if (book.stockQuantity <= book.lowStockThreshold) return 'Low Stock';
  return 'In Stock';
}
