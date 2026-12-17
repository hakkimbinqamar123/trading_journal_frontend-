export const NSE_BSE_HOLIDAYS = [
  // 2025 NSE & BSE Equity Trading Holidays
  { date: '2025-02-26', name: 'Mahashivratri' },
  { date: '2025-03-14', name: 'Holi' },
  { date: '2025-03-31', name: 'Id-Ul-Fitr (Ramzan Eid)' },
  { date: '2025-04-10', name: 'Shri Mahavir Jayanti' },
  { date: '2025-04-14', name: 'Dr. Baba Saheb Ambedkar Jayanti' },
  { date: '2025-04-18', name: 'Good Friday' },
  { date: '2025-05-01', name: 'Maharashtra Day' },
  { date: '2025-08-15', name: 'Independence Day' },
  { date: '2025-08-27', name: 'Ganesh Chaturthi' },
  { date: '2025-10-02', name: 'Mahatma Gandhi Jayanti / Dussehra' },
  { date: '2025-10-21', name: 'Diwali Laxmi Pujan (Muhurat Trading)' },
  { date: '2025-10-22', name: 'Diwali-Balipratipada' },
  { date: '2025-11-05', name: 'Prakash Gurpurb Sri Guru Nanak Dev Ji' },
  { date: '2025-12-25', name: 'Christmas' },

  // 2026 NSE & BSE Equity Trading Holidays
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-03-03', name: 'Holi' },
  { date: '2026-03-26', name: 'Shri Ram Navami' },
  { date: '2026-03-31', name: 'Shri Mahavir Jayanti' },
  { date: '2026-04-03', name: 'Good Friday' },
  { date: '2026-04-14', name: 'Dr. Baba Saheb Ambedkar Jayanti' },
  { date: '2026-05-01', name: 'Maharashtra Day' },
  { date: '2026-05-28', name: 'Bakri Id (Id-Ul-Adha)' },
  { date: '2026-06-26', name: 'Muharram' },
  { date: '2026-09-14', name: 'Ganesh Chaturthi' },
  { date: '2026-10-02', name: 'Mahatma Gandhi Jayanti' },
  { date: '2026-10-20', name: 'Dussehra' },
  { date: '2026-11-10', name: 'Diwali-Balipratipada' },
  { date: '2026-11-24', name: 'Prakash Gurpurb Sri Guru Nanak Dev Ji' },
  { date: '2026-12-25', name: 'Christmas' },
];

const HOLIDAY_MAP = new Map(NSE_BSE_HOLIDAYS.map((h) => [h.date, h]));

export function getIstParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const hourNum = Number(get('hour') === '24' ? 0 : get('hour'));
  const minuteNum = Number(get('minute'));
  const isoDate = `${get('year')}-${get('month')}-${get('day')}`;
  const timeLabel = `${String(hourNum).padStart(2, '0')}:${get('minute')}:${get('second')} IST`;
  const fullDateLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  return {
    year: Number(get('year')),
    weekday: get('weekday'),
    hour: hourNum,
    minute: minuteNum,
    isoDate,
    timeLabel,
    fullDateLabel,
  };
}

export function getHolidayInfo(isoDate) {
  if (!isoDate) return null;
  return HOLIDAY_MAP.get(String(isoDate).slice(0, 10)) || null;
}

export function isWeekendIso(isoDate) {
  if (!isoDate) return false;
  const [y, m, d] = String(isoDate).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

export function checkTradingDate(isoDate) {
  const clean = String(isoDate || '').slice(0, 10);
  if (!clean) return null;
  const holiday = getHolidayInfo(clean);
  if (holiday) {
    return {
      isOpenDay: false,
      kind: 'holiday',
      label: `NSE/BSE Holiday: ${holiday.name}`,
      holiday,
    };
  }
  if (isWeekendIso(clean)) {
    return {
      isOpenDay: false,
      kind: 'weekend',
      label: 'Market Closed (Weekend)',
      holiday: null,
    };
  }
  return {
    isOpenDay: true,
    kind: 'trading',
    label: 'Regular NSE/BSE Trading Day',
    holiday: null,
  };
}

export function getMarketStatus(date = new Date()) {
  const ist = getIstParts(date);
  const dateCheck = checkTradingDate(ist.isoDate);

  if (dateCheck?.kind === 'holiday') {
    return {
      ist,
      tone: 'holiday',
      status: 'Holiday',
      label: `NSE/BSE Holiday · ${dateCheck.holiday.name}`,
      holiday: dateCheck.holiday,
    };
  }
  if (dateCheck?.kind === 'weekend') {
    return {
      ist,
      tone: 'closed',
      status: 'Closed',
      label: 'Market Closed (Weekend)',
      holiday: null,
    };
  }

  const mins = ist.hour * 60 + ist.minute;
  if (mins >= 9 * 60 && mins < 9 * 60 + 15) {
    return { ist, tone: 'pre', status: 'Pre-Open', label: 'NSE/BSE Pre-Open (09:00–09:15 IST)', holiday: null };
  }
  if (mins >= 9 * 60 + 15 && mins < 15 * 60 + 30) {
    return { ist, tone: 'open', status: 'Market Open', label: 'NSE/BSE Live (09:15–15:30 IST)', holiday: null };
  }
  if (mins >= 15 * 60 + 30 && mins < 16 * 60) {
    return { ist, tone: 'pre', status: 'Post-Close', label: 'NSE/BSE Post-Close (15:30–16:00 IST)', holiday: null };
  }
  return { ist, tone: 'closed', status: 'Closed', label: 'NSE/BSE Closed (Opens 09:15 IST)', holiday: null };
}

export function getUpcomingHolidays(fromIso, limit = 5) {
  const base = fromIso || getIstParts().isoDate;
  return NSE_BSE_HOLIDAYS.filter((h) => h.date >= base).slice(0, limit);
}

export function getHolidaysByYear(year) {
  return NSE_BSE_HOLIDAYS.filter((h) => h.date.startsWith(String(year)));
}
