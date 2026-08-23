import { validateExercise } from './validation.js';

export const EXERCISE_PACK_FORMAT = 'fitbuddy-exercise-pack';
export const EXERCISE_PACK_SCHEMA_VERSION = 1;
export const MAX_EXERCISES_PER_PACK = 250;
export const MAX_EXERCISE_IMAGE_LENGTH = 2_000_000;

export function validateExercisePack(input) {
  if (!input || input.format !== EXERCISE_PACK_FORMAT || input.schemaVersion !== EXERCISE_PACK_SCHEMA_VERSION || !Array.isArray(input.exercises)) {
    throw new Error('This is not a supported FitBuddy exercise pack.');
  }
  if (!input.exercises.length) throw new Error('The exercise pack is empty.');
  if (input.exercises.length > MAX_EXERCISES_PER_PACK) throw new Error(`Exercise packs can contain at most ${MAX_EXERCISES_PER_PACK} exercises.`);

  const names = new Set();
  const exercises = input.exercises.map((exercise) => {
    const result = validateExercise(exercise ?? {});
    if (!result.valid) throw new Error(`Exercise pack contains an invalid exercise: ${exercise?.name || 'unnamed'}.`);
    if (names.has(result.value.normalizedName)) throw new Error(`Exercise pack contains a duplicate exercise: ${result.value.name}.`);
    names.add(result.value.normalizedName);
    const imageDataUrl = exercise.imageDataUrl || null;
    if (imageDataUrl && (!/^data:image\/png;base64,iVBORw0KGgo[a-z0-9+/]*={0,2}$/i.test(imageDataUrl) || imageDataUrl.length > MAX_EXERCISE_IMAGE_LENGTH)) {
      throw new Error(`${result.value.name} has an invalid or oversized PNG image.`);
    }
    return {
      name:result.value.name,
      normalizedName:result.value.normalizedName,
      description:result.value.description,
      trackingMode:result.value.trackingMode,
      defaultSets:result.value.defaultSets.map(({ position,weightKg,reps,durationSeconds }) => ({ position,weightKg:weightKg ?? null,reps:reps ?? null,durationSeconds:durationSeconds ?? null })),
      imageDataUrl
    };
  });

  return {
    format:EXERCISE_PACK_FORMAT,
    schemaVersion:EXERCISE_PACK_SCHEMA_VERSION,
    name:String(input.name || 'Exercise pack').trim().slice(0,100),
    exercises
  };
}
