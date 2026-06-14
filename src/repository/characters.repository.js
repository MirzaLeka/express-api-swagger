const { setTimeout } = require('node:timers/promises');
const { Prisma } = require('@prisma/client');
const prisma = require('../db/db');

async function getAllCharacters() {
  return prisma.character.findMany();
}

async function getCharacterById(id) {
  return prisma.character.findUnique({ where: { id } });
}

async function getCharacterByIdSlowed(id) {
  await setTimeout(60_000);
  return prisma.character.findUnique({ where: { id } });
}

async function createCharacter({ name, profession, race }) {
  return prisma.character.create({ data: { name, profession, race } });
}

async function updateCharacter(id, { name, profession, race }) {
  try {
    return await prisma.character.update({
      where: { id },
      data: { name, profession, race }
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return null;
    }
    throw err;
  }
}

async function deleteCharacter(id) {
  try {
    return await prisma.character.delete({ where: { id } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return false;
    }
    throw err;
  }
}

module.exports = {
  getAllCharacters,
  getCharacterById,
  getCharacterByIdSlowed,
  createCharacter,
  updateCharacter,
  deleteCharacter
};
