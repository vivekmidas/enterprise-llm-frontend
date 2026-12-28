/**
 * Plain-English → Scheduler Trigger config generator (client-side, rule-based, no network).
 *
 * Output must stay compatible with the backend scheduler
 * (`backend/app/nodes/built_in/webhook/base/scheduler_agent/scheduler_node.py`):
 *   - `cron`: exactly 5 NUMERIC fields (minute hour day-of-month month day-of-week),
 *     day-of-week 0=Sun..6=Sat, no names, no seconds field. Day-of-month AND day-of-week
 *     must BOTH match (unlike classic Vixie cron, which ORs them), so we never emit both.
 *   - `interval`: `interval_value` + `interval_unit` (seconds|minutes|hours|days), counted
 *     from activation.
 *   - `once`: ISO-8601 timestamp (`run_at_iso`).
 *
 * Design rule: when a phrase cannot be mapped confidently we return an error instead of
 * guessing, so the designer never applies a silently-wrong schedule.
 */

export type ScheduleMode = 'cron' | 'interval' | 'once';
export type IntervalUnit = 'seconds' | 'minutes' | 'hours' | 'days';

export interface GeneratedSchedule {
  schedule_mode: ScheduleMode;
  cron_expression?: string;
  interval_value?: number;
  interval_unit?: IntervalUnit;
  run_at_iso?: string;
  /** Human-readable description derived from the generated config (not echoed from the input). */
  summary: string;
}

export type ScheduleParseResult =
  | { ok: true; schedule: GeneratedSchedule }
  | { ok: false; error: string };

class ScheduleError extends Error {}

const fail = (message: string): never => {
  throw new ScheduleError(message);
};

// ─── Cron parsing (mirrors backend parse_cron_field / _parse_cron_expression) ─────────────

export interface CronSets {
  minutes: Set<number>;
  hours: Set<number>;
  doms: Set<number>;
  months: Set<number>;
  dows: Set<number>;
}

const toInt = (text: string, field: string): number => {
  if (!/^\d+$/.test(text)) fail(`Invalid number "${text}" in cron field "${field}".`);
  return Number(text);
};

function parseCronField(field: string, min: number, max: number): Set<number> {
  const text = field.trim();
  if (!text) fail('Cron field cannot be empty.');
  const values = new Set<number>();
  for (const rawPart of text.split(',')) {
    const part = rawPart.trim();
    if (!part) fail(`Invalid cron segment in "${field}".`);
    let step = 1;
    let base = part;
    const slash = part.indexOf('/');
    if (slash >= 0) {
      base = part.slice(0, slash);
      step = toInt(part.slice(slash + 1), field);
      if (step <= 0) fail(`Cron step must be positive in "${field}".`);
    }
    let start: number;
    let end: number;
    if (base === '*') {
      start = min;
      end = max;
    } else if (base.includes('-')) {
      const dash = base.indexOf('-');
      start = toInt(base.slice(0, dash), field);
      end = toInt(base.slice(dash + 1), field);
    } else {
      start = toInt(base, field);
      end = start;
    }
    if (start < min || end > max || start > end) {
      fail(`Cron value "${part}" out of range [${min}, ${max}].`);
    }
    for (let v = start; v <= end; v += step) values.add(v);
  }
  return values;
}

export function parseCronExpression(expr: string): CronSets {
  const parts = (expr || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 5) {
    fail(`Cron expression must have 5 fields (minute hour day month weekday), got "${expr}".`);
  }
  return {
    minutes: parseCronField(parts[0], 0, 59),
    hours: parseCronField(parts[1], 0, 23),
    doms: parseCronField(parts[2], 1, 31),
    months: parseCronField(parts[3], 1, 12),
    // Backend treats 7 as Sunday by textual replacement; mirror it exactly so validation agrees.
    dows: parseCronField(parts[4].replace(/7/g, '0'), 0, 6),
  };
}

/** Returns an error message if the expression is invalid for the backend scheduler, else null. */
export function validateCronExpression(expr: string): string | null {
  try {
    parseCronExpression(expr);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

// ─── Timezone helpers (Intl-based, no dependencies) ──────────────────────────────────────

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dow: number;
}

const WEEKDAY_SHORT: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = partsFormatterCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    partsFormatterCache.set(tz, fmt);
  }
  return fmt;
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function getZonedParts(ms: number, tz: string): ZonedParts {
  const out: Record<string, string> = {};
  for (const p of getPartsFormatter(tz).formatToParts(new Date(ms))) out[p.type] = p.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    second: Number(out.second),
    dow: WEEKDAY_SHORT[out.weekday] ?? 0,
  };
}

