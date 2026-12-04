import { Body, Controller, Get, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import {
  ApiIdParam,
  IdParam,
} from '../common/decorators/id-param.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator.js';
import { Rol } from '../generated/prisma/client.js';
import { AlertasService } from './alertas.service.js';
import {
  AlertaDetalleDto,
  CambiarEstadoAlertaDto,
  CrearAlertaDto,
  ListarAlertasQueryDto,
  PaginaAlertasDto,
} from './dto/alertas.dto.js';

/**
 * Alertas tempranas. Los tres roles operan sobre las alertas de los
 * estudiantes de su alcance (el TUTOR, solo las de sus estudiantes activos).
 */
@ApiTags('Alertas')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
@Controller('alertas')
export class AlertasController {
  constructor(private readonly alertas: AlertasService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista paginada de alertas (más recientes primero)',
  })
  @ApiOkResponse({ type: PaginaAlertasDto })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query() query: ListarAlertasQueryDto,
  ): Promise<PaginaAlertasDto> {
    return this.alertas.listar(usuario, query);
  }

  @Get(':id')
  @ApiIdParam()
  @ApiOperation({
    summary: 'Detalle con historial de estados, evaluación e intervenciones',
  })
  @ApiOkResponse({ type: AlertaDetalleDto })
  @ApiNotFoundResponse({ description: 'No existe o está fuera del alcance' })
  obtener(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<AlertaDetalleDto> {
    return this.alertas.obtener(usuario, id);
  }

  @Post()
  @ApiOperation({
    summary: 'Registra una alerta MANUAL',
    description:
      'La alerta nace ABIERTA y el alta queda en su historial. Las alertas automáticas no se crean por esta ruta.',
  })
  @ApiCreatedResponse({ type: AlertaDetalleDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos o evaluación ajena' })
  @ApiNotFoundResponse({ description: 'Estudiante fuera del alcance' })
  @ApiConflictResponse({ description: 'Estudiante dado de baja' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: CrearAlertaDto,
  ): Promise<AlertaDetalleDto> {
    return this.alertas.crear(usuario, dto);
  }

  @Patch(':id/estado')
  @ApiIdParam()
  @ApiOperation({
    summary: 'Cambia el estado y lo registra en el historial',
  })
  @ApiOkResponse({ type: AlertaDetalleDto })
  @ApiNotFoundResponse({ description: 'No existe o está fuera del alcance' })
  @ApiConflictResponse({ description: 'La alerta ya está en ese estado' })
  cambiarEstado(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CambiarEstadoAlertaDto,
  ): Promise<AlertaDetalleDto> {
    return this.alertas.cambiarEstado(usuario, id, dto);
  }
}
