import { cleanName, normalizeName } from './names.js';
import { FONTS, THEMES, TRACKING_MODES, UI_SIZES } from './constants.js';

function whole(value, min, max) { return Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max; }
export function validateExercise(input) {
  const errors = {};
  const name = cleanName(input.name);
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 100) errors.name = 'Use 100 characters or fewer.';
  if (String(input.description ?? '').length > 2000) errors.description = 'Use 2,000 characters or fewer.';
  if (!TRACKING_MODES.includes(input.trackingMode)) errors.trackingMode = 'Choose reps or duration.';
  const sets = input.defaultSets ?? [];
  if (!sets.length || sets.length > 99) errors.defaultSets = 'Add between 1 and 99 sets.';
  for (const [index, set] of sets.entries()) {
    if (set.position !== index) errors.defaultSets = 'Set ordering is invalid.';
    if (set.weightKg != null && (!Number.isFinite(Number(set.weightKg)) || Number(set.weightKg) < 0 || Number(set.weightKg) > 2000)) errors.defaultSets = `Set ${index + 1} has an invalid weight.`;
    if (input.trackingMode === 'reps' && !whole(set.reps, 0, 999)) errors.defaultSets = `Set ${index + 1} needs 0–999 reps.`;
    if (input.trackingMode === 'duration' && !whole(set.durationSeconds, 0, 35999)) errors.defaultSets = `Set ${index + 1} needs a duration from 0 to 9:59:59.`;
  }
  return { valid: !Object.keys(errors).length, errors, value: { ...input, name, normalizedName: normalizeName(name), description: String(input.description ?? '') } };
}
export function validateRoutine(input) {
  const errors = {};
  const name = cleanName(input.name);
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 100) errors.name = 'Use 100 characters or fewer.';
  return { valid: !Object.keys(errors).length, errors, value: { ...input, name, normalizedName: normalizeName(name) } };
}
export function validateSettings(input) {
  return UI_SIZES.includes(input.uiSize) && THEMES.includes(input.theme) && FONTS.includes(input.font) && ['lb','kg'].includes(input.weightUnit);
}
export function parseDuration(value) {
  const text = String(value ?? '').trim();
  if (/^\d+$/.test(text)) return Number(text) * 60;
  const parts = text.split(':').map(Number);
  if (parts.length === 2 && parts.every(Number.isFinite) && parts[1] < 60) return parts[0] * 60 + parts[1];
  return NaN;
}
export function formatDuration(seconds = 0) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
}
