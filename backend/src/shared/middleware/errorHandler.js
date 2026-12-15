export const notFoundHandler = (req, res) => {
  res.status(404).json({ message: 'Endpoint not found' });
};

export const errorHandler = (error, req, res, next) => {
  console.error('Unhandled API error:', error);
  if (res.headersSent) return next(error);
  res.status(error.statusCode || 500).json({ message: 'Internal server error' });
};
