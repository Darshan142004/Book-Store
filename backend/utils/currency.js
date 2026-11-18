/**
 * Safe INR currency utilities using integer paise arithmetic to avoid floating-point drift.
 */

function toPaise(rupees) {
  const numeric = Number(rupees);
  if (!Number.isFinite(numeric)) {
    throw new Error(`Invalid monetary value: ${rupees}`);
  }
  return Math.round((numeric + Number.EPSILON) * 100);
}

function fromPaise(paise) {
  return Math.round(paise) / 100;
}

function roundINR(rupees) {
  return fromPaise(toPaise(rupees));
}

function calculateOrderAmounts({ lineItems, taxRatePercent = 0, discountRupees = 0 }) {
  const subtotalPaise = lineItems.reduce((sum, item) => {
    const unitPaise = toPaise(item.unitPrice);
    const linePaise = unitPaise * item.quantity;
    return sum + linePaise;
  }, 0);

  const requestedDiscountPaise = Math.max(0, toPaise(discountRupees || 0));
  const discountPaise = Math.min(requestedDiscountPaise, subtotalPaise);
  const taxablePaise = subtotalPaise - discountPaise;
  const taxPaise = Math.round((taxablePaise * Number(taxRatePercent)) / 100);
  const grandTotalPaise = taxablePaise + taxPaise;

  return {
    subtotal: fromPaise(subtotalPaise),
    discountAmount: fromPaise(discountPaise),
    taxRate: Number(taxRatePercent),
    taxAmount: fromPaise(taxPaise),
    grandTotal: fromPaise(grandTotalPaise),
  };
}

module.exports = {
  toPaise,
  fromPaise,
  roundINR,
  calculateOrderAmounts,
};

