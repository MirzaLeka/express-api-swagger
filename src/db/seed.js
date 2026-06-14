const fs = require('node:fs/promises');
const path = require('node:path');
const prisma = require('./db');

async function seed() {
  const dataPath = path.join(__dirname, 'data.json');
  const raw = await fs.readFile(dataPath, 'utf8');
  const { characters } = JSON.parse(raw);

  for (const { id, name, profession, race } of characters) {
    await prisma.character.create({ data: { id, name, profession, race } });
  }

  // Bring the id sequence in sync with the highest seeded id
  await prisma.$executeRaw`SELECT setval(pg_get_serial_sequence('"Character"', 'id'), (SELECT MAX(id) FROM "Character"))`;

  console.log(`Seeded ${characters.length} characters.`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
