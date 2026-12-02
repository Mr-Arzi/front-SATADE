import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  PATRON_FECHA,
  PATRON_GRUPO,
  PATRON_MATRICULA,
  PATRON_TELEFONO,
} from './crear-estudiante.dto.js';
import {
  Recortar,
  RecortarMayusculas,
  RecortarMinusculas,
} from './transformaciones.js';

/** Solo valida el campo si se envio (permite omitirlo, pero no enviarlo como null). */
const SiSeEnvia = (campo: string) =>
  ValidateIf((dto: Record<string, unknown>) => dto[campo] !== undefined);

/**
 * Edicion parcial. Campos obligatorios del modelo (matricula, nombre, carrera,
 * grupo): pueden omitirse, pero no vaciarse ni enviarse como null. Campos de
 * contacto: `null` los borra. El tutor se cambia con
 * `PUT /estudiantes/:id/tutor` (conserva el historial) y el estado con
 * `DELETE` / `POST :id/reactivar`; no son editables aqui.
 */
export class ActualizarEstudianteDto {
  @ApiPropertyOptional({ example: 'S26000010' })
  @SiSeEnvia('matricula')
  @RecortarMayusculas()
  @IsNotEmpty({ message: 'matricula no puede estar vacía' })
  @IsString()
  @Matches(PATRON_MATRICULA, {
    message: 'matricula solo admite letras, dígitos y guiones (máximo 20)',
  })
  matricula?: string;

  @ApiPropertyOptional({ example: 'Daniela Fuentes Arriaga' })
  @SiSeEnvia('nombre')
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'nombre debe tener al menos 3 caracteres' })
  @MaxLength(150)
  nombre?: string;

  @ApiPropertyOptional({ example: 2 })
  @SiSeEnvia('carreraId')
  @IsInt({ message: 'carreraId debe ser un número entero' })
  @Min(1)
  carreraId?: number;

  @ApiPropertyOptional({ example: '102' })
  @SiSeEnvia('grupo')
  @RecortarMayusculas()
  @IsString()
  @Matches(PATRON_GRUPO, {
    message:
      'grupo solo admite letras, dígitos, espacios y guiones (máximo 20)',
  })
  grupo?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @RecortarMinusculas()
  @IsEmail(
    {},
    { message: 'correoInstitucional debe ser un correo electrónico válido' },
  )
  @MaxLength(254)
  correoInstitucional?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Recortar()
  @Matches(PATRON_TELEFONO, { message: 'telefono no es válido' })
  telefono?: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2005-04-18' })
  @IsOptional()
  @Matches(PATRON_FECHA, {
    message: 'fechaNacimiento debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'fechaNacimiento no es una fecha válida' },
  )
  fechaNacimiento?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 20 })
  @IsOptional()
  @IsInt({ message: 'semestreActual debe ser un número entero' })
  @Min(1)
  @Max(20)
  semestreActual?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUrl(
    { protocols: ['https', 'http'], require_protocol: true },
    { message: 'fotoUrl debe ser una URL http(s)' },
  )
  @MaxLength(500)
  fotoUrl?: string | null;
}
