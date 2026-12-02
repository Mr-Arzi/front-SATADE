import { ApiProperty } from '@nestjs/swagger';
import { Rol } from '../../generated/prisma/client.js';

/** Datos basicos del usuario autenticado (sin hash ni datos internos). */
export class UsuarioSesionDto {
  @ApiProperty({ example: 2 })
  id!: number;

  @ApiProperty({ example: 'Carmen Ibarra Solís' })
  nombre!: string;

  @ApiProperty({ example: 'coordinacion@universidad.example' })
  correo!: string;

  @ApiProperty({ enum: Rol, example: Rol.COORDINADOR })
  rol!: Rol;

  @ApiProperty({ example: 'CI' })
  iniciales!: string;
}
