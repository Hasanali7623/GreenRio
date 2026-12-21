import { KITCHEN_DEPARTMENTS, isKitchenDepartment } from './departmentLedger.js';

// Retain seeded usage metadata separately from active usage. Its linked stock
// movements and audit entries must stay in the ledger for balance integrity.
export function migrateKitchenDepartments(state) {
  let changed = false;
  for (const owner of [state, state.settings]) {
    if (!owner || !Array.isArray(owner.kitchenDepartments) ||
      !owner.kitchenDepartments.every(d => typeof d === 'string')) continue;
    if (JSON.stringify(owner.kitchenDepartments) !== JSON.stringify(KITCHEN_DEPARTMENTS)) {
      owner.kitchenDepartments = [...KITCHEN_DEPARTMENTS];
      changed = true;
    }
  }
  const obsoleteSamples = state.departmentUsageRecords.filter(r =>
    !isKitchenDepartment(r.department) && r.source === 'central' && r.submissionId === 'seed:' + r.id);
  if (obsoleteSamples.length) {
    if (state.retainedKitchenUsageRecords != null && !Array.isArray(state.retainedKitchenUsageRecords))
      throw new Error('Saved kitchen history could not be migrated safely.');
    const samples = new Set(obsoleteSamples);
    state.retainedKitchenUsageRecords = [...(state.retainedKitchenUsageRecords || []), ...obsoleteSamples];
    state.departmentUsageRecords = state.departmentUsageRecords.filter(r => !samples.has(r));
    changed = true;
  }
  return changed;
}
