const assert = require('node:assert/strict');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'test-jwt-secret-at-least-thirty-two-bytes';

const { verifyAccessToken } = require('../dist/src/auth/jwt.js');
const { DomainError } = require('../dist/src/errors/domain.error.js');
const { AuthService } = require('../dist/src/services/auth.service.js');

const activeUser = {
  id: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
  email: 'guarda.seguridad@sena.edu.co',
  nombre: 'Alberto Guarda',
  rol: 'GUARDA',
  activo: true,
  passwordHash: null,
};

const makeService = (user) =>
  new AuthService({
    async findByEmail(email) {
      assert.equal(email, activeUser.email);
      return user;
    },
  });

test('login entrega token de 15 minutos sin exponer el hash', async () => {
  const user = {
    ...activeUser,
    passwordHash: await bcrypt.hash('secure test password', 4),
  };
  const result = await makeService(user).login(
    ' GUARDA.SEGURIDAD@SENA.EDU.CO ',
    'secure test password',
  );

  assert.equal(result.expiresIn, 900);
  assert.deepEqual(result.user, {
    id: user.id,
    email: user.email,
    rol: user.rol,
  });
  assert.equal(JSON.stringify(result).includes(user.passwordHash), false);
  assert.deepEqual(verifyAccessToken(result.accessToken), result.user);
});

test('login rechaza contraseña incorrecta, cuenta inactiva y cuenta sin hash', async () => {
  const hashedPassword = await bcrypt.hash('correct password', 4);
  const cases = [
    { ...activeUser, passwordHash: hashedPassword },
    { ...activeUser, activo: false, passwordHash: hashedPassword },
    { ...activeUser, passwordHash: null },
    null,
  ];

  for (const user of cases) {
    await assert.rejects(
      makeService(user).login(activeUser.email, 'wrong password'),
      (error) =>
        error instanceof DomainError &&
        error.code === 'UNAUTHORIZED',
    );
  }
});

test('JWT rechaza secretos ausentes o menores a 32 bytes', () => {
  const user = { id: activeUser.id, email: activeUser.email, rol: activeUser.rol };
  const previousSecret = process.env.JWT_SECRET;

  for (const secret of [undefined, 'short']) {
    if (secret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = secret;
    }
    assert.throws(
      () => require('../dist/src/auth/jwt.js').createAccessToken(user),
      /JWT_SECRET/,
    );
  }

  process.env.JWT_SECRET = previousSecret;
});
