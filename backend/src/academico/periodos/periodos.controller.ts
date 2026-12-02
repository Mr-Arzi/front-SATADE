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
  ActualizarPeriodoDto,
  CambiarEstadoPeriodoDto,
  CrearPeriodoDto,
  ListarPeriodosQueryDto,
  PeriodoDetalleDto,
  PeriodoDto,
} from './periodos.dto.js';
import { PeriodosService } from './periodos.service.js';

const TODOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR];
const ADMINISTRATIVOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR];

@ApiTags('Periodos académicos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Controller('periodos')
export class PeriodosController {
  constructor(private readonly periodos: PeriodosService) {}

  @Get()
  @Roles(...TODOS)
  @ApiOperation({ summary: 'Lista los periodos (más recientes primero)' })
  @ApiOkResponse({ type: [PeriodoDto] })
  listar(@Query() query: ListarPeriodosQueryDto): Promise<PeriodoDto[]> {
    return this.periodos.listar(query);
  }

  @Get(':id')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({ summary: 'Detalle del periodo con su historial de estados' })
  @ApiOkResponse({ type: PeriodoDetalleDto })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado' })
  obtener(@IdParam() id: number): Promise<PeriodoDetalleDto> {
    return this.periodos.obtener(id);
  }

  @Post()
  @Roles(...ADMINISTRATIVOS)
  @ApiOperation({ summary: 'Registra un periodo (PLANIFICADO o EN_CURSO)' })
  @ApiCreatedResponse({ type: PeriodoDetalleDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos o fechas incoherentes',
  })
  @ApiConflictResponse({ description: 'Clave duplicada' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: CrearPeriodoDto,
  ): Promise<PeriodoDetalleDto> {
    return this.periodos.crear(usuario, dto);
  }

  @Patch(':id')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Edita clave, nombre o fechas de un periodo PLANIFICADO o EN_CURSO',
  })
  @ApiOkResponse({ type: PeriodoDetalleDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos o fechas incoherentes',
  })
  @ApiConflictResponse({
    description:
      'Periodo cerrado, clave duplicada o asistencias fuera de las nuevas fechas',
  })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  actualizar(
    @IdParam() id: number,
    @Body() dto: ActualizarPeriodoDto,
  ): Promise<PeriodoDetalleDto> {
    return this.periodos.actualizar(id, dto);
  }

  @Patch(':id/estado')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary: 'Cambia el estado del periodo',
    description:
      'PLANIFICADO → EN_CURSO → FINALIZADO; PLANIFICADO o EN_CURSO → CANCELADO (motivo obligatorio). Al iniciar, las inscripciones INSCRITA pasan a CURSANDO.',
  })
  @ApiOkResponse({ type: PeriodoDetalleDto })
  @ApiConflictResponse({ description: 'Transición no permitida' })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  cambiarEstado(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CambiarEstadoPeriodoDto,
  ): Promise<PeriodoDetalleDto> {
    return this.periodos.cambiarEstado(usuario, id, dto);
  }
}
