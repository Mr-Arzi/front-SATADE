// Variables de entorno para las pruebas. Se cargan antes que la aplicacion
// (ConfigModule valida el entorno al importar AppModule).
// - JWT_SECRET aleatorio por ejecucion: ninguna prueba usa el secreto real.
// - Limite de login alto: las pruebas lo reducen explicitamente cuando lo verifican.
import { randomBytes } from 'node:crypto';

process.env.JWT_SECRET = randomBytes(48).toString('base64');
process.env.JWT_EXPIRES_IN ??= '8h';
process.env.AUTH_LOGIN_LIMIT ??= '1000';