/** Offset (ms) of `tz` from UTC at instant `ms` (e.g. +19800000 for Asia/Kolkata). */
function tzOffsetMs(ms: number, tz: string): number {
  const p = getZonedParts(ms, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Converts a wall-clock time in `tz` to a UTC epoch (two-pass to settle DST offsets). */
function zonedWallTimeToUtcMs(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  tz: string,
): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - tzOffsetMs(guess, tz);
  return guess - tzOffsetMs(first, tz);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** ISO-8601 with the zone's numeric offset, e.g. `2027-01-04T10:00:00+05:30` (readable + backend-parseable). */
function formatIsoWithOffset(ms: number, tz: string): string {
  const p = getZonedParts(ms, tz);
  const offMin = Math.round(tzOffsetMs(ms, tz) / 60000);
  const sign = offMin < 0 ? '-' : '+';
  const abs = Math.abs(offMin);
  return (
    `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}` +
    `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
  );
}

/** Display formatter for previews, e.g. `Mon, 4 Jan 2027, 10:00`. */
export function formatInTimeZone(ms: number, tz: string, withSeconds = false): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hourCycle: 'h23',
  }).format(new Date(ms));
}

// ─── Next-run preview ────────────────────────────────────────────────────────────────────

const MINUTE_MS = 60_000;
const UNIT_MS: Record<IntervalUnit, number> = {
  seconds: 1000,
  minutes: MINUTE_MS,
  hours: 60 * MINUTE_MS,
  days: 24 * 60 * MINUTE_MS,
};

/**
 * Next `count` fire times (UTC ms) for a cron expression evaluated in `tz` wall-clock time.
 * Skips whole days/hours that cannot match, so a 1-year horizon stays cheap.
 * Note: DST-gap minutes may differ by an hour from the backend's naive minute stepping.
 */
export function nextCronRuns(expr: string, tz: string, from: Date, count: number): number[] {
  const { minutes, hours, doms, months, dows } = parseCronExpression(expr);
  const runs: number[] = [];
  const horizon = from.getTime() + 366 * 24 * 60 * MINUTE_MS;
  let t = Math.floor(from.getTime() / MINUTE_MS) * MINUTE_MS + MINUTE_MS;
  while (runs.length < count && t <= horizon) {
    const p = getZonedParts(t, tz);
    if (!months.has(p.month) || !doms.has(p.day) || !dows.has(p.dow)) {
      t += ((23 - p.hour) * 60 + (60 - p.minute)) * MINUTE_MS; // jump to next local midnight
      continue;
    }
    if (!hours.has(p.hour)) {
      t += (60 - p.minute) * MINUTE_MS; // jump to next local hour
      continue;
    }
    if (minutes.has(p.minute)) runs.push(t);
    t += MINUTE_MS;
  }
  return runs;
}

/** Preview fire times (UTC ms). Interval previews assume the workflow is activated at `now`. */
export function computeNextRuns(
  schedule: GeneratedSchedule,
  tz: string,
  now: Date = new Date(),
  count = 5,
): number[] {
  if (schedule.schedule_mode === 'cron' && schedule.cron_expression) {
    return nextCronRuns(schedule.cron_expression, tz, now, count);
  }
  if (schedule.schedule_mode === 'interval' && schedule.interval_value && schedule.interval_unit) {
    const step = schedule.interval_value * UNIT_MS[schedule.interval_unit];
    return Array.from({ length: count }, (_, i) => now.getTime() + step * (i + 1));
  }
  if (schedule.schedule_mode === 'once' && schedule.run_at_iso) {
    const ms = Date.parse(schedule.run_at_iso);
    return Number.isFinite(ms) && ms > now.getTime() ? [ms] : [];
  }
  return [];
}

// ─── Human-readable cron description ─────────────────────────────────────────────────────

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const sortedList = (s: Set<number>) => [...s].sort((a, b) => a - b);

/** Returns n when `list` is exactly {min, min+n, min+2n, …} up to max; otherwise null. */
function detectStep(list: number[], min: number, max: number): number | null {
  if (list.length < 2 || list[0] !== min) return null;
  const step = list[1] - list[0];
  const expected: number[] = [];
  for (let v = min; v <= max; v += step) expected.push(v);
  return expected.length === list.length && expected.every((v, i) => v === list[i]) ? step : null;
}

const isContiguous = (list: number[]) =>
  list.length > 1 && list.every((v, i) => i === 0 || v === list[i - 1] + 1);

const joinWords = (items: string[]) =>
  items.length <= 1
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

export function describeCron(expr: string): string {
  const { minutes, hours, doms, months, dows } = parseCronExpression(expr);
  const mList = sortedList(minutes);
  const hList = sortedList(hours);
  const allM = mList.length === 60;
  const allH = hList.length === 24;
  const mStep = detectStep(mList, 0, 59);
  const hStep = detectStep(hList, 0, 23);
  const hoursWindow = isContiguous(hList)
    ? `between ${pad2(hList[0])}:00 and ${pad2(hList[hList.length - 1])}:59`
    : `during hours ${hList.join(', ')}`;

  let time: string;
  if (allM && allH) time = 'Every minute';
  else if (allM) time = `Every minute ${hoursWindow}`;
  else if (mStep && allH) time = `Every ${mStep} minutes`;
  else if (mStep) time = `Every ${mStep} minutes ${hoursWindow}`;
  else if (mList.length === 1 && allH)
    time = mList[0] === 0 ? 'Every hour, on the hour' : `Every hour at ${pad2(mList[0])} minutes past`;
  else if (mList.length === 1 && hStep)
    time = `Every ${hStep} hours at minute :${pad2(mList[0])} (from 00:${pad2(mList[0])})`;
  else if (mList.length * hList.length <= 8)
    time = `At ${joinWords(hList.flatMap((h) => mList.map((m) => `${pad2(h)}:${pad2(m)}`)))}`;
  else if (mList.length === 1 && isContiguous(hList))
    time = `Every hour at :${pad2(mList[0])} from ${pad2(hList[0])}:${pad2(mList[0])} to ${pad2(hList[hList.length - 1])}:${pad2(mList[0])}`;
  else time = `At minute ${mList.join(', ')} past hour ${hList.join(', ')}`;

  const dayParts: string[] = [];
  const domList = sortedList(doms);
  if (domList.length < 31) {
    const domStep = detectStep(domList, 1, 31);
    dayParts.push(
      domStep
        ? `every ${domStep} days of the month (day ${domList.slice(0, 3).join(', ')}, …; restarts on the 1st)`
        : `on day ${joinWords(domList.map(String))} of the month`,
    );
  }
  const dowList = sortedList(dows);
  if (dowList.length < 7) {
    const key = dowList.join(',');
    if (key === '1,2,3,4,5') dayParts.push('on weekdays (Mon–Fri)');
    else if (key === '0,6') dayParts.push('on weekends (Sat–Sun)');
    else {
      // Present Monday-first, which reads more naturally than cron's Sunday-first order.
      const mondayFirst = [...dowList.filter((d) => d !== 0), ...dowList.filter((d) => d === 0)];
      dayParts.push(`on ${joinWords(mondayFirst.map((d) => DAY_NAMES[d]))}`);
    }
  }
  if (domList.length === 31 && dowList.length === 7 && !time.startsWith('Every')) {
    dayParts.push('every day');
  }
  const monthList = sortedList(months);
  if (monthList.length < 12) dayParts.push(`in ${joinWords(monthList.map((m) => MONTH_NAMES[m - 1]))}`);

  return dayParts.length ? `${time}, ${dayParts.join(', ')}` : time;
}

// ─── Plain-English parsing ───────────────────────────────────────────────────────────────

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  sixty: 60,
};

// Longest alternatives first so "tues" wins over "tue", "saturday" over "sat", etc.
const DAY_ALIASES: Array<[string, number]> = [
  ['sunday', 0],
  ['monday', 1],
  ['tuesday', 2],
  ['wednesday', 3],
  ['thursday', 4],
  ['friday', 5],
  ['saturday', 6],
  ['thurs', 4],
  ['tues', 2],
  ['thur', 4],
  ['sun', 0],
  ['mon', 1],
  ['tue', 2],
  ['wed', 3],
  ['thu', 4],
  ['fri', 5],
  ['sat', 6],
];
const DAY_RE = `(${DAY_ALIASES.map(([n]) => n).join('|')})s?`;
const dayIndex = (name: string) => DAY_ALIASES.find(([n]) => n === name.replace(/s$/, '') || n === name)![1];

const MONTH_ALIASES: Array<[string, number]> = [
  ...MONTH_NAMES.map((m, i) => [m.toLowerCase(), i + 1] as [string, number]),
  ['sept', 9],
  ...MONTH_NAMES.map((m, i) => [m.slice(0, 3).toLowerCase(), i + 1] as [string, number]).filter(
    ([n]) => n !== 'may',
  ),
];
const MONTH_RE = `(${MONTH_ALIASES.map(([n]) => n).join('|')})`;
const monthIndex = (name: string) => MONTH_ALIASES.find(([n]) => n === name)![1];

// A clock time: "10am", "10:30", "10:30 pm", "noon", "midnight". TIME_BARE also allows "10" (24h) after "at".
const TIME = String.raw`(?:noon|midnight|\d{1,2}(?::\d{2})?\s?(?:am|pm)|\d{1,2}:\d{2})`;
const TIME_BARE = String.raw`(?:noon|midnight|\d{1,2}(?::\d{2})?(?:\s?(?:am|pm))?)`;
const END = String.raw`(?=\s|$)`;

const FILLER = new Set([
  'run',
  'runs',
  'running',
  'it',
  'this',
  'trigger',
  'triggers',
  'execute',
  'fire',
  'schedule',
  'job',
  'workflow',
  'agent',
  'please',
  'every',
  'each',
  'at',
  'on',
  'the',
  'and',
  'of',
  'a',
  'an',
  'in',
  'from',
  'starting',
  'me',
  'per',
  'once',
  'only',
  'next',
]);

interface ClockTime {
  h: number;
  m: number;
}

function parseClock(token: string): ClockTime {
  const t = token.trim();
  if (t === 'noon') return { h: 12, m: 0 };
  if (t === 'midnight') return { h: 0, m: 0 };
  const match = /^(\d{1,2})(?::(\d{2}))?\s?(am|pm)?$/.exec(t);
  if (!match) return fail(`Couldn't read the time "${token}".`);
  let h = Number(match[1]);
  const m = match[2] ? Number(match[2]) : 0;
  const ampm = match[3];
  if (m > 59) fail(`Invalid minutes in "${token}".`);
  if (ampm) {
    if (h < 1 || h > 12) fail(`Invalid 12-hour time "${token}".`);
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
  } else if (h > 23) {
    fail(`Invalid hour in "${token}".`);
  }
  return { h, m };
}

/** Mutable text being parsed; every recognised phrase is cut out so leftovers can be reported. */
class PhraseState {
  text: string;
  constructor(text: string) {
    this.text = text;
  }

  take(re: RegExp): RegExpExecArray[] {
    const found = [...this.text.matchAll(re)] as RegExpExecArray[];
    if (found.length) this.text = this.text.replace(re, ' ');
    return found;
  }

  has(re: RegExp): boolean {
    return re.test(this.text);
  }

  assertFullyUnderstood() {
    const leftover = this.text
      .split(/\s+/)
      .filter((tok) => tok && !FILLER.has(tok));
    if (leftover.length) {
      fail(`Couldn't understand "${leftover.join(' ')}". Try rephrasing, e.g. "every Monday at 10am".`);
    }
  }
}

function normalize(input: string): string {
  let s = input.toLowerCase().replace(/[’`]/g, "'");
  s = s.replace(/\b([ap])\.m\.?/g, '$1m');
  s = s.replace(/\bo'?clock\b/g, ' ');
  // Keep "Jan 15, 2027" intact before commas become list separators.
  s = s.replace(/(\d{1,2})(st|nd|rd|th)?,\s*(\d{4})/g, '$1$2 $3');
  s = s.replace(/,/g, ' and ');
  s = s.replace(/[;!?]/g, ' ');
  s = s.replace(/\bevery other\b/g, 'every 2');
  s = s.replace(/\b(?:a\s+)?half (?:an )?hour\b/g, '30 minutes');
  s = s.replace(/\b(?:a\s+)?quarter (?:of an )?hour\b/g, '15 minutes');
  s = s.replace(/\b(?:once|one time) (?:a|an|per|every|each)\b/g, 'every');
  s = s.replace(/\bfirst\b/g, '1st');
  s = s.replace(
    new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b`, 'g'),
    (w) => String(NUMBER_WORDS[w]),
  );
  // "every 2nd day" means every 2 days, not "on the 2nd".
  s = s.replace(/\bevery (\d+)(?:st|nd|rd|th) (second|minute|hour|day|week|month)\b/g, 'every $1 $2s');
  return s.replace(/\s+/g, ' ').trim();
}

function extractTimes(state: PhraseState): ClockTime[] {
  const times: ClockTime[] = [];
  const atList = new RegExp(`\\bat\\s+(${TIME_BARE}(?:\\s+and\\s+${TIME_BARE})*)${END}`, 'g');
  for (const m of state.take(atList)) {
    for (const tok of m[1].split(/\s+and\s+/)) times.push(parseClock(tok));
  }
  for (const m of state.take(new RegExp(`(?:^|\\s)(${TIME})${END}`, 'g'))) {
    times.push(parseClock(m[1]));
  }
  // De-duplicate while preserving order.
  return times.filter((t, i) => times.findIndex((o) => o.h === t.h && o.m === t.m) === i);
}

function formatCronList(values: Set<number>, min: number, max: number): string {
  const list = sortedList(values);
  if (list.length === max - min + 1) return '*';
  const chunks: string[] = [];
  let i = 0;
  while (i < list.length) {
    let j = i;
    while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++;
    if (j - i >= 2) chunks.push(`${list[i]}-${list[j]}`);
    else for (let k = i; k <= j; k++) chunks.push(String(list[k]));
    i = j + 1;
  }
  return chunks.join(',');
}

/** Hours from start..end inclusive, wrapping past midnight (e.g. 22→2 gives 22,23,0,1,2). */
function hourSpan(start: number, end: number, step = 1): Set<number> {
  const out = new Set<number>();
  const len = ((end - start + 24) % 24) + 1;
  for (let k = 0; k < len; k += step) out.add((start + k) % 24);
  return out;
}

type RawUnit = 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks' | 'months';

function canonicalUnit(token: string): RawUnit | null {
  if (/^(s|secs?|seconds?)$/.test(token)) return 'seconds';
  if (/^(m|mins?|minutes?)$/.test(token)) return 'minutes';
  if (/^(h|hrs?|hours?)$/.test(token)) return 'hours';
  if (/^(d|days?)$/.test(token)) return 'days';
  if (/^(w|weeks?)$/.test(token)) return 'weeks';
  if (/^months?$/.test(token)) return 'months';
  return null;
}

const UNIT_LABEL: Record<IntervalUnit, [string, string]> = {
  seconds: ['second', 'seconds'],
  minutes: ['minute', 'minutes'],
  hours: ['hour', 'hours'],
  days: ['day', 'days'],
};

function intervalSchedule(value: number, unit: IntervalUnit): GeneratedSchedule {
  const label = UNIT_LABEL[unit][value === 1 ? 0 : 1];
  return {
    schedule_mode: 'interval',
    interval_value: value,
    interval_unit: unit,
    summary: `Every ${value === 1 ? '' : `${value} `}${label}, counted from when the workflow is activated`,
  };
}

function cronSchedule(fields: [string, string, string, string, string]): GeneratedSchedule {
  const expr = fields.join(' ');
  parseCronExpression(expr); // Defensive: never hand back something the backend would reject.
  return { schedule_mode: 'cron', cron_expression: expr, summary: describeCron(expr) };
}

// ── Recurring schedules ──

function parseRecurring(state: PhraseState): GeneratedSchedule {
  if (state.has(/\blast\b/)) {
    fail('"Last day/weekday of the month" isn\'t supported by the scheduler\'s cron format.');
  }

  // 1) Hour windows: "between 9am and 5pm", "9am-5pm", "during business hours".
  let hourRange: { start: number; end: number; endMinute: number } | undefined;
  const rangeRes = [
    new RegExp(`\\b(?:between|from)\\s+(${TIME_BARE})\\s+(?:and|to|until|till|-)\\s+(${TIME_BARE})${END}`, 'g'),
    new RegExp(`(?:^|\\s)(${TIME})\\s?-\\s?(${TIME})${END}`, 'g'),
  ];
  for (const re of rangeRes) {
    for (const m of state.take(re)) {
      if (hourRange) fail('Only one time window is supported.');
      const a = parseClock(m[1]);
      const b = parseClock(m[2]);
      if (a.h === b.h) fail('The time window must span at least one hour.');
      hourRange = { start: a.h, end: b.h, endMinute: b.m };
    }
  }
  if (state.take(/\b(?:during\s+)?(?:business|working|office) hours\b/g).length) {
    if (hourRange) fail('Only one time window is supported.');
    hourRange = { start: 9, end: 17, endMinute: 0 };
  }

  // 2) Minute-of-hour: "at :30", "at minute 15", "15 minutes past the hour", "on the hour".
  let minuteOfHour: number | undefined;
  const setMinute = (v: number) => {
    if (v > 59) fail(`Minute ${v} is out of range (0–59).`);
    if (minuteOfHour !== undefined && minuteOfHour !== v) fail('Conflicting minutes past the hour.');
    minuteOfHour = v;
  };
  for (const m of state.take(/\bat\s+:(\d{2})\b/g)) setMinute(Number(m[1]));
  for (const m of state.take(/\bat\s+minute\s+(\d{1,2})\b/g)) setMinute(Number(m[1]));
  for (const m of state.take(
    /\b(?:at\s+)?(\d{1,2})\s+(?:minutes?|mins?)\s+past(?:\s+(?:the|each|every)\s+hour)?\b/g,
  ))
    setMinute(Number(m[1]));
  if (state.take(/\bon the hour\b/g).length) setMinute(0);

  // 3) "of the month" is just a qualifier for day-of-month phrases.
  state.take(/\bof\s+(?:the|each|every)\s+month\b/g);

  // 4) Frequency: "every 10 seconds", "every hour", "hourly", "every 2 weeks", "monthly".
  let interval: { value: number; unit: RawUnit } | undefined;
  const setInterval = (value: number, unit: RawUnit) => {
    if (interval) fail('Please describe a single frequency (e.g. "every 2 hours").');
    if (!(value > 0)) fail('The frequency must be greater than zero.');
    interval = { value, unit };
  };
  for (const m of state.take(
    /\bevery\s+(?:(\d+(?:\.\d+)?)\s?)?(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|s|m|h|d|w)\b/g,
  )) {
    const unit = canonicalUnit(m[2])!;
    if (!m[1] && m[2].length === 1) fail(`Couldn't understand "every ${m[2]}".`);
    setInterval(m[1] ? Number(m[1]) : 1, unit);
  }
  const adverbs: Record<string, RawUnit> = { hourly: 'hours', daily: 'days', nightly: 'days', weekly: 'weeks', monthly: 'months' };
  for (const m of state.take(/\b(hourly|daily|nightly|weekly|monthly)\b/g)) setInterval(1, adverbs[m[1]]);

  // 5) Days of the week.
  const dows = new Set<number>();
  if (state.take(/\b(?:weekdays?|business days?|working days?|work ?days?)\b/g).length) {
    [1, 2, 3, 4, 5].forEach((d) => dows.add(d));
  }
  if (state.take(/\bweekends?\b/g).length) [0, 6].forEach((d) => dows.add(d));
  for (const m of state.take(
    new RegExp(`\\b${DAY_RE}\\s?(?:-|to|through|thru|until|till)\\s?${DAY_RE}\\b`, 'g'),
  )) {
    const a = dayIndex(m[1]);
    const b = dayIndex(m[2]);
    for (let k = 0; k <= (b - a + 7) % 7; k++) dows.add((a + k) % 7);
  }
  for (const m of state.take(new RegExp(`\\b${DAY_RE}\\b`, 'g'))) dows.add(dayIndex(m[1]));

  // 6) Months: "in january and july", "every march", "of june".
  const months = new Set<number>();
  const monthList = `${MONTH_RE}(?:\\s+and\\s+${MONTH_RE})*`;
  for (const m of state.take(new RegExp(`\\b(?:in|during|of|every|each)\\s+(${monthList})\\b`, 'g'))) {
    for (const name of m[1].split(/\s+and\s+/)) months.add(monthIndex(name));
  }

  // 7) Clock times (before day-of-month so "at 10" isn't misread).
  const times = extractTimes(state);

  // 8) Days of the month: "on the 1st and 15th", "day 10".
  const doms = new Set<number>();
  const addDom = (v: number) => {
    if (v < 1 || v > 31) fail(`Day ${v} of the month is out of range (1–31).`);
    doms.add(v);
  };
  for (const m of state.take(/\b(\d{1,2})(?:st|nd|rd|th)(?:\s+day)?\b/g)) addDom(Number(m[1]));
  for (const m of state.take(/\bday\s+(\d{1,2})\b/g)) addDom(Number(m[1]));

  state.assertFullyUnderstood();

  // ── Compose ──
  if (doms.size && dows.size) {
    fail('Combining dates of the month with weekdays isn\'t supported — pick one (e.g. "on the 1st" or "on Mondays").');
  }
  const hasDayLimit = dows.size > 0 || doms.size > 0 || months.size > 0;
  const hasTimeLimit = times.length > 0 || minuteOfHour !== undefined || hourRange !== undefined;
  if (!interval && !hasDayLimit && !hasTimeLimit) {
    fail('Couldn\'t find a schedule in that text. Try "every 10 seconds" or "every Monday at 10am".');
  }

  const domField = doms.size ? formatCronList(doms, 1, 31) : '*';
  const monthField = months.size ? formatCronList(months, 1, 12) : '*';
  const dowField = () => (dows.size ? formatCronList(dows, 0, 6) : '*');

  const timeFields = (): [string, string] => {
    if (!times.length) return ['0', '0'];
    const ms = new Set(times.map((t) => t.m));
    const hs = new Set(times.map((t) => t.h));
    // Cron multiplies minute × hour sets, so the times must form a full grid (e.g. 9:00 & 17:00).
    if (ms.size * hs.size !== times.length) {
      fail('Those times can\'t be expressed as one cron schedule. Use times with the same minutes (e.g. 9:00 and 17:00), or add a second Scheduler node.');
    }
    return [formatCronList(ms, 0, 59), formatCronList(hs, 0, 23)];
  };

  if (interval) {
    let { value, unit } = interval;
    // Normalise exact multiples so "every 120 minutes" reads like "every 2 hours".
    if (unit === 'minutes' && value >= 60 && value % 60 === 0) [value, unit] = [value / 60, 'hours'];
    if (unit === 'hours' && value >= 24 && value % 24 === 0) [value, unit] = [value / 24, 'days'];
    const noLimits = !hasDayLimit && !hasTimeLimit;

    if (!Number.isInteger(value)) {
      if (noLimits && unit !== 'weeks' && unit !== 'months') return intervalSchedule(value, unit);
      fail('Use whole numbers when the schedule is limited to specific days or times.');
    }

    switch (unit) {
      case 'seconds':
        if (!noLimits) {
          fail('Second-level schedules can\'t be limited to days or hours (cron runs at most once a minute). Use "every N seconds" on its own.');
        }
        return intervalSchedule(value, 'seconds');

      case 'minutes': {
        if (times.length || minuteOfHour !== undefined) fail('"Every N minutes" can\'t be combined with a specific time.');
        if (noLimits && 60 % value !== 0) return intervalSchedule(value, 'minutes');
        if (60 % value !== 0) {
          fail('When limited to days or hours, "every N minutes" must divide 60 evenly (1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30).');
        }
        let hourField = '*';
        if (hourRange) {
          // "Every 15 min between 9am and 5pm" should stop at 16:45, not run through 17:45.
          const lastHour = hourRange.endMinute > 0 ? hourRange.end : (hourRange.end + 23) % 24;
          hourField = formatCronList(hourSpan(hourRange.start, lastHour), 0, 23);
        }
        return cronSchedule([value === 1 ? '*' : `*/${value}`, hourField, domField, monthField, dowField()]);
      }

      case 'hours': {
        if (times.length) fail('"Every N hours" can\'t be combined with a specific clock time. Use "at :30" for minutes past the hour.');
        const minuteField = String(minuteOfHour ?? 0);
        if (hourRange) {
          const { start, end } = hourRange;
          const hourField =
            value > 1 && start < end ? `${start}-${end}/${value}` : formatCronList(hourSpan(start, end, value), 0, 23);
          return cronSchedule([minuteField, hourField, domField, monthField, dowField()]);
        }
        if (value === 1) return cronSchedule([minuteField, '*', domField, monthField, dowField()]);
        if (24 % value === 0) return cronSchedule([minuteField, `*/${value}`, domField, monthField, dowField()]);
        if (noLimits) return intervalSchedule(value, 'hours');
        return fail('When limited to days, "every N hours" must divide 24 evenly (1, 2, 3, 4, 6, 8, 12).');
      }

      case 'days': {
        if (hourRange || minuteOfHour !== undefined) fail('Use a clock time with daily schedules, e.g. "every day at 9am".');
        const [mf, hf] = timeFields();
        if (value === 1) return cronSchedule([mf, hf, domField, monthField, dowField()]);
        if (dows.size || doms.size) fail('"Every N days" can\'t be combined with specific weekdays or dates.');
        if (!times.length && !months.size) return intervalSchedule(value, 'days');
        if (value > 31) fail('Use 31 days or fewer when combined with a clock time.');
        // Cron can only approximate this (it restarts each month); describeCron says so explicitly.
        return cronSchedule([mf, hf, `*/${value}`, monthField, '*']);
      }

      case 'weeks': {
        if (hourRange || minuteOfHour !== undefined) fail('Use a clock time with weekly schedules, e.g. "every week on Monday at 9am".');
        if (value === 1) {
          const [mf, hf] = timeFields();
          if (doms.size) fail('"Weekly" can\'t be combined with dates of the month.');
          // Plain "weekly" defaults to Monday; the summary shows it so the designer can adjust.
          return cronSchedule([mf, hf, '*', monthField, dows.size ? dowField() : '1']);
        }
        if (noLimits) return intervalSchedule(value * 7, 'days');
        return fail('"Every N weeks" can\'t be combined with days or times in cron. Use "every N weeks" alone (interval).');
      }

      case 'months': {
        if (hourRange || minuteOfHour !== undefined) fail('Use a clock time with monthly schedules, e.g. "monthly on the 1st at 9am".');
        if (dows.size) fail('Monthly schedules need a date (e.g. "on the 15th"), not a weekday.');
        if (value > 12 || 12 % value !== 0) fail('"Every N months" must divide 12 evenly (1, 2, 3, 4, 6, 12).');
        if (value > 1 && months.size) fail('Specify either "every N months" or specific months, not both.');
        const [mf, hf] = timeFields();
        const dom = doms.size ? domField : '1';
        return cronSchedule([mf, hf, dom, value === 1 ? monthField : `*/${value}`, '*']);
      }
    }
  }

  // No explicit frequency: the time/day constraints define the schedule.
  if (times.length) {
    if (hourRange || minuteOfHour !== undefined) fail('Use either specific times or a time window, not both.');
    const [mf, hf] = timeFields();
    return cronSchedule([mf, hf, domField, monthField, dowField()]);
  }
  if (minuteOfHour !== undefined || hourRange) {
    // e.g. "at :30 on weekdays" or "between 9am and 5pm on weekdays" → hourly inside the window.
    const hourField = hourRange ? formatCronList(hourSpan(hourRange.start, hourRange.end), 0, 23) : '*';
    return cronSchedule([String(minuteOfHour ?? 0), hourField, domField, monthField, dowField()]);
  }
  // Only days given (e.g. "every Monday", "on the 1st") → midnight on those days.
  return cronSchedule(['0', '0', domField, monthField, dowField()]);
}

// ── One-time schedules ──

const ONCE_HINT_RE =
  /\b(?:today|tonight|tomorrow)\b|\d{4}-\d{1,2}-\d{1,2}|\bin\s+\d+(?:\.\d+)?\s?(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)\b/;
const RECURRING_HINT_RE = new RegExp(
  `\\b(?:every|each|hourly|daily|nightly|weekly|monthly|weekdays|weekends|(?:${DAY_ALIASES.map(([n]) => n).join('|')})s)\\b`,
);

function addDays(y: number, mo: number, d: number, k: number) {
  const dt = new Date(Date.UTC(y, mo - 1, d + k));
  return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function parseOnce(state: PhraseState, tz: string, now: Date): GeneratedSchedule {
  state.take(/\b(?:once|one time|one-off|one off|only)\b/g);
  const nowMs = now.getTime();
  const today = getZonedParts(nowMs, tz);

  let relative: { value: number; unit: RawUnit } | undefined;
  for (const m of state.take(
    /\bin\s+(\d+(?:\.\d+)?)\s?(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)\b/g,
  )) {
    if (relative) fail('Please give a single relative time (e.g. "in 10 minutes").');
    relative = { value: Number(m[1]), unit: canonicalUnit(m[2])! };
  }

  let date: { y?: number; mo: number; d: number } | undefined;
  let dayOffset: number | undefined;
  let weekday: number | undefined;
  let isoTime: ClockTime | undefined;
  const setDate = (v: { y?: number; mo: number; d: number }) => {
    if (date || dayOffset !== undefined || weekday !== undefined) fail('Please give a single date.');
    date = v;
  };

  for (const m of state.take(/\b(\d{4})-(\d{1,2})-(\d{1,2})(?:t(\d{1,2}):(\d{2})(?::\d{2})?)?\b/g)) {
    setDate({ y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) });
    if (m[4]) isoTime = parseClock(`${m[4]}:${m[5]}`);
  }
  for (const m of state.take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}(?:\\s+(\\d{4}))?\\b`, 'g'))) {
    setDate({ d: Number(m[1]), mo: monthIndex(m[2]), y: m[3] ? Number(m[3]) : undefined });
  }
  for (const m of state.take(new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(\\d{4}))?\\b`, 'g'))) {
    setDate({ mo: monthIndex(m[1]), d: Number(m[2]), y: m[3] ? Number(m[3]) : undefined });
  }
  const relDays: Array<[RegExp, number]> = [
    [/\bday after tomorrow\b/g, 2],
    [/\btomorrow\b/g, 1],
    [/\b(?:today|tonight)\b/g, 0],
  ];
  for (const [re, k] of relDays) {
    if (state.take(re).length) {
      if (date || dayOffset !== undefined) fail('Please give a single date.');
      dayOffset = k;
    }
  }
  for (const m of state.take(new RegExp(`\\b(?:this\\s+|next\\s+)?${DAY_RE}\\b`, 'g'))) {
    if (date || dayOffset !== undefined || weekday !== undefined) fail('Please give a single date.');
    weekday = dayIndex(m[1]);
  }

  const times = extractTimes(state);
  state.assertFullyUnderstood();

  if (times.length > 1 || (times.length && isoTime)) fail('A one-time schedule takes a single time.');
  const time = isoTime ?? times[0];

  let runMs: number;
  if (relative) {
    if (date || weekday !== undefined || dayOffset !== undefined) fail('Use either a relative time or a date, not both.');
    if (time) {
      if (!(relative.unit === 'days' || relative.unit === 'weeks') || !Number.isInteger(relative.value)) {
        fail('A clock time can only be combined with "in N days/weeks".');
      }
      const k = relative.value * (relative.unit === 'weeks' ? 7 : 1);
      const day = addDays(today.year, today.month, today.day, k);
      runMs = zonedWallTimeToUtcMs(day.y, day.mo, day.d, time.h, time.m, tz);
    } else {
      const unitMs = relative.unit === 'weeks' ? 7 * UNIT_MS.days : UNIT_MS[relative.unit as IntervalUnit];
      runMs = Math.ceil((nowMs + relative.value * unitMs) / 1000) * 1000;
    }
  } else {
    if (!time) fail('Add a time, e.g. "once tomorrow at 9am".');
    const at = (y: number, mo: number, d: number) => zonedWallTimeToUtcMs(y, mo, d, time!.h, time!.m, tz);
    if (date) {
      const { mo, d } = date;
      const probe = new Date(Date.UTC(date.y ?? today.year, mo - 1, d));
      if (mo < 1 || mo > 12 || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) {
        fail('That date doesn\'t exist.');
      }
      runMs = at(date.y ?? today.year, mo, d);
      // Year omitted and the date already passed → assume next year.
      if (date.y === undefined && runMs <= nowMs) runMs = at(today.year + 1, mo, d);
    } else if (dayOffset !== undefined) {
      const day = addDays(today.year, today.month, today.day, dayOffset);
      runMs = at(day.y, day.mo, day.d);
    } else if (weekday !== undefined) {
      runMs = NaN;
      for (let k = 0; k <= 7; k++) {
        const day = addDays(today.year, today.month, today.day, k);
        const candidate = at(day.y, day.mo, day.d);
        if (new Date(Date.UTC(day.y, day.mo - 1, day.d)).getUTCDay() === weekday && candidate > nowMs) {
          runMs = candidate;
          break;
        }
      }
    } else {
      // Only a time ("once at 3pm") → next occurrence of that time.
      runMs = at(today.year, today.month, today.day);
      if (runMs <= nowMs) {
        const day = addDays(today.year, today.month, today.day, 1);
        runMs = at(day.y, day.mo, day.d);
      }
    }
  }

  if (!(runMs > nowMs)) fail('That time is already in the past.');
  const withSeconds = new Date(runMs).getUTCSeconds() !== 0;
  return {
    schedule_mode: 'once',
    run_at_iso: formatIsoWithOffset(runMs, tz),
    summary: `Once on ${formatInTimeZone(runMs, tz, withSeconds)} (${tz})`,
  };
}

