export const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

export const errorHandler = (err, req, res, next) => {
  const clientError = err.name === "CastError" || err.name === "ValidationError";
  const statusCode = err.statusCode || (clientError ? 400 : err.type === "entity.too.large" ? 413 : 500);
  const message = err.type === "entity.too.large"
    ? "This media file is larger than the 16 MB per-file limit."
    : statusCode >= 500 && process.env.NODE_ENV === "production"
      ? "Internal Server Error"
      : (err.message || "Internal Server Error");

  if (statusCode >= 500) console.error(err);

  res.status(statusCode).json({
    success: false,
    message,
    ...(err.expectedSeq ? { expectedSeq: err.expectedSeq } : {}),
  });
};
