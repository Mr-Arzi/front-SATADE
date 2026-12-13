import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  Recortar,
  RecortarMayusculas,
  RecortarMinusculas,
} from './transformaciones.js';

export const PATRON_MATRICULA = /^[A-Z0-9-]{1,20}$/;
export const PATRON_GRUPO = /^[A-Z0-9][A-Z0-9 -]{0,19}$/;
export const PATRON_TELEFONO = /^\+?[0-9 ()-]{7,20}$/;
export const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Registro de estudiante. Las relaciones se envian por identificador
 * (`carreraId`, `tutorId`) y se validan en la base de datos; no se aceptan
 * nombres de carrera o tutor.
 */
export class CrearEstudianteDto {
  @ApiProperty({
    example: 'S26000010',
    description: 'Única. Letras, dígitos y guiones; se guarda en mayúsculas.',
  })
  @RecortarMayusculas()
  @IsString()
  @Matches(PATRON_MATRICULA, {
    message: 'matricula solo admite letras, dígitos y guiones (máximo 20)',
  })
  matricula!: string;

  @ApiProperty({
    example: 'Daniela Fuentes Arriaga',
    minLength: 3,
    maxLength: 150,
  })
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'nombre debe tener al menos 3 caracteres' })
  @MaxLength(150)
  nombre!: string;

  @ApiProperty({
    example: 1,
    description: 'Identificador de una carrera activa.',
  })
  @IsInt({ message: 'carreraId debe ser un número entero' })
  @Min(1)
  carreraId!: number;

  @ApiProperty({
    example: '101',
    description:
      'Texto libre (el modelo no tiene catálogo de grupos); se guarda en mayúsculas.',
  })
  @RecortarMayusculas()
  @IsString()
  @Matches(PATRON_GRUPO, {
    message:
      'grupo solo admite letras, dígitos, espacios y guiones (máximo 20)',
  })
  grupo!: string;

  @ApiPropertyOptional({
    example: 3,
    description:
      'Usuario activo con rol TUTOR. Se registra en el historial de asignaciones.',
  })
  @IsOptional()
  @IsInt({ message: 'tutorId debe ser un número entero' })
  @Min(1)
  tutorId?: number;

  @ApiPropertyOptional({ example: 's26000010@universidad.example' })
  @IsOptional()
  @RecortarMinusculas()
  @IsEmail(
    {},
    { message: 'correoInstitucional debe ser un correo electrónico válido' },
  )
  @MaxLength(254)
  correoInstitucional?: string | null;

  @ApiPropertyOptional({ example: '+52 228 123 4567' })
  @IsOptional()
  @Recortar()
  @Matches(PATRON_TELEFONO, { message: 'telefono no es válido' })
  telefono?: string | null;

  @ApiPropertyOptional({
    example: '2005-04-18',
    description: 'Fecha (AAAA-MM-DD), no futura.',
  })
  @IsOptional()
  @Matches(PATRON_FECHA, {
    message: 'fechaNacimiento debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'fechaNacimiento no es una fecha válida' },
  )
  fechaNacimiento?: string | null;

  @ApiPropertyOptional({ example: 2, minimum: 1, maximum: 20 })
  @IsOptional()
  @IsInt({ message: 'semestreActual debe ser un número entero' })
  @Min(1)
  @Max(20)
  semestreActual?: number | null;

  @ApiPropertyOptional({
    example: 'https://archivos.universidad.example/fotos/s26000010.jpg',
  })
  @IsOptional()
  @IsUrl(
    { protocols: ['https', 'http'], require_protocol: true },
    { message: 'fotoUrl debe ser una URL http(s)' },
  )
  @MaxLength(500)
  fotoUrl?: string | null;
}
