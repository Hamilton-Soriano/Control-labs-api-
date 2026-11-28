import { defineConfig } from 'prisma/config';
import { createDatabaseUrl } from './src/db/database-url';

const databaseUrl = createDatabaseUrl();
process.env.DATABASE_URL = databaseUrl;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations'
  },
  datasource: {
    url: databaseUrl
  }
});
