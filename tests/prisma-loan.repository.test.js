const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Prisma } = require('@prisma/client');
const { DomainError } = require('../dist/src/errors/domain.error.js');
const {
  PrismaLoanRepository,
} = require('../dist/src/repositories/prisma-loan.repository.js');

const row = (overrides = {}) => ({
  id: 17n,
  roomId: 'd3eebc99-9c0b-4ef8-bb6d-6bb9bd380d44',
  instructorId: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380c33',
  guardaId: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
  numeroPc: 2,
  estado: 'PENDIENTE_APROBACION',
  createdAt: new Date('2026-11-07T12:00:00.000Z'),
  acceptedAt: null,
  ...overrides,
});

const createDatabase = (overrides = {}) => ({
  loan: {
    create: async () => row(),
    findMany: async () => [row()],
    findUnique: async () => row(),
    updateMany: async () => ({ count: 1 }),
    ...overrides.loan,
  },
  user: {
    findFirst: async () => ({ id: row().instructorId }),
    ...overrides.user,
  },
});

test('create mapea BIGINT a string y persiste el DTO tipado', async () => {
  let received;
  const database = createDatabase({
    loan: {
      create: async (args) => {
        received = args;
        return row();
      },
    },
  });
  const repository = new PrismaLoanRepository(database);

  const loan = await repository.create({
    roomId: row().roomId,
    instructorId: row().instructorId,
    guardaId: row().guardaId,
    numeroPc: 2,
  });

  assert.deepEqual(received.data, {
    roomId: row().roomId,
    instructorId: row().instructorId,
    guardaId: row().guardaId,
    numeroPc: 2,
  });
  assert.equal(loan.id, '17');
  assert.equal(loan.createdAt, '2026-11-07T12:00:00.000Z');
});

test('findAll combina filtros de ambiente, guarda e instructor', async () => {
  let received;
  const database = createDatabase({
    loan: {
      findMany: async (args) => {
        received = args;
        return [row()];
      },
    },
  });
  const repository = new PrismaLoanRepository(database);

  const loans = await repository.findAll({
    roomId: row().roomId,
    instructorId: row().instructorId,
    guardaId: row().guardaId,
  });

  assert.deepEqual(received.where, {
    roomId: row().roomId,
    instructorId: row().instructorId,
    guardaId: row().guardaId,
  });
  assert.equal(loans.length, 1);
});

test('findById usa BigInt y devuelve null si no existe', async () => {
  let received;
  const database = createDatabase({
    loan: {
      findUnique: async (args) => {
        received = args;
        return null;
      },
    },
  });
  const repository = new PrismaLoanRepository(database);

  assert.equal(await repository.findById('9223372036854775807'), null);
  assert.equal(received.where.id, 9223372036854775807n);
});

test('updateStatus realiza transición condicional y retorna fecha de aceptación', async () => {
  let received;
  const database = createDatabase({
    loan: {
      updateMany: async (args) => {
        received = args;
        return { count: 1 };
      },
      findUnique: async () =>
        row({
          estado: 'APROBADO_Y_FIRMADO',
          acceptedAt: new Date('2026-11-07T12:30:00.000Z'),
        }),
    },
  });
  const repository = new PrismaLoanRepository(database);

  const loan = await repository.updateStatus(
    '17',
    'PENDIENTE_APROBACION',
    'APROBADO_Y_FIRMADO',
  );

  assert.deepEqual(received.where, {
    id: 17n,
    estado: 'PENDIENTE_APROBACION',
  });
  assert.equal(received.data.estado, 'APROBADO_Y_FIRMADO');
  assert.ok(received.data.acceptedAt instanceof Date);
  assert.equal(loan.acceptedAt, '2026-11-07T12:30:00.000Z');
});

test('isActiveInstructor exige rol instructor y cuenta activa', async () => {
  let received;
  const database = createDatabase({
    user: {
      findFirst: async (args) => {
        received = args;
        return null;
      },
    },
  });
  const repository = new PrismaLoanRepository(database);

  assert.equal(await repository.isActiveInstructor(row().instructorId), false);
  assert.deepEqual(received.where, {
    id: row().instructorId,
    rol: 'INSTRUCTOR',
    activo: true,
  });
});

test('convierte errores Prisma de claves foráneas y restricciones', async () => {
  for (const code of ['P2003', 'P2004']) {
    const databaseError = new Prisma.PrismaClientKnownRequestError(
      'database constraint',
      { code, clientVersion: '6.19.0' },
    );
    const repository = new PrismaLoanRepository(
      createDatabase({
        loan: { create: async () => { throw databaseError; } },
      }),
    );

    await assert.rejects(
      repository.create({
        roomId: row().roomId,
        instructorId: row().instructorId,
        guardaId: row().guardaId,
        numeroPc: 2,
      }),
      (error) =>
        error instanceof DomainError &&
        error.code === 'VALIDATION_ERROR',
    );
  }
});