// ── Entry point ──

/**
 * Converts plain English (or a raw 5-field cron) into Scheduler Trigger properties.
 * `timezone` is the IANA zone used for wall-clock phrases like "at 10am".
 */
export function parseSchedulePhrase(
  input: string,
  timezone: string,
  now: Date = new Date(),
): ScheduleParseResult {
  try {
    const raw = (input || '').trim();
    if (!raw) fail('Describe when the workflow should run.');
    const tz = (timezone || 'UTC').trim() || 'UTC';
    if (!isValidTimeZone(tz)) fail(`Unknown timezone "${tz}". Use an IANA name like "Asia/Kolkata".`);

    // Already a cron expression? Validate and describe it as-is.
    if (/^[\d*,/-]+(\s+[\d*,/-]+){4}$/.test(raw)) {
      return { ok: true, schedule: cronSchedule(raw.split(/\s+/) as [string, string, string, string, string]) };
    }

    const text = normalize(raw);
    const state = new PhraseState(text);
    const oneTime =
      (/\b(?:once|one time|one-off|one off)\b/.test(text) || ONCE_HINT_RE.test(text)) &&
      !RECURRING_HINT_RE.test(text);
    const schedule = oneTime ? parseOnce(state, tz, now) : parseRecurring(state);
    return { ok: true, schedule };
  } catch (err) {
    if (err instanceof ScheduleError) return { ok: false, error: err.message };
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
