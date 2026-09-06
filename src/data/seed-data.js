import rearDeltPecFlyImageUrl from '../assets/rear-delt-pec-fly.png';
import dumbbellCurlImageUrl from '../assets/dumbbell-curl.png';
import convergingShoulderPressImageUrl from '../assets/converging-shoulder-press.png';
import divergingLatPulldownImageUrl from '../assets/diverging-lat-pulldown.png';
import convergingChestPressImageUrl from '../assets/converging-chest-press.png';
import seatedRowImageUrl from '../assets/seated-row.png';
import seatedDipImageUrl from '../assets/seated-dip.png';
import { normalizeName } from '../domain/names.js';
import { BUNDLED_EXERCISES } from './bundled-exercises.js';

const imageUrls = Object.freeze({
  'dumbbell-curl':dumbbellCurlImageUrl,
  'rear-delt-pec-fly':rearDeltPecFlyImageUrl,
  'converging-shoulder-press':convergingShoulderPressImageUrl,
  'diverging-lat-pulldown':divergingLatPulldownImageUrl,
  'converging-chest-press':convergingChestPressImageUrl,
  'seated-row':seatedRowImageUrl,
  'seated-dip':seatedDipImageUrl
});

async function imageToDataUrl(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('The bundled exercise image could not be loaded.');
  const blob = await response.blob();
  return new Promise((resolve,reject) => { const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('The bundled exercise image could not be read.'));reader.readAsDataURL(blob); });
}

async function migrateRenamedExercises(database) {
  const legacy = await database.exercises.where('normalizedName').equals(normalizeName('Rear Delt / Pec Fly')).first();
  if (!legacy) return;
  await database.exercises.update(legacy.id, { name:'Pec Fly', normalizedName:normalizeName('Pec Fly'), updatedAt:new Date().toISOString() });
}

export async function ensureBundledExercises(database, repositories) {
  await migrateRenamedExercises(database);
  for (const seed of BUNDLED_EXERCISES) {
    if (await database.seeds.get(seed.key)) continue;
    const existing = await database.exercises.where('normalizedName').equals(normalizeName(seed.name)).first();
    if (!existing) {
      const imageDataUrl = await imageToDataUrl(imageUrls[seed.imageKey]);
      const result = await repositories.exercises.save({ name:seed.name,description:seed.description,trackingMode:seed.trackingMode,defaultSets:seed.defaultSets,imageDataUrl });
      if (!result.valid) throw new Error(Object.values(result.errors)[0] ?? `Could not add ${seed.name}.`);
    }
    await database.seeds.put({ key:seed.key, appliedAt:new Date().toISOString() });
  }
}
