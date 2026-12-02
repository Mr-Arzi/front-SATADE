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
  CambiarEstadoInscripcionDto,
  CrearInscripcionDto,
  InscripcionDetalleDto,
  InscripcionDto,
  ListarInscripcionesQueryDto,
} from './inscripciones.dto.js';
import { InscripcionesService } from './inscripciones.service.js';

const TODOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR];
const ADMINISTRATIVOS = [Rol.ADMINISTRADOR, Rol.COORDINADOR];

@ApiTags('Inscripciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Controller()
export class InscripcionesController {
  constructor(private readonly inscripciones: InscripcionesService) {}

  @Get('estudiantes/:id/inscripciones')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Inscripciones de un estudiante (el TUTOR solo de sus estudiantes)',
  })
  @ApiOkResponse({ type: [InscripcionDto] })
  @ApiNotFoundResponse({
    description: 'Estudiante no encontrado o fuera del alcance',
  })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Query() query: ListarInscripcionesQueryDto,
  ): Promise<InscripcionDto[]> {
    return this.inscripciones.listarDeEstudiante(usuario, id, query);
  }

  @Post('inscripciones')
  @Roles(...ADMINISTRATIVOS)
  @ApiOperation({
    summary:
      'Inscribe a un estudiante en una materia de su carrera en un periodo abierto',
  })
  @ApiCreatedResponse({ type: InscripcionDetalleDto })
  @ApiBadRequestResponse({
    description:
      'Estudiante, materia o periodo inexistentes; materia inactiva o de otra carrera',
  })
  @ApiConflictResponse({
    description:
      'Inscripción duplicada, estudiante dado de baja o periodo cerrado',
  })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: CrearInscripcionDto,
  ): Promise<InscripcionDetalleDto> {
    return this.inscripciones.crear(usuario, dto);
  }

  @Get('inscripciones/:id')
  @Roles(...TODOS)
  @ApiIdParam()
  @ApiOperation({
    summary: 'Detalle de una inscripción con su historial de estados',
  })
  @ApiOkResponse({ type: InscripcionDetalleDto })
  @ApiNotFoundResponse({
    description: 'No existe o es de un estudiante fuera del alcance',
  })
  obtener(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<InscripcionDetalleDto> {
    return this.inscripciones.obtener(usuario, id);
  }

  @Patch('inscripciones/:id/estado')
  @Roles(...ADMINISTRATIVOS)
  @ApiIdParam()
  @ApiOperation({
    summary: 'Cambia el estado de una inscripción',
    description:
      'Normal (ADMIN/COORD, periodo abierto): INSCRITA → CURSANDO | BAJA; CURSANDO → APROBADA | REPROBADA | BAJA. Otros cambios o periodos cerrados: corrección solo del ADMINISTRADOR, con motivo. Nunca borra calificaciones ni asistencias.',
  })
  @ApiOkResponse({ type: InscripcionDetalleDto })
  @ApiBadRequestResponse({ description: 'Falta el motivo' })
  @ApiConflictResponse({
    description: 'Mismo estado o transición incompatible con el periodo',
  })
  @ApiForbiddenResponse({
    description: 'Rol no autorizado o corrección reservada al ADMINISTRADOR',
  })
  @ApiNotFoundResponse({ description: 'Inscripción no encontrada' })
  cambiarEstado(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: CambiarEstadoInscripcionDto,
  ): Promise<InscripcionDetalleDto> {
    return this.inscripciones.cambiarEstado(usuario, id, dto);
  }
}
