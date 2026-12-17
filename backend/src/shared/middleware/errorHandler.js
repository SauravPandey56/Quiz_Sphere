export const notFoundHandler = (req, res) => {
  res.status(404).json({ message: 'Endpoint not found' });
};

export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number(error.statusCode || error.status);
  // Client errors raised by Express middleware (malformed JSON, body too
  // large) carry `expose: true`; their messages are safe to return.
  if (error.expose && status >= 400 && status < 500) {
    return res.status(status).json({ message: error.message });
  }
  console.error('Unhandled API error:', error);
  res.status(status >= 400 && status < 600 ? status : 500).json({ message: 'Internal server error' });
};
