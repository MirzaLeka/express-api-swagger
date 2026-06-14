const fs = require('node:fs/promises');
const path = require('node:path');
const { getChannel } = require('../../config/rabbitmq.config');
const prisma = require('../../db/db');

// Checks that the data file exists and has the expected shape
async function checkDataFile() {
  const dbPath = path.join(__dirname, '../../db/data.json');

  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    const data = JSON.parse(raw);

    const hasCharactersArray =
      data &&
      typeof data === 'object' &&
      Array.isArray(data.characters);

    if (!hasCharactersArray) {
      return { ok: false, error: 'Error in data.json' };
    }

    return { ok: true, charactersCount: data.characters.length };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// Checks that a RabbitMQ channel can be established
async function checkRabbitMQ() {
  try {
    await getChannel();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// Checks that a database connection can be established
async function checkDatabase() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  checkDataFile,
  checkRabbitMQ,
  checkDatabase
};
