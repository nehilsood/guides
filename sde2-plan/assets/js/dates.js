export const START = "2026-12-25";
export const DAYS = 180;
// Day 8 is New Year's Day, a Friday. The free days after it put Day 9 on a Tuesday, so every long day from then on is a
// Saturday or a Sunday. `plan_calendar.py` holds the same two numbers.
const LAST_DAY_BEFORE_BREAK = 8;
const BREAK_DAYS = 3;

const MS_PER_DAY = 86400000;

const parse = (dateStr) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

const DAY_ZERO = parse(START) - MS_PER_DAY;

const format = (ms) => new Date(ms).toISOString().slice(0, 10);

const istFormat = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

export const todayIST = (now) => {
  const p = Object.fromEntries(istFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}`;
};

export const daysBetween = (from, to) => Math.round((parse(to) - parse(from)) / MS_PER_DAY);

// A free day still counts as the day before the break.
export const dayNumber = (dateStr) => {
  const n = Math.round((parse(dateStr) - DAY_ZERO) / MS_PER_DAY);
  return n <= LAST_DAY_BEFORE_BREAK ? n : Math.max(LAST_DAY_BEFORE_BREAK, n - BREAK_DAYS);
};

export const dateOf = (day) => format(DAY_ZERO + (day > LAST_DAY_BEFORE_BREAK ? day + BREAK_DAYS : day) * MS_PER_DAY);

export const addDays = (dateStr, n) => format(parse(dateStr) + n * MS_PER_DAY);

// Monday is 1, Sunday is 7: the outline's calendar column.
export const weekday = (dateStr) => new Date(parse(dateStr)).getUTCDay() || 7;
