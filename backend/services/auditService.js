const AuditLog = require('../models/AuditLog');

async function recordAudit(
  {
    entityType,
    entityId = null,
    action,
    performedBy = null,
    performedByRole = 'system',
    previousState = null,
    newState = null,
    details = '',
  },
  session = null
) {
  const payload = {
    entityType,
    entityId,
    action,
    performedBy,
    performedByRole,
    previousState,
    newState,
    details,
  };

  if (session) {
    const [created] = await AuditLog.create([payload], { session });
    return created;
  }

  return AuditLog.create(payload);
}

module.exports = { recordAudit };

