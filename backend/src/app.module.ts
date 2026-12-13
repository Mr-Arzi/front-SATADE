import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AcademicoModule } from './academico/academico.module.js';
import { AlertasModule } from './alertas/alertas.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogosModule } from './catalogos/catalogos.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import appConfig, { type AppConfig } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';
import { HealthModule } from './health/health.module.js';
import { IntervencionesModule } from './intervenciones/intervenciones.module.js';
import { ReportesModule } from './reportes/reportes.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [appConfig],
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [appConfig.KEY],
      useFactory: (config: AppConfig) => [
        { ttl: config.throttle.ttlMs, limit: config.throttle.limit },
      ],
    }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    UsuariosModule,
    EstudiantesModule,
    CatalogosModule,
    AcademicoModule,
    AlertasModule,
    IntervencionesModule,
    DashboardModule,
    ReportesModule,
  ],
  providers: [
    // Limite de solicitudes por IP aplicado a todas las rutas.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Autenticacion obligatoria por defecto (excepto rutas @Public()) y, a
    // continuacion, autorizacion por rol (@Roles()). El orden importa.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // Validacion y transformacion de todos los datos de entrada.
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
    // Formato uniforme de errores.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
