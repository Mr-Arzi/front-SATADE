import {
  type ArgumentsHost,
  BadRequestException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import type { ErrorResponse } from '../interfaces/error-response.interface.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

describe('AllExceptionsFilter', () => {
  let reply: { body?: ErrorResponse; status?: number };
  let filter: AllExceptionsFilter;
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ url: '/api/v1/recurso', method: 'POST' }),
      getResponse: () => ({}),
    }),
  } as unknown as ArgumentsHost;

  beforeAll(() => Logger.overrideLogger(false));

  beforeEach(() => {
    reply = {};
    const adapterHost = {
      httpAdapter: {
        getRequestUrl: (req: { url: string }) => req.url,
        getRequestMethod: (req: { method: string }) => req.method,
        reply: (_res: unknown, body: ErrorResponse, status: number) => {
          reply = { body, status };
        },
      },
    } as unknown as HttpAdapterHost;
    filter = new AllExceptionsFilter(adapterHost);
  });

  it('normaliza una HttpException con mensaje simple', () => {
    filter.catch(new NotFoundException('Estudiante no encontrado'), host);

    expect(reply.status).toBe(404);
    expect(reply.body).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'Estudiante no encontrado',
      path: '/api/v1/recurso',
      method: 'POST',
      timestamp: expect.any(String),
    });
  });

  it('conserva la lista de mensajes de validacion', () => {
    filter.catch(
      new BadRequestException(['nombre es obligatorio', 'correo no valido']),
      host,
    );

    expect(reply.status).toBe(400);
    expect(reply.body?.message).toEqual([
      'nombre es obligatorio',
      'correo no valido',
    ]);
    expect(reply.body?.error).toBe('Bad Request');
  });

  it('oculta los detalles de errores no controlados', () => {
    filter.catch(new Error('fallo de conexion con detalles internos'), host);

    expect(reply.status).toBe(500);
    expect(reply.body).toMatchObject({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Error interno del servidor',
    });
    expect(JSON.stringify(reply.body)).not.toContain('detalles internos');
  });
});
