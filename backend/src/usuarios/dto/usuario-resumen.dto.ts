import { ApiProperty } from '@nestjs/swagger';
import { Rol } from '../../generated/prisma/client.js';

export class UsuarioResumenDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
  @ApiProperty() correo!: string;
  @ApiProperty({ enum: Rol }) rol!: Rol;
  @ApiProperty() activo!: boolean;
  @ApiProperty({
    description: 'false si la cuenta aún no tiene contraseña establecida',
  })
  tieneContrasena!: boolean;
}
