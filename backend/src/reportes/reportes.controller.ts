import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator.js';
import { Rol } from '../generated/prisma/client.js';
import { FiltrosReporteDto, ReporteDto } from './reportes.dto.js';
import { ReportesService } from './reportes.service.js';

@ApiTags('Reportes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
@Controller('reportes')
export class ReportesController {
  constructor(private readonly reportes: ReportesService) {}

  @Get()
  @ApiOperation({
    summary: 'Reporte agregado (riesgo, alertas, bajas, factores, efectividad)',
  })
  @ApiOkResponse({ type: ReporteDto })
  resumen(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query() filtros: FiltrosReporteDto,
  ): Promise<ReporteDto> {
    return this.reportes.resumen(usuario, filtros);
  }

  @Get('exportar')
  @ApiOperation({
    summary: 'Exporta a CSV (compatible con Excel) un renglón por estudiante',
  })
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'Archivo CSV UTF-8 con BOM' })
  async exportar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query() filtros: FiltrosReporteDto,
  ): Promise<StreamableFile> {
    const csv = await this.reportes.exportarCsv(usuario, filtros);
    const fecha = new Date().toISOString().slice(0, 10);
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="satade-reporte-${fecha}.csv"`,
    });
  }
}
