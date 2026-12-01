/** How the app writes sizes, dates and names for people. English only, as the whole interface is. */

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const calendarDayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "820 KB", "3.4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const megabytes = bytes / (1024 * 1024);
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`;
}

/** A document's own date, which is a calendar day with no time zone: "2025-03-14" becomes "14 Mar 2025". */
export function formatCalendarDay(day: string): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return calendarDayFormat.format(new Date(Date.UTC(year, month - 1, date)));
}

/** A moment, such as when a document was added, as the day it was where the browser is. */
export function formatDay(moment: Date): string {
  return dayFormat.format(moment);
}

/**
 * A title to start from: the file's name without its extension, dashes and
 * underscores as spaces, and a capital first letter: "rental_contract.pdf"
 * becomes "Rental contract".
 */
export function titleFromFileName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return base.charAt(0).toLocaleUpperCase() + base.slice(1);
}

/** "PDF", "DOCX", or "" for a name without an extension. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toUpperCase() : "";
}
