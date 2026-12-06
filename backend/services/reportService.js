const Book = require('../models/Book');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const User = require('../models/User');
const { roundINR } = require('../utils/currency');

function buildOrderDateMatch(startDate, endDate) {
  const createdAt = {};
  if (startDate && typeof startDate === 'string' && startDate.trim()) {
    const start = new Date(`${startDate.trim()}T00:00:00.000+05:30`);
    if (!Number.isNaN(start.getTime())) createdAt.$gte = start;
  }
  if (endDate && typeof endDate === 'string' && endDate.trim()) {
    const end = new Date(`${endDate.trim()}T23:59:59.999+05:30`);
    if (!Number.isNaN(end.getTime())) createdAt.$lte = end;
  }
  return Object.keys(createdAt).length > 0 ? { createdAt } : null;
}

async function getSalesSummary({ startDate, endDate } = {}) {
  const dateMatch = buildOrderDateMatch(startDate, endDate);
  const orderPipeline = [];
  if (dateMatch) {
    orderPipeline.push({ $match: dateMatch });
  }
  orderPipeline.push({
    $group: {
      _id: null,
      totalOrders: { $sum: 1 },
      activeOrders: {
        $sum: { $cond: [{ $ne: ['$orderStatus', 'Cancelled'] }, 1, 0] },
      },
      cancelledOrders: {
        $sum: { $cond: [{ $eq: ['$orderStatus', 'Cancelled'] }, 1, 0] },
      },
      onlineOrders: {
        $sum: {
          $cond: [
            {
              $and: [
                { $eq: ['$orderSource', 'Online'] },
                { $ne: ['$orderStatus', 'Cancelled'] },
              ],
            },
            1,
            0,
          ],
        },
      },
      posOrders: {
        $sum: {
          $cond: [
            {
              $and: [
                { $eq: ['$orderSource', 'POS'] },
                { $ne: ['$orderStatus', 'Cancelled'] },
              ],
            },
            1,
            0,
          ],
        },
      },
      totalSales: {
        $sum: { $cond: [{ $ne: ['$orderStatus', 'Cancelled'] }, '$grandTotal', 0] },
      },
      onlineSales: {
        $sum: {
          $cond: [
            {
              $and: [
                { $eq: ['$orderSource', 'Online'] },
                { $ne: ['$orderStatus', 'Cancelled'] },
              ],
            },
            '$grandTotal',
            0,
          ],
        },
      },
      posSales: {
        $sum: {
          $cond: [
            {
              $and: [
                { $eq: ['$orderSource', 'POS'] },
                { $ne: ['$orderStatus', 'Cancelled'] },
              ],
            },
            '$grandTotal',
            0,
          ],
        },
      },
      pendingOrders: {
        $sum: {
          $cond: [{ $in: ['$orderStatus', ['Pending', 'Confirmed', 'Packed']] }, 1, 0],
        },
      },
    },
  });

  const [
    orderStats,
    totalBooks,
    lowStockCount,
    totalCustomers,
    totalUsers,
    totalStaff,
    inventoryStats,
  ] = await Promise.all([
    Order.aggregate(orderPipeline),
    Book.countDocuments({ status: 'Active' }),
    Book.countDocuments({
      status: 'Active',
      $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] },
    }),
    Customer.countDocuments({ status: 'Active' }),
    User.countDocuments({ status: 'Active' }),
    User.countDocuments({ status: 'Active', role: { $in: ['admin', 'staff'] } }),
    Book.aggregate([
      { $match: { status: 'Active' } },
      {
        $group: {
          _id: null,
          totalUnits: { $sum: '$stockQuantity' },
          inventoryValue: {
            $sum: {
              $multiply: [
                '$stockQuantity',
                { $ifNull: ['$discountPrice', '$price'] },
              ],
            },
          },
        },
      },
    ]),
  ]);

  const raw = orderStats[0] || {
    totalOrders: 0,
    activeOrders: 0,
    cancelledOrders: 0,
    onlineOrders: 0,
    posOrders: 0,
    totalSales: 0,
    onlineSales: 0,
    posSales: 0,
    pendingOrders: 0,
  };

  const invRaw = inventoryStats[0] || { totalUnits: 0, inventoryValue: 0 };

  return {
    totalSales: roundINR(raw.totalSales),
    onlineSales: roundINR(raw.onlineSales),
    posSales: roundINR(raw.posSales),
    totalOrders: raw.activeOrders,
    allOrdersIncludingCancelled: raw.totalOrders,
    cancelledOrders: raw.cancelledOrders,
    onlineOrders: raw.onlineOrders,
    posOrders: raw.posOrders,
    pendingOrders: raw.pendingOrders,
    totalBooks,
    lowStockCount,
    totalCustomers,
    totalUsers,
    totalStaff,
    totalInventoryUnits: invRaw.totalUnits,
    inventoryValue: roundINR(invRaw.inventoryValue),
  };
}

