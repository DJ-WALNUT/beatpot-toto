import { useQuery } from '@tanstack/react-query'
import { useId, useState, type KeyboardEvent } from 'react'

import { api } from '../lib/api'
import { readableOn } from '../lib/domain'
import { formatKst, formatOdds } from '../lib/format'
import type { GameType, PredictionMarket } from '../lib/types'
import styles from './extras.module.css'
import Panel from './Panel'

function PhaseLine({ market }: { market: PredictionMarket }) {
  const c = market.current
  return (
    <p className={styles.phase}>
      Phase {c.stage} · 배율 ×{c.weight}
      {c.closes_at && ` · 마감 ${formatKst(c.closes_at)}`}
    </p>
  )
}

/** bpl-predict's standings predictions (regular 1st, top-4 teams). Reference only: no betting here. */
export default function PredictionsPanel({ game }: { game: GameType }) {
  const [tab, setTab] = useState<'first' | 'top4'>('first')
  const panelId = useId()
  const query = useQuery({ queryKey: ['predictions', game], queryFn: () => api.predictions(game), staleTime: 5 * 60_000 })
  const data = query.data
  if (!data || (!data.first && !data.top4)) return null
  const active = tab === 'first' ? data.first ?? data.top4 : data.top4 ?? data.first
  const showing = active === data.first ? 'first' : 'top4'
  const onKey = (e: KeyboardEvent) => {
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && data.first && data.top4) setTab(showing === 'first' ? 'top4' : 'first')
  }

  return (
    <Panel title="순위 예상" aside={<span className={styles.source}>BPL Predict 기준</span>}>
      <div className={styles.tabs} role="tablist" aria-label="순위 예상 종류" onKeyDown={onKey}>
        {data.first && (
          <button type="button" role="tab" aria-selected={showing === 'first'} aria-controls={panelId} tabIndex={showing === 'first' ? 0 : -1} onClick={() => setTab('first')}>정규 1위</button>
        )}
        {data.top4 && (
          <button type="button" role="tab" aria-selected={showing === 'top4'} aria-controls={panelId} tabIndex={showing === 'top4' ? 0 : -1} onClick={() => setTab('top4')}>통과 4팀</button>
        )}
      </div>
      <div role="tabpanel" id={panelId} aria-label={showing === 'first' ? '정규 1위' : '통과 4팀'}>
      {active && <PhaseLine market={active} />}
      {active && showing === 'first' && (
        <ul className={styles.first}>
          {active.current.options.map((o) => {
            const t = o.teams[0]
            return (
              <li key={o.key}>
                <span className={styles.teamName} style={{ color: t.color ? readableOn(t.color) : undefined }}>{t.name}</span>
                <span className={styles.share} aria-hidden="true">
                  <i style={{ width: `${Math.max(2, Math.round(o.share * 100))}%`, background: t.color ?? 'var(--muted)' }} />
                </span>
                <span className={styles.odds}>{formatOdds(o.odds)}</span>
              </li>
            )
          })}
        </ul>
      )}
      {active && showing === 'top4' && (
        <ol className={styles.rank}>
          {active.current.options.slice(0, 5).map((o, i) => (
            <li key={o.key} className={styles.rankRow}>
              <span className={styles.pos}>{i + 1}</span>
              <span className={styles.chips}>
                {o.teams.map((t) => (
                  <span key={t.id} className={styles.chip} style={{ color: t.color ? readableOn(t.color) : undefined }}>{t.name}</span>
                ))}
              </span>
              <span className={styles.odds}>{formatOdds(o.odds)}</span>
            </li>
          ))}
        </ol>
      )}
      </div>
      <p className={styles.note}>참고용이에요. 이 앱에서는 순위 예상에 걸 수 없어요.</p>
    </Panel>
  )
}
