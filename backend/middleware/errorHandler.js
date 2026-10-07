const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status;
  let message = err.message;

  if (err.name === 'CastError') {
    message = 'Resource not found';
    statusCode = 404;
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'Value';
    message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`;
    statusCode = 409;
  }

  if (err.name === 'ValidationError') {
    message = Object.values(err.errors || {}).map((val) => val.message).join(', ');
    statusCode = 400;
  }

  if (err.name === 'JsonWebTokenError') {
    message = 'Invalid token';
    statusCode = 401;
  }

  if (err.name === 'TokenExpiredError') {
    message = 'Token expired';
    statusCode = 401;
  }

  if (err.name === 'MulterError') {
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File too large. Maximum allowed size is 5MB'
        : err.message || 'File upload error';
    statusCode = 400;
  }

  if (err.type === 'entity.too.large') {
    message = 'Request body too large';
    statusCode = 413;
  }

  if (err.type === 'entity.parse.failed') {
    message = 'Malformed JSON body';
    statusCode = 400;
  }

  // Services throw plain `Error`s for business-rule failures ("Cart is empty",
  // "Invalid coupon code", ...). Treat those as client errors; anything else
  // without an explicit status is an unexpected server failure.
  if (!statusCode && err.name === 'Error' && err.message) statusCode = 400;

  if (!statusCode || statusCode < 400 || statusCode > 599) statusCode = 500;

  if (statusCode >= 500) {
    console.error('Error:', err);
    // Never leak internal error details for unexpected failures in production
    if (process.env.NODE_ENV === 'production') message = 'Server Error';
  }

  res.status(statusCode).json({
    success: false,
    message: message || 'Server Error',
    ...(typeof err.code === 'string' && statusCode < 500 && { code: err.code }),
    ...(err.details && statusCode < 500 && { data: err.details }),
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500 && { stack: err.stack })
  });
};

const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

module.exports = { errorHandler, notFound };
