// Variables de entorno para las pruebas. Se cargan antes que la aplicacion
// (ConfigModule valida el entorno al importar AppModule y solo completa desde
// .env las variables que no esten ya definidas).
// - JWT_SECRET aleatorio por ejecucion: ninguna prueba usa el secreto real.
// - Limite de login alto y fijo: las suites inician sesion muchas veces. Se
//   asigna siempre (no con ??=) para que ni .env ni el shell lo reduzcan; las
//   pruebas que verifican el limite lo bajan explicitamente y lo restauran.
//   Solo afecta a los procesos de prueba: produccion usa su propio entorno.
import { randomBytes } from 'node:crypto';

process.env.JWT_SECRET = randomBytes(48).toString('base64');
process.env.JWT_EXPIRES_IN ??= '8h';
process.env.AUTH_LOGIN_LIMIT = '1000';
