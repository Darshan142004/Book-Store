const Book = require('../models/Book');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const { roundINR } = require('../utils/currency');

async function getSalesSummary() {
  const [orderStats, totalBooks, lowStockCount, totalCustomers] = await Promise.all([
    Order.aggregate([
      {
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
      },
    ]),
    Book.countDocuments({ status: 'Active' }),
    Book.countDocuments({
      status: 'Active',
      $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] },
    }),
    Customer.countDocuments({ status: 'Active' }),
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
  };
}

async function getRevenueSeries({ period = 'daily', limit = 30 }) {
  const format = period === 'monthly' ? '%Y-%m' : '%Y-%m-%d';

  const rows = await Order.aggregate([
    { $match: { orderStatus: { $ne: 'Cancelled' } } },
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

async function getBestSellingBooks({ limit = 10 }) {
  const rows = await Order.aggregate([
    { $match: { orderStatus: { $ne: 'Cancelled' } } },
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

