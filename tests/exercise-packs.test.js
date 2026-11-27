import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BUNDLED_EXERCISES } from '../src/data/bundled-exercises.js';
import { validateExercisePack } from '../src/domain/exercise-packs.js';
import { createRepositories } from '../src/data/repositories.js';

const packPath = new URL('../public/exercise-packs/common-gym-exercises.json', import.meta.url);

test('common exercise pack contains 56 valid exercises with PNG icons', async () => {
  const pack = validateExercisePack(JSON.parse(await readFile(packPath, 'utf8')));
  const bundledNames = new Set(BUNDLED_EXERCISES.map((exercise) => exercise.name.toLocaleLowerCase('en-US')));
  assert.equal(pack.exercises.length, 56);
  assert.equal(pack.exercises.filter((exercise) => bundledNames.has(exercise.normalizedName)).length, BUNDLED_EXERCISES.length);
  assert.equal(pack.exercises.every((exercise) => exercise.description.length > 60), true);
  assert.equal(pack.exercises.every((exercise) => exercise.imageDataUrl.startsWith('data:image/png;base64,iVBOR')), true);
  assert.deepEqual(pack.exercises.filter((exercise) => exercise.trackingMode === 'duration').map((exercise) => exercise.name), ['Plank','Side Plank']);
});

test('exercise pack validation rejects duplicate names', () => {
  const exercise = { name:'Goblet Squat',description:'Setup notes',trackingMode:'reps',defaultSets:[{ position:0,weightKg:null,reps:10,durationSeconds:null }],imageDataUrl:null };
  assert.throws(() => validateExercisePack({ format:'fitbuddy-exercise-pack',schemaVersion:1,exercises:[exercise,{ ...exercise,name:' goblet  squat ' }] }), /duplicate exercise/i);
});

test('exercise pack merge adds new exercises and refreshes existing images', async () => {
  const added = [],updated = [];
  const existing = { id:'existing-plank',name:'Plank',normalizedName:'plank',description:'Custom notes',trackingMode:'duration',defaultSets:[{ position:0,weightKg:null,reps:null,durationSeconds:75 }],imageDataUrl:null,createdAt:'2025-01-01T00:00:00.000Z',updatedAt:'2025-01-01T00:00:00.000Z',lastPerformanceAt:'2025-02-01T00:00:00.000Z' };
  const database = { transaction:async (...args) => args.at(-1)(),exercises:{ toArray:async () => [existing],bulkAdd:async (records) => added.push(...records),bulkPut:async (records) => updated.push(...records) } };
  const repositories = createRepositories(database);
  const base = (name,imageDataUrl=null) => ({ name,description:'Safe setup and controlled movement.',trackingMode:'reps',defaultSets:[{ position:0,weightKg:null,reps:10,durationSeconds:null }],imageDataUrl });
  const result = await repositories.exercisePacks.merge({ format:'fitbuddy-exercise-pack',schemaVersion:1,name:'Test pack',exercises:[base('Plank','data:image/png;base64,iVBORw0KGgo='),base('Goblet Squat')] });
  assert.deepEqual(result, { packName:'Test pack',added:1,updated:1,skipped:0,total:2 });
  assert.equal(added[0].name, 'Goblet Squat');
  assert.ok(added[0].id);
  assert.equal(updated[0].id, 'existing-plank');
  assert.equal(updated[0].description, 'Custom notes');
  assert.equal(updated[0].defaultSets[0].durationSeconds, 75);
  assert.equal(updated[0].imageDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
});
