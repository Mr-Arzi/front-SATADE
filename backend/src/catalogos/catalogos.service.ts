import { Injectable } from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../database/prisma.service.js';
import { EstudiantesService } from '../estudiantes/estudiantes.service.js';
import { Rol } from '../generated/prisma/client.js';

/** Opciones para los formularios y filtros del frontend (solo lectura). */
@Injectable()
export class CatalogosService {
  constructor(private readonly prisma: PrismaService) {}

  carreras(): Promise<{ id: number; nombre: string }[]> {
    return this.prisma.carrera.findMany({
      where: { activo: true },
      select: { id: true, nombre: true },
      orderBy: { nombre: 'asc' },
    });
  }

  /** Materias activas, opcionalmente de una carrera (para el formulario de inscripcion). */
  materias(
    carreraId?: number,
  ): Promise<
    { id: number; clave: string; nombre: string; carreraId: number }[]
  > {
    return this.prisma.materia.findMany({
      where: { activo: true, carreraId },
      select: { id: true, clave: true, nombre: true, carreraId: true },
      orderBy: [{ carreraId: 'asc' }, { nombre: 'asc' }],
    });
  }

  /** Grupos usados por los estudiantes activos visibles para el usuario. */
  async grupos(
    usuario: UsuarioAutenticado,
    carreraId?: number,
  ): Promise<string[]> {
    const filas = await this.prisma.estudiante.findMany({
      where: {
        AND: [
          EstudiantesService.alcance(usuario),
          { activo: true },
          carreraId !== undefined ? { carreraId } : {},
        ],
      },
      select: { grupo: true },
      distinct: ['grupo'],
      orderBy: { grupo: 'asc' },
    });
    return filas.map((f) => f.grupo);
  }

  /** Tutores activos que se pueden asignar. */
  tutores(): Promise<{ id: number; nombre: string; correo: string }[]> {
    return this.prisma.usuario.findMany({
      where: { rol: Rol.TUTOR, activo: true },
      select: { id: true, nombre: true, correo: true },
      orderBy: { nombre: 'asc' },
    });
  }

  /** Tipos de intervención activos. */
  tiposIntervencion(): Promise<{ id: number; nombre: string }[]> {
    return this.prisma.tipoIntervencion.findMany({
      where: { activo: true },
      select: { id: true, nombre: true },
      orderBy: { nombre: 'asc' },
    });
  }

  /** Usuarios activos que pueden responsabilizarse de una intervención (sin correo). */
  responsables(): Promise<{ id: number; nombre: string; rol: Rol }[]> {
    return this.prisma.usuario.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, rol: true },
      orderBy: { nombre: 'asc' },
    });
  }
}
