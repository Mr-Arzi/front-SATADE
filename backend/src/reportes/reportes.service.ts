import { Injectable } from '@nestjs/common';
import { textoFecha } from '../academico/comun.js';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../database/prisma.service.js';
import { EstudiantesService } from '../estudiantes/estudiantes.service.js';
import {
  EstadoAlerta,
  EstadoIntervencion,
  OrigenAlerta,
  type Prisma,
  ResultadoIntervencion,
} from '../generated/prisma/client.js';
import { documentoCsv } from './csv.js';
import type {
  BajasCarreraDto,
  EfectividadDto,
  FactorDto,
  FiltrosReporteDto,
  ReporteDto,
} from './reportes.dto.js';
import {
  contarNiveles,
  ETIQUETA_INDICADOR,
  ULTIMA_EVALUACION,
} from './riesgo.js';

const DIA_MS = 24 * 60 * 60 * 1000;
const ETIQUETA_NIVEL = { ALTO: 'Alto', MEDIO: 'Medio', BAJO: 'Bajo' } as const;

/**
 * Reportes agregados y exportación CSV. Todo sale de los datos registrados
 * en el alcance del usuario; no se estima ni se simula ningún valor. El
 * promedio y el porcentaje de asistencia no se incluyen porque sus fórmulas
 * no están aprobadas.
 */
