export const WITA_TIMEZONE = "Asia/Makassar";

export function formatRupiah(amount: number): string {
  const safe = Math.round(amount);
  const abs = Math.abs(safe);
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(abs);
  return safe < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatSignedRupiah(amount: number, type: "DEBIT" | "KREDIT"): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Math.abs(Math.round(amount)));
  return type === "DEBIT" ? `+ Rp${formatted}` : `- Rp${formatted}`;
}

export function formatJamWITA(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: WITA_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return parts;
}

export function formatTanggalWITA(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WITA_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatHariTanggalWITA(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WITA_TIMEZONE,
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatTanggalInputWITA(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WITA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${day}`;
}

export function formatDurasi(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h} Jam`;
  return `${h}j ${m}m`;
}

export function formatDurasiCountdown(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  const mm = String(m).padStart(2, "0");
  return `${h}j ${mm}m`;
}

export interface WITADateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 1 = Senin .. 7 = Minggu (ISO weekday) */
  isoWeekday: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function getWITADateParts(date: Date): WITADateParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: WITA_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    weekday: "short",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  const rawHour = Number(get("hour"));
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(get("minute")),
    second: Number(get("second")),
    isoWeekday: WEEKDAY_MAP[get("weekday")] ?? 1,
  };
}

/**
 * Construct a UTC Date from WITA local date string (YYYY-MM-DD) and time string (HH:mm).
 * WITA is always UTC+8 with no DST.
 */
export function parseWITAToUtc(dateStr: string, timeStr: string): Date {
  const [yStr = "2026", mStr = "01", dStr = "01"] = dateStr.split("-");
  const [hhStr = "00", mmStr = "00"] = timeStr.split(":");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  return new Date(Date.UTC(y, m - 1, d, hh - 8, mm, 0, 0));
}

/**
 * Normalize Indonesian phone numbers for uniqueness check and display.
 * Accepts 0812..., +62812..., 62812..., 0812-5400-8812.
 */
export function normalizePhone(raw: string): {
  normalized: string;
  display: string;
  waNumber: string;
} {
  const digits = raw.replace(/\D/g, "");
  let canonical = digits;
  if (digits.startsWith("0")) {
    canonical = `62${digits.slice(1)}`;
  } else if (!digits.startsWith("62")) {
    canonical = `62${digits}`;
  }

  const localDigits = canonical.startsWith("62") ? `0${canonical.slice(2)}` : canonical;
  let display = localDigits;
  if (localDigits.length >= 10) {
    const p1 = localDigits.slice(0, 4);
    const p2 = localDigits.slice(4, 8);
    const p3 = localDigits.slice(8);
    display = `${p1}-${p2}-${p3}`;
  }

  return {
    normalized: canonical,
    display,
    waNumber: canonical,
  };
}
