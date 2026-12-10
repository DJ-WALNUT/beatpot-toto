import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { api, ApiError } from '../lib/api'
import { errorMessage } from '../lib/domain'
import { formatNumber } from '../lib/format'
import type { Bet } from '../lib/types'
import styles from './CancelBet.module.css'

/** Cancel a pending ticket before close; asks once inline, then refunds the whole stake. */
export default function CancelBet({ bet }: { bet: Bet }) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cancel = useMutation({
    mutationFn: () => api.cancelBet(bet.id),
    onSuccess: () => {
      setAsking(false)
      setError(null)
      queryClient.invalidateQueries({ queryKey: ['myBets'] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
      queryClient.invalidateQueries({ queryKey: ['match', bet.match_id] })
    },
    onError: (err) => {
      setAsking(false)
      setError(errorMessage(err instanceof ApiError ? err.code : 'network_error'))
    },
  })

  if (!asking) {
    return (
      <>
        <button type="button" className={styles.cancel} onClick={() => { setError(null); setAsking(true) }}>
          베팅 취소
        </button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </>
    )
  }

  return (
    <div className={styles.confirm} role="group" aria-label="베팅 취소 확인">
      <span className={styles.question}>{formatNumber(bet.stake)}pt 돌려받고 취소할까요?</span>
      <button type="button" className={styles.yes} disabled={cancel.isPending} onClick={() => cancel.mutate()}>
        취소할게요
      </button>
      <button type="button" className={styles.cancel} disabled={cancel.isPending} onClick={() => setAsking(false)}>
        아니요
      </button>
    </div>
  )
}
