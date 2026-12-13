import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CONTRASENA_MAX } from '../contrasenas.js';

export class LoginDto {
  @ApiProperty({ example: 'coordinacion@universidad.example' })
  @IsEmail({}, { message: 'correo debe ser un correo electrónico válido' })
  @MaxLength(254)
  correo!: string;

  @ApiProperty({ format: 'password', maxLength: CONTRASENA_MAX })
  @IsString()
  @IsNotEmpty({ message: 'contrasena es obligatoria' })
  @MaxLength(CONTRASENA_MAX)
  contrasena!: string;
}
