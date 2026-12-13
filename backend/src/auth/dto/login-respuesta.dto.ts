import { ApiProperty } from '@nestjs/swagger';
import { UsuarioSesionDto } from './usuario-sesion.dto.js';

export class LoginRespuestaDto {
  @ApiProperty({ description: 'JWT firmado (HS256).' })
  accessToken!: string;

  @ApiProperty({ example: 'Bearer', enum: ['Bearer'] })
  tokenType!: 'Bearer';

  @ApiProperty({
    example: 28800,
    description: 'Vigencia del token, en segundos.',
  })
  expiresIn!: number;

  @ApiProperty({ type: UsuarioSesionDto })
  usuario!: UsuarioSesionDto;
}
