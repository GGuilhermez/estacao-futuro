import { PrismaPg } from '@prisma/adapter-pg';
import process from 'node:process';

let prismaPromise;

export function getPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL deve ser configurada para acessar o PostgreSQL.');
  }

  if (!prismaPromise) {
        prismaPromise = import('@prisma/client')
      .then(({ PrismaClient }) => {
        const adapter = new PrismaPg({ connectionString });
        return new PrismaClient({ adapter });
      })
      .catch((error) => {
        prismaPromise = undefined;
        throw error;
      });
  }

  return prismaPromise;
}

export async function disconnectPrisma() {
  if (!prismaPromise) {
    return;
  }

  try {
    const prisma = await prismaPromise;
    await prisma.$disconnect();
  } finally {
    prismaPromise = undefined;
  }
}
