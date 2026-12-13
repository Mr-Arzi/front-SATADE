import { Body, Controller, Get, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import {
  ApiIdParam,
  IdParam,
} from '../../common/decorators/id-param.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import { Rol } from '../../generated/prisma/client.js';
import {
  AsistenciaDetalleDto,
  AsistenciaDto,
  CorregirAsistenciaDto,
  CrearAsistenciaDto,
  ListarAsistenciasQueryDto,
} from './asistencias.dto.js';
import { AsistenciasService } from './asistencias.service.js';

const TODOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR];
const ADMINISTRATIVOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR];

@ApiTags('Asistencias')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Controller()
export class AsistenciasController {
  constructor(private readonly asistencias: AsistenciasService) {}

  @Get('inscripciones/:id/asistencias')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({
    summary: 'Asistencias de una inscripción (filtro opcional por fechas)',
  })
  @ApiOkResponse({ type: [AsistenciaDto] })
  @ApiNotFoundResponse({
    description: 'Inscripción no encontrada o fuera del alcance',
  })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Query() query: ListarAsistenciasQueryDto,
  ): Promise<AsistenciaDto[]> {
    return this.asistencias.listar(usuario, id, query);
  }

  @Post('inscripciones/:id/asistencias')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Registra la asistencia de una sesión (inscripción CURSANDO en periodo EN_CURSO)',
  })
  @ApiCreatedResponse({ type: AsistenciaDetalleDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos, fecha futura o fuera del periodo',
  })
  @ApiConflictResponse({
    description: 'Sesión ya registrada o inscripción no vigente',
  })
  @ApiNotFoundResponse({ description: 'Inscripción no encontrada' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CrearAsistenciaDto,
  ): Promise<AsistenciaDetalleDto> {
    return this.asistencias.crear(usuario, id, dto);
  }

  @Get('asistencias/:id')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({ summary: 'Asistencia con su historial de correcciones' })
  @ApiOkResponse({ type: AsistenciaDetalleDto })
  @ApiNotFoundResponse({
    description: 'No existe o es de un estudiante fuera del alcance',
  })
  obtener(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<AsistenciaDetalleDto> {
    return this.asistencias.obtener(usuario, id);
  }

  @Patch('asistencias/:id')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Corrige una asistencia (motivo obligatorio; queda en el historial)',
    description:
      'Con la inscripción vigente: ADMIN o COORD. Si la inscripción o el periodo están cerrados: corrección solo del ADMINISTRADOR.',
  })
  @ApiOkResponse({ type: AsistenciaDetalleDto })
  @ApiBadRequestResponse({ description: 'Sin cambios o datos inválidos' })
  @ApiForbiddenResponse({
    description: 'Rol no autorizado o corrección reservada al ADMINISTRADOR',
  })
  @ApiNotFoundResponse({ description: 'Asistencia no encontrada' })
  corregir(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CorregirAsistenciaDto,
  ): Promise<AsistenciaDetalleDto> {
    return this.asistencias.corregir(usuario, id, dto);
  }
}
