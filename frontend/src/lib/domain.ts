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

const shortTeam = (name: string) => name.split(' ')[0]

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
      .map((o) => (o === 'a' ? shortTeam(match.team_a.name) : o === 'b' ? shortTeam(match.team_b.name) : '무'))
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
    case 'invalid_selection':
    case 'invalid_market':
      return '선택을 다시 확인해 주세요'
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
