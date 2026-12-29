import { PrismaClient } from '@prisma/client';
import { seedUsers } from './fixtures/users';

const prisma = new PrismaClient();

async function main() {
  await seedUsers(prisma);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

