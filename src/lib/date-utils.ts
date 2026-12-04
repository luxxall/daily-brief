const WARSAW_TIME_ZONE = "Europe/Warsaw";
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a calendar date string (YYYY-MM-DD) as UTC noon so timezone
 * conversions to Europe/Warsaw never drift across midnight.
 */
function parseCalendarDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

export function getTodayWarsawDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WARSAW_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const date = parseCalendarDate(isoDate);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatHeaderDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const formatted = new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parseCalendarDate(isoDate));
  return capitalizeFirst(formatted);
}

export function formatDayMonthGenitive(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    day: "numeric",
    month: "long",
  }).format(parseCalendarDate(isoDate));
}

export interface DatePillLabel {
  primary: string;
  secondary: string;
}

export function formatDatePill(isoDate: string, todayIso: string): DatePillLabel {
  if (!isValidIsoDate(isoDate)) {
    return { primary: isoDate, secondary: "" };
  }

  const parsed = parseCalendarDate(isoDate);
  const shortDayMonth = new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    day: "numeric",
    month: "short",
  })
    .format(parsed)
    .replace(/\.$/, "");

  if (isoDate === todayIso) {
    return { primary: "Dziś", secondary: shortDayMonth };
  }

  if (isoDate === shiftIsoDate(todayIso, -1)) {
    return { primary: "Wczoraj", secondary: shortDayMonth };
  }

  const shortWeekday = capitalizeFirst(
    new Intl.DateTimeFormat("pl-PL", {
      timeZone: WARSAW_TIME_ZONE,
      weekday: "short",
    })
      .format(parsed)
      .replace(/\.$/, "")
  );

  return { primary: shortWeekday, secondary: shortDayMonth };
}

export function formatGenerationTime(createdAt: string): string | null {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatPolishPlural(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  const abs = Math.abs(count);
  const mod10 = abs % 10;
  const mod100 = abs % 100;

  if (abs === 1) {
    return `${count} ${one}`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} ${few}`;
  }
  return `${count} ${many}`;
}
