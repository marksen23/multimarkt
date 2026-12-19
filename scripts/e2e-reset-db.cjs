#!/usr/bin/env node
// Leert das Schema der E2E-Datenbank, damit jeder Lauf bei null startet.
// Nutzt das pg-Paket aus backend/node_modules, kein extra Client.
const path = require('node:path');
const { Client } = require(path.join(__dirname, '..', 'backend', 'node_modules', 'pg'));

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL fehlt');
    process.exit(1);
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE');
    await client.query('CREATE SCHEMA public');
    await client.query('GRANT ALL ON SCHEMA public TO CURRENT_USER');
    await client.query('GRANT ALL ON SCHEMA public TO public');
  } finally {
    await client.end();
  }
  console.log('E2E-Datenbank geleert.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
