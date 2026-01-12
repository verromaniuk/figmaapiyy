// core/figmapush.ts

export function applyLedger(
  ledger: { changes: any[] },
  dryRun = true
) {
  return {
    applied: ledger.changes.length,
    failed: 0,
    errors: [],
    dryRun
  };
}
