import { Injectable } from '@nestjs/common';
import { hoy } from '../academico/comun.js';
import {
  alcanceAlerta,
  aResumenAlerta,
  SELECCION_RESUMEN_ALERTA,
} from '../alertas/alertas.service.js';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../database/prisma.service.js';
import { EstudiantesService } from '../estudiantes/estudiantes.service.js';
import {
  EstadoAlerta,
  EstadoIntervencion,
  NivelRiesgo,
} from '../generated/prisma/client.js';
import { alcanceIntervencion } from '../intervenciones/intervenciones.service.js';
import { contarNiveles, porClave, ULTIMA_EVALUACION } from '../reportes/riesgo.js';
import type { CarreraRiesgoDto, DashboardDto } from './dashboard.dto.js';

/**
 * Indicadores del panel de inicio, calculados en cada consulta sobre los
 * datos del alcance del usuario (el TUTOR solo ve sus estudiantes activos).
 * El nivel de riesgo es el de la evaluación más reciente registrada; no se
 * calcula ningún riesgo nuevo (el motor de riesgo está pendiente).
 */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async resumen(usuario: UsuarioAutenticado): Promise<DashboardDto> {
    const [estudiantes, alertasPorEstado, recientes, intervPorEstado, proximas] =
      await Promise.all([
        this.prisma.estudiante.findMany({
          where: { AND: [EstudiantesService.alcance(usuario), { activo: true }] },
          select: {
            carrera: { select: { id: true, nombre: true } },
            evaluaciones: { select: { nivel: true }, ...ULTIMA_EVALUACION },
          },
        }),
        this.prisma.alerta.groupBy({
          by: ['estado'],
          where: alcanceAlerta(usuario),
          _count: { _all: true },
        }),
        this.prisma.alerta.findMany({
          where: {
            AND: [
              alcanceAlerta(usuario),
              {
                estado: {
                  in: [EstadoAlerta.ABIERTA, EstadoAlerta.EN_SEGUIMIENTO],
                },
              },
            ],
          },
          select: SELECCION_RESUMEN_ALERTA,
          orderBy: [{ fechaGeneracion: 'desc' }, { id: 'desc' }],
          take: 5,
        }),
        this.prisma.intervencion.groupBy({
          by: ['estado'],
          where: alcanceIntervencion(usuario),
          _count: { _all: true },
        }),
        this.prisma.intervencion.count({
          where: {
            AND: [
              alcanceIntervencion(usuario),
              { estado: EstadoIntervencion.PROGRAMADA },
              { fechaProgramada: { gte: hoy() } },
            ],
          },
        }),
      ]);

    const carreras = new Map<number, CarreraRiesgoDto>();
    for (const e of estudiantes) {
      const fila = carreras.get(e.carrera.id) ?? {
        carrera: e.carrera,
        activos: 0,
        alto: 0,
        medio: 0,
      };
      fila.activos++;
      const nivel = e.evaluaciones[0]?.nivel;
      if (nivel === NivelRiesgo.ALTO) fila.alto++;
      if (nivel === NivelRiesgo.MEDIO) fila.medio++;
      carreras.set(e.carrera.id, fila);
    }

    return {
      generadoEn: new Date(),
      estudiantes: {
        activos: estudiantes.length,
        porNivel: contarNiveles(
          estudiantes.map((e) => e.evaluaciones[0]?.nivel ?? null),
        ),
      },
      alertas: {
        porEstado: porClave(
          Object.values(EstadoAlerta),
          alertasPorEstado.map((g) => ({ clave: g.estado, total: g._count._all })),
        ),
        recientes: recientes.map(aResumenAlerta),
      },
      intervenciones: {
        porEstado: porClave(
          Object.values(EstadoIntervencion),
          intervPorEstado.map((g) => ({ clave: g.estado, total: g._count._all })),
        ),
        proximas,
      },
      carrerasConMayorRiesgo: [...carreras.values()]
        .filter((c) => c.alto + c.medio > 0)
        .sort(
          (a, b) =>
            b.alto - a.alto ||
            b.medio - a.medio ||
            a.carrera.nombre.localeCompare(b.carrera.nombre, 'es'),
        )
        .slice(0, 5),
    };
  }
}
