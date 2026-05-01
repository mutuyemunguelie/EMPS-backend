const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message    = err.message    || "Internal Server Error";

  /* Mongoose duplicate key */
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    message     = `${field} already exists. Please use a different value.`;
    statusCode  = 409;
  }

  /* Mongoose validation */
  if (err.name === "ValidationError") {
    message    = Object.values(err.errors).map((e) => e.message).join(", ");
    statusCode = 422;
  }

  /* Mongoose CastError (invalid ObjectId) */
  if (err.name === "CastError") {
    message    = `Invalid ID format: ${err.value}`;
    statusCode = 400;
  }

  /* JWT errors */
  if (err.name === "JsonWebTokenError")  {
    message = "Invalid token."; statusCode = 401;
  }
  if (err.name === "TokenExpiredError")  {
    message = "Token expired.";  statusCode = 401;
  }

  if (process.env.NODE_ENV === "development") {
    console.error(`[ERROR] ${statusCode} — ${message}`);
    console.error(err.stack);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
};

const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

module.exports = { errorHandler, notFound };