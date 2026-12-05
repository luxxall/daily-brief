const WARSAW_TIME_ZONE = "Europe/Warsaw";

function getWarsawDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WARSAW_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getWarsawYear(date: Date): number {
  return Number.parseInt(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: WARSAW_TIME_ZONE,
      year: "numeric",
    }).format(date),
    10
  );
}

function shiftCalendarDay(isoDay: string, deltaDays: number): string {
  const [year, month, day] = isoDay.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO publication timestamp in Europe/Warsaw relative to `referenceNowIso`
 * so SSR and client hydration always render identical strings.
 */
export function formatPublishedDate(
  isoTimestamp: string,
  referenceNowIso?: string
): string {
  const published = new Date(isoTimestamp);
  if (Number.isNaN(published.getTime())) {
    return "";
  }

  const timeFormatted = new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(published);

  const publishedDayKey = getWarsawDateKey(published);
  const referenceDate = referenceNowIso ? new Date(referenceNowIso) : null;

  if (referenceDate && !Number.isNaN(referenceDate.getTime())) {
    const todayKey = getWarsawDateKey(referenceDate);
    if (publishedDayKey === todayKey) {
      return `Dziś, ${timeFormatted}`;
    }

    if (publishedDayKey === shiftCalendarDay(todayKey, -1)) {
      return `Wczoraj, ${timeFormatted}`;
    }

    if (getWarsawYear(published) === getWarsawYear(referenceDate)) {
      const shortDate = new Intl.DateTimeFormat("pl-PL", {
        timeZone: WARSAW_TIME_ZONE,
        day: "numeric",
        month: "short",
      })
        .format(published)
        .replace(/\.$/, "");
      return `${shortDate}, ${timeFormatted}`;
    }
  }

  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(published)
    .replace(/\.(\s)/g, "$1");
}

export function formatFullPublishedDate(isoTimestamp: string): string {
  const published = new Date(isoTimestamp);
  if (Number.isNaN(published.getTime())) {
    return isoTimestamp;
  }

  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(published);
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
