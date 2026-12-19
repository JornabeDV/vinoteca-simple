// Fechas según el día calendario de Argentina, sin importar la zona horaria del
// servidor (en producción suele ser UTC) ni la del navegador.

export const BUSINESS_TIME_ZONE = "America/Argentina/Buenos_Aires";

// Argentina no usa horario de verano desde 2009: UTC-3 fijo
const OFFSET_MS = 3 * 60 * 60 * 1000;

export interface CalendarDay {
  year: number;
  /** 0 = enero */
  month: number;
  day: number;
}

/** Día calendario en Argentina para un instante dado */
export function businessToday(now: Date = new Date()): CalendarDay & { weekday: number } {
  const shifted = new Date(now.getTime() - OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

/** Suma días a un día calendario (admite negativos y cambios de mes/año) */
export function addDays({ year, month, day }: CalendarDay, days: number): CalendarDay {
  const d = new Date(Date.UTC(year, month, day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

/** Instante en que empieza ese día en Argentina (para columnas con hora, p. ej. createdAt) */
export function startOfBusinessDay({ year, month, day }: CalendarDay): Date {
  return new Date(Date.UTC(year, month, day) + OFFSET_MS);
}

/** Ese día a las 00:00 UTC (para columnas de solo fecha, p. ej. expense.date) */
export function calendarDate({ year, month, day }: CalendarDay): Date {
  return new Date(Date.UTC(year, month, day));
}

/** Fecha de hoy en Argentina como "YYYY-MM-DD", para valores por defecto de inputs date */
export function todayInputValue(): string {
  return calendarDate(businessToday()).toISOString().slice(0, 10);
}

/** Fecha y hora de un momento real (p. ej. createdAt) en hora de Argentina */
export function formatBusinessDateTime(value: string | Date, options?: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleString("es-AR", { ...options, timeZone: BUSINESS_TIME_ZONE });
}

/** Día de un momento real (p. ej. createdAt) según el calendario de Argentina */
export function formatBusinessDate(value: string | Date, options?: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString("es-AR", { ...options, timeZone: BUSINESS_TIME_ZONE });
}

/** Muestra una fecha de solo día (guardada a las 00:00 UTC) sin que cambie de día */
export function formatCalendarDate(value: string | Date, options?: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString("es-AR", { ...options, timeZone: "UTC" });
}
