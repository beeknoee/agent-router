import { parseSubscriptionDate } from '../subscription-date'
import type { AgyBucket, CodexWin, RecentSession, WebviewStrings } from './types'

export function fmtNum(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k'
  return String(n || 0)
}

function two(n: number): string {
  return String(n).padStart(2, '0')
}

export function hhmm(ms: number): string {
  const d = new Date(ms)
  return `${two(d.getHours())}:${two(d.getMinutes())}`
}

export function fmtDateTimeMs(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
  const d = new Date(ms)
  const year = String(d.getFullYear()).padStart(4, '0')
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${year} ${hhmm(ms)}`
}

export function fmtSubDateTime(iso?: string): string {
  const d = parseSubscriptionDate(iso)
  if (!d) return ''
  const year = String(d.getFullYear()).padStart(4, '0')
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${year} ${hhmm(d.getTime())}`
}

export function subExpirySeverity(iso?: string): 'crit' | 'warn' | null {
  if (!iso) return null
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return null
  const diffMs = ts - Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  if (diffMs <= dayMs) return 'crit'
  if (diffMs <= 3 * dayMs) return 'warn'
  return null
}

export function cap(s: string): string {
  if (!s) return ''
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function inText(ms: number, now: number, t: WebviewStrings): string {
  const m = Math.max(0, Math.round((ms - now) / 60000))
  if (m >= 1440) return `${Math.floor(m / 1440)}${t.dayUnit} ${Math.floor((m % 1440) / 60)}${t.hourUnit}`
  if (m >= 60) return `${Math.floor(m / 60)}${t.hourUnit} ${m % 60}${t.minUnit}`
  return `${m}${t.minUnit}`
}

export function resetLabel(resetsAt: number, now: number, t: WebviewStrings): string {
  if (!resetsAt) return t.notStarted
  if (resetsAt <= now) return t.alreadyReset
  return `${t.resetsIn} ${inText(resetsAt, now, t)} (${hhmm(resetsAt)})`
}

export function barClass(pct: number): 'red' | 'yellow' | 'green' {
  if (pct <= 10) return 'red'
  if (pct <= 30) return 'yellow'
  return 'green'
}

export function codexLeftPct(w: CodexWin, now: number): number {
  if (w.resetsAt && w.resetsAt <= now) return 100
  return Math.max(0, Math.min(100, Math.round(100 - w.used)))
}

export function winName(m: number, t: WebviewStrings): string {
  if (m === 300) return t.win5h
  if (m === 10080) return t.winWeek
  return m % 60 === 0 ? `${m / 60}${t.winHoursSuffix}` : `${m}${t.winMinsSuffix}`
}

export function leftText(pct: number, t: WebviewStrings): string {
  return `${t.leftPrefix}${pct}${t.leftSuffix}`
}

export function shortWinLabel(label: string, t: WebviewStrings): string {
  if (label === t.win5h || label === '5 giờ' || label === '5 hours') return t.win5hShort
  if (label === t.winWeek || label === 'Tuần' || label === 'Week') return t.winWeekShort
  return label
}

export function shortGroupLabel(name: string): string {
  if (name.includes('3P') || name.includes('bên thứ 3') || name.includes('3rd-party')) return '3P'
  return name
}

export function agyBucketGroup(b: AgyBucket, t: WebviewStrings): string {
  if (b.id && b.id.startsWith('gemini-')) return 'Gemini'
  if (b.id && b.id.startsWith('3p-')) return t.group3p
  if (b.group === 'Khác' || b.group === 'Other') return t.groupOther
  return b.group
}

export function agyBucketLabel(b: AgyBucket, t: WebviewStrings): string {
  if (b.id === 'gemini-5h' || b.id === '3p-5h') return t.win5h
  if (b.id === 'gemini-weekly' || b.id === '3p-weekly') return t.winWeek
  return b.label
}

export function shortSession(s: RecentSession): string {
  const ws = s.workspacePaths?.[0]
    ? s.workspacePaths[0].split(/[\\/]/).filter(Boolean).pop() ?? ''
    : ''
  const label = s.title || ws || s.conversationId.slice(0, 8)
  const time = s.updatedAt ? hhmm(s.updatedAt) : ''
  return [label, time].filter(Boolean).join(' · ')
}
