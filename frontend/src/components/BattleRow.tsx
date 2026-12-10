import { impliedShares, OUTCOMES, teamColor, teamTextColor } from '../lib/domain'
import type { Battle, MatchDetail, Outcome } from '../lib/types'
import styles from './BattleRow.module.css'
import type { TrendMap } from '../lib/matches'
import TicketStub from './TicketStub'

const KIND: Record<Battle['kind'], string> = { single: 'SINGLE', tag: 'TAG', megamix: 'MEGAMIX' }

interface Props {
  battle: Battle
  match: MatchDetail
  odds: Record<string, number> | undefined
  trends: TrendMap
  selected: string | null
  closed: boolean
  showStubs?: boolean
  onSelect: (selection: Outcome, from: HTMLElement) => void
}

export default function BattleRow({ battle, match, odds = {}, trends, selected, closed, showStubs = true, onSelect }: Props) {
  const market = `battle:${battle.order}`
  const shares = impliedShares(odds, OUTCOMES)
  const sideA = battle.players_a.join(' · ')
  const sideB = battle.players_b.join(' · ')
  const names: Record<Outcome, string> = {
    a: `${battle.label} ${sideA} 승리`,
    draw: `${battle.label} 무승부`,
    b: `${battle.label} ${sideB} 승리`,
  }
  const meta = [KIND[battle.kind], battle.genre, battle.level && `Lv.${battle.level}`].filter(Boolean).join(' · ')

  return (
    <div className={styles.row}>
      <div className={styles.head}>
        <span className={styles.order}>{battle.label}</span>
        <span className={styles.meta}>{meta}</span>
        {battle.played && battle.points_a !== null && (
          <span className={styles.score}>
            {battle.points_a} − {battle.points_b}
          </span>
        )}
      </div>
      <div className={styles.players}>
        <span className={battle.result === 'a' ? styles.winner : ''} style={{ color: teamTextColor(match.team_a.slug) }}>{sideA}</span>
        <span className={styles.vs}>vs</span>
        <span className={battle.result === 'b' ? styles.winner : ''} style={{ color: teamTextColor(match.team_b.slug) }}>{sideB}</span>
      </div>
      {showStubs && <div className={styles.stubs}>
        {OUTCOMES.map((o, i) => (
          <TicketStub
            key={o}
            size="sm"
            label={o === 'draw' ? '무' : o === 'a' ? sideA : sideB}
            name={names[o]}
            odds={odds[o]}
            share={shares[i]}
            color={o === 'a' ? teamColor(match.team_a.slug) : o === 'b' ? teamColor(match.team_b.slug) : undefined}
            selected={selected === o}
            closed={closed}
            won={battle.result === o}
            trend={trends[market]?.[o] ?? null}
            onSelect={(from) => onSelect(o, from)}
          />
        ))}
      </div>}
    </div>
  )
}
