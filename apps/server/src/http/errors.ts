import { ValidationError } from '@npf/core';
import type { ErrorRequestHandler, RequestHandler } from 'express';

/** An expected failure with an HTTP status. Anything else becomes a generic 500. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Without this, a body with the wrong Content-Type would be dropped and defaults used instead. */
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  const hasBody =
    Number(req.headers['content-length'] ?? 0) > 0 || 'transfer-encoding' in req.headers;
  if (hasBody && !req.is('application/json')) {
    throw new ApiError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Send the body as JSON with the header Content-Type: application/json',
    );
  }
  next();
};

export const notFoundHandler: RequestHandler = (req) => {
  throw new ApiError(404, 'ROUTE_NOT_FOUND', `No endpoint for ${req.method} ${req.path}`);
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ValidationError) {
    return new ApiError(400, 'VALIDATION_ERROR', error.message);
  }
  // Errors raised by Express itself, such as a malformed body or URL.
  const { status, type } = (error ?? {}) as { status?: unknown; type?: unknown };
  if (type === 'entity.parse.failed') {
    return new ApiError(400, 'INVALID_JSON', 'The request body is not valid JSON');
  }
  if (type === 'entity.too.large') {
    return new ApiError(413, 'BODY_TOO_LARGE', 'The request body is too large');
  }
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new ApiError(status, 'BAD_REQUEST', 'The request could not be read');
  }
  console.error(error);
  return new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on the server');
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const { status, code, message } = toApiError(error);
  res.status(status).json({ error: { code, message } });
};
