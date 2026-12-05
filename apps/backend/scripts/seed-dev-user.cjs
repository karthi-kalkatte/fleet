require('dotenv').config();

const { PrismaClient } = require('../dist/generated/prisma/client.js');
const { PrismaPg } = require('@prisma/adapter-pg');

async function main() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Development seed is disabled outside development');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    }),
  });

  try {
    const phone = '9876500001';

    const user = await prisma.user.upsert({
      where: { phone },
      update: {},
      create: {
        name: 'FleetTrack Test Driver',
        phone,
        role: 'DRIVER',
        status: 'ACTIVE',
      },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        status: true,
      },
    });

    console.log('Development account ready:');
    console.log(user);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
