import { syncDayladauToDb } from '../src/lib/dayladau';
import { prisma } from '../src/lib/prisma';

async function main() {
  const summary = await syncDayladauToDb({
    mode: 'cron',
    daysBack: 2,
    daysAhead: 60,
  });
  console.log(JSON.stringify({ ok: true, summary }, null, 2));
}

main()
  .catch((err: unknown) => {
    const raw = err instanceof Error ? err.message : 'Dayladau sync failed';
    const safeError = raw
      .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
      .replace(/x_access_token=[^&\s]+/gi, 'x_access_token=[REDACTED]');
    console.error(JSON.stringify({ ok: false, error: safeError }));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
  });
