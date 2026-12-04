import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator.js';
import { Rol } from '../generated/prisma/client.js';
import { CatalogosService } from './catalogos.service.js';

class OpcionDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}

class TutorOpcionDto extends OpcionDto {
  @ApiProperty() correo!: string;
}

class ResponsableOpcionDto extends OpcionDto {
  @ApiProperty({ enum: Rol }) rol!: Rol;
}

class MateriaOpcionDto extends OpcionDto {
  @ApiProperty() clave!: string;
  @ApiProperty() carreraId!: number;
}

class GruposQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  carreraId?: number;
}

/**
 * Catalogos para los selects del frontend (carrera, grupo y tutor del
 * formulario de estudiantes, y filtros del listado).
 */
@ApiTags('Catálogos')
@ApiBearerAuth()
@Controller('catalogos')
export class CatalogosController {
  constructor(private readonly catalogos: CatalogosService) {}

  @Get('carreras')
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({ summary: 'Carreras activas' })
  @ApiOkResponse({ type: [OpcionDto] })
  carreras() {
    return this.catalogos.carreras();
  }

  @Get('materias')
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({ summary: 'Materias activas (filtro opcional por carrera)' })
  @ApiOkResponse({ type: [MateriaOpcionDto] })
  materias(@Query() query: GruposQueryDto) {
    return this.catalogos.materias(query.carreraId);
  }

  @Get('grupos')
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({
    summary:
      'Grupos con estudiantes activos (el TUTOR ve solo los de sus estudiantes)',
  })
  @ApiOkResponse({ type: [String] })
  grupos(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query() query: GruposQueryDto,
  ) {
    return this.catalogos.grupos(usuario, query.carreraId);
  }

  @Get('tutores')
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  @ApiOperation({
    summary: 'Tutores activos asignables (ADMINISTRADOR y COORDINADOR)',
  })
  @ApiOkResponse({ type: [TutorOpcionDto] })
  tutores() {
    return this.catalogos.tutores();
  }

  @Get('tipos-intervencion')
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({ summary: 'Tipos de intervención activos' })
  @ApiOkResponse({ type: [OpcionDto] })
  tiposIntervencion() {
    return this.catalogos.tiposIntervencion();
  }

  @Get('responsables')
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({
    summary: 'Usuarios activos que pueden ser responsables de una intervención',
  })
  @ApiOkResponse({ type: [ResponsableOpcionDto] })
  responsables() {
    return this.catalogos.responsables();
  }
}
