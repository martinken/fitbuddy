import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportWorkoutFit,fitExportFilename,broadFitExerciseNames,workoutExportDescription } from '../src/domain/fit-export.js';
import { mapFitExercise } from '../src/domain/fit-exercises.js';

// Independent FIT reader for verification: follows definitions in the file, rather
// than importing the encoder's field layouts, scales, CRC routine, or constants.
const crcTable = [0x0000,0xcc01,0xd801,0x1400,0xf001,0x3c00,0x2800,0xe401,
  0xa001,0x6c00,0x7800,0xb401,0x5000,0x9c01,0x8801,0x4400];
function fitCrc(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc = (crc >>> 4) ^ crcTable[crc & 15] ^ crcTable[byte & 15];
    crc = (crc >>> 4) ^ crcTable[crc & 15] ^ crcTable[byte >>> 4];
  }
  return crc;
}
function decode(bytes) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  assert.equal(new TextDecoder().decode(bytes.subarray(8,12)),'.FIT');
  assert.equal(bytes[0],14);
  assert.equal(bytes.length,bytes[0]+view.getUint32(4,true)+2);
  assert.equal(fitCrc(bytes.subarray(0,12)),view.getUint16(12,true));
  assert.equal(fitCrc(bytes),0,'whole file CRC including trailing checksum');
  const definitions = new Map(), messages = [];
  let offset = bytes[0];
  while (offset < bytes.length-2) {
    const header = bytes[offset++];
    assert.equal(header & 0x80,0);
    const local = header & 15;
    if (header & 0x40) {
      assert.equal(bytes[offset++],0);
      const littleEndian = bytes[offset++] === 0;
      const global = view.getUint16(offset,littleEndian); offset += 2;
      const fieldCount = bytes[offset++], fields = [];
      for (let field=0; field<fieldCount; field++) {
        fields.push({ number:bytes[offset++],size:bytes[offset++],type:bytes[offset++] });
      }
      definitions.set(local,{ global,littleEndian,fields });
    } else {
      const definition = definitions.get(local);
      assert.ok(definition,'each data record has a preceding definition');
      const fields = {};
      for (const field of definition.fields) {
        assert.ok(offset+field.size <= bytes.length-2);
        if (field.type === 7) fields[field.number] = new TextDecoder().decode(bytes.subarray(offset,offset+field.size)).replace(/\0.*$/s,'');
        else if (field.type === 0x84) fields[field.number] = view.getUint16(offset,definition.littleEndian);
        else if (field.type === 0x86) fields[field.number] = view.getUint32(offset,definition.littleEndian);
        else { assert.ok([0,2].includes(field.type)); fields[field.number] = bytes[offset]; }
        offset += field.size;
      }
      messages.push({ number:definition.global,fields });
    }
  }
  assert.equal(offset,bytes.length-2);
  return messages;
}
function workout() {
  return {
    status:'completed',sourceRoutineName:'Strength / Day 1',comment:'Felt strong 🏋️',
    startedAt:'2026-10-09T10:00:00-04:00',completedAt:'2026-10-09T10:45:00-04:00',elapsedMs:2700000,
    entries:[
      { exerciseName:'Plank',position:2,status:'performed',trackingMode:'duration',sets:[
        { position:0,completed:true,weightKg:null,durationSeconds:60 }] },
      { exerciseName:'Barbell Bench Press',position:0,status:'performed',trackingMode:'reps',sets:[
        { position:1,completed:true,weightKg:65.03,reps:8 },
        { position:0,completed:true,weightKg:60,reps:10 },
        { position:2,completed:false,weightKg:70,reps:6 }] },
      { exerciseName:'Goblet Squat',position:1,status:'skipped',trackingMode:'reps',sets:[
        { position:0,completed:true,weightKg:20,reps:10 }] }
    ]
  };
}

test('FIT activity has valid checksums, UTC boundaries, strength sport and only completed sets in order',() => {
  const input = workout(), original = structuredClone(input), messages = decode(exportWorkoutFit(input));
  const file = messages.find(message => message.number === 0).fields;
  assert.equal(file[0],4); assert.equal(file[8],'FitBuddy');
  const session = messages.find(message => message.number === 18).fields;
  const activity = messages.find(message => message.number === 34).fields;
  const epoch = Date.UTC(1989,11,31);
  assert.equal(session[2]*1000+epoch,Date.parse(input.startedAt));
  assert.equal(session[253]*1000+epoch,Date.parse(input.completedAt));
  assert.equal(activity[253],session[253]);
  assert.equal(activity[1],1);
  assert.equal(session[5],10); assert.equal(session[6],20);
  assert.equal(session[7]/1000,2700); assert.equal(session[8]/1000,2700);
  const sets = messages.filter(message => message.number === 225).map(message => message.fields);
  assert.equal(sets.length,3);
  assert.deepEqual(sets.map(set => set[3]),[10,8,65535]);
  assert.deepEqual(sets.map(set => set[7]),[0,0,19]);
  assert.deepEqual(sets.map(set => set[8]),[1,1,43]);
  assert.deepEqual(sets.map(set => set[10]),[0,1,2]);
  assert.equal(sets[0][4]/16,60);
  assert.equal(sets[1][4]/16,65); // FIT weight precision is 1/16 kg.
  assert.equal(sets[2][4],65535); assert.equal(sets[2][0]/1000,60);
  assert.equal(sets[0][0],0xffffffff,'unknown rep-set duration stays unknown');
  for (const set of sets) { assert.equal(set[5],1); assert.ok(!(6 in set)); assert.ok(!(254 in set)); }
  const records = messages.filter(message => message.number === 20);
  assert.deepEqual(records.map(record => record.fields),[
    { 253:session[2] },{ 253:session[253] }
  ],'timestamp-only records use the original workout boundaries without sensor data');
  assert.ok(messages.indexOf(records[0]) < messages.findIndex(message => message.number === 225));
  assert.ok(messages.indexOf(records[1]) > messages.findLastIndex(message => message.number === 225));
  assert.deepEqual(input,original,'export does not mutate stored workout');
});

