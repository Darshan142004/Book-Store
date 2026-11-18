const express = require('express');
const mongoose = require('mongoose');
const { getStoreConfig } = require('../config/storeConfig');

const router = express.Router();

router.get('/', (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  const environment = process.env.NODE_ENV || 'development';
  const storeConfig = getStoreConfig();

  if (!isDbConnected) {
    return res.status(503).json({
      success: false,
      message: 'Bookstore API is running, but database is disconnected',
      database: 'Disconnected',
      environment,
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Bookstore API is running',
    database: 'Connected',
    databaseName: mongoose.connection.name,
    environment,
    currency: storeConfig.currency,
    taxRate: storeConfig.taxRate,
  });
});

module.exports = router;

