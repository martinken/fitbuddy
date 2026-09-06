const KG_PER_LB = 0.45359237;
export function toKilograms(value, unit = 'kg') {
  if (value === '' || value == null) return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  return unit === 'lb' ? number * KG_PER_LB : number;
}
export function fromKilograms(value, unit = 'kg') {
  if (value == null) return '';
  return unit === 'lb' ? value / KG_PER_LB : value;
}
export function formatWeightInput(value, unit = 'kg') {
  const displayed = fromKilograms(value, unit);
  return displayed === '' ? '' : Number(displayed.toFixed(2));
}
export function formatWeight(value, unit = 'kg') {
  if (value == null) return 'No weight set';
  const displayed = fromKilograms(value, unit);
  return `${Number(displayed.toFixed(2)).toLocaleString()} ${unit}`;
}
