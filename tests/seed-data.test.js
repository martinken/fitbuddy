import test from 'node:test';import assert from 'node:assert/strict';
import { BUNDLED_EXERCISES } from '../src/data/bundled-exercises.js';

test('bundled pec fly and rear delt fly exercises share the image and have valid defaults',()=>{
  const exercise=BUNDLED_EXERCISES.find((item)=>item.key==='img-6246-rear-delt-pec-fly-v1');
  const rearDeltFly=BUNDLED_EXERCISES.find((item)=>item.key==='img-6246-rear-delt-fly-v1');
  assert.equal(exercise.name,'Pec Fly');
  assert.equal(rearDeltFly.name,'Rear Delt Fly');
  assert.equal(rearDeltFly.imageKey,exercise.imageKey);
  assert.equal(exercise.trackingMode,'reps');
  assert.deepEqual(exercise.defaultSets.map((set)=>set.reps),[10,10,10]);
  assert.equal(BUNDLED_EXERCISES.length,9);
  assert.deepEqual(BUNDLED_EXERCISES.map((item)=>item.name),[
    'Dumbbell Curl','Pec Fly','Rear Delt Fly','Converging Shoulder Press',
    'Diverging Lat Pulldown','Converging Chest Press','Seated Row','Seated Dip','Precor Triceps Extension'
  ]);
});