@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Estudiantes del alcance con los filtros (activos e inactivos). */
  private estudiantes(
    usuario: UsuarioAutenticado,
    filtros: FiltrosReporteDto,
  ): Prisma.EstudianteWhereInput {
    return {
      AND: [
        EstudiantesService.alcance(usuario),
        filtros.carreraId !== undefined ? { carreraId: filtros.carreraId } : {},
        filtros.grupo !== undefined ? { grupo: filtros.grupo } : {},
      ],
    };
  }

  async resumen(
    usuario: UsuarioAutenticado,
    filtros: FiltrosReporteDto,
  ): Promise<ReporteDto> {
    const whereEstudiante = this.estudiantes(usuario, filtros);
    const [estudiantes, alertas, periodos, intervenciones] = await Promise.all([
      this.prisma.estudiante.findMany({
        where: whereEstudiante,
        select: {
          activo: true,
          carrera: { select: { id: true, nombre: true } },
          evaluaciones: {
            select: {
              nivel: true,
              indicadores: {
                select: { clave: true, activado: true, umbral: true },
              },
            },
            ...ULTIMA_EVALUACION,
          },
        },
      }),
      this.prisma.alerta.findMany({
        where: { estudiante: whereEstudiante },
        select: { origen: true, fechaGeneracion: true, fuenteDeteccion: true },
      }),
      this.prisma.periodoAcademico.findMany({
        select: {
          id: true,
          clave: true,
          nombre: true,
          fechaInicio: true,
          fechaFin: true,
        },
        orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
        take: 6,
      }),
      this.prisma.intervencion.findMany({
        where: { estudiante: whereEstudiante },
        select: {
          estudianteId: true,
          estado: true,
          resultado: true,
          tipo: { select: { id: true, nombre: true } },
        },
      }),
    ]);

    const activos = estudiantes.filter((e) => e.activo);

    // Bajas por carrera.
    const bajas = new Map<number, BajasCarreraDto>();
    for (const e of estudiantes) {
      const fila = bajas.get(e.carrera.id) ?? {
        carrera: e.carrera,
        total: 0,
        inactivos: 0,
        porcentaje: 0,
      };
      fila.total++;
      if (!e.activo) fila.inactivos++;
      bajas.set(e.carrera.id, fila);
    }
    for (const fila of bajas.values()) {
      fila.porcentaje = Math.round((fila.inactivos / fila.total) * 1000) / 10;
    }

    // Factores: indicadores de la evaluación más reciente de cada activo.
    const factores = new Map<string, FactorDto>();
    for (const e of activos) {
      for (const ind of e.evaluaciones[0]?.indicadores ?? []) {
        const fila = factores.get(ind.clave) ?? {
          clave: ind.clave,
          etiqueta: ETIQUETA_INDICADOR[ind.clave] ?? ind.clave,
          activados: 0,
          evaluados: 0,
          umbral: ind.umbral === null ? null : Number(ind.umbral),
        };
        fila.evaluados++;
        if (ind.activado) fila.activados++;
        factores.set(ind.clave, fila);
      }
    }

    // Fuentes de detección de las alertas manuales.
    const fuentes = new Map<string, number>();
    for (const a of alertas) {
      if (a.origen === OrigenAlerta.MANUAL && a.fuenteDeteccion) {
        fuentes.set(a.fuenteDeteccion, (fuentes.get(a.fuenteDeteccion) ?? 0) + 1);
      }
    }

    // Alertas por periodo académico (por fecha de generación).
    const alertasPorPeriodo = [...periodos].reverse().map((p) => {
      const inicio = p.fechaInicio.getTime();
      const fin = p.fechaFin.getTime() + DIA_MS; // fecha_fin inclusive
      const enPeriodo = alertas.filter((a) => {
        const t = a.fechaGeneracion.getTime();
        return t >= inicio && t < fin;
      });
      return {
        periodo: { id: p.id, clave: p.clave, nombre: p.nombre },
        total: enPeriodo.length,
        automaticas: enPeriodo.filter((a) => a.origen === OrigenAlerta.AUTOMATICA)
          .length,
        manuales: enPeriodo.filter((a) => a.origen === OrigenAlerta.MANUAL).length,
      };
    });

    // Efectividad por tipo de intervención.
    const efectividad = new Map<
      number,
      EfectividadDto & { atendidos: Set<number> }
    >();
    for (const i of intervenciones) {
      const fila = efectividad.get(i.tipo.id) ?? {
        tipo: i.tipo,
        total: 0,
        realizadas: 0,
        estudiantesAtendidos: 0,
        mejoraron: 0,
        sinCambios: 0,
        empeoraron: 0,
        noDeterminado: 0,
        sinResultado: 0,
        pendientes: 0,
        canceladas: 0,
        atendidos: new Set<number>(),
      };
      fila.total++;
      switch (i.estado) {
        case EstadoIntervencion.REALIZADA:
          fila.realizadas++;
          fila.atendidos.add(i.estudianteId);
          if (i.resultado === ResultadoIntervencion.MEJORO) fila.mejoraron++;
          else if (i.resultado === ResultadoIntervencion.SIN_CAMBIOS)
            fila.sinCambios++;
          else if (i.resultado === ResultadoIntervencion.EMPEORO)
            fila.empeoraron++;
          else if (i.resultado === ResultadoIntervencion.NO_DETERMINADO)
            fila.noDeterminado++;
          else fila.sinResultado++;
          break;
        case EstadoIntervencion.CANCELADA:
          fila.canceladas++;
          break;
        default:
          fila.pendientes++;
      }
      efectividad.set(i.tipo.id, fila);
    }

    return {
      generadoEn: new Date(),
      filtros,
      estudiantesActivos: activos.length,
      distribucionRiesgo: contarNiveles(
        activos.map((e) => e.evaluaciones[0]?.nivel ?? null),
      ),
      alertasPorPeriodo,
      bajasPorCarrera: [...bajas.values()].sort(
        (a, b) =>
          b.porcentaje - a.porcentaje ||
          a.carrera.nombre.localeCompare(b.carrera.nombre, 'es'),
      ),
      factores: [...factores.values()].sort((a, b) => b.activados - a.activados),
      fuentesAlertasManuales: [...fuentes.entries()]
        .map(([fuente, total]) => ({ fuente, total }))
        .sort((a, b) => b.total - a.total || a.fuente.localeCompare(b.fuente, 'es')),
      efectividad: [...efectividad.values()]
        .map(({ atendidos, ...fila }) => ({
          ...fila,
          estudiantesAtendidos: atendidos.size,
        }))
        .sort((a, b) => a.tipo.nombre.localeCompare(b.tipo.nombre, 'es')),
    };
  }

  /** Un renglón por estudiante del alcance y los filtros. */
  async exportarCsv(
    usuario: UsuarioAutenticado,
    filtros: FiltrosReporteDto,
  ): Promise<string> {
    const filas = await this.prisma.estudiante.findMany({
      where: this.estudiantes(usuario, filtros),
      select: {
        matricula: true,
        nombre: true,
        grupo: true,
        activo: true,
        carrera: { select: { nombre: true } },
        tutor: { select: { nombre: true } },
        evaluaciones: {
          select: { nivel: true, fechaEvaluacion: true },
          ...ULTIMA_EVALUACION,
        },
        alertas: { select: { estado: true } },
        intervenciones: { select: { estado: true } },
      },
      orderBy: [{ carrera: { nombre: 'asc' } }, { grupo: 'asc' }, { nombre: 'asc' }],
    });

    const activas: EstadoAlerta[] = [
      EstadoAlerta.ABIERTA,
      EstadoAlerta.EN_SEGUIMIENTO,
    ];
    const pendientes: EstadoIntervencion[] = [
      EstadoIntervencion.PROGRAMADA,
      EstadoIntervencion.EN_PROCESO,
    ];
    return documentoCsv(
      [
        'Matrícula',
        'Nombre',
        'Carrera',
        'Grupo',
        'Estado',
        'Tutor',
        'Riesgo actual',
        'Fecha de evaluación',
        'Alertas activas',
        'Alertas totales',
        'Intervenciones realizadas',
        'Intervenciones pendientes',
      ],
      filas.map((e) => {
        const evaluacion = e.evaluaciones[0];
        return [
          e.matricula,
          e.nombre,
          e.carrera.nombre,
          e.grupo,
          e.activo ? 'Activo' : 'Baja',
          e.tutor?.nombre ?? 'Sin tutor',
          evaluacion ? ETIQUETA_NIVEL[evaluacion.nivel] : 'Sin evaluación',
          evaluacion ? textoFecha(evaluacion.fechaEvaluacion) : '',
          e.alertas.filter((a) => activas.includes(a.estado)).length,
          e.alertas.length,
          e.intervenciones.filter(
            (i) => i.estado === EstadoIntervencion.REALIZADA,
          ).length,
          e.intervenciones.filter((i) => pendientes.includes(i.estado)).length,
        ];
      }),
    );
  }
}
