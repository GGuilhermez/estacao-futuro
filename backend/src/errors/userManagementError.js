export class UserManagementError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'UserManagementError';
    this.statusCode = statusCode;
    this.code = code;
    this.expose = true;
  }
}
