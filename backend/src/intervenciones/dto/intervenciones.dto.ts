import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { EsFecha, Recortar } from '../../academico/validaciones.js';
import {
  MetaPaginacionDto,
  PaginacionQueryDto,
} from '../../common/dto/paginacion.dto.js';
import { PATRON_GRUPO } from '../../estudiantes/dto/crear-estudiante.dto.js';
import { ReferenciaDto } from '../../estudiantes/dto/estudiante-respuesta.dto.js';
import { RecortarMayusculas } from '../../estudiantes/dto/transformaciones.js';
import { EstudianteRefDto } from '../../alertas/dto/alertas.dto.js';
import {
  EstadoAlerta,
  EstadoIntervencion,
  NivelRiesgo,
  OrigenAlerta,
  ResultadoIntervencion,
} from '../../generated/prisma/client.js';

// ─────────────────────────────── Entrada ───────────────────────────────

export class ListarIntervencionesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ description: 'Busca en nombre o matrícula del estudiante.' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number)
  @IsInt({ message: 'estudianteId debe ser un número entero' }) @Min(1)
  estudianteId?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number)
  @IsInt({ message: 'alertaId debe ser un número entero' }) @Min(1)
  alertaId?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number)
  @IsInt({ message: 'tipoId debe ser un número entero' }) @Min(1)
  tipoId?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number)
  @IsInt({ message: 'carreraId debe ser un número entero' }) @Min(1)
  carreraId?: number;

  @ApiPropertyOptional({ example: '101' })
  @IsOptional()
  @RecortarMayusculas()
  @Matches(PATRON_GRUPO, { message: 'grupo no es válido' })
  grupo?: string;

  @ApiPropertyOptional({ enum: EstadoIntervencion })
  @IsOptional()
  @IsEnum(EstadoIntervencion, { message: 'estado no es válido' })
  estado?: EstadoIntervencion;

  @ApiPropertyOptional({ enum: ResultadoIntervencion })
  @IsOptional()
  @IsEnum(ResultadoIntervencion, { message: 'resultado no es válido' })
  resultado?: ResultadoIntervencion;

  @ApiPropertyOptional({ example: '2026-03-01', description: 'fechaProgramada desde (inclusive).' })
  @IsOptional()
  @EsFecha('desde')
  desde?: string;

  @ApiPropertyOptional({ example: '2026-03-31', description: 'fechaProgramada hasta (inclusive).' })
  @IsOptional()
  @EsFecha('hasta')
  hasta?: string;
}

