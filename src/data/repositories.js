import { createId } from '../domain/ids.js';
import { DEFAULT_SETTINGS, TRACKING_MODES } from '../domain/constants.js';
import { validateExercise, validateRoutine, validateSettings } from '../domain/validation.js';
import { aggregateProgress } from '../domain/progress.js';
import { MAX_EXERCISE_IMAGE_LENGTH, validateExercisePack } from '../domain/exercise-packs.js';

const now = () => new Date().toISOString();
const appVersion = typeof import.meta.env === 'object' && import.meta.env.APP_VERSION ? import.meta.env.APP_VERSION : 'test';
const positions = (items) => items.map((item, position) => ({ ...item, position }));
function assertValidWorkoutEntry(entry, { completedWorkout=false, requireIds=false } = {}) {
  if (!TRACKING_MODES.includes(entry?.trackingMode)) throw new Error('Workout entry has an invalid tracking mode.');
  if (!['pending','performed','skipped'].includes(entry?.status)) throw new Error('Workout entry has an invalid status.');
  if (!Array.isArray(entry.sets) || !entry.sets.length || entry.sets.length > 99) throw new Error('Workout entry must contain between 1 and 99 sets.');
  const setIds = new Set();
  for (const [index,set] of entry.sets.entries()) {
    if (!set || typeof set !== 'object') throw new Error(`Set ${index + 1} is invalid.`);
    if (requireIds && (!isSafeId(set.id) || setIds.has(set.id))) throw new Error(`Set ${index + 1} has a duplicate or invalid ID.`);
    if (requireIds) setIds.add(set.id);
    if (set.position !== index) throw new Error(`Set ${index + 1} has an invalid position.`);
    if (typeof set.completed !== 'boolean') throw new Error(`Set ${index + 1} has an invalid completion state.`);
    if (set.weightKg != null && (!Number.isFinite(Number(set.weightKg)) || Number(set.weightKg) < 0 || Number(set.weightKg) > 2000)) throw new Error(`Set ${index + 1} has an invalid weight.`);
    if (!set.completed) continue;
    if (entry.trackingMode === 'reps' && (!Number.isInteger(Number(set.reps)) || Number(set.reps) < 0 || Number(set.reps) > 999)) throw new Error(`Set ${index + 1} needs 0–999 reps.`);
    if (entry.trackingMode === 'duration' && (!Number.isInteger(Number(set.durationSeconds)) || Number(set.durationSeconds) < 0 || Number(set.durationSeconds) > 35999)) throw new Error(`Set ${index + 1} has an invalid duration.`);
  }
  const completedSets = entry.sets.filter((set) => set.completed).length;
  if (completedWorkout && entry.status === 'pending') throw new Error('Completed workouts cannot contain pending exercises.');
  if (completedWorkout && entry.status === 'performed' && !completedSets) throw new Error('A performed exercise must contain a completed set.');
  if (completedWorkout && entry.status === 'skipped' && completedSets) throw new Error('A skipped exercise cannot contain completed sets.');
}

const ISO_DATE_FIELDS = ['createdAt','updatedAt'];
const isSafeId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const isDate = (value) => typeof value === 'string' && Number.isFinite(new Date(value).getTime());
const isPngDataUrl = (value) => {
  if (value == null) return true;
  if (typeof value !== 'string' || value.length > MAX_EXERCISE_IMAGE_LENGTH || !/^data:image\/png;base64,iVBORw0KGgo[a-z0-9+/]*={0,2}$/i.test(value)) return false;
  try { return atob(value.slice(value.indexOf(',') + 1)).length <= MAX_EXERCISE_IMAGE_LENGTH; }
  catch { return false; }
};
function assertDates(record, fields = ISO_DATE_FIELDS) {
  for (const field of fields) if (!isDate(record?.[field])) throw new Error(`Record ${record?.id ?? 'unknown'} has an invalid ${field}.`);
}

