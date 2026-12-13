import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import appConfig, { type AppConfig } from '../src/config/configuration.js';

describe('SATADE API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('inicializa la aplicacion', () => {
    expect(app).toBeDefined();
    expect(app.getHttpServer()).toBeDefined();
  });

  describe('GET /api/v1/health', () => {
    it('responde 200 con la estructura esperada', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health')
        .expect(200)
        .expect('Content-Type', /application\/json/);

      expect(response.body).toEqual({
        status: 'ok',
        service: 'SATADE API',
        version: '1.0.0',
        environment: 'test',
      });
    });

    it('aplica cabeceras de seguridad (Helmet)', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('aplica el limite de solicitudes (Throttler)', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health');
      expect(Number(response.headers['x-ratelimit-limit'])).toBeGreaterThan(0);
    });
  });

  describe('prefijo global /api/v1', () => {
    it('no expone las rutas sin el prefijo', async () => {
      await request(app.getHttpServer()).get('/health').expect(404);
    });

    it('responde errores con el formato uniforme', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/no-existe')
        .expect(404);
      expect(response.body).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: expect.any(String),
        path: '/api/v1/no-existe',
        method: 'GET',
        timestamp: expect.any(String),
      });
    });
  });

  describe('CORS', () => {
    it('permite el origen del frontend Angular', async () => {
      const response = await request(app.getHttpServer())
        .options('/api/v1/health')
        .set('Origin', 'http://localhost:4200')
        .set('Access-Control-Request-Method', 'GET')
        .expect(204);
      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:4200',
      );
    });

    it('no autoriza otros origenes', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'http://otro-sitio.example');
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Swagger', () => {
    it('publica la interfaz en /api/docs', async () => {
      await request(app.getHttpServer())
        .get('/api/docs')
        .expect(200)
        .expect('Content-Type', /text\/html/);
    });

    it('documenta el endpoint de salud con el prefijo', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      expect(response.body.info).toMatchObject({
        title: 'SATADE API',
        version: '1.0.0',
      });
      expect(response.body.paths).toHaveProperty(['/api/v1/health', 'get']);
    });
  });
});
