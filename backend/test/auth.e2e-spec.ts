import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hashContrasena } from '../src/auth/contrasenas.js';
import appConfig, { type AppConfig } from '../src/config/configuration.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/config/auth.config.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { Rol } from '../src/generated/prisma/client.js';

/**
 * Autenticacion y autorizacion por HTTP sobre la aplicacion completa (guards
 * globales, Passport, throttler, filtro de errores). PrismaService se sustituye
 * por un doble en memoria para no depender de la base de datos; la integracion
 * real con PostgreSQL esta en test/database/auth.db-spec.ts.
 */

const CONTRASENA = 'frase-de-paso-de-prueba-2026';

interface UsuarioFalso {
  id: number;
  nombre: string;
  correo: string;
  rol: Rol;
  activo: boolean;
  passwordHash: string;
  credencialesActualizadasEn: Date | null;
}

function seleccionar(fila: UsuarioFalso, select?: Record<string, boolean>) {
  if (!select) return { ...fila };
  return Object.fromEntries(
    Object.keys(select)
      .filter((k) => select[k])
      .map((k) => [k, fila[k as keyof UsuarioFalso]]),
  );
}

describe('Autenticacion y autorizacion (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let usuarios: UsuarioFalso[];

  const prismaFalso = {
    usuario: {
      findUnique: async ({
        where,
        select,
      }: {
        where: { correo?: string; id?: number };
        select?: Record<string, boolean>;
      }) => {
        const fila = usuarios.find((u) =>
          where.correo !== undefined
            ? u.correo === where.correo
            : u.id === where.id,
        );
        return fila ? seleccionar(fila, select) : null;
      },
      findMany: async ({ select }: { select?: Record<string, boolean> }) =>
        usuarios.map((u) => seleccionar(u, select)),
      update: async () => undefined,
    },
    $disconnect: async () => undefined,
  };

  const servidor = () => app.getHttpServer();
  const login = (correo: string, contrasena = CONTRASENA) =>
    request(servidor()).post('/api/v1/auth/login').send({ correo, contrasena });
  const tokenDe = async (correo: string) =>
    (await login(correo).expect(200)).body.accessToken as string;

  beforeAll(async () => {
    const hash = await hashContrasena(CONTRASENA);
    const base = {
      activo: true,
      passwordHash: hash,
      credencialesActualizadasEn: null,
    };
    usuarios = [
      {
        id: 1,
        nombre: 'Administración SATADE',
        correo: 'admin@universidad.example',
        rol: Rol.ADMINISTRADOR,
        ...base,
      },
      {
        id: 2,
        nombre: 'Carmen Ibarra Solís',
        correo: 'coordinacion@universidad.example',
        rol: Rol.COORDINADOR,
        ...base,
      },
      {
        id: 3,
        nombre: 'Laura Méndez Ortiz',
        correo: 'laura.mendez@universidad.example',
        rol: Rol.TUTOR,
        ...base,
      },
      {
        id: 4,
        nombre: 'Cuenta Inactiva',
        correo: 'inactiva@universidad.example',
        rol: Rol.TUTOR,
        ...base,
        activo: false,
      },
      {
        id: 5,
        nombre: 'Cuenta Bloqueada',
        correo: 'bloqueada@universidad.example',
        rol: Rol.TUTOR,
        ...base,
        passwordHash: '!bloqueado-sin-contrasena',
      },
    ];

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaFalso)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  // ─────────────────────────────── Login ───────────────────────────────
  describe('POST /api/v1/auth/login', () => {
    it('1. login correcto: devuelve el contrato acordado sin datos sensibles', async () => {
      const { body } = await login('Coordinacion@Universidad.example').expect(
        200,
      );

      expect(body).toEqual({
        accessToken: expect.stringMatching(/^[\w-]+\.[\w-]+\.[\w-]+$/),
        tokenType: 'Bearer',
        expiresIn: 28_800,
        usuario: {
          id: 2,
          nombre: 'Carmen Ibarra Solís',
          correo: 'coordinacion@universidad.example',
          rol: 'COORDINADOR',
          iniciales: 'CI',
        },
      });
      expect(JSON.stringify(body)).not.toMatch(
        /passwordHash|argon2|activo|credenciales/,
      );

      const cabecera = JSON.parse(
        Buffer.from(body.accessToken.split('.')[0], 'base64url').toString(),
      );
      expect(cabecera.alg).toBe('HS256');
      expect(jwt.decode(body.accessToken)).toMatchObject({
        sub: '2',
        iss: JWT_ISSUER,
        aud: JWT_AUDIENCE,
        exp: expect.any(Number),
      });
    });

    it('2-4. contrasena incorrecta, correo inexistente, usuario desactivado y cuenta bloqueada dan el MISMO 401', async () => {
      const respuestas = await Promise.all([
        login('coordinacion@universidad.example', 'contrasena-equivocada'),
        login('no-existe@universidad.example'),
        login('inactiva@universidad.example'),
        login('bloqueada@universidad.example', '!bloqueado-sin-contrasena'),
      ]);
      for (const r of respuestas) {
        expect(r.status).toBe(401);
        expect(r.body).toMatchObject({
          statusCode: 401,
          error: 'Unauthorized',
          message: 'Credenciales inválidas',
        });
        expect(r.body).not.toHaveProperty('accessToken');
      }
      // Indistinguibles salvo la marca de tiempo.
      const sinFecha = respuestas.map(
        ({ body: { timestamp: _t, ...resto } }) => resto,
      );
      expect(new Set(sinFecha.map((b) => JSON.stringify(b))).size).toBe(1);
    });

    it('valida el cuerpo sin devolver la contrasena en el error', async () => {
      const { body } = await request(servidor())
        .post('/api/v1/auth/login')
        .send({
          correo: 'no-es-correo',
          contrasena: 'secreto-que-no-debe-salir',
          extra: 1,
        })
        .expect(400);
      expect(JSON.stringify(body)).not.toContain('secreto-que-no-debe-salir');
      expect(body.message).toEqual(
        expect.arrayContaining([
          'correo debe ser un correo electrónico válido',
          'property extra should not exist',
        ]),
      );
    });

    it('limita los intentos de login por IP (429)', async () => {
      // Instancia propia: el contador del throttler vive en memoria por
      // aplicacion y, al superarse, bloquea la IP durante la ventana.
      const anterior = process.env.AUTH_LOGIN_LIMIT;
      process.env.AUTH_LOGIN_LIMIT = '3';
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PrismaService)
        .useValue(prismaFalso)
        .compile();
      const aislada = moduleRef.createNestApplication({ logger: false });
      configureApp(aislada, aislada.get<AppConfig>(appConfig.KEY));
      await aislada.init();
      try {
        const codigos: number[] = [];
        for (let i = 0; i < 5; i++) {
          const r = await request(aislada.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ correo: 'limite@universidad.example', contrasena: 'x' });
          codigos.push(r.status);
        }
        expect(codigos).toEqual([401, 401, 401, 429, 429]);
        // El bloqueo afecta tambien a credenciales correctas desde esa IP.
        await request(aislada.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ correo: 'admin@universidad.example', contrasena: CONTRASENA })
          .expect(429);
      } finally {
        process.env.AUTH_LOGIN_LIMIT = anterior;
        await aislada.close();
      }
    });
  });

  // ──────────────────────────── Tokens ─────────────────────────────
  describe('GET /api/v1/auth/profile', () => {
    const perfil = (token?: string) => {
      const peticion = request(servidor()).get('/api/v1/auth/profile');
      return token
        ? peticion.set('Authorization', `Bearer ${token}`)
        : peticion;
    };

    it('5 y 9. con un token valido devuelve el perfil', async () => {
      const token = await tokenDe('laura.mendez@universidad.example');
      const { body } = await perfil(token).expect(200);
      expect(body).toEqual({
        id: 3,
        nombre: 'Laura Méndez Ortiz',
        correo: 'laura.mendez@universidad.example',
        rol: 'TUTOR',
        iniciales: 'LM',
      });
    });

    it('8. sin token responde 401', async () => {
      const { body } = await perfil().expect(401);
      expect(body.message).toBe('Sesión inválida o expirada');
    });

    it('6. con un token expirado responde 401', async () => {
      // Emitido hace 9 h con vigencia de 8 h.
      const expirado = jwt.sign({
        sub: '3',
        iat: Math.floor(Date.now() / 1000) - 9 * 3600,
      });
      expect(jwt.decode<{ exp: number }>(expirado).exp * 1000).toBeLessThan(
        Date.now(),
      );
      await perfil(expirado).expect(401);
    });

    it.each([
      [
        'firmado con otra clave',
        () =>
          new JwtService({ secret: 'otra-clave-'.repeat(5) }).sign(
            { sub: '1' },
            { issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
          ),
      ],
      [
        'con otra audiencia',
        () => jwt.sign({ sub: '1' }, { audience: 'otra-app' }),
      ],
      [
        'con otro emisor',
        () => jwt.sign({ sub: '1' }, { issuer: 'otro-emisor' }),
      ],
      [
        'sin firma (alg none)',
        () =>
          `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(`{"sub":"1","iss":"${JWT_ISSUER}","aud":"${JWT_AUDIENCE}"}`).toString('base64url')}.`,
      ],
      ['malformado', () => 'esto.no.es-un-jwt'],
      ['de un usuario inexistente', () => jwt.sign({ sub: '999' })],
    ])('7. token invalido (%s) responde 401', async (_caso, crear) => {
      const { body } = await perfil(crear()).expect(401);
      expect(body.message).toBe('Sesión inválida o expirada');
    });

    it('4. un token deja de valer si el usuario se desactiva', async () => {
      const token = await tokenDe('laura.mendez@universidad.example');
      usuarios[2]!.activo = false;
      try {
        await perfil(token).expect(401);
      } finally {
        usuarios[2]!.activo = true;
      }
    });

    it('un token deja de valer si la contrasena cambia despues de emitirlo', async () => {
      const token = jwt.sign({
        sub: '3',
        iat: Math.floor(Date.now() / 1000) - 60,
      });
      usuarios[2]!.credencialesActualizadasEn = new Date();
      try {
        await perfil(token).expect(401);
        await perfil(await tokenDe('laura.mendez@universidad.example')).expect(
          200,
        );
      } finally {
        usuarios[2]!.credencialesActualizadasEn = null;
      }
    });
  });

  // ─────────────────────────── Autorizacion ───────────────────────────
  describe('autorizacion por rol: GET /api/v1/usuarios (solo ADMINISTRADOR)', () => {
    const listar = (token: string) =>
      request(servidor())
        .get('/api/v1/usuarios')
        .set('Authorization', `Bearer ${token}`);

    it('10. el ADMINISTRADOR accede y no recibe datos sensibles', async () => {
      const { body } = await listar(
        await tokenDe('admin@universidad.example'),
      ).expect(200);
      expect(body).toHaveLength(usuarios.length);
      expect(Object.keys(body[0]).sort()).toEqual([
        'activo',
        'correo',
        'id',
        'nombre',
        'rol',
        'tieneContrasena',
      ]);
      expect(JSON.stringify(body)).not.toMatch(/passwordHash|argon2/);
    });

    it('11. el COORDINADOR recibe 403', async () => {
      const { body } = await listar(
        await tokenDe('coordinacion@universidad.example'),
      ).expect(403);
      expect(body.message).toBe(
        'No tiene permisos para realizar esta operación',
      );
    });

    it('12. el TUTOR (sin permisos administrativos) recibe 403', async () => {
      await listar(await tokenDe('laura.mendez@universidad.example')).expect(
        403,
      );
    });

    it('sin token responde 401 (antes que 403)', async () => {
      await request(servidor()).get('/api/v1/usuarios').expect(401);
    });

    it('el rol se lee de la base en cada peticion: si cambia, el token anterior pierde el acceso', async () => {
      const token = await tokenDe('admin@universidad.example');
      usuarios[0]!.rol = Rol.COORDINADOR;
      try {
        await listar(token).expect(403);
      } finally {
        usuarios[0]!.rol = Rol.ADMINISTRADOR;
      }
    });
  });

  describe('rutas publicas', () => {
    it('health y la documentacion siguen siendo publicas', async () => {
      await request(servidor()).get('/api/v1/health').expect(200);
      const { body } = await request(servidor())
        .get('/api/docs-json')
        .expect(200);
      expect(body.components.securitySchemes).toHaveProperty('bearer');
      expect(body.paths).toHaveProperty(['/api/v1/auth/login', 'post']);
    });
  });
});
