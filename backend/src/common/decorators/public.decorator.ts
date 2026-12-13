import { SetMetadata } from '@nestjs/common';

export const ES_PUBLICA = 'satade:es-publica';

/**
 * Marca una ruta como publica. Todas las demas exigen un JWT valido: la
 * autenticacion es obligatoria por defecto (guard global JwtAuthGuard).
 */
export const Public = () => SetMetadata(ES_PUBLICA, true);
