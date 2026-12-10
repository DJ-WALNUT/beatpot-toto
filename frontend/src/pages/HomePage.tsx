import { Link } from 'react-router'

import EmptyState from '../components/EmptyState'
import GameTabs, { useGame } from '../components/GameTabs'
import ExactaRanking from '../components/ExactaRanking'
import MatchPanel from '../components/MatchPanel'
import PredictionsPanel from '../components/PredictionsPanel'
import RecentResults from '../components/RecentResults'
import StatusTag from '../components/StatusTag'
import Unreachable from '../components/Unreachable'
import { teamTextColor } from '../lib/domain'
import { formatKst } from '../lib/format'
import { pickNextMatch, useMatch, useMatches } from '../lib/matches'
import styles from './HomePage.module.css'

export default function HomePage() {
  const game = useGame()
  const matches = useMatches(game)
  const featured = matches.data ? pickNextMatch(matches.data) : null
  const detail = useMatch(featured?.id)
  const others = (matches.data ?? [])
    .filter((m) => m.id !== featured?.id)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
    .slice(0, 6)

  return (
    <div className={styles.page}>
      <GameTabs />
      <div className={styles.content}>
        {matches.isPending && <div className={styles.skeleton} aria-busy="true" />}
        {matches.isError && <Unreachable title="경기 정보를 불러오지 못했어요" onRetry={() => matches.refetch()} />}
        {detail.isError && <Unreachable title="경기 정보를 불러오지 못했어요" onRetry={() => detail.refetch()} />}
        {matches.data && !featured && (
          <EmptyState title="아직 열린 경기가 없어요" body="공식 사이트에 대진이 올라오면 여기서 바로 베팅할 수 있어요." />
        )}
        {featured && detail.data && <MatchPanel key={detail.data.match.id} data={detail.data} />}
        {featured && detail.isPending && <div className={styles.skeleton} aria-busy="true" />}

        <div className={styles.extras}>
          {detail.data?.external?.exacta_ranking && (
            <ExactaRanking match={detail.data.match} ranking={detail.data.external.exacta_ranking} />
          )}
          <PredictionsPanel game={game} />
          {matches.data && <RecentResults matches={matches.data} />}
        </div>

        {others.length > 0 && (
          <section className={styles.others} aria-labelledby="other-matches">
            <h2 id="other-matches">다른 경기</h2>
            <ul>
              {others.map((m) => (
                <li key={m.id}>
                  <Link to={`/matches/${m.id}`} className={styles.row}>
                    <span className={styles.no}>제{m.number}경기</span>
                    <span className={styles.vs}>
                      <b style={{ color: teamTextColor(m.team_a.slug) }}>{m.team_a.name}</b>
                      <i>vs</i>
                      <b style={{ color: teamTextColor(m.team_b.slug) }}>{m.team_b.name}</b>
                    </span>
                    <span className={styles.when}>{formatKst(m.starts_at)}</span>
                    <StatusTag status={m.status} result={m.result} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className={styles.footer}>
          처음이라면 <Link to="/guide">베팅 가이드</Link>부터 읽어보세요.
        </p>
      </div>
    </div>
  )
}
