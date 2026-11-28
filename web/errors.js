// Shared error type for API calls (kept separate so mock.js and api.js don't import each other).

export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
