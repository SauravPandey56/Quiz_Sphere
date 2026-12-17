// Maps an error thrown by a service to an HTTP response.
//
// - ServiceError (or anything with a 4xx statusCode): that status and message.
// - Mongoose CastError / ValidationError (malformed ids, bad field values):
//   400, naming only the offending fields.
// - Duplicate-key errors: 409.
// - Anything else: logged, and a generic 500 that never echoes internal
//   messages (model names, driver errors) to the client.
export const sendErrorResponse = (res, error, fallbackMessage = 'Internal server error', extraBody = {}) => {
  const statusCode = Number(error?.statusCode);
  if (Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 500) {
    return res.status(statusCode).json({ message: error.message, ...extraBody });
  }

  if (error?.name === 'CastError') {
    return res.status(400).json({ message: `Invalid value for ${error.path || 'request'}` });
  }

  if (error?.name === 'ValidationError') {
    const fields = Object.keys(error.errors || {});
    return res.status(400).json({
      message: fields.length ? `Invalid value for: ${fields.join(', ')}` : 'Invalid request data'
    });
  }

  if (error?.code === 11000) {
    return res.status(409).json({ message: 'A record with these details already exists' });
  }

  console.error('Unhandled API error:', error);
  return res.status(500).json({ message: fallbackMessage });
};
