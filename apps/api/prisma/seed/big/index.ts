import { fakerVI } from '@faker-js/faker';
import { PrismaClient } from '@prisma/client';
import { seedBigBlog } from './blog';
import { cleanDatabase, createRng, parseSeedArg } from './config';
import { seedBigEvents } from './events';
import { seedBigListings } from './listings';
import { seedBigMarketing } from './marketing';
import { seedBigOrders } from './orders';
import { seedBigSecurity } from './security';
import { verifyAndExportStats } from './stats';
import { seedBigUsers } from './users';

async function main() {
  const startedAt = Date.now();
  const seed = parseSeedArg();
  fakerVI.seed(seed);
  const rng = createRng(seed);
  const prisma = new PrismaClient();

  console.log(`=== ReLoop seed:big (seed=${seed}) ===`);

  try {
    console.log('Cleaning existing database tables...');
    await cleanDatabase(prisma);

    const { users, buyers, sellers, admin } = await seedBigUsers(prisma, rng);
    const { poolForOrders } = await seedBigListings(prisma, rng, sellers);
    const { vouchers } = await seedBigMarketing(prisma);
    const { purchaseOrders, auditRows } = await seedBigOrders(
      prisma,
      rng,
      users,
      buyers,
      admin,
      poolForOrders,
      vouchers,
    );
    await seedBigEvents(prisma, rng, poolForOrders, purchaseOrders);
    await seedBigSecurity(prisma, rng, users, buyers, auditRows);
    await seedBigBlog(prisma, rng);
    await verifyAndExportStats(prisma, seed);

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`=== DONE in ${elapsed}s ===`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('seed:big failed:', err);
  process.exit(1);
});

