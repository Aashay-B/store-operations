import { parseDate } from "./expiry";

// "Dec 15, 2026". A plain YYYY-MM-DD date is read as a local date, not UTC midnight.
export const formatDate = (date: string) =>
  (/^\d{4}-\d{2}-\d{2}$/.test(date) ? parseDate(date) : new Date(date)).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