test('exporting a historical workout later preserves its original activity timeline',t => {
  t.mock.timers.enable({ apis:['Date'],now:Date.parse('2026-10-26T18:55:00Z') });
  const input = { ...workout(),startedAt:'2026-09-14T12:23:06.890Z',
    completedAt:'2026-09-14T13:22:34.795Z',elapsedMs:3567905 };
  const messages = decode(exportWorkoutFit(input));
  const epoch = Date.UTC(1989,11,31);
  const records = messages.filter(message => message.number === 20);
  assert.deepEqual(records.map(record => new Date(epoch+record.fields[253]*1000).toISOString()),[
    '2026-09-14T12:23:06.000Z','2026-09-14T13:22:34.000Z'
  ]);
  const file = messages.find(message => message.number === 0).fields;
  const session = messages.find(message => message.number === 18).fields;
  const activity = messages.find(message => message.number === 34).fields;
  assert.equal(file[4],records[0].fields[253]);
  assert.equal(session[2],records[0].fields[253]);
  assert.equal(session[253],records[1].fields[253]);
  assert.equal(activity[253],records[1].fields[253]);
  assert.equal(session[7],input.elapsedMs);
});

test('FIT stores kilograms regardless of display units and preserves zero versus missing weight',() => {
  const input = workout(); input.entries[1].sets[0].weightKg=0;
  const kg = decode(exportWorkoutFit(input,'kg')).filter(message => message.number === 225);
  const lb = decode(exportWorkoutFit(input,'lb')).filter(message => message.number === 225);
  assert.deepEqual(kg.map(message => message.fields[4]),lb.map(message => message.fields[4]));
  assert.equal(lb[1].fields[4],0); assert.equal(lb[2].fields[4],65535);
  assert.ok(lb.every(message => message.fields[9] === 2));
});

test('bundled exercises have mappings; unmapped and broader exercises retain names in description',() => {
  const pack = JSON.parse(readFileSync(new URL('../exercise-packs/common-gym-exercises.source.json',import.meta.url)));
  for (const exercise of pack.exercises) assert.notEqual(mapFitExercise(exercise.name).category,65534,exercise.name);
  assert.deepEqual(mapFitExercise(' BARBELL bench-press '),{ category:0,subtype:1,broad:false });
  assert.equal(mapFitExercise('My custom move').category,65534);
  const input = workout(); input.entries[1].exerciseName='My custom move';
  const sets = decode(exportWorkoutFit(input)).filter(message => message.number === 225);
  assert.equal(sets[0].fields[7],65534); assert.equal(sets[0].fields[8],65535);
  assert.deepEqual(broadFitExerciseNames(input),['My custom move']);
  const description = workoutExportDescription(input,'lb');
  assert.match(description,/My custom move/); assert.match(description,/132.28 lb/);
  assert.match(description,/Felt strong 🏋️/); assert.match(description,/including rests/);
  assert.match(description,/Set 1: 1:00/);
  assert.doesNotMatch(description,/Goblet Squat|Set 3/);
  assert.ok(description.indexOf('My custom move') < description.indexOf('Plank'));
});

test('export rejects unfinished, empty, invalid and out-of-range workouts',() => {
  assert.throws(() => exportWorkoutFit({ ...workout(),status:'active' }),/Finish/);
  assert.throws(() => exportWorkoutFit({ ...workout(),entries:[] }),/no completed sets/);
  assert.throws(() => exportWorkoutFit({ ...workout(),startedAt:'not a date' }),/date/);
  assert.throws(() => exportWorkoutFit({ ...workout(),completedAt:'2026-10-08T10:00:00Z' }),/before/);
  assert.throws(() => exportWorkoutFit({ ...workout(),startedAt:'1980-01-01' }),/date/);
  const input = workout(); input.entries[1].sets[0].weightKg=Infinity;
  assert.throws(() => exportWorkoutFit(input),/weight/);
  input.entries[1].sets[0].weightKg=65; input.entries[1].sets[0].reps=-1;
  assert.throws(() => exportWorkoutFit(input),/rep count/);
  input.entries[1].sets[0].reps=8; input.entries[0].sets[0].durationSeconds=NaN;
  assert.throws(() => exportWorkoutFit(input),/duration/);
});

test('download filename is safe and distinguishes same-day workouts by start time',() => {
  assert.equal(fitExportFilename(workout()),'fitbuddy-Strength-Day-1-2026-10-09T14-00-00-000Z.fit');
  assert.match(fitExportFilename({ ...workout(),sourceRoutineName:'🔥 / : ?' }),/^fitbuddy-workout-/);
});

test('elapsed duration preserves milliseconds and rejects reversed sub-second boundaries',() => {
  const input = { ...workout(),startedAt:'2026-10-09T14:00:00.900Z',completedAt:'2026-10-09T14:00:06.100Z',elapsedMs:5200 };
  const session = decode(exportWorkoutFit(input)).find(message => message.number === 18).fields;
  assert.equal(session[7],5200);
  assert.throws(() => exportWorkoutFit({ ...input,completedAt:'2026-10-09T14:00:00.800Z' }),/before/);
});
