const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const KST_OFFSET_MS = 9 * 3600 * 1000

export function formatPoints(n: number): string {
  return `${n.toLocaleString('ko-KR')}pt`
}

export function formatNumber(n: number): string {
  return n.toLocaleString('ko-KR')
}

export function formatOdds(x: number): string {
  return `×${x.toFixed(2)}`
}

function kstParts(iso: string) {
  const d = new Date(Date.parse(iso) + KST_OFFSET_MS)
  return {
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: WEEKDAYS[d.getUTCDay()],
    hh: String(d.getUTCHours()).padStart(2, '0'),
    mm: String(d.getUTCMinutes()).padStart(2, '0'),
  }
}

/** "12.16(수) 20:00" in KST. */
export function formatKst(iso: string): string {
  const p = kstParts(iso)
  return `${p.month}.${String(p.day).padStart(2, '0')}(${p.weekday}) ${p.hh}:${p.mm}`
}

/** "12월 16일(수)" in KST. */
export function formatKstDate(iso: string): string {
  const p = kstParts(iso)
  return `${p.month}월 ${p.day}일(${p.weekday})`
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "5일 20:14:09", "01:02:03", or "마감" once the deadline passed. */
export function countdown(iso: string, now: Date = new Date()): string {
  const ms = Date.parse(iso) - now.getTime()
  if (ms <= 0) return '마감'
  const total = Math.floor(ms / 1000)
  const days = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const clock = `${pad(h)}:${pad(m)}:${pad(s)}`
  return days > 0 ? `${days}일 ${clock}` : clock
}

const JP_WEEKDAYS: Record<string, string> = { 日: '일', 月: '월', 火: '화', 水: '수', 木: '목', 金: '금', 土: '토' }

/** "12月23日(水)" (bpl-predict schedule) -> "12월 23일(수)". */
export function koreanDate(jp: string): string {
  return jp
    .replace(/(\d+)月(\d+)日/, '$1월 $2일')
    .replace(/\((.)\)/, (_, d: string) => `(${JP_WEEKDAYS[d] ?? d})`)
}
