import { useSearchParams } from 'react-router'

import type { GameType } from '../lib/types'
import styles from './GameTabs.module.css'

export const GAMES: { id: GameType; label: string; full: string }[] = [
  { id: 'sdvx', label: 'SDVX', full: 'SOUND VOLTEX' },
  { id: 'ddr', label: 'DDR', full: 'DanceDanceRevolution' },
  { id: 'iidx', label: 'IIDX', full: 'beatmania IIDX' },
]

export function useGame(): GameType {
  const [params] = useSearchParams()
  const g = params.get('game')
  return GAMES.some((x) => x.id === g) ? (g as GameType) : 'sdvx'
}

export default function GameTabs() {
  const game = useGame()
  const [params, setParams] = useSearchParams()

  return (
    <div className={styles.tabs} role="tablist" aria-label="기종">
      {GAMES.map((g) => (
        <button
          key={g.id}
          role="tab"
          type="button"
          aria-selected={g.id === game}
          className={styles.tab}
          onClick={() => {
            const next = new URLSearchParams(params)
            next.set('game', g.id)
            setParams(next, { replace: true })
          }}
        >
          {g.label}
        </button>
      ))}
    </div>
  )
}