async function getRevenueSeries({ period = 'daily', limit = 30, startDate, endDate } = {}) {
  const format = period === 'monthly' ? '%Y-%m' : '%Y-%m-%d';
  const dateMatch = buildOrderDateMatch(startDate, endDate);
  const matchStage = { orderStatus: { $ne: 'Cancelled' }, ...(dateMatch || {}) };

  const rows = await Order.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: { $dateToString: { format, date: '$createdAt', timezone: '+05:30' } },
        totalRevenue: { $sum: '$grandTotal' },
        onlineRevenue: {
          $sum: { $cond: [{ $eq: ['$orderSource', 'Online'] }, '$grandTotal', 0] },
        },
        posRevenue: {
          $sum: { $cond: [{ $eq: ['$orderSource', 'POS'] }, '$grandTotal', 0] },
        },
        orderCount: { $sum: 1 },
        onlineCount: {
          $sum: { $cond: [{ $eq: ['$orderSource', 'Online'] }, 1, 0] },
        },
        posCount: {
          $sum: { $cond: [{ $eq: ['$orderSource', 'POS'] }, 1, 0] },
        },
      },
    },
    { $sort: { _id: -1 } },
    { $limit: Number(limit) || 30 },
    { $sort: { _id: 1 } },
  ]);

  return rows.map((row) => ({
    period: row._id,
    totalRevenue: roundINR(row.totalRevenue),
    onlineRevenue: roundINR(row.onlineRevenue),
    posRevenue: roundINR(row.posRevenue),
    orderCount: row.orderCount,
    onlineCount: row.onlineCount,
    posCount: row.posCount,
  }));
}

async function getBestSellingBooks({ limit = 10, startDate, endDate } = {}) {
  const dateMatch = buildOrderDateMatch(startDate, endDate);
  const matchStage = { orderStatus: { $ne: 'Cancelled' }, ...(dateMatch || {}) };

  const rows = await Order.aggregate([
    { $match: matchStage },
    { $unwind: '$items' },
    {
      $project: {
        bookId: '$items.bookId',
        title: '$items.titleSnapshot',
        author: '$items.authorSnapshot',
        isbn: '$items.isbnSnapshot',
        netQty: { $subtract: ['$items.quantity', '$items.returnedQuantity'] },
        unitPrice: '$items.unitPrice',
      },
    },
    { $match: { netQty: { $gt: 0 } } },
    {
      $group: {
        _id: '$bookId',
        title: { $first: '$title' },
        author: { $first: '$author' },
        isbn: { $first: '$isbn' },
        unitsSold: { $sum: '$netQty' },
        grossRevenue: { $sum: { $multiply: ['$netQty', '$unitPrice'] } },
      },
    },
    { $sort: { unitsSold: -1, grossRevenue: -1 } },
    { $limit: Number(limit) || 10 },
    {
      $lookup: {
        from: 'books',
        localField: '_id',
        foreignField: '_id',
        as: 'bookDoc',
      },
    },
    {
      $addFields: {
        currentStock: { $ifNull: [{ $arrayElemAt: ['$bookDoc.stockQuantity', 0] }, 0] },
      },
    },
    { $project: { bookDoc: 0 } },
  ]);

  return rows.map((r) => ({
    bookId: r._id,
    title: r.title,
    author: r.author,
    isbn: r.isbn,
    unitsSold: r.unitsSold,
    grossRevenue: roundINR(r.grossRevenue),
    currentStock: r.currentStock,
  }));
}

async function getLowStockBooks() {
  return Book.find({
    status: 'Active',
    $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] },
  })
    .populate('categoryId', 'name slug')
    .sort({ stockQuantity: 1, title: 1 });
}

module.exports = {
  getSalesSummary,
  getRevenueSeries,
  getBestSellingBooks,
  getLowStockBooks,
};

