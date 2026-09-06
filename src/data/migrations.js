import { normalizeName } from '../domain/names.js';

export async function migrateRenamedExercises(database) {
  await database.transaction('rw', database.exercises, async () => {
    const legacy = await database.exercises.where('normalizedName').equals(normalizeName('Rear Delt / Pec Fly')).first();
    if (!legacy) return;
    const replacement = await database.exercises.where('normalizedName').equals(normalizeName('Pec Fly')).first();
    // Preserve both user records rather than failing startup on the unique-name index.
    if (replacement && replacement.id !== legacy.id) return;
    await database.exercises.update(legacy.id, { name:'Pec Fly', normalizedName:normalizeName('Pec Fly'), updatedAt:new Date().toISOString() });
  });
}
