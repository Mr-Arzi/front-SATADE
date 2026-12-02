import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { EstadoAsistencia } from '../../generated/prisma/client.js';
import { EsFecha, EsHora, Recortar } from '../validaciones.js';

const ESTADOS = Object.values(EstadoAsistencia);
const SiSeEnvia = (campo: string) =>
  ValidateIf((dto: Record<string, unknown>) => dto[campo] !== undefined);

export class CrearAsistenciaDto {
  @ApiProperty({
    example: '2027-03-15',
    description: 'Dentro del periodo de la inscripción y no futura.',
  })
  @EsFecha('fecha')
  fecha!: string;

  @ApiPropertyOptional({
    example: 1,
    default: 1,
    description: 'Distingue varias sesiones de la misma materia en un día.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  numeroSesion?: number;

  @ApiPropertyOptional({ example: '08:00' })
  @IsOptional()
  @EsHora('horaInicio')
  horaInicio?: string;

  @ApiProperty({
    enum: EstadoAsistencia,
    description:
      'Se guarda tal cual: un RETARDO o una JUSTIFICADA no se convierten en AUSENTE.',
  })
  @IsIn(ESTADOS, { message: `estado debe ser uno de: ${ESTADOS.join(', ')}` })
  estado!: EstadoAsistencia;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  observaciones?: string;
}

/** Correccion controlada: fecha y sesion identifican el registro y no cambian. */
export class CorregirAsistenciaDto {
  @ApiPropertyOptional({ enum: EstadoAsistencia })
  @SiSeEnvia('estado')
  @IsIn(ESTADOS, { message: `estado debe ser uno de: ${ESTADOS.join(', ')}` })
  estado?: EstadoAsistencia;

  @ApiPropertyOptional({ nullable: true, example: '10:00' })
  @IsOptional()
  @EsHora('horaInicio')
  horaInicio?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  observaciones?: string | null;

  @ApiProperty({
    example: 'Presentó justificante médico',
    description: 'Obligatorio: queda en el historial.',
  })
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'motivo es obligatorio (mínimo 3 caracteres)' })
  @MaxLength(500)
  motivo!: string;
}

export class ListarAsistenciasQueryDto {
  @ApiPropertyOptional({ example: '2027-03-01' })
  @IsOptional()
  @EsFecha('desde')
  desde?: string;
  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsOptional()
  @EsFecha('hasta')
  hasta?: string;
}

class RefDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}

export class CambioAsistenciaDto {
  @ApiProperty({
    example: { estado: { antes: 'AUSENTE', despues: 'JUSTIFICADA' } },
  })
  cambios!: Record<string, { antes: unknown; despues: unknown }>;
  @ApiProperty() motivo!: string;
  @ApiProperty() correccionAdministrativa!: boolean;
  @ApiProperty({ type: RefDto }) cambiadoPor!: RefDto;
  @ApiProperty() fecha!: Date;
}

export class AsistenciaDto {
  @ApiProperty() id!: number;
  @ApiProperty() inscripcionId!: number;
  @ApiProperty({ example: '2027-03-15' }) fecha!: string;
  @ApiProperty() numeroSesion!: number;
  @ApiProperty({ nullable: true, type: String, example: '08:00' }) horaInicio!:
    string | null;
  @ApiProperty({ enum: EstadoAsistencia }) estado!: EstadoAsistencia;
  @ApiProperty({ nullable: true, type: String }) observaciones!: string | null;
  @ApiProperty({ type: RefDto }) registradoPor!: RefDto;
  @ApiProperty() creadoEn!: Date;
  @ApiProperty() actualizadoEn!: Date;
  @ApiProperty() correcciones!: number;
}

export class AsistenciaDetalleDto extends AsistenciaDto {
  @ApiProperty({ type: [CambioAsistenciaDto] })
  historial!: CambioAsistenciaDto[];
}
