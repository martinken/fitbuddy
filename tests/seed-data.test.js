import test from 'node:test';import assert from 'node:assert/strict';
import { BUNDLED_EXERCISES } from '../src/data/bundled-exercises.js';

test('bundled rear delt / pec fly exercise has valid defaults',()=>{
  const exercise=BUNDLED_EXERCISES.find((item)=>item.key==='img-6246-rear-delt-pec-fly-v1');
  assert.equal(exercise.name,'Rear Delt / Pec Fly');
  assert.equal(exercise.trackingMode,'reps');
  assert.deepEqual(exercise.defaultSets.map((set)=>set.reps),[10,10,10]);
  assert.equal(BUNDLED_EXERCISES.length,7);
  assert.deepEqual(BUNDLED_EXERCISES.map((item)=>item.name),[
    'Dumbbell Curl','Rear Delt / Pec Fly','Converging Shoulder Press',
    'Diverging Lat Pulldown','Converging Chest Press','Seated Row','Seated Dip'
  ]);
});
