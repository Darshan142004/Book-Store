const {
  getBestSellingBooks,
  getLowStockBooks,
  getRevenueSeries,
  getSalesSummary,
} = require('../services/reportService');

async function summaryReport(req, res) {
  const { startDate, endDate } = req.query;
  const summary = await getSalesSummary({ startDate, endDate });
  return res.status(200).json({
    success: true,
    summary,
  });
}

async function revenueReport(req, res) {
  const period = req.query.period === 'monthly' ? 'monthly' : 'daily';
  const limit = Number(req.query.limit) || (period === 'monthly' ? 12 : 30);
  const { startDate, endDate } = req.query;
  const series = await getRevenueSeries({ period, limit, startDate, endDate });

  return res.status(200).json({
    success: true,
    period,
    series,
  });
}

async function bestSellersReport(req, res) {
  const limit = Number(req.query.limit) || 10;
  const { startDate, endDate } = req.query;
  const books = await getBestSellingBooks({ limit, startDate, endDate });
  return res.status(200).json({
    success: true,
    books,
  });
}

async function lowStockReport(req, res) {
  const books = await getLowStockBooks();
  return res.status(200).json({
    success: true,
    books,
  });
}

module.exports = {
  summaryReport,
  revenueReport,
  bestSellersReport,
  lowStockReport,
};