/** Campos comunes del alta y la edicion. */
class DatosIntervencionDto {
  @ApiPropertyOptional({ example: 2, nullable: true, description: 'Alerta del mismo estudiante que motiva la intervención.' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt({ message: 'alertaId debe ser un número entero' })
  @Min(1)
  alertaId?: number | null;

  @ApiPropertyOptional({
    example: 3,
    description: 'Usuario responsable. Exactamente uno de responsableId o responsableExterno.',
  })
  @IsOptional()
  @IsInt({ message: 'responsableId debe ser un número entero' })
  @Min(1)
  responsableId?: number;

  @ApiPropertyOptional({ example: 'Departamento de Psicología', maxLength: 150 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'responsableExterno debe tener al menos 3 caracteres' })
  @MaxLength(150)
  responsableExterno?: string;

  @ApiPropertyOptional({ maxLength: 2000, nullable: true, description: 'Notas de la intervención.' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Recortar()
  @IsString()
  @MaxLength(2000)
  descripcion?: string | null;
}

export class CrearIntervencionDto extends DatosIntervencionDto {
  @ApiProperty({ example: 1 })
  @IsInt({ message: 'estudianteId debe ser un número entero' })
  @Min(1)
  estudianteId!: number;

  @ApiProperty({ example: 1, description: 'Tipo de intervención activo.' })
  @IsInt({ message: 'tipoId debe ser un número entero' })
  @Min(1)
  tipoId!: number;

  @ApiProperty({ example: '2026-03-20' })
  @EsFecha('fechaProgramada')
  fechaProgramada!: string;
}

export class ActualizarIntervencionDto extends DatosIntervencionDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt({ message: 'tipoId debe ser un número entero' })
  @Min(1)
  tipoId?: number;

  @ApiPropertyOptional({ example: '2026-03-20' })
  @IsOptional()
  @EsFecha('fechaProgramada')
  fechaProgramada?: string;
}

export class CambiarEstadoIntervencionDto {
  @ApiProperty({ enum: EstadoIntervencion })
  @IsEnum(EstadoIntervencion, { message: 'estado no es válido' })
  estado!: EstadoIntervencion;

  @ApiPropertyOptional({ example: '2026-03-20', description: 'Obligatoria al pasar a REALIZADA.' })
  @IsOptional()
  @EsFecha('fechaRealizada')
  fechaRealizada?: string;

  @ApiPropertyOptional({ enum: ResultadoIntervencion, description: 'Solo con estado REALIZADA.' })
  @IsOptional()
  @IsEnum(ResultadoIntervencion, { message: 'resultado no es válido' })
  resultado?: ResultadoIntervencion;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  comentario?: string;
}

export class CrearSeguimientoDto {
  @ApiProperty({ maxLength: 2000 })
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'descripcion debe tener al menos 3 caracteres' })
  @MaxLength(2000)
  descripcion!: string;

  @ApiPropertyOptional({ example: '2026-03-27T16:00:00Z', description: 'Por defecto, ahora. No puede ser futura.' })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'fecha no es una fecha válida' })
  fecha?: string;
}

// ─────────────────────────────── Salida ────────────────────────────────

export class AlertaRefDto {
  @ApiProperty() id!: number;
  @ApiProperty() motivo!: string;
  @ApiProperty({ enum: NivelRiesgo }) nivel!: NivelRiesgo;
  @ApiProperty({ enum: EstadoAlerta }) estado!: EstadoAlerta;
  @ApiProperty({ enum: OrigenAlerta }) origen!: OrigenAlerta;
}

export class IntervencionResumenDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: EstadoIntervencion }) estado!: EstadoIntervencion;
  @ApiProperty({ enum: ResultadoIntervencion, nullable: true })
  resultado!: ResultadoIntervencion | null;
  @ApiProperty({ example: '2026-03-20' }) fechaProgramada!: string;
  @ApiProperty({ nullable: true, type: String }) fechaRealizada!: string | null;
  @ApiProperty({ nullable: true, type: String }) descripcion!: string | null;
  @ApiProperty({ type: ReferenciaDto }) tipo!: ReferenciaDto;
  @ApiProperty({ type: ReferenciaDto, nullable: true }) responsable!: ReferenciaDto | null;
  @ApiProperty({ nullable: true, type: String }) responsableExterno!: string | null;
  @ApiProperty({ type: ReferenciaDto }) registradoPor!: ReferenciaDto;
  @ApiProperty({ type: AlertaRefDto, nullable: true }) alerta!: AlertaRefDto | null;
  @ApiProperty({ type: EstudianteRefDto }) estudiante!: EstudianteRefDto;
  @ApiProperty() totalSeguimientos!: number;
  @ApiProperty() creadoEn!: Date;
  @ApiProperty() actualizadoEn!: Date;
}

export class SeguimientoDto {
  @ApiProperty() id!: number;
  @ApiProperty() fecha!: Date;
  @ApiProperty() descripcion!: string;
  @ApiProperty({ type: ReferenciaDto }) registradoPor!: ReferenciaDto;
}

export class IntervencionDetalleDto extends IntervencionResumenDto {
  @ApiProperty({ type: [SeguimientoDto], description: 'Del más antiguo al más reciente.' })
  seguimientos!: SeguimientoDto[];
}

export class PaginaIntervencionesDto {
  @ApiProperty({ type: [IntervencionResumenDto] }) data!: IntervencionResumenDto[];
  @ApiProperty({ type: MetaPaginacionDto }) meta!: MetaPaginacionDto;
}
