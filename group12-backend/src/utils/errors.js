class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code || undefined;
  }
}

function E(status, message, code) {
  return new ApiError(status, message, code);
}

module.exports = { ApiError, E };
