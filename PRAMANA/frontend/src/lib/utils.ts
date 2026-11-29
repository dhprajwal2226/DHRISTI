import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ---- API timestamp helpers ----
// The backend returns naive UTC datetimes (no offset), e.g. "2026-11-28T05:00:00".
// JavaScript parses offset-less strings as LOCAL time, so they must be normalised here.

const API_EMPTY = "—"

export function parseApiUtc(value: string | null | undefined): Date | null {
  if (value === null || value === undefined) return null
  const s = String(value).trim()
  if (!s) return null

  // Date-only is a calendar date, not an instant: build it in local time so it never shifts.
  const dateOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (dateOnly) {
    const y = Number(dateOnly[1])
    const mo = Number(dateOnly[2])
    const d = Number(dateOnly[3])
    const dt = new Date(y, mo - 1, d)
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null
    return dt
  }

  const m = s.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i
  )
  if (!m) return null
  const [cy, cmo, cd] = m[1].split("-").map(Number)
  const cal = new Date(Date.UTC(cy, cmo - 1, cd))
  if (cal.getUTCFullYear() !== cy || cal.getUTCMonth() !== cmo - 1 || cal.getUTCDate() !== cd) return null
  const [hh, mi] = m[2].split(":").map(Number)
  if (hh > 23 || mi > 59 || Number(m[3] ?? "0") > 59) return null
  const sec = m[3] ?? "00"
  const ms = (m[4] ?? "").padEnd(3, "0").slice(0, 3)
  let tz = "Z" // no offset from the API means UTC
  if (m[5] && m[5].toUpperCase() !== "Z") {
    const digits = m[5].slice(1).replace(":", "")
    tz = `${m[5][0]}${digits.slice(0, 2)}:${digits.slice(2, 4) || "00"}`
  }
  const dt = new Date(`${m[1]}T${m[2]}:${sec}.${ms}${tz}`)
  return isNaN(dt.getTime()) ? null : dt
}

export function formatApiDate(value: string | null | undefined): string {
  const d = parseApiUtc(value)
  return d ? d.toLocaleDateString() : API_EMPTY
}

export function formatApiDateTime(value: string | null | undefined): string {
  const d = parseApiUtc(value)
  return d ? d.toLocaleString() : API_EMPTY
}

// datetime-local value from LOCAL components (toISOString().slice(0,16) would give UTC wall-clock text).
export function formatLocalInput(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`
}
