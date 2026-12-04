import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator.js';
import { Rol } from '../generated/prisma/client.js';
import { DashboardDto } from './dashboard.dto.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Dashboard')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({
    summary: 'Indicadores del panel de inicio (según el alcance del rol)',
  })
  @ApiOkResponse({ type: DashboardDto })
  resumen(@UsuarioActual() usuario: UsuarioAutenticado): Promise<DashboardDto> {
    return this.dashboard.resumen(usuario);
  }
}
