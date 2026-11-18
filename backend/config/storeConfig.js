/**
 * Configurable store & billing settings read from environment variables.
 * Tax rate is strictly an application-configured setting and not an assumed legal rate.
 */
function getStoreConfig() {
  const parsedTax = Number(process.env.TAX_RATE);
  const taxRate = Number.isFinite(parsedTax) && parsedTax >= 0 && parsedTax <= 100 ? parsedTax : 5;

  return {
    currency: process.env.CURRENCY || 'INR',
    taxRate,
    storeName: process.env.STORE_NAME || 'Bookstore Management System',
    storeAddress: process.env.STORE_ADDRESS || 'Main Campus Store',
    storePhone: process.env.STORE_PHONE || '',
    storeGstin: process.env.STORE_GSTIN || '',
  };
}

module.exports = { getStoreConfig };

