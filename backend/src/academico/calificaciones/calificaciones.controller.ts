import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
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
  ActualizarCalificacionDto,
  CalificacionDetalleDto,
  CalificacionDto,
  CrearCalificacionDto,
} from './calificaciones.dto.js';
import { CalificacionesService } from './calificaciones.service.js';

const TODOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR];
const ADMINISTRATIVOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR];

@ApiTags('Calificaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Controller()
export class CalificacionesController {
  constructor(private readonly calificaciones: CalificacionesService) {}

  @Get('inscripciones/:id/calificaciones')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({ summary: 'Calificaciones de una inscripción' })
  @ApiOkResponse({ type: [CalificacionDto] })
  @ApiNotFoundResponse({
    description: 'Inscripción no encontrada o fuera del alcance',
  })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<CalificacionDto[]> {
    return this.calificaciones.listar(usuario, id);
  }

  @Post('inscripciones/:id/calificaciones')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Registra una calificación (inscripción CURSANDO en periodo EN_CURSO)',
  })
  @ApiCreatedResponse({ type: CalificacionDetalleDto })
  @ApiBadRequestResponse({
    description:
      'Valores inválidos, supera la máxima o fecha fuera del periodo',
  })
  @ApiConflictResponse({
    description: 'Evaluación duplicada o inscripción no vigente',
  })
  @ApiNotFoundResponse({ description: 'Inscripción no encontrada' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CrearCalificacionDto,
  ): Promise<CalificacionDetalleDto> {
    return this.calificaciones.crear(usuario, id, dto);
  }

  @Get('calificaciones/:id')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({ summary: 'Calificación con su historial de ediciones' })
  @ApiOkResponse({ type: CalificacionDetalleDto })
  @ApiNotFoundResponse({
    description: 'No existe o es de un estudiante fuera del alcance',
  })
  obtener(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<CalificacionDetalleDto> {
    return this.calificaciones.obtener(usuario, id);
  }

  @Patch('calificaciones/:id')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Edita una calificación (motivo obligatorio; queda en el historial)',
    description:
      'Con la inscripción vigente: ADMIN o COORD. Si la inscripción o el periodo están cerrados: corrección solo del ADMINISTRADOR.',
  })
  @ApiOkResponse({ type: CalificacionDetalleDto })
  @ApiBadRequestResponse({
    description: 'Sin cambios, valores inválidos o supera la máxima',
  })
  @ApiForbiddenResponse({
    description: 'Rol no autorizado o corrección reservada al ADMINISTRADOR',
  })
  @ApiNotFoundResponse({ description: 'Calificación no encontrada' })
  actualizar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: ActualizarCalificacionDto,
  ): Promise<CalificacionDetalleDto> {
    return this.calificaciones.actualizar(usuario, id, dto);
  }
}
