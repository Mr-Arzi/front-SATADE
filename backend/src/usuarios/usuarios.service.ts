import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { UsuarioResumenDto } from './dto/usuario-resumen.dto.js';

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lista de usuarios sin datos sensibles (nunca el hash). */
  async listar(): Promise<UsuarioResumenDto[]> {
    const usuarios = await this.prisma.usuario.findMany({
      select: {
        id: true,
        nombre: true,
        correo: true,
        rol: true,
        activo: true,
        credencialesActualizadasEn: true,
      },
      orderBy: { nombre: 'asc' },
    });
    return usuarios.map(({ credencialesActualizadasEn, ...u }) => ({
      ...u,
      tieneContrasena: credencialesActualizadasEn !== null,
    }));
  }
}