export function createRepositories(database) {
  const exercises = {
    list: () => database.exercises.orderBy('normalizedName').toArray(),
    get: (id) => database.exercises.get(id),
    async save(input) {
      const result = validateExercise(input);
      if (!result.valid) return result;
      const conflict = await database.exercises.where('normalizedName').equals(result.value.normalizedName).first();
      if (conflict && conflict.id !== input.id) return { valid:false, errors:{ name:'An exercise with this name already exists.' } };
      const timestamp = now();
      const record = { ...result.value, id: input.id ?? createId(), createdAt: input.createdAt ?? timestamp, updatedAt: timestamp, lastPerformanceAt: input.lastPerformanceAt ?? null };
      await database.exercises.put(record);
      return { valid:true, value:record };
    },
    async usage(id) {
      const [routineItems, workoutCount] = await Promise.all([database.routineItems.where('exerciseId').equals(id).toArray(), database.workoutExercises.where('exerciseId').equals(id).count()]);
      const routineIds = [...new Set(routineItems.map((item) => item.routineId))];
      const routines = (await database.routines.bulkGet(routineIds)).filter(Boolean);
      return { routines, workoutCount };
    },
    async remove(id) {
      const usage = await exercises.usage(id);
      if (usage.routines.length || usage.workoutCount) return { ok:false, usage };
      await database.exercises.delete(id); return { ok:true };
    }
  };

  const routines = {
    async list() {
      const [records, items] = await Promise.all([database.routines.orderBy('normalizedName').toArray(), database.routineItems.toArray()]);
      return records.map((routine) => ({ ...routine, exerciseCount:items.filter((item) => item.routineId === routine.id).length }));
    },
    async get(id) {
      const routine = await database.routines.get(id); if (!routine) return null;
      const items = await database.routineItems.where('routineId').equals(id).sortBy('position');
      const exerciseRecords = await database.exercises.bulkGet(items.map((item) => item.exerciseId));
      return { ...routine, items:items.map((item,index) => ({ ...item, exercise:exerciseRecords[index] })) };
    },
    async save(input, exerciseIds = []) {
      const result = validateRoutine(input); if (!result.valid) return result;
      const conflict = await database.routines.where('normalizedName').equals(result.value.normalizedName).first();
      if (conflict && conflict.id !== input.id) return { valid:false, errors:{ name:'A routine with this name already exists.' } };
      const uniqueIds = [...new Set(exerciseIds)], found = await database.exercises.bulkGet(uniqueIds);
      if (found.some((record) => !record)) return { valid:false, errors:{ items:'One or more exercises no longer exist.' } };
      const timestamp = now(), id = input.id ?? createId();
      const record = { id, name:result.value.name, normalizedName:result.value.normalizedName, createdAt:input.createdAt ?? timestamp, updatedAt:timestamp };
      await database.transaction('rw', database.routines, database.routineItems, async () => {
        await database.routines.put(record);
        await database.routineItems.where('routineId').equals(id).delete();
        if (exerciseIds.length) await database.routineItems.bulkAdd(exerciseIds.map((exerciseId, position) => ({ id:createId(), routineId:id, exerciseId, position, createdAt:timestamp })));
      });
      return { valid:true, value:record };
    },
    async remove(id) {
      await database.transaction('rw', database.routines, database.routineItems, async () => { await database.routineItems.where('routineId').equals(id).delete(); await database.routines.delete(id); });
    }
  };

  const workouts = {
    async active() {
      const workout = await database.workouts.where('status').equals('active').first();
      if (!workout) return null;
      const entries = await database.workoutExercises.where('workoutId').equals(workout.id).sortBy('position');
      return { ...workout, entries };
    },
    async start(routineId) {
      return database.transaction('rw', database.workouts, database.workoutExercises, database.routines, database.routineItems, database.exercises, async () => {
        if (await workouts.active()) throw new Error('A workout is already active.');
        const routine = await routines.get(routineId);
        if (!routine || !routine.items.length) throw new Error('Add at least one exercise before starting this routine.');
        if (routine.items.some((item) => !item.exercise)) throw new Error('This routine contains a missing exercise.');
        const timestamp = now(), workoutId = createId();
        const workout = { id:workoutId, sourceRoutineId:routine.id, sourceRoutineName:routine.name, status:'active', comment:'', startedAt:timestamp, completedAt:null, elapsedMs:0, createdAt:timestamp, updatedAt:timestamp };
        const entries = routine.items.map((item, position) => ({ id:createId(), workoutId, exerciseId:item.exercise.id, exerciseName:item.exercise.name, trackingMode:item.exercise.trackingMode, position, origin:'routine', status:'pending', sets:item.exercise.defaultSets.map((set,index) => ({ ...set, id:createId(), position:index, completed:false })), createdAt:timestamp, updatedAt:timestamp }));
        await database.workouts.add(workout);
        await database.workoutExercises.bulkAdd(entries);
        return { ...workout, entries };
      });
    },
    async saveEntry(entry) {
      return database.transaction('rw', database.workouts, database.workoutExercises, async () => {
        const [active, stored] = await Promise.all([database.workouts.get(entry.workoutId), database.workoutExercises.get(entry.id)]);
        if (!active || active.status !== 'active') throw new Error('This workout is no longer active.');
        if (!stored || stored.workoutId !== entry.workoutId) throw new Error('This workout exercise no longer exists.');
        let sets = positions((entry.sets ?? []).map((set) => ({ ...set, id:set.id ?? createId() })));
        if (entry.status === 'skipped') sets = sets.map((set) => ({ ...set, completed:false }));
        const status = entry.status === 'skipped' ? 'skipped' : sets.some((set) => set.completed) ? 'performed' : 'pending';
        const record = { ...stored, sets, status, updatedAt:now() };
        assertValidWorkoutEntry(record);
        await database.workoutExercises.put(record);
        return record;
      });
    },
    async addExercise(workoutId, exercise, position) {
      return database.transaction('rw', database.workouts, database.workoutExercises, database.exercises, async () => {
        const [workout, currentExercise, entries] = await Promise.all([
          database.workouts.get(workoutId), database.exercises.get(exercise.id),
          database.workoutExercises.where('workoutId').equals(workoutId).sortBy('position')
        ]);
        if (!workout || workout.status !== 'active') throw new Error('This workout is no longer active.');
        if (!currentExercise) throw new Error('This exercise no longer exists.');
        const timestamp = now(), insertAt = Math.max(0, Math.min(Number(position) || 0, entries.length));
        const entry = { id:createId(), workoutId, exerciseId:currentExercise.id, exerciseName:currentExercise.name, trackingMode:currentExercise.trackingMode, position:insertAt, origin:'added', status:'pending', sets:currentExercise.defaultSets.map((set,index) => ({ ...set,id:createId(),position:index,completed:false })), createdAt:timestamp,updatedAt:timestamp };
        entries.splice(insertAt,0,entry);
        await database.workoutExercises.where('workoutId').equals(workoutId).delete();
        await database.workoutExercises.bulkAdd(positions(entries));
        return entry;
      });
    },
    async updateComment(id, comment) {
      if (String(comment??'').length>4000) throw new Error('Use 4,000 characters or fewer.');
      await database.transaction('rw', database.workouts, async () => {
        const workout=await database.workouts.get(id);
        if (!workout || workout.status !== 'active') throw new Error('This workout is no longer active.');
        await database.workouts.update(id, { comment:String(comment ?? ''), updatedAt:now() });
      });
    },
    async complete(id, comment = '') {
      if (String(comment ?? '').length > 4000) throw new Error('Use 4,000 characters or fewer for the workout comment.');
      await database.transaction('rw', database.workouts, database.workoutExercises, database.exercises, async () => {
        const workout = await database.workouts.get(id); if (!workout || workout.status !== 'active') throw new Error('No active workout to save.');
        const entries = await database.workoutExercises.where('workoutId').equals(id).sortBy('position');
        entries.forEach((entry) => assertValidWorkoutEntry(entry));
        const performed = entries.filter((entry) => entry.status === 'performed' && entry.sets.some((set) => set.completed));
        const timestamp = now(), elapsedMs = Math.max(0, new Date(timestamp) - new Date(workout.startedAt));
        for (const entry of entries.filter((item) => item.status !== 'performed')) {
          await database.workoutExercises.update(entry.id, { status:'skipped', sets:entry.sets.map((set) => ({ ...set,completed:false })), updatedAt:timestamp });
        }
        for (const entry of performed) {
          const exercise = await database.exercises.get(entry.exerciseId); if (!exercise) continue;
          const defaults = entry.sets.filter((set) => set.completed).map(({ weightKg,reps,durationSeconds },position) => ({ position, weightKg:weightKg ?? null, reps:entry.trackingMode === 'reps' ? Number(reps) : null, durationSeconds:entry.trackingMode === 'duration' ? Number(durationSeconds) : null }));
          await database.exercises.update(exercise.id, { defaultSets:defaults, lastPerformanceAt:timestamp, updatedAt:timestamp });
        }
        await database.workouts.update(id, { status:'completed', comment:String(comment ?? ''), completedAt:timestamp, elapsedMs, updatedAt:timestamp });
      });
    },
    async discard(id) { await database.transaction('rw', database.workouts, database.workoutExercises, async () => { const workout=await database.workouts.get(id);if(!workout||workout.status!=='active')throw new Error('This workout is no longer active.');await database.workoutExercises.where('workoutId').equals(id).delete(); await database.workouts.delete(id); }); },
    async list() { return (await database.workouts.where('status').equals('completed').toArray()).sort((a,b) => new Date(b.completedAt) - new Date(a.completedAt)); },
    async get(id) { const workout = await database.workouts.get(id); if (!workout) return null; return { ...workout, entries:await database.workoutExercises.where('workoutId').equals(id).sortBy('position') }; },
    async progress(exerciseId) { return aggregateProgress(await database.workouts.toArray(), await database.workoutExercises.where('exerciseId').equals(exerciseId).toArray(), exerciseId); }
  };

  const settings = {
    async get() { return { ...DEFAULT_SETTINGS, ...(await database.settings.get('app')) }; },
    async save(value) { if (!validateSettings(value)) throw new Error('Invalid settings.'); const record = { ...value,id:'app',updatedAt:now() }; await database.settings.put(record); return record; }
  };

  const exercisePacks = {
    validate: validateExercisePack,
    async merge(input, { updateExistingImages=true } = {}) {
      const pack = validateExercisePack(input);
      return database.transaction('rw', database.exercises, async () => {
        const existing = new Map((await database.exercises.toArray()).map((exercise) => [exercise.normalizedName,exercise]));
        const timestamp = now();
        const records = pack.exercises
          .filter((exercise) => !existing.has(exercise.normalizedName))
          .map((exercise) => ({ ...exercise,id:createId(),createdAt:timestamp,updatedAt:timestamp,lastPerformanceAt:null }));
        const updates = updateExistingImages
          ? pack.exercises.flatMap((exercise) => {
              const current=existing.get(exercise.normalizedName);
              return current && exercise.imageDataUrl && exercise.imageDataUrl !== current.imageDataUrl ? [{ ...current,imageDataUrl:exercise.imageDataUrl,updatedAt:timestamp }] : [];
            })
          : [];
        if (records.length) await database.exercises.bulkAdd(records);
        if (updates.length) await database.exercises.bulkPut(updates);
        return { packName:pack.name,added:records.length,updated:updates.length,skipped:pack.exercises.length-records.length-updates.length,total:pack.exercises.length };
      });
    }
  };

  const backup = {
    async read() {
      return database.transaction('r', database.exercises,database.routines,database.routineItems,database.workouts,database.workoutExercises, async () => {
        const [exerciseRecords,routineRecords,routineItems,completedWorkouts] = await Promise.all([database.exercises.toArray(),database.routines.toArray(),database.routineItems.toArray(),database.workouts.where('status').equals('completed').toArray()]);
        const ids = new Set(completedWorkouts.map((item) => item.id));
        const workoutExercises = (await database.workoutExercises.toArray())
          .filter((item) => ids.has(item.workoutId))
          .map((entry) => entry.status === 'skipped' ? { ...entry,sets:entry.sets.map((set) => ({ ...set,completed:false })) } : entry);
        return { format:'fitbuddy-backup',schemaVersion:1,appVersion,exportedAt:now(),data:{ exercises:exerciseRecords,routines:routineRecords,routineItems,workouts:completedWorkouts,workoutExercises } };
      });
    },
    validate(input) {
      if (!input || input.format !== 'fitbuddy-backup' || input.schemaVersion !== 1 || !input.data) throw new Error('This is not a supported FitBuddy backup.');
      const tableNames = ['exercises','routines','routineItems','workouts','workoutExercises'];
      const missing = tableNames.filter((key) => !Array.isArray(input.data[key]));
      if (missing.length) throw new Error(`Backup is missing ${missing.join(', ')}.`);
      const errors = [], addError = (message) => { if (!errors.includes(message)) errors.push(message); };
      if (!isDate(input.exportedAt)) addError('Backup has an invalid export date.');
      if (typeof input.appVersion !== 'string' || !input.appVersion.trim()) addError('Backup has an invalid app version.');
      const ensureUnique = (records,label) => {
        const ids=new Set();
        for(const record of records){
          if(!isSafeId(record?.id)) addError(`Backup contains an invalid ${label} ID.`);
          else if(ids.has(record.id)) addError(`Backup contains a duplicate ${label} ID.`);
          ids.add(record?.id);
        }
        return ids;
      };
      const exerciseIds=ensureUnique(input.data.exercises,'exercise');
      const routineIds=ensureUnique(input.data.routines,'routine');
      ensureUnique(input.data.routineItems,'routine item');
      const workoutIds=ensureUnique(input.data.workouts,'workout');
      ensureUnique(input.data.workoutExercises,'workout exercise');

      const exerciseNames=new Set();
      for(const exercise of input.data.exercises){
        try {
          const result=validateExercise(exercise ?? {});
          if(!result.valid || exercise.normalizedName!==result.value.normalizedName || typeof exercise.description!=='string') throw new Error();
          if(exerciseNames.has(result.value.normalizedName)) addError('Backup contains duplicate exercise names.');
          exerciseNames.add(result.value.normalizedName);
          assertDates(exercise);
          if(exercise.lastPerformanceAt != null && !isDate(exercise.lastPerformanceAt)) throw new Error();
          if(!isPngDataUrl(exercise.imageDataUrl)) throw new Error();
          for (const set of exercise.defaultSets) {
            if (set.weightKg != null && typeof set.weightKg !== 'number') throw new Error();
            if (exercise.trackingMode === 'reps' && set.durationSeconds != null) throw new Error();
            if (exercise.trackingMode === 'duration' && set.reps != null) throw new Error();
          }
        } catch { addError(`Backup contains an invalid exercise: ${exercise?.name || 'unnamed'}.`); }
      }
      const routineNames=new Set();
      for(const routine of input.data.routines){
        try {
          const result=validateRoutine(routine ?? {});
          if(!result.valid || routine.normalizedName!==result.value.normalizedName) throw new Error();
          if(routineNames.has(result.value.normalizedName)) addError('Backup contains duplicate routine names.');
          routineNames.add(result.value.normalizedName);
          assertDates(routine);
        } catch { addError(`Backup contains an invalid routine: ${routine?.name || 'unnamed'}.`); }
      }
      for (const item of input.data.routineItems) {
        try {
          if (!isSafeId(item.routineId) || !isSafeId(item.exerciseId) || !Number.isInteger(item.position) || item.position < 0) throw new Error();
          assertDates(item,['createdAt']);
        } catch { addError('Backup contains an invalid routine item.'); }
        if (!exerciseIds.has(item?.exerciseId) || !routineIds.has(item?.routineId)) addError('Backup contains a broken routine reference.');
      }
      for(const workout of input.data.workouts){
        try {
          if(workout.status!=='completed' || !isSafeId(workout.sourceRoutineId) || typeof workout.sourceRoutineName!=='string' || !workout.sourceRoutineName.trim() || workout.sourceRoutineName.length>100) throw new Error();
          if(typeof workout.comment!=='string' || workout.comment.length>4000 || !Number.isInteger(workout.elapsedMs) || workout.elapsedMs<0) throw new Error();
          assertDates(workout,['startedAt','completedAt','createdAt','updatedAt']);
          if(new Date(workout.completedAt)<new Date(workout.startedAt)) throw new Error();
        } catch { addError(`Backup contains an invalid completed workout: ${workout?.id || 'unknown'}.`); }
      }
      for(const entry of input.data.workoutExercises){
        try {
          if(!isSafeId(entry.workoutId) || !isSafeId(entry.exerciseId) || typeof entry.exerciseName!=='string' || !entry.exerciseName.trim() || entry.exerciseName.length>100) throw new Error();
          if(!['routine','added'].includes(entry.origin) || !Number.isInteger(entry.position) || entry.position<0) throw new Error();
          assertDates(entry);
          assertValidWorkoutEntry(entry,{completedWorkout:true,requireIds:true});
          for (const set of entry.sets) {
            if (set.weightKg != null && typeof set.weightKg !== 'number') throw new Error();
            if (entry.trackingMode === 'reps' && (typeof set.reps !== 'number' || set.durationSeconds != null)) throw new Error();
            if (entry.trackingMode === 'duration' && (typeof set.durationSeconds !== 'number' || set.reps != null)) throw new Error();
          }
        } catch { addError(`Backup contains an invalid workout exercise: ${entry?.id || 'unknown'}.`); }
        if (!exerciseIds.has(entry?.exerciseId) || !workoutIds.has(entry?.workoutId)) addError('Backup contains a broken workout reference.');
      }
      const assertPositions=(records,parentKey,label)=>{const groups=new Map();for(const record of records){const group=groups.get(record?.[parentKey])??[];group.push(record?.position);groups.set(record?.[parentKey],group)}for(const values of groups.values()){values.sort((a,b)=>a-b);if(values.some((value,index)=>value!==index))addError(`Backup contains invalid ${label} ordering.`)}};
      assertPositions(input.data.routineItems,'routineId','routine item');assertPositions(input.data.workoutExercises,'workoutId','workout exercise');
      const entryWorkoutIds = new Set(input.data.workoutExercises.map((entry) => entry.workoutId));
      if (input.data.workouts.some((workout) => !entryWorkoutIds.has(workout.id))) addError('Backup contains a workout without exercises.');
      if (errors.length) throw new Error(errors.join('\n'));
      return input;
    },
    async restore(input) {
      const data = backup.validate(input).data;
      await database.transaction('rw', database.exercises,database.routines,database.routineItems,database.workouts,database.workoutExercises, async () => {
        if (await database.workouts.where('status').equals('active').first()) throw new Error('Finish or discard the active workout before restoring a backup.');
        await Promise.all([database.workoutExercises.clear(),database.workouts.clear(),database.routineItems.clear(),database.routines.clear(),database.exercises.clear()]);
        if (data.exercises.length) await database.exercises.bulkAdd(data.exercises);
        if (data.routines.length) await database.routines.bulkAdd(data.routines);
        if (data.routineItems.length) await database.routineItems.bulkAdd(data.routineItems);
        if (data.workouts.length) await database.workouts.bulkAdd(data.workouts);
        if (data.workoutExercises.length) await database.workoutExercises.bulkAdd(data.workoutExercises);
      });
    }
  };
  return { exercises,routines,workouts,settings,exercisePacks,backup };
}
