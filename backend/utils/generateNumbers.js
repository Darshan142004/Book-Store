const Counter = require('../models/Counter');

function getDateStamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

async function generateSequenceNumber(prefix, session = null) {
  const counterKey = `${prefix}-${getDateStamp()}`;
  const doc = await Counter.findOneAndUpdate(
    { _id: counterKey },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, session: session || undefined }
  );

  return `${counterKey}-${String(doc.seq).padStart(4, '0')}`;
}

module.exports = { generateSequenceNumber };

