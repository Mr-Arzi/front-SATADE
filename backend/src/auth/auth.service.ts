import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import authConfig, { type AuthConfig } from '../config/auth.config.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  hashContrasena,
  necesitaRehash,
  verificarContrasena,
} from './contrasenas.js';
import type { LoginDto } from './dto/login.dto.js';
import type { LoginRespuestaDto } from './dto/login-respuesta.dto.js';
import type { UsuarioSesionDto } from './dto/usuario-sesion.dto.js';
import { calcularIniciales } from './iniciales.js';
import type {
  JwtPayload,
  UsuarioAutenticado,
} from './interfaces/usuario-autenticado.interface.js';

/** Mensaje unico para todo fallo de login: no revela si el correo existe. */
export const CREDENCIALES_INVALIDAS = 'Credenciales inválidas';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(authConfig.KEY) private readonly config: AuthConfig,
  ) {}

  async login({ correo, contrasena }: LoginDto): Promise<LoginRespuestaDto> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { correo: correo.trim().toLowerCase() },
      select: {
        id: true,
        nombre: true,
        correo: true,
        rol: true,
        activo: true,
        passwordHash: true,
      },
    });

    // Siempre se verifica una contrasena (real o ficticia) para que el tiempo
    // de respuesta sea similar exista o no el correo.
    const valida = await verificarContrasena(usuario?.passwordHash, contrasena);

    if (!usuario || !valida || !usuario.activo) {
      // Log interno sin correo, contrasena ni token.
      this.logger.warn(
        usuario
          ? `Inicio de sesión rechazado para el usuario ${usuario.id} (${valida ? 'inactivo' : 'contraseña incorrecta'})`
          : 'Inicio de sesión rechazado (correo no registrado)',
      );
      throw new UnauthorizedException(CREDENCIALES_INVALIDAS);
    }

    if (necesitaRehash(usuario.passwordHash)) {
      await this.prisma.usuario.update({
        where: { id: usuario.id },
        data: { passwordHash: await hashContrasena(contrasena) },
      });
    }

    const payload: JwtPayload = { sub: String(usuario.id) };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.jwtExpiresInSeconds,
      usuario: aUsuarioSesion(usuario),
    };
  }

  async perfil(usuario: UsuarioAutenticado): Promise<UsuarioSesionDto> {
    const actual = await this.prisma.usuario.findUnique({
      where: { id: usuario.id },
      select: { id: true, nombre: true, correo: true, rol: true },
    });
    if (!actual) throw new NotFoundException('Usuario no encontrado');
    return aUsuarioSesion(actual);
  }
}

export function aUsuarioSesion(usuario: {
  id: number;
  nombre: string;
  correo: string;
  rol: UsuarioSesionDto['rol'];
}): UsuarioSesionDto {
  return {
    id: usuario.id,
    nombre: usuario.nombre,
    correo: usuario.correo,
    rol: usuario.rol,
    iniciales: calcularIniciales(usuario.nombre),
  };
}
