import { mapFitExercise } from './fit-exercises.js';
import { formatDuration } from './validation.js';
import { formatWeight } from './units.js';

const FIT_EPOCH = Date.UTC(1989,11,31);
const UINT32_INVALID = 0xffffffff;
const UINT16_INVALID = 0xffff;

// Minimal FIT activity encoder. All definitions use little-endian architecture.
// Field numbers/scales follow Garmin's FIT profile; no developer fields or sensor data.
// https://developer.garmin.com/fit/protocol/
function crc(bytes) {
  let value = 0;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit=0; bit<8; bit++) value = (value & 1) ? (value >>> 1) ^ 0xa001 : value >>> 1;
  }
  return value;
}

function timestamp(value) {
  const seconds = Math.floor((new Date(value).getTime()-FIT_EPOCH)/1000);
  if (!Number.isInteger(seconds) || seconds < 0 || seconds >= UINT32_INVALID)
    throw new Error('This workout has a date outside the FIT format’s supported range.');
  return seconds;
}

function completedEntries(workout) {
  return (workout.entries ?? []).filter(entry => entry.status === 'performed')
    .slice().sort((a,b) => a.position-b.position)
    .map(entry => ({ ...entry, sets:entry.sets.filter(set => set.completed)
      .slice().sort((a,b) => a.position-b.position) }))
    .filter(entry => entry.sets.length);
}

function unsigned(value, max, label) {
  if (!Number.isInteger(value) || value < 0 || value >= max)
    throw new Error(`This workout has an invalid ${label} for FIT export.`);
  return value;
}

export function exportWorkoutFit(workout, weightUnit='kg') {
  if (workout?.status !== 'completed') throw new Error('Finish the workout before exporting it.');
  const start = timestamp(workout.startedAt), end = timestamp(workout.completedAt);
  if (new Date(workout.completedAt) < new Date(workout.startedAt)) throw new Error('This workout ends before it starts.');
  // FIT timestamps have whole-second precision, but durations retain milliseconds.
  const elapsedMs = unsigned(workout.elapsedMs, UINT32_INVALID, 'elapsed time');
  const entries = completedEntries(workout);
  if (!entries.length) throw new Error('This workout has no completed sets to export.');

  const data = [];
  function message(local, global, fields, values) {
    data.push(0x40 | local,0,0,global & 255,global >>> 8,fields.length);
    for (const [number,size,type] of fields) data.push(number,size,type);
    data.push(local);
    fields.forEach(([,size,type],i) => {
      if (type === 7) { data.push(...values[i]); return; }
      const value = values[i];
      for (let byte=0; byte<size; byte++) data.push((value >>> (byte*8)) & 255);
    });
  }

  message(0,0,[[0,1,0],[1,2,0x84],[2,2,0x84],[4,4,0x86],[8,9,7]],
    [4,255,1,start,new TextEncoder().encode('FitBuddy\0')]);

  // Include the known workout boundaries for importers that determine activity
  // dates from record messages even when summary timestamps and sets are present.
  // These records contain only timestamps, not estimated set or sensor data.
  message(4,20,[[253,4,0x86]],[start]);

  let index = 0;
  for (const entry of entries) {
    const mapping = mapFitExercise(entry.exerciseName);
    for (const set of entry.sets) {
      if (!['reps','duration'].includes(entry.trackingMode)) throw new Error('Unknown exercise tracking mode.');
      const duration = entry.trackingMode === 'duration'
        ? unsigned(set.durationSeconds*1000,UINT32_INVALID,'set duration') : UINT32_INVALID;
      const reps = entry.trackingMode === 'reps'
        ? unsigned(set.reps,UINT16_INVALID,'rep count') : UINT16_INVALID;
      const weight = set.weightKg == null ? UINT16_INVALID
        : unsigned(Math.round(set.weightKg*16),UINT16_INVALID,'set weight');
      // Set start/end times are intentionally absent: FitBuddy doesn't record them.
      // Invalid sentinels preserve unknown duration/weight instead of making up zeros.
      message(1,225,[[0,4,0x86],[3,2,0x84],[4,2,0x84],[5,1,2],
        [7,2,0x84],[8,2,0x84],[9,2,0x84],[10,2,0x84]],
      [duration,reps,weight,1,mapping.category,mapping.subtype ?? UINT16_INVALID,
        weightUnit === 'lb' ? 2 : 1,unsigned(index++,UINT16_INVALID,'set count')]);
    }
  }
  // training / strength_training maps to Strava Weight Training. The workout
  // timer includes rests; active lifting time is unknown and is not estimated.
  message(4,20,[[253,4,0x86]],[end]);
  message(2,18,[[254,2,0x84],[253,4,0x86],[2,4,0x86],[5,1,0],[6,1,0],
    [7,4,0x86],[8,4,0x86],[25,2,0x84],[26,2,0x84]],
  [0,end,start,10,20,elapsedMs,elapsedMs,0,0]);
  message(3,34,[[253,4,0x86],[0,4,0x86],[1,2,0x84],[2,1,0],[3,1,0],[4,1,0]],
    [end,elapsedMs,1,0,26,1]);

  const bytes = new Uint8Array(14+data.length+2);
  const view = new DataView(bytes.buffer);
  bytes.set([14,0x20]); // FIT protocol 2.0
  view.setUint16(2,21218,true); // Profile 21.218
  view.setUint32(4,data.length,true);
  bytes.set(new TextEncoder().encode('.FIT'),8);
  view.setUint16(12,crc(bytes.subarray(0,12)),true);
  bytes.set(data,14);
  view.setUint16(bytes.length-2,crc(bytes.subarray(0,bytes.length-2)),true);
  return bytes;
}

export function fitExportFilename(workout) {
  const name = String(workout.sourceRoutineName ?? '').normalize('NFKD')
    .replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').slice(0,70) || 'workout';
  const date = new Date(workout.startedAt).toISOString().replace(/[:.]/g,'-');
  return `fitbuddy-${name}-${date}.fit`;
}

export function broadFitExerciseNames(workout) {
  return [...new Set(completedEntries(workout).filter(entry => mapFitExercise(entry.exerciseName).broad)
    .map(entry => entry.exerciseName))];
}

export function workoutExportDescription(workout, weightUnit='kg') {
  const lines = [workout.sourceRoutineName,`FitBuddy · ${formatDuration(workout.elapsedMs/1000)} elapsed (including rests)`];
  if (workout.comment) lines.push('',workout.comment);
  for (const entry of completedEntries(workout)) {
    lines.push('',entry.exerciseName);
    for (const set of entry.sets) {
      const amount = entry.trackingMode === 'reps' ? `${set.reps} reps` : formatDuration(set.durationSeconds);
      lines.push(`Set ${set.position+1}: ${amount}${set.weightKg == null ? '' : ` × ${formatWeight(set.weightKg,weightUnit)}`}`);
    }
  }
  return lines.join('\n');
}
