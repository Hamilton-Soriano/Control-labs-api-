import 'dotenv/config';

const requiredEnvironmentValue = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`${name} debe estar configurado para conectar con PostgreSQL.`);
  }
  return value;
};

export const createDatabaseUrl = (): string => {
  const host = requiredEnvironmentValue('PGHOST');
  const port = Number(requiredEnvironmentValue('PGPORT'));
  const database = requiredEnvironmentValue('PGDATABASE');
  const user = requiredEnvironmentValue('PGUSER');
  const password = requiredEnvironmentValue('PGPASSWORD');
  const schema = process.env.PGSCHEMA ?? 'public';

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PGPORT debe ser un puerto válido entre 1 y 65535.');
  }
  if (!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(schema)) {
    throw new Error('PGSCHEMA contiene caracteres no permitidos.');
  }

  const url = new URL('postgresql://localhost');
  url.hostname = host;
  url.port = String(port);
  url.username = user;
  url.password = password;
  url.pathname = `/${encodeURIComponent(database)}`;
  url.searchParams.set('schema', schema);

  const sslMode = process.env.PGSSLMODE;
  if (sslMode) {
    url.searchParams.set('sslmode', sslMode);
  }

  return url.toString();
};
