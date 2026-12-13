import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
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
  HistorialAcademicoDto,
  ResumenAcademicoDto,
  ResumenQueryDto,
} from './historial.dto.js';
import { HistorialAcademicoService } from './historial.service.js';

@ApiTags('Historial académico')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
@Controller('estudiantes')
export class HistorialAcademicoController {
  constructor(private readonly historial: HistorialAcademicoService) {}

  @Get(':id/historial-academico')
  @ApiIdParam()
  @ApiOperation({
    summary:
      'Historial académico: periodos, materias, calificaciones y conteo de asistencias',
  })
  @ApiOkResponse({ type: HistorialAcademicoDto })
  @ApiNotFoundResponse({
    description: 'Estudiante no encontrado o fuera del alcance',
  })
  obtenerHistorial(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<HistorialAcademicoDto> {
    return this.historial.historial(usuario, id);
  }

  @Get(':id/resumen-academico')
  @ApiIdParam()
  @ApiOperation({
    summary: 'Resumen por periodo (conteos)',
    description:
      'Promedio, porcentaje de asistencia y evaluaciones pendientes se devuelven en null: no hay fórmula institucional aprobada.',
  })
  @ApiOkResponse({ type: ResumenAcademicoDto })
  @ApiNotFoundResponse({
    description: 'Estudiante no encontrado o fuera del alcance',
  })
  obtenerResumen(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Query() query: ResumenQueryDto,
  ): Promise<ResumenAcademicoDto> {
    return this.historial.resumen(usuario, id, query.periodoId);
  }
}
