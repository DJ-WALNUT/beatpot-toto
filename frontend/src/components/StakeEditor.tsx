import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../lib/api'
import { errorMessage } from '../lib/domain'
import { useConfig } from '../lib/matches'
import type { Bet } from '../lib/types'
import styles from './StakeEditor.module.css'

/** Change a pending ticket's stake before close; only the difference moves on the balance. */
export default function StakeEditor({ bet }: { bet: Bet }) {
  const queryClient = useQueryClient()
  const config = useConfig().data
  const step = config?.stake_step ?? 100
  const [open, setOpen] = useState(false)
  const [raw, setRaw] = useState(String(bet.stake))
  const [error, setError] = useState<string | null>(null)

  const stake = /^\d+$/.test(raw) ? Number(raw) : NaN
  const save = useMutation({
    mutationFn: () => api.changeStake(bet.id, stake),
    onSuccess: () => {
      setOpen(false)
      setError(null)
      queryClient.invalidateQueries({ queryKey: ['myBets'] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
      queryClient.invalidateQueries({ queryKey: ['match', bet.match_id] })
    },
    onError: (err) => setError(errorMessage(err instanceof ApiError ? err.code : 'network_error', config)),
  })

  if (!open) {
    return (
      <button type="button" className={styles.toggle} onClick={() => { setRaw(String(bet.stake)); setError(null); setOpen(true) }}>
        금액 수정
      </button>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (Number.isFinite(stake) && stake !== bet.stake) save.mutate()
    else setOpen(false)
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <input
        className={styles.input}
        inputMode="numeric"
        step={step}
        aria-label="새 베팅 금액"
        value={raw}
        onChange={(e) => setRaw(e.target.value.replace(/[^\d]/g, ''))}
        autoFocus
      />
      <span className={styles.unit}>pt</span>
      <button type="submit" className={styles.save} disabled={!Number.isFinite(stake) || save.isPending}>저장</button>
      <button type="button" className={styles.toggle} onClick={() => setOpen(false)}>그만두기</button>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </form>
  )
}
