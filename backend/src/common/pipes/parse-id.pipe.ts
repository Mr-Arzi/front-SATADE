import {
  BadRequestException,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';

const MAX_INT4 = 2_147_483_647;

/**
 * Identificador de ruta: entero positivo escrito solo con digitos y dentro
 * del rango de INTEGER de PostgreSQL. Rechaza "1e3", "-1", "1.0", "01"...
 * (ParseIntPipe acepta algunas de estas formas).
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(valor: string): number {
    if (!/^[1-9]\d{0,9}$/.test(valor) || Number(valor) > MAX_INT4) {
      throw new BadRequestException(
        'El identificador debe ser un número entero positivo',
      );
    }
    return Number(valor);
  }
}
