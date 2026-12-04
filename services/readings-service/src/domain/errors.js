export class AppError extends Error {
  constructor(statusCode, detail, options) {
    super(detail, options);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

export class ValidationError extends AppError {
  constructor(detail) {
    super(400, detail);
  }
}

export class UnauthorizedError extends AppError {
  constructor(detail = 'Token de acesso ausente ou inválido.') {
    super(401, detail);
  }
}

export class UpstreamServiceError extends AppError {
  constructor(detail = 'Falha ao consultar as leituras dos sensores no InfluxDB.', options) {
    super(502, detail, options);
  }
}
