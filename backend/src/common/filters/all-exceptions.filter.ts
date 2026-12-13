import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { ErrorResponse } from '../interfaces/error-response.interface.js';

const INTERNAL_ERROR_MESSAGE = 'Error interno del servidor';

/**
 * Captura cualquier excepcion y responde siempre con `ErrorResponse`.
 * Los errores no controlados (5xx) se registran con su traza, pero al cliente
 * solo se le devuelve un mensaje generico para no exponer detalles internos.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();
    const request: unknown = ctx.getRequest();

    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const body: ErrorResponse = {
      statusCode,
      error: STATUS_CODES[statusCode] ?? 'Error',
      message: INTERNAL_ERROR_MESSAGE,
      path: String(httpAdapter.getRequestUrl(request)),
      method: String(httpAdapter.getRequestMethod(request)),
      timestamp: new Date().toISOString(),
    };

    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        body.message = response;
      } else {
        const { message, error } = response as {
          message?: string | string[];
          error?: string;
        };
        body.message = message ?? exception.message;
        if (typeof error === 'string') body.error = error;
      }
    }

    if (statusCode >= 500) {
      this.logger.error(
        `${body.method} ${body.path} -> ${statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    httpAdapter.reply(ctx.getResponse(), body, statusCode);
  }
}
