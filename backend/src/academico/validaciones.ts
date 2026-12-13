import { Transform } from 'class-transformer';
import { IsISO8601, Matches } from 'class-validator';
import { applyDecorators } from '@nestjs/common';

export const Recortar = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Fecha 'AAAA-MM-DD' valida. */
export const EsFecha = (campo: string) =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, {
      message: `${campo} debe tener el formato AAAA-MM-DD`,
    }),
    IsISO8601({ strict: true }, { message: `${campo} no es una fecha válida` }),
  );

/** Hora 'HH:MM' (24 h). */
export const EsHora = (campo: string) =>
  Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: `${campo} debe tener el formato HH:MM (24 h)`,
  });
