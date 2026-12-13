import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import appConfig, { type AppConfig } from './config/configuration.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<AppConfig>(appConfig.KEY);

  configureApp(app, config);
  await app.listen(config.port);

  const logger = new Logger('Bootstrap');
  logger.log(
    `${config.name} (${config.environment}) en http://localhost:${config.port}/${config.apiPrefix}`,
  );
  if (config.swagger.enabled) {
    logger.log(
      `Documentacion en http://localhost:${config.port}/${config.swagger.path}`,
    );
  }
}

await bootstrap();
