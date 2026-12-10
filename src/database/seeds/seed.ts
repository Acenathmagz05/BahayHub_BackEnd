import bcrypt from 'bcrypt';
import { AppDataSource } from '../data-source';
import { runSeed } from './seed-runner';

/**
 * npm run seed            (TypeScript, local)
 * npm run seed:prod       (compiled JS, Render)
 *
 * Idempotent: running it again adds only what is missing. Set
 * SEED_DEFAULT_PASSWORD to choose the password of non-demo seeded accounts
 * (default "bahayhub123"). Demo logins keep client123 / agent123 / admin123.
 */
async function main(): Promise<void> {
  await AppDataSource.initialize();
  try {
    await runSeed(
      (sql, params) => AppDataSource.query(sql, params),
      (password) => bcrypt.hash(password, 12),
      (message) => console.log(`[seed] ${message}`),
      process.env.SEED_DEFAULT_PASSWORD || 'bahayhub123',
    );
    console.log('[seed] done');
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error('[seed] failed', error);
  process.exit(1);
});
