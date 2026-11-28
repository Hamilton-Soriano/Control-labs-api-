import 'dotenv/config';
import { Server } from 'node:http';
import app from './src/app';
import { prisma } from './src/db/prisma';

const PORT = process.env.PORT || 5000;

const startServer = async (): Promise<void> => {
  await prisma.$connect();

  const server: Server = app.listen(PORT, () => {
    console.log(`ControlLabs API corriendo en http://localhost:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`${signal} recibido; cerrando servidor y conexión PostgreSQL.`);
    server.close((serverError) => {
      void prisma.$disconnect().then(() => {
        if (serverError) {
          console.error('Error al cerrar el servidor HTTP:', serverError);
          process.exitCode = 1;
        }
      }).catch((databaseError: unknown) => {
        console.error('Error al cerrar la conexión PostgreSQL:', databaseError);
        process.exitCode = 1;
      });
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
};

startServer().catch(async (error: unknown) => {
  console.error('No se pudo iniciar ControlLabs: revisa la configuración y disponibilidad de PostgreSQL.');
  if (error instanceof Error) {
    console.error(`Tipo de error: ${error.name}`);
  }
  try {
    await prisma.$disconnect();
  } catch (shutdownError) {
    console.error('No se pudo cerrar el cliente Prisma:', shutdownError);
  }
  process.exitCode = 1;
});
