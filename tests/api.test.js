const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');

process.env.PGHOST = process.env.PGHOST || '127.0.0.1';
process.env.PGPORT = process.env.PGPORT || '5432';
process.env.PGDATABASE = process.env.PGDATABASE || 'controllabs';
process.env.PGUSER = process.env.PGUSER || 'test';
process.env.PGPASSWORD = process.env.PGPASSWORD || 'test-only-password';
process.env.JWT_SECRET = 'api-test-jwt-secret-at-least-thirty-two-bytes';

const app = require('../dist/src/app.js').default;
const { createAccessToken } = require('../dist/src/auth/jwt.js');
const { globalErrorHandler } = require('../dist/src/middlewares/errorHandler.middleware.js');

const guard = {
  id: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
  email: 'guard@test.local',
  rol: 'GUARDA',
};
const instructor = {
  id: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380c33',
  email: 'instructor@test.local',
  rol: 'INSTRUCTOR',
};
const guardToken = createAccessToken(guard);
const instructorToken = createAccessToken(instructor);
const validLoanRequest = {
  roomId: 'd3eebc99-9c0b-4ef8-bb6d-6bb9bd380d44',
  instructorId: instructor.id,
  numeroPc: 1,
};

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('No se pudo determinar el puerto del servidor de pruebas.');
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('health check devuelve 200', async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'success');
});

test('rutas de préstamo rechazan solicitudes sin bearer token', async () => {
  const response = await fetch(`${baseUrl}/api/v1/loans/search`);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, 'UNAUTHORIZED');
});

test('auth/me devuelve la identidad verificada por JWT', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${guardToken}` },
  });

  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, guard);
});

test('auth/me rechaza token alterado', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${guardToken}x` },
  });
  assert.equal(response.status, 401);
});

test('login valida email, contraseña y propiedades extra antes del servicio', async () => {
  for (const body of [
    { email: 'no-es-email', password: 'pass' },
    { email: 'guard@test.local', password: '' },
    { email: 'guard@test.local', password: 'pass', rol: 'ADMIN' },
  ]) {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 400);
  }
});

test('login limita la contraseña a 72 bytes UTF-8', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'guard@test.local',
      password: 'ñ'.repeat(37),
    }),
  });
  assert.equal(response.status, 400);
});

test('crear préstamo está reservado a GUARDA', async () => {
  const response = await fetch(`${baseUrl}/api/v1/loans`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${instructorToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(validLoanRequest),
  });
  assert.equal(response.status, 403);
});

test('el body de préstamo no admite guardaId ni propiedades extra', async () => {
  for (const body of [
    { ...validLoanRequest, guardaId: guard.id },
    { ...validLoanRequest, extra: true },
    { ...validLoanRequest, numeroPc: 'uno' },
  ]) {
    const response = await fetch(`${baseUrl}/api/v1/loans`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${guardToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 400);
  }
});

test('validadores de BIGINT y UUID rechazan parámetros inválidos', async () => {
  const adminToken = createAccessToken({
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    email: 'admin@test.local',
    rol: 'ADMIN',
  });
  const headers = { Authorization: `Bearer ${adminToken}` };

  const invalidId = await fetch(`${baseUrl}/api/v1/loans/9223372036854775808`, {
    headers,
  });
  const invalidRoom = await fetch(
    `${baseUrl}/api/v1/loans/search?roomId=not-a-uuid`,
    { headers },
  );
  assert.equal(invalidId.status, 400);
  assert.equal(invalidRoom.status, 400);
});

test('un cuerpo JSON malformado devuelve 400', async () => {
  const response = await fetch(`${baseUrl}/api/v1/loans`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${guardToken}`,
      'Content-Type': 'application/json',
    },
    body: '{invalid',
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'El cuerpo JSON está malformado.');
});

test('un error inesperado devuelve 500 sin exponer el detalle', async () => {
  const express = require('express');
  const errorApp = express();
  errorApp.get('/__test/error', (_req, _res, next) => {
    next(new Error('Error de prueba'));
  });
  errorApp.use(globalErrorHandler);

  const errorServer = errorApp.listen(0);
  try {
    await new Promise((resolve, reject) => {
      errorServer.once('listening', resolve);
      errorServer.once('error', reject);
    });

    const address = errorServer.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/__test/error`);
    const body = await response.json();

    assert.equal(response.status, 500);
    assert.equal(body.message, 'Error interno del servidor en ControlLabs');
    assert.equal(JSON.stringify(body).includes('Error de prueba'), false);
  } finally {
    await new Promise((resolve, reject) => {
      errorServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('una ruta inexistente devuelve 404', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-found`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    error: 'Ruta no encontrada.',
  });
});
