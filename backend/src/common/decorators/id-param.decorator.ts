import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiParam } from '@nestjs/swagger';
import { ParseIdPipe } from '../pipes/parse-id.pipe.js';

const pipe = new ParseIdPipe();

/**
 * Lee y valida el identificador de la ruta sobre el texto original.
 *
 * Con `@Param('id', pipe)`, el ValidationPipe global (transform: true)
 * convierte antes el valor a Number, de modo que "1e3" llegaria como 1000 y
 * "01" como 1. Un decorador propio no pasa por esa conversion.
 */
export const IdParam = (nombre = 'id') =>
  createParamDecorator((campo: string, ctx: ExecutionContext): number =>
    pipe.transform(
      String(
        ctx.switchToHttp().getRequest<{ params: Record<string, string> }>()
          .params[campo] ?? '',
      ),
    ),
  )(nombre);

/** Documenta en Swagger el parametro de ruta validado por @IdParam(). */
export const ApiIdParam = (nombre = 'id') =>
  applyDecorators(
    ApiParam({
      name: nombre,
      type: Number,
      description: 'Entero positivo',
      example: 1,
    }),
  );
