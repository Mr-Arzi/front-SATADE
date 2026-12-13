import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator.js';
import {
  ApiIdParam,
  IdParam,
} from '../common/decorators/id-param.decorator.js';
import { Rol } from '../generated/prisma/client.js';
import { ActualizarEstudianteDto } from './dto/actualizar-estudiante.dto.js';
import { AsignarTutorDto } from './dto/asignar-tutor.dto.js';
import { CrearEstudianteDto } from './dto/crear-estudiante.dto.js';
import {
  EstudianteDetalleDto,
  PaginaEstudiantesDto,
} from './dto/estudiante-respuesta.dto.js';
import { ListarEstudiantesQueryDto } from './dto/listar-estudiantes.query.js';
import { EstudiantesService } from './estudiantes.service.js';

/**
 * Gestion de estudiantes. Todas las rutas exigen JWT. Las escrituras son
 * exclusivas de ADMINISTRADOR y COORDINADOR; las consultas admiten tambien al
 * TUTOR, limitado por EstudiantesService a sus estudiantes asignados.
 */
@ApiTags('Estudiantes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión inválida o expirada' })
@Controller('estudiantes')
export class EstudiantesController {
  constructor(private readonly estudiantesService: EstudiantesService) {}

  @Get()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({
    summary: 'Lista paginada de estudiantes',
    description:
      'El TUTOR solo recibe sus estudiantes activos y no puede usar `tutorId` ni `estado` (403). Por defecto solo se listan estudiantes activos.',
  })
  @ApiOkResponse({ type: PaginaEstudiantesDto })
  @ApiForbiddenResponse({ description: 'Filtro no permitido para el rol' })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query() query: ListarEstudiantesQueryDto,
  ): Promise<PaginaEstudiantesDto> {
    return this.estudiantesService.listar(usuario, query);
  }

  @Get(':id')
  @ApiIdParam()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR, Rol.TUTOR)
  @ApiOperation({
    summary: 'Perfil de un estudiante (incluye historial de tutores)',
  })
  @ApiOkResponse({ type: EstudianteDetalleDto })
  @ApiNotFoundResponse({ description: 'No existe o no está asignado al tutor' })
  obtener(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<EstudianteDetalleDto> {
    return this.estudiantesService.obtener(usuario, id);
  }

  @Post()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  @ApiOperation({ summary: 'Registra un estudiante' })
  @ApiCreatedResponse({ type: EstudianteDetalleDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos, carrera o tutor no válidos',
  })
  @ApiConflictResponse({
    description: 'Matrícula o correo institucional ya registrados',
  })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  crear(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: CrearEstudianteDto,
  ): Promise<EstudianteDetalleDto> {
    return this.estudiantesService.crear(usuario, dto);
  }

  @Patch(':id')
  @ApiIdParam()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  @ApiOperation({
    summary: 'Edita los datos de un estudiante activo',
    description:
      'No modifica tutor ni estado. Cambiar de carrera se rechaza si tiene inscripciones de su carrera actual.',
  })
  @ApiOkResponse({ type: EstudianteDetalleDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos o carrera no válida' })
  @ApiConflictResponse({
    description:
      'Matrícula duplicada, estudiante dado de baja o inscripciones incompatibles',
  })
  @ApiNotFoundResponse({ description: 'Estudiante no encontrado' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  actualizar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: ActualizarEstudianteDto,
  ): Promise<EstudianteDetalleDto> {
    return this.estudiantesService.actualizar(usuario, id, dto);
  }

  @Delete(':id')
  @ApiIdParam()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  @ApiOperation({
    summary: 'Baja lógica',
    description:
      'Marca al estudiante como inactivo y cierra su asignación de tutor. No elimina ningún registro.',
  })
  @ApiOkResponse({ type: EstudianteDetalleDto })
  @ApiConflictResponse({ description: 'El estudiante ya está dado de baja' })
  @ApiNotFoundResponse({ description: 'Estudiante no encontrado' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  darDeBaja(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<EstudianteDetalleDto> {
    return this.estudiantesService.darDeBaja(usuario, id);
  }

  @Post(':id/reactivar')
  @ApiIdParam()
  @HttpCode(HttpStatus.OK)
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  @ApiOperation({
    summary: 'Reactiva a un estudiante dado de baja (sin tutor)',
  })
  @ApiOkResponse({ type: EstudianteDetalleDto })
  @ApiConflictResponse({ description: 'El estudiante ya está activo' })
  @ApiNotFoundResponse({ description: 'Estudiante no encontrado' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  reactivar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
  ): Promise<EstudianteDetalleDto> {
    return this.estudiantesService.reactivar(usuario, id);
  }

  @Put(':id/tutor')
  @ApiIdParam()
  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  @ApiOperation({
    summary: 'Asigna, cambia o quita el tutor',
    description:
      'Cierra la asignación vigente y registra la nueva en el historial (transaccional). `tutorId: null` deja al estudiante sin tutor.',
  })
  @ApiOkResponse({ type: EstudianteDetalleDto })
  @ApiBadRequestResponse({
    description: 'Tutor inexistente, inactivo o sin rol TUTOR',
  })
  @ApiConflictResponse({ description: 'El estudiante está dado de baja' })
  @ApiNotFoundResponse({ description: 'Estudiante no encontrado' })
  @ApiForbiddenResponse({ description: 'Rol no autorizado' })
  asignarTutor(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @IdParam() id: number,
    @Body() dto: AsignarTutorDto,
  ): Promise<EstudianteDetalleDto> {
    return this.estudiantesService.asignarTutor(usuario, id, dto);
  }
}
