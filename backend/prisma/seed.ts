import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';
import { MATCH_CONFIGS, ensureBaseData } from '../src/services/seed-data.service.js';

const prisma = new PrismaClient();

async function main() {
  const summary = await ensureBaseData(prisma);

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (adminEmail && adminPassword) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: UserRole.admin },
      create: {
        email: adminEmail,
        passwordHash,
        name: 'Krikbuzz Admin',
        role: UserRole.admin,
      },
    });
    console.log(`Seeded admin user: ${adminEmail}`);
  } else {
    console.log('Skipped admin user seed (set SEED_ADMIN_EMAIL & SEED_ADMIN_PASSWORD in .env to enable).');
  }

  console.log(
    `Seed complete: ${summary.teamsEnsured} teams (${summary.playersEnsured} players), ${MATCH_CONFIGS.length} matches ready (created ${summary.matchesCreated}, backfilled ${summary.flagsBackfilled} flags & ${summary.playerImagesBackfilled} player photos).`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
