import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator.js';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { LoginRespuestaDto } from './dto/login-respuesta.dto.js';
import { UsuarioSesionDto } from './dto/usuario-sesion.dto.js';
import type { UsuarioAutenticado } from './interfaces/usuario-autenticado.interface.js';

// Limite especifico del login, mas estricto que el global (por IP). Se lee
// en cada peticion de la configuracion ya validada al arrancar.
const limiteLogin = () => Number(process.env.AUTH_LOGIN_LIMIT ?? 5);
const ventanaLogin = () => Number(process.env.AUTH_LOGIN_TTL_MS ?? 60_000);

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: limiteLogin, ttl: ventanaLogin } })
  @ApiOperation({ summary: 'Inicia sesión con correo y contraseña' })
  @ApiOkResponse({ type: LoginRespuestaDto })
  @ApiUnauthorizedResponse({ description: 'Credenciales inválidas' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos' })
  login(@Body() dto: LoginDto): Promise<LoginRespuestaDto> {
    return this.authService.login(dto);
  }

  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Datos del usuario autenticado' })
  @ApiOkResponse({ type: UsuarioSesionDto })
  @ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
  profile(
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<UsuarioSesionDto> {
    return this.authService.perfil(usuario);
  }
}
