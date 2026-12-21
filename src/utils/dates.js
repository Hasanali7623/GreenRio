const TZ = 'Asia/Kolkata';
const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
});
export function todayIST(now = new Date()) {
  const parts = Object.fromEntries(partsFormatter.formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function addDays(date, amount) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}
export function addMonths(month, amount) {
  const d = new Date(month.slice(0, 7) + '-01T12:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + amount);
  return d.toISOString().slice(0, 7);
}
export function monthEnd(month) { return addDays(addMonths(month, 1) + '-01', -1); }
export function formatDate(date) {
  if (!date) return '—';
  const v = String(date).includes('T') ? todayIST(new Date(date)) : String(date).slice(0, 10);
  const [y, m, d] = v.split('-');
  return y && m && d ? `${d}/${m}/${y}` : '—';
}
export function dateLabel(date, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(new Date(date.slice(0, 10) + 'T12:00:00Z'));
}
export function monthLabel(month) {
  return dateLabel(month + '-01', { month: 'long', year: 'numeric' });
}
export function timeIST(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(value)).toUpperCase();
}
const timeValueFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
export function timeValueIST(now = new Date()) {
  const parts = Object.fromEntries(timeValueFormatter.formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.hour}:${parts.minute}`;
}
export function isTime(value) { return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || ''); }
export function usageTimeLabel(value) {
  if (!isTime(value)) return 'Time not recorded';
  const [hour, minute] = value.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
export function timestampDate(value) { return value ? todayIST(new Date(value)) : ''; }
export function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value + 'T12:00:00Z')) &&
    new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
}
export const round = n => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
export const roundConverted = n => Math.round((Number(n) + Number.EPSILON) * 1000000) / 1000000;
export const number = n => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 6 }).format(n ?? 0);
export const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n || 0);
export const UNITS = ['Kilogram', 'Gram', 'Litre', 'Millilitre', 'Packet', 'Piece', 'Bottle', 'Box'];
export const UNIT_LABELS = { Kilogram: 'Kg', Gram: 'g', Litre: 'Litre', Millilitre: 'ml',
  Packet: 'Packet', Piece: 'Piece', Bottle: 'Bottle', Box: 'Box' };
export const UNIT_SHORT = { Kilogram: 'kg', Gram: 'g', Litre: 'L', Millilitre: 'mL', Packet: 'pkt', Piece: 'pcs', Bottle: 'btl', Box: 'box' };
export function quantityLabel(value, unit) { return `${number(value)} ${UNIT_SHORT[unit] || unit || ''}`.trim(); }
export function compatibleQuantity(value, unit) {
  if (unit === 'Gram') return [roundConverted(value / 1000), 'Kilogram'];
  if (unit === 'Millilitre') return [roundConverted(value / 1000), 'Litre'];
  return [value, unit];
}
