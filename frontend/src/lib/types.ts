export type GameType = 'ddr' | 'sdvx' | 'iidx'
export type Outcome = 'a' | 'draw' | 'b'
export type MatchStatus = 'scheduled' | 'open' | 'closed' | 'settled' | 'void'

export interface Team {
  slug: string
  name: string
}

export interface User {
  id: number
  username: string
  nickname: string
  is_admin: boolean
  must_change_password: boolean
  balance: number
  refill_total: number
}

export interface AdminUser extends User {
  is_active: boolean
  in_ranking: boolean
}

export interface Battle {
  order: number
  label: string
  kind: 'single' | 'tag' | 'megamix'
  genre: string
  level: string
  players_a: string[]
  players_b: string[]
  points_a: number | null
  points_b: number | null
  result: Outcome | null
  played: boolean
}

export interface MatchSummary {
  id: number
  game_type: GameType
  phase: string
  number: number
  starts_at: string
  closes_at: string
  status: MatchStatus
  team_a: Team
  team_b: Team
  team_points: { a: number | null; b: number | null }
  result: Outcome | null
  official_url: string | null
}

export interface MatchDetail extends MatchSummary {
  n_battles: number
  battles: Battle[]
}

/** market -> selection -> odds */
export type OddsTable = Record<string, Record<string, number>>

export interface MatchDetailResponse {
  match: MatchDetail
  odds: OddsTable
  odds_final: boolean
  ext_fetched_at: string | null
  my_bets: Bet[]
  external?: ExternalData
}

export type BetStatus = 'pending' | 'won' | 'lost' | 'refunded' | 'cancelled'

export interface Bet {
  id: number
  match_id: number
  market: string
  selection: string
  stake: number
  status: BetStatus
  odds: number | null
  payout: number
  created_at: string
}

export interface BetWithMatch extends Bet {
  match: MatchDetail
}

export interface PublicConfig {
  min_stake: number
  max_stake: number
  stake_step: number
  close_offset_minutes?: number
}

export interface RankingRow {
  rank: number
  user_id: number
  nickname: string
  adjusted: number
  roi: number
  hits: number
  score: number
  rank_points: number
  rank_roi: number
  rank_hits: number
}

export interface SnapshotMeta {
  id: number
  name: string
  created_at: string
}

export interface Snapshot extends SnapshotMeta {
  data: { weights: { points: number; roi: number; hits: number }; rows: RankingRow[] }
}

export interface ScheduleRow {
  phase: string
  num: number
  date: string
  teamA: { name: string; color: string }
  teamB: { name: string; color: string }
  status: string
}

export interface StandingRow {
  rank: number
  team_slug: string
  win_points: number
  played: number
  wins: number
  draws: number
  losses: number
  pt: number
}

export interface ScrapeStatus {
  source: string
  last_run_at: string | null
  last_success_at: string | null
  last_error: string | null
}

export type Settings = Record<string, number | string>

export interface AdminMatch extends MatchDetail {
  ext_fetched_at: string | null
  bet_count: number
}

export interface BattlePatch {
  order: number
  points_a?: number | null
  points_b?: number | null
  played?: boolean
}

export interface MarketTeam {
  id: string
  name: string
  color: string | null
}

export interface MarketOption {
  key: string
  teams: MarketTeam[]
  odds: number
  pool: number
  share: number
}

export interface PredictionMarket {
  stages: { stage: number; weight: number; match_number: number; state: string; closes_at: string | null }[]
  current: { stage: number; weight: number; closes_at: string | null; max_choices: number; max_stake: number; options: MarketOption[] }
}

export interface Predictions {
  first: PredictionMarket | null
  top4: PredictionMarket | null
  fetched_at: string | null
}

export interface CrowdStats {
  team: { odds: number | null; result: Outcome | null; total_votes: number | null; correct: number | null }
  battles: { order: number; result: Outcome | null; odds: number | null; total_votes: number | null; correct: number | null }[]
  exacta: {
    winning_odds: number | null
    total_votes: number | null
    correct: number | null
    combos: { picks: string[]; odds: number; votes: number; is_winner: boolean }[]
  }
}

export interface ExternalData {
  exacta_ranking: { picks: string[]; odds: number }[] | null
  stats: CrowdStats | null
}
