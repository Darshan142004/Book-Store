const AuditLog = require('../models/AuditLog');

async function getAuditLogs(req, res) {
  const { entityType, action, page = 1, limit = 30 } = req.query;
  const filter = {};
  if (entityType && entityType !== 'All') filter.entityType = entityType;
  if (action && action.trim()) filter.action = new RegExp(action.trim(), 'i');

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));
  const skip = (pageNum - 1) * limitNum;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('performedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    AuditLog.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    logs,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

module.exports = { getAuditLogs };

