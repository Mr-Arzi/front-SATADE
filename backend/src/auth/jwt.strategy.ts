import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import authConfig, {
  type AuthConfig,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from '../config/auth.config.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  JwtPayload,
  UsuarioAutenticado,
} from './interfaces/usuario-autenticado.interface.js';

/**
 * Valida el JWT (firma HS256, emisor, audiencia y expiracion) y, en cada
 * peticion, comprueba en la base de datos que el usuario exista, este activo
 * y no haya cambiado su contrasena despues de emitirse el token.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(authConfig.KEY) config: AuthConfig,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.jwtSecret,
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      ignoreExpiration: false,
    });
  }

  async validate(payload: JwtPayload): Promise<UsuarioAutenticado> {
    const id = Number(payload.sub);
    if (!Number.isSafeInteger(id) || id <= 0) throw new UnauthorizedException();

    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        correo: true,
        rol: true,
        activo: true,
        credencialesActualizadasEn: true,
      },
    });
    if (!usuario || !usuario.activo) throw new UnauthorizedException();

    // `iat` esta en segundos: un token emitido antes del ultimo cambio de
    // contrasena (truncado al segundo) queda revocado.
    const cambio = usuario.credencialesActualizadasEn;
    if (cambio && (payload.iat ?? 0) < Math.floor(cambio.getTime() / 1000)) {
      throw new UnauthorizedException();
    }

    return {
      id: usuario.id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
    };
  }
}
