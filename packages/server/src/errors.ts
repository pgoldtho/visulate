export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode: number = 500, isOperational: boolean = true) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, identifier?: string | number | bigint) {
    super(identifier !== undefined ? `${resource} with id '${identifier}' was not found` : `${resource} not found`, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Resource was modified concurrently by another transaction') {
    super(message, 409);
  }
}

export class DomainError extends AppError {
  constructor(message: string) {
    super(message, 422);
  }
}

export class PeriodClosedError extends DomainError {
  constructor(message: string = 'Cannot post ledger entries into a closed accounting period') {
    super(message);
    this.name = 'PeriodClosedError';
  }
}

export class RuleNotFoundError extends DomainError {
  constructor(message: string = 'No general ledger posting rule configured for this transaction type and payment type') {
    super(message);
    this.name = 'RuleNotFoundError';
  }
}
