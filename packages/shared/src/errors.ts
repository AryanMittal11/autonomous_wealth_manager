export class DomainError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ComplianceViolationError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("COMPLIANCE_VIOLATION", message, 422, details);
  }
}

export class RiskLimitError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("RISK_LIMIT_BREACH", message, 422, details);
  }
}

export class InsufficientCashError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("INSUFFICIENT_CASH", message, 422, details);
  }
}

export class InsufficientPositionError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("INSUFFICIENT_POSITION", message, 422, details);
  }
}

export class OrderAlreadyProcessedError extends DomainError {
  constructor(orderId: string) {
    super("ORDER_ALREADY_PROCESSED", `Order ${orderId} is not in APPROVED state`, 409, { orderId });
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", message, 401);
  }
}

export class ForbiddenClientAccessError extends DomainError {
  constructor(clientId: string) {
    super("FORBIDDEN_CLIENT_ACCESS", `Access denied for client ${clientId}`, 403, { clientId });
  }
}

export class NotFoundError extends DomainError {
  constructor(entity: string, id: string) {
    super("NOT_FOUND", `${entity} (${id}) not found`, 404, { entity, id });
  }
}
