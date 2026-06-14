const { PrismaClient } = require('@prisma/client');

// Single cached Prisma Client instance shared across the app
const prisma = new PrismaClient();

module.exports = prisma;
