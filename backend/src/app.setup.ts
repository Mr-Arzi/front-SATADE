import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { AppConfig } from './config/configuration.js';
import { Environment } from './config/env.validation.js';

/**
 * Configuracion HTTP comun a `main.ts` y a las pruebas e2e, para que las
 * pruebas ejerciten exactamente la misma aplicacion que se despliega.
 * (Validacion, limite de solicitudes y filtro de errores se registran como
 * proveedores globales en `AppModule`.)
 */
export function configureApp(app: INestApplication, config: AppConfig): void {
  app.setGlobalPrefix(config.apiPrefix);

  // Cabeceras de seguridad. Fuera de produccion se omite
  // `upgrade-insecure-requests`, que rompe Swagger UI al abrirlo por HTTP
  // desde otra maquina de la red local.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests:
            config.environment === Environment.Production ? [] : null,
        },
      },
    }),
  );

  app.enableCors({
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 3600,
  });

  app.enableShutdownHooks();

  if (config.swagger.enabled) {
    const document = new DocumentBuilder()
      .setTitle(config.name)
      .setDescription(
        'API de SATADE: identificacion de estudiantes con riesgo de abandono escolar y seguimiento de intervenciones.',
      )
      .setVersion(config.version)
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
      .build();
    SwaggerModule.setup(config.swagger.path, app, () =>
      SwaggerModule.createDocument(app, document),
    );
  }
}
