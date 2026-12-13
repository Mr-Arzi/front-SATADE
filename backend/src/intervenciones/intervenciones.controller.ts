import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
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
import {
  ActualizarIntervencionDto,
  CambiarEstadoIntervencionDto,
  CrearIntervencionDto,
  CrearSeguimientoDto,
  IntervencionDetalleDto,
  ListarIntervencionesQueryDto,
  PaginaIntervencionesDto,
} from './dto/intervenciones.dto.js';
import { IntervencionesService } from './intervenciones.service.js';

/**
 * Intervenciones. Los tres roles operan sobre las intervenciones de los
 * estudiantes de su alcance. No hay borrado: se cancelan.
 */
@ApiTags('Intervenciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
@Controller('intervenciones')
export class IntervencionesController {
  constructor(private readonly intervenciones: IntervencionesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista paginada (fecha programada descendente)' })
  @ApiOkResponse({ type: PaginaIntervencionesDto })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query() query: ListarIntervencionesQueryDto,
  ): Promise<PaginaIntervencionesDto> {
    return this.intervenciones.listar(usuario, query);
  }

  @Get(':id')
  @ApiIdParam()
  @ApiOperation({ summary: 'Detalle con seguimientos' })
  @ApiOkResponse({ type: IntervencionDetalleDto })
  @ApiNotFoundResponse({ description: 'No existe o está fuera del alcance' })
  obtener(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<IntervencionDetalleDto> {
    return this.intervenciones.obtener(usuario, id);
  }

  @Post()
  @ApiOperation({ summary: 'Programa una intervención (estado PROGRAMADA)' })
  @ApiCreatedResponse({ type: IntervencionDetalleDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos, tipo, responsable o alerta no válidos',
  })
  @ApiNotFoundResponse({ description: 'Estudiante fuera del alcance' })
  @ApiConflictResponse({ description: 'Estudiante dado de baja' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: CrearIntervencionDto,
  ): Promise<IntervencionDetalleDto> {
    return this.intervenciones.crear(usuario, dto);
  }

  @Patch(':id')
  @ApiIdParam()
  @ApiOperation({
    summary: 'Edita tipo, fecha, responsable, alerta o notas',
    description:
      'Solo PROGRAMADA o EN_PROCESO. El cambio queda registrado como seguimiento.',
  })
  @ApiOkResponse({ type: IntervencionDetalleDto })
  @ApiConflictResponse({ description: 'Estado final o sin cambios' })
  actualizar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: ActualizarIntervencionDto,
  ): Promise<IntervencionDetalleDto> {
    return this.intervenciones.actualizar(usuario, id, dto);
  }

  @Patch(':id/estado')
  @ApiIdParam()
  @ApiOperation({
    summary: 'Cambia el estado (y registra fecha y resultado al realizarla)',
    description:
      'PROGRAMADA → EN_PROCESO | REALIZADA | CANCELADA; EN_PROCESO → REALIZADA | CANCELADA. En una REALIZADA solo se corrigen fechaRealizada y resultado.',
  })
  @ApiOkResponse({ type: IntervencionDetalleDto })
  @ApiBadRequestResponse({ description: 'Falta fechaRealizada o fecha futura' })
  @ApiConflictResponse({ description: 'Transición no permitida' })
  cambiarEstado(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CambiarEstadoIntervencionDto,
  ): Promise<IntervencionDetalleDto> {
    return this.intervenciones.cambiarEstado(usuario, id, dto);
  }

  @Post(':id/seguimientos')
  @ApiIdParam()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Agrega una nota de seguimiento' })
  @ApiCreatedResponse({ type: IntervencionDetalleDto })
  agregarSeguimiento(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CrearSeguimientoDto,
  ): Promise<IntervencionDetalleDto> {
    return this.intervenciones.agregarSeguimiento(usuario, id, dto);
  }
}
