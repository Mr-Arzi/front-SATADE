import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Rol } from '../generated/prisma/client.js';
import { UsuarioResumenDto } from './dto/usuario-resumen.dto.js';
import { UsuariosService } from './usuarios.service.js';

/** Administracion de usuarios: exclusiva del ADMINISTRADOR. */
@ApiTags('Usuarios')
@ApiBearerAuth()
@Roles(Rol.ADMINISTRADOR)
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  @ApiOperation({ summary: 'Lista los usuarios (solo ADMINISTRADOR)' })
  @ApiOkResponse({ type: [UsuarioResumenDto] })
  @ApiForbiddenResponse({ description: 'El rol no es ADMINISTRADOR' })
  listar(): Promise<UsuarioResumenDto[]> {
    return this.usuariosService.listar();
  }
}
