// Wrap async route handlers so rejected promises reach the error middleware
const asyncHandler = (fn) => (req, res, next) => {
  fn(req, res, next).catch(next);
};

// Centralized error handler - last middleware in app.js
function errorHandler(err, req, res, next) {
  console.error(err);

  const status = err.status || 500;
  res.status(status).send({
    status,
    message: status === 500 ? 'Internal server error' : err.message
  });
}

module.exports = { asyncHandler, errorHandler };
