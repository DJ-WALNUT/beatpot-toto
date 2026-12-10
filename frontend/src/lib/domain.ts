import { formatNumber } from './format'
import type { Battle, MatchSummary, Outcome, PublicConfig } from './types'

export const OUTCOMES: Outcome[] = ['a', 'draw', 'b']

const TEAM_COLORS: Record<string, string> = {
  silkhat: '#bfbfbf',
  apina_vrames: '#2f59bc',
  gigo: '#4eabda',
  game_panic: '#f4ae34',
  taitostation_tradz: '#952323',
  round1: '#db242a',
  leisure_land: '#dd3f87',
}
const FALLBACK_COLOR = '#8a8f98'

export function teamColor(slug: string | undefined): string {
  return (slug && TEAM_COLORS[slug]) || FALLBACK_COLOR
}

/** floor(stake * odds) after rounding away binary float error; mirrors backend payout_for. */
export function payout(stake: number, odds: number | null | undefined): number {
  if (!odds || !Number.isFinite(stake)) return 0
  return Math.floor(Math.round(stake * odds * 1e6) / 1e6)
}

/** Normalised 1/odds per selection, in `order`; uniform when no odds are known. */
export function impliedShares(odds: Record<string, number>, order: string[]): number[] {
  const inv = order.map((s) => (odds[s] ? 1 / odds[s] : 0))
  const total = inv.reduce((a, b) => a + b, 0)
  if (total <= 0) return order.map(() => 1 / order.length)
  return inv.map((x) => x / total)
}

/** Dot size on a fixed 4/6/8/10px ramp by share. */
export function shareDot(share: number): number {
  if (share >= 0.5) return 10
  if (share >= 0.3) return 8
  if (share >= 0.15) return 6
  return 4
}

const TEAM_SHORT: Record<string, string> = {
  silkhat: 'SILK',
  apina_vrames: 'APINA',
  gigo: 'GiGO',
  game_panic: 'GP',
  taitostation_tradz: 'Tradz',
  round1: 'R1',
  leisure_land: 'LL',
}

/** A deliberate short code for tight spaces (exacta cells, labels). */
export function teamShort(team: { slug: string; name: string }): string {
  return TEAM_SHORT[team.slug] ?? team.name
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PANEL = '#15181d'

/** Lift a colour toward white, keeping its hue, until it reads at 4.5:1 on the panel. */
export function readableOn(hex: string, bg = PANEL): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex
  let out = hex.toLowerCase()
  for (let t = 0.05; contrastRatio(out, bg) < 4.5 && t <= 1; t += 0.05) {
    const mixed = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16)
      return Math.round(c + (255 - c) * t).toString(16).padStart(2, '0')
    })
    out = `#${mixed.join('')}`
  }
  return out
}

/** Team colour for text; bars and dots keep the raw league colour. */
export function teamTextColor(slug: string | undefined): string {
  return readableOn(teamColor(slug))
}

export function outcomeLabel(o: Outcome | string, match: Pick<MatchSummary, 'team_a' | 'team_b'>): string {
  if (o === 'a') return match.team_a.name
  if (o === 'b') return match.team_b.name
  return '무승부'
}

export function battleLabel(order: number): string {
  return ({ 1: '1st', 2: '2nd', 3: '3rd' } as Record<number, string>)[order] ?? `${order}th`
}

export function marketLabel(market: string, _match?: unknown): string {
  if (market === 'team') return '팀 승리'
  if (market === 'exacta') return '연승식'
  const order = Number(market.split(':')[1])
  return `${battleLabel(order)} 단승`
}

export function selectionLabel(
  market: string,
  selection: string,
  match: Pick<MatchSummary, 'team_a' | 'team_b'> & { battles?: Battle[] },
): string {
  if (market.startsWith('battle:') && selection !== 'draw') {
    const battle = match.battles?.find((b) => b.order === Number(market.split(':')[1]))
    const players = battle && (selection === 'a' ? battle.players_a : battle.players_b)
    if (players?.length) return players.join(' · ')
  }
  if (market === 'exacta') {
    return selection
      .split('/')
      .map((o) => (o === 'a' ? teamShort(match.team_a) : o === 'b' ? teamShort(match.team_b) : '무'))
      .join(' · ')
  }
  return outcomeLabel(selection, match)
}

export function errorMessage(code: string, cfg?: PublicConfig | null): string {
  switch (code) {
    case 'betting_closed':
      return '베팅이 마감된 경기예요'
    case 'insufficient_funds':
      return '포인트가 부족해요'
    case 'stake_out_of_range':
      return cfg
        ? `베팅은 ${formatNumber(cfg.min_stake)}~${formatNumber(cfg.max_stake)}pt 사이로 걸 수 있어요`
        : '베팅 금액을 확인해 주세요'
    case 'stake_not_on_step':
      return `베팅은 ${formatNumber(cfg?.stake_step ?? 100)}pt 단위로 걸 수 있어요`
    case 'invalid_selection':
    case 'invalid_market':
      return '선택을 다시 확인해 주세요'
    case 'not_editable':
      return '이미 마감됐거나 바꿀 수 없는 베팅이에요'
    case 'not_cancellable':
      return '이미 마감됐거나 취소할 수 없는 베팅이에요'
    case 'password_change_required':
      return '비밀번호를 먼저 바꿔주세요'
    case 'match_not_found':
      return '경기를 찾을 수 없어요'
    case 'network_error':
      return '서버에 연결할 수 없어요'
    default:
      return `문제가 생겼어요 (${code})`
  }
}

export const DEFAULT_STAKE = 500

/** The slip's opening stake: 500pt, or the most the balance covers on the step. */
export function defaultStake(cfg: PublicConfig | undefined, balance: number): number {
  const min = cfg?.min_stake ?? 100
  const max = cfg?.max_stake ?? 5000
  const step = cfg?.stake_step ?? 100
  const base = Math.min(DEFAULT_STAKE, max)
  if (balance >= base) return base
  const affordable = Math.floor(balance / step) * step
  return affordable >= min ? affordable : base
}
