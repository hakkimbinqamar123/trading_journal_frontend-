export function formatMoney(n, currency = '₹', { signed = true } = {}) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '–';
  const num = Number(n);
  const locale = currency === '₹' ? 'en-IN' : undefined;
  const abs = Math.abs(num).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (num < 0) return `-${currency}${abs}`;
  if (num > 0 && signed) return `+${currency}${abs}`;
  return `${currency}${abs}`;
}

export function formatSignedNumber(n, currency = '₹') {
  if (n === null || n === undefined) return '–';
  return formatMoney(n, currency, { signed: true });
}

export function nowLocalInput() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

export function todayIso() {
  return nowLocalInput().slice(0, 10);
}

export const imageUrl = (name) => (name ? `/uploads/${name}` : null);
