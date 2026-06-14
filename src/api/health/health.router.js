const express = require('express');
const router = express.Router();
const { checkDataFile, checkRabbitMQ, checkDatabase } = require('./health.service');
const { asyncHandler } = require('../../middleware/error.middleware');

// Swagger docs for this router
require('./health.swagger');

/**
 * GET /api/health/live
*/
router.get('/live', asyncHandler(async (req, res) => {
  const dataFile = await checkDataFile();

  if (!dataFile.ok) {
    return res.status(500).send({
      status: 'ERROR',
      message: 'Health check failed',
      error: dataFile.error,
      timestamp: new Date().toISOString(),
      uptimeSeconds: process.uptime(),
    });
  }

  res.send({
    status: 'OK',
    message: 'Service healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: process.uptime(),
    charactersCount: dataFile.charactersCount
  });
}));

/**
 * GET /api/health/ready
*/
router.get('/ready', asyncHandler(async (req, res) => {
  const [dataFile, rabbitmq, database] = await Promise.all([
    checkDataFile(),
    checkRabbitMQ(),
    checkDatabase()
  ]);

  const checks = {
    dataFile: dataFile.ok ? 'OK' : 'ERROR',
    rabbitmq: rabbitmq.ok ? 'OK' : 'ERROR',
    database: database.ok ? 'OK' : 'ERROR'
  };

  if (!dataFile.ok || !rabbitmq.ok || !database.ok) {
    return res.status(503).send({
      status: 'ERROR',
      message: 'Service not ready',
      checks,
      error: dataFile.error || rabbitmq.error || database.error,
      timestamp: new Date().toISOString(),
      uptimeSeconds: process.uptime(),
    });
  }

  res.send({
    status: 'OK',
    message: 'Service ready',
    checks,
    timestamp: new Date().toISOString(),
    uptimeSeconds: process.uptime(),
    charactersCount: dataFile.charactersCount
  });
}));

module.exports = router;