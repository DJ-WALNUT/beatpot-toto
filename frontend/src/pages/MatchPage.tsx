import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'

import BetTicket from '../components/BetTicket'
import CrowdStats from '../components/CrowdStats'
import StakeEditor from '../components/StakeEditor'
import EmptyState from '../components/EmptyState'
import MatchPanel from '../components/MatchPanel'
import { api, ApiError } from '../lib/api'
import { errorMessage } from '../lib/domain'
import { useMatch, useNow } from '../lib/matches'
import styles from './MatchPage.module.css'

export default function MatchPage() {
  const id = Number(useParams().id)
  const query = useMatch(Number.isFinite(id) ? id : undefined)
  const queryClient = useQueryClient()
  const now = useNow(5000)
  const [error, setError] = useState<string | null>(null)

  const cancel = useMutation({
    mutationFn: (betId: number) => api.cancelBet(betId),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: ['match', id] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
      queryClient.invalidateQueries({ queryKey: ['myBets'] })
    },
    onError: (err) => setError(errorMessage(err instanceof ApiError ? err.code : 'network_error')),
  })

  if (query.isError) {
    return (
      <div className={styles.page}>
        <EmptyState title="경기를 찾을 수 없어요" action={<Link to="/">홈으로</Link>} />
      </div>
    )
  }
  if (!query.data) return <div className={styles.page} aria-busy="true" />

  const { match, my_bets: myBets, odds } = query.data
  const cancellable = match.status === 'open' && Date.parse(match.closes_at) > now.getTime()

  return (
    <div className={styles.page}>
      <Link to={`/?game=${match.game_type}`} className={styles.back}>
        <ChevronLeft size={18} aria-hidden="true" /> {match.game_type.toUpperCase()} 홈
      </Link>
      <MatchPanel key={match.id} data={query.data} />
      {query.data.external?.stats && <CrowdStats match={match} stats={query.data.external.stats} />}
      <section className={styles.mine} aria-label="이 경기에 건 티켓">
        <h2>이 경기에 건 티켓</h2>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {myBets.length === 0 ? (
          <p className={styles.none}>아직 이 경기에 건 티켓이 없어요.</p>
        ) : (
          <div className={styles.list}>
            {myBets.map((b) => (
              <BetTicket
                key={b.id}
                bet={b}
                match={match}
                liveOdds={odds[b.market]?.[b.selection]}
                action={
                  cancellable && b.status === 'pending' ? (
                    <>
                    <StakeEditor bet={b} />
                    <button type="button" className={styles.cancel} disabled={cancel.isPending} onClick={() => cancel.mutate(b.id)}>
                      취소
                    </button>
                    </>
                  ) : undefined
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
