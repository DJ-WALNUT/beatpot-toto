import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { api, ApiError } from '../lib/api'
import { defaultStake, errorMessage, payout } from '../lib/domain'
import { formatNumber, formatOdds, formatPoints } from '../lib/format'
import type { PublicConfig } from '../lib/types'
import styles from './BetSlip.module.css'
import FlapNumber from './FlapNumber'
import CountUp from './reactbits/CountUp'
import TearTicket from './reactbits/TearTicket'

export interface SlipSelection {
  market: string
  selection: string
  marketLabel: string
  selectionLabel: string
}

interface Props {
  matchId: number
  pick: SlipSelection
  odds: number | undefined
  oddsFinal: boolean
  balance: number
  config: PublicConfig | undefined
  /** where the stub was punched; the paper ticket flies from there into the slip */
  punchedFrom?: HTMLElement | null
  onClear: () => void
  onPlaced: () => void
  /** lets the panel keep a closed-match message visible after this slip unmounts */
  onClosed?: (message: string) => void
}

const QUICK = [100, 500, 1000]

const TICKET_H = 92
const TICKET_STUB = 104

export default function BetSlip({ matchId, pick, odds, oddsFinal, balance, config, punchedFrom, onClear, onPlaced, onClosed }: Props) {
  const stubRef = useRef<HTMLDivElement>(null)
  // the tear ticket is drawn at a fixed pixel size; size it to the slip so it never scales its type down
  const ticketBox = useRef<HTMLDivElement>(null)
  const [ticketW, setTicketW] = useState(340)
  useLayoutEffect(() => {
    const el = ticketBox.current
    if (!el) return
    const measure = () => { if (el.clientWidth > 0) setTicketW(Math.round(Math.min(520, Math.max(260, el.clientWidth)))) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    const target = stubRef.current?.getBoundingClientRect()
    if (!punchedFrom || !target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const from = punchedFrom.getBoundingClientRect()
    // the punched ticket itself flies: a clone of the stub, already on paper, lands on the slip and hands over
    const ghost = punchedFrom.cloneNode(true) as HTMLElement
    ghost.setAttribute('aria-hidden', 'true')
    ghost.removeAttribute('aria-label')
    Object.assign(ghost.style, {
      position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, margin: '0',
      width: `${from.width}px`, height: `${from.height}px`,
      background: 'var(--ticket)', color: 'var(--ticket-ink)', borderColor: 'var(--ticket)',
      zIndex: '40', pointerEvents: 'none', transformOrigin: '0 0', animation: 'none',
      boxShadow: '0 12px 28px rgba(0,0,0,0.5)',
    })
    stubRef.current!.style.visibility = 'hidden'
    document.body.appendChild(ghost)
    // one uniform scale keeps the ticket's lettering and flap digits in proportion; land centred on the slip stub
    const scale = Math.min(target.width / from.width, target.height / from.height)
    const dx = target.left + (target.width - from.width * scale) / 2 - from.left
    const dy = target.top + (target.height - from.height * scale) / 2 - from.top
    const mid = (1 + scale) / 2
    const anim = ghost.animate?.(
      [
        { transform: 'none', opacity: 1, offset: 0 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 24}px) rotate(-3deg) scale(${mid})`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1, offset: 0.85 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0, offset: 1 },
      ],
      { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
    // cross-fade: the slip's own stub appears under the landing ticket
    window.setTimeout(() => { if (stubRef.current) stubRef.current.style.visibility = '' }, 400)
    const cleanup = () => {
      ghost.remove()
      if (stubRef.current) stubRef.current.style.visibility = ''
    }
    if (anim) anim.onfinish = cleanup
    else cleanup()
    return cleanup
    // fly once per pick (the slip is keyed by selection)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const min = config?.min_stake ?? 100
  const max = config?.max_stake ?? 5000
  const step = config?.stake_step ?? 100
  const [raw, setRaw] = useState(() => String(defaultStake(config, balance)))
  const [serverError, setServerError] = useState<string | null>(null)
  // torn: the stub has come off the ticket (by hand or by the button); the bet is sent once it lands
  const [torn, setTorn] = useState(false)
  const [autoTear, setAutoTear] = useState(0)
  // a fresh ticket after a rejected bet; a fast error can batch torn true→false into one render, so remount instead
  const [ticketKey, setTicketKey] = useState(0)
  const queryClient = useQueryClient()

  useEffect(() => setServerError(null), [pick.market, pick.selection, raw])

  const stake = /^\d+$/.test(raw) ? Number(raw) : NaN
  const problem = !Number.isFinite(stake)
    ? '금액을 숫자로 적어주세요'
    : stake > balance
      ? '포인트가 부족해요'
      : stake < min || stake > max
        ? errorMessage('stake_out_of_range', { min_stake: min, max_stake: max, stake_step: step })
        : step > 1 && stake % step !== 0
          ? errorMessage('stake_not_on_step', { min_stake: min, max_stake: max, stake_step: step })
          : null
  const expected = Number.isFinite(stake) ? payout(stake, odds) : 0

  const place = useMutation({
    mutationFn: () => api.placeBet({ match_id: matchId, market: pick.market, selection: pick.selection, stake }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] })
      queryClient.invalidateQueries({ queryKey: ['match', matchId] })
      queryClient.invalidateQueries({ queryKey: ['myBets'] })
      onPlaced()
    },
    onError: (err) => {
      // the bet did not go through: the ticket is whole again
      setTorn(false)
      setTicketKey((k) => k + 1)
      const code = err instanceof ApiError ? err.code : 'network_error'
      setServerError(errorMessage(code, config))
      if (code === 'betting_closed') {
        onClosed?.(errorMessage(code, config))
        queryClient.invalidateQueries({ queryKey: ['match', matchId] })
      }
    },
  })

  const current = Number.isFinite(stake) ? stake : 0
  const onStep = (n: number) => Math.floor(n / step) * step
  // + adds up to the max stake; − steps down but never below the minimum stake
  const bump = (n: number) => setRaw(String(n > 0 ? Math.min(max, current + n) : Math.max(min, current + n)))
  const allIn = () => setRaw(String(Math.max(0, onStep(Math.min(max, balance)))))
  // 1/2 halves the stake already entered (on the step, never below the minimum)
  const halve = () => setRaw(String(Math.max(min, onStep(current / 2))))

  const blocked = !!problem || place.isPending || torn || !odds
  const tear = () => {
    if (place.isPending) return
    setTorn(true)
    place.mutate()
  }

  return (
    <section className={styles.slip} role="region" aria-label="베팅 슬립">
      <div className={styles.scroll}>
      <div className={styles.stub} ref={stubRef}>
        <div className={styles.what}>
          <p className={styles.market}>{pick.marketLabel}</p>
          <p className={styles.selection}>{pick.selectionLabel}</p>
        </div>
        <div className={styles.oddsBox}>
          <span className={styles.oddsLabel}>{oddsFinal ? '확정 배당' : '예상 배당'}</span>
          <FlapNumber value={odds ? formatOdds(odds) : '—'} tone="ticket" size="md" />
        </div>
        <button type="button" className={styles.close} onClick={onClear} aria-label="선택 지우기">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.body}>
        <div className={styles.stakeRow}>
          <label htmlFor="stake" className={styles.stakeLabel}>베팅 금액</label>
          <div className={styles.stakeInput}>
            <input id="stake" inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value.replace(/[^\d]/g, ''))} />
            <span>pt</span>
          </div>
        </div>
        <div className={styles.quick} role="group" aria-label="금액 빠르게 조정">
          {QUICK.map((n) => (
            <button key={n} type="button" onClick={() => bump(n)}>+{formatNumber(n)}</button>
          ))}
          <button type="button" onClick={allIn}>최대</button>
          {QUICK.map((n) => (
            <button key={-n} type="button" className={styles.minus} onClick={() => bump(-n)}>-{formatNumber(n)}</button>
          ))}
          <button type="button" className={styles.minus} onClick={halve}>1/2</button>
        </div>

        <dl className={styles.sums}>
          <div>
            <dt>{oddsFinal ? '지급' : '예상 지급'}</dt>
            <dd>
              <span className="sr-only">{`${oddsFinal ? '지급' : '예상 지급'} ${formatPoints(expected)}`}</span>
              <span aria-hidden="true" className={styles.payout}>
                <CountUp to={expected} duration={0.35} separator="," trigger="load" />
                <small>pt</small>
              </span>
            </dd>
          </div>
          <div>
            <dt>잔고</dt>
            <dd className={styles.balance}>
              {formatNumber(balance)} → <b>{Number.isFinite(stake) ? formatPoints(Math.max(balance - stake, 0)) : '—'}</b>
            </dd>
          </div>
        </dl>
        {!oddsFinal && <p className={styles.note}>배당은 마감 때 확정돼요. 지금 숫자는 예상치예요.</p>}

        {(problem || serverError) && (
          <p className={styles.error} role="alert">{serverError ?? problem}</p>
        )}
      </div>
      </div>

      {/* outside the scroll box so the torn stub can fall past the slip's edge */}
      <div className={styles.dispense}>
        <div className={styles.ticketBox} ref={ticketBox}>
          <TearTicket
            key={ticketKey}
            width={ticketW}
            height={TICKET_H}
            stubSize={TICKET_STUB}
            radius={10}
            holes={7}
            holeSize={5}
            notch={9}
            roughness={0.6}
            rotate={0}
            tilt={false}
            recenter={false}
            border={false}
            background="var(--panel)"
            stubBackground="var(--brass)"
            color="var(--ticket)"
            torn={torn}
            onTear={tear}
            autoTear={autoTear}
            disabled={blocked}
            ariaLabel="끝을 당겨 티켓 뽑기"
            className={styles.ticket}
            stub={
              <span className={styles.pullTab} aria-hidden="true">
                <b>당겨서</b>
                <b>뽑기</b>
                <span className={styles.arrow}>→</span>
              </span>
            }
          >
            <div className={styles.ticketFace} aria-hidden="true">
              <span className={styles.ticketBrand}>BEATOTOPOT · ADMIT ONE</span>
              {/* one string each, so the face never repeats the slip's own labels word for word */}
              <span className={styles.ticketPick}>{`${pick.marketLabel} · ${pick.selectionLabel}`}</span>
              <span className={styles.ticketStake}>
                {`${Number.isFinite(stake) ? formatNumber(stake) : '—'} PT${odds ? `  ${formatOdds(odds)}` : ''}`}
              </span>
            </div>
          </TearTicket>
        </div>
        <button
          type="button"
          className={styles.place}
          disabled={blocked}
          onClick={() => setAutoTear((n) => n + 1)}
        >
          {torn && place.isPending ? '뽑는 중…' : '티켓 뽑기'}
        </button>
      </div>
    </section>
  )
}
