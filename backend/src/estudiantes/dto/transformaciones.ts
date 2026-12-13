import { Transform } from 'class-transformer';

/** Recorta espacios de un texto (deja intactos otros tipos para que los rechace la validacion). */
export const Recortar = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Recorta y pasa a mayusculas (matricula y grupo: evita duplicados "a1" / "A1"). */
export const RecortarMayusculas = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  );

/** Recorta y pasa a minusculas (correo institucional; la BD exige minusculas). */
export const RecortarMinusculas = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
