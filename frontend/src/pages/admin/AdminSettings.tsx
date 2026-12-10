import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'

import Panel from '../../components/Panel'
import { api, ApiError } from '../../lib/api'
import type { Settings } from '../../lib/types'
import styles from './admin.module.css'

const GROUPS: { title: string; fields: { key: string; label: string; help: string }[] }[] = [
  {
    title: '포인트',
    fields: [
      { key: 'starting_points', label: '시작 포인트', help: '새 계정이 받는 포인트' },
      { key: 'refill_threshold', label: '보충 기준', help: '회차가 열릴 때 잔고가 이보다 적으면 보충' },
      { key: 'refill_target', label: '보충 후 잔고', help: '이 금액까지 채워줘요. 채운 만큼은 랭킹에서 빠져요' },
    ],
  },
  {
    title: '배당',
    fields: [
      { key: 'blend_k', label: '우리 비중 증가 속도 K', help: '클수록 우리 베팅이 배당에 천천히 반영돼요' },
      { key: 'blend_cap', label: '우리 비중 상한', help: '0~1. 0.5면 사설 사이트와 최대 반반' },
      { key: 'min_odds', label: '최소 배당', help: '' },
      { key: 'max_odds', label: '최대 배당', help: '' },
    ],
  },
  {
    title: '베팅',
    fields: [
      { key: 'min_stake', label: '1회 최소 베팅', help: 'pt' },
      { key: 'max_stake', label: '1회 최대 베팅', help: 'pt' },
      { key: 'stake_step', label: '베팅 단위', help: '이 단위로만 걸 수 있어요 (pt)' },
      { key: 'close_offset_minutes', label: '마감 시점', help: '경기 시작 몇 분 전에 마감할지' },
    ],
  },
  {
    title: '랭킹 가중치',
    fields: [
      { key: 'rank_weight_points', label: '조정 포인트', help: '' },
      { key: 'rank_weight_roi', label: '회수율', help: '' },
      { key: 'rank_weight_hits', label: '적중 수', help: '' },
    ],
  },
  {
    title: '수집',
    fields: [
      { key: 'official_interval_minutes', label: '공식 사이트 주기(분)', help: '' },
      { key: 'private_interval_minutes', label: '사설 사이트 주기(분)', help: '' },
      { key: 'season_base_url', label: '공식 시즌 주소', help: '시즌이 바뀌면 여기를 바꿔요' },
      { key: 'season_start_year', label: '시즌 시작 연도', help: '' },
      { key: 'private_base_url', label: '사설 사이트 주소', help: '' },
    ],
  },
]

const ERRORS: Record<string, string> = { invalid_value: '값을 확인해 주세요', unknown_setting: '알 수 없는 설정이에요' }

export default function AdminSettings() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.adminSettings().then((r) => r.settings) })
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (query.data) setDraft(Object.fromEntries(Object.entries(query.data).map(([k, v]) => [k, String(v)])))
  }, [query.data])

  const changed: Settings = Object.fromEntries(
    Object.entries(draft).filter(([k, v]) => query.data && String(query.data[k]) !== v),
  )

  const save = useMutation({
    mutationFn: () => api.adminPutSettings(changed),
    onSuccess: (r) => {
      queryClient.setQueryData(['admin', 'settings'], r.settings)
      queryClient.invalidateQueries({ queryKey: ['config'] })
      setMessage({ ok: true, text: '저장했어요' })
    },
    onError: (err) => setMessage({ ok: false, text: ERRORS[err instanceof ApiError ? err.code : ''] ?? '저장하지 못했어요' }),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setMessage(null)
    save.mutate()
  }

  if (!query.data) return <div aria-busy="true" />

  return (
    <Panel title="설정" aside={Object.keys(changed).length ? `${Object.keys(changed).length}개 바뀜` : undefined}>
      <form className={styles.form} onSubmit={submit}>
        {GROUPS.map((g) => (
          <fieldset key={g.title} className={styles.group}>
            <legend>{g.title}</legend>
            <div className={styles.fields}>
              {g.fields.map((f) => (
                <div key={f.key} className={styles.field}>
                  <label htmlFor={`set-${f.key}`}>{f.label}</label>
                  <input
                    id={`set-${f.key}`}
                    className={`${styles.input} ${f.key in changed ? styles.dirty : ''}`}
                    value={draft[f.key] ?? ''}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  />
                  {f.help && <small>{f.help}</small>}
                </div>
              ))}
            </div>
          </fieldset>
        ))}
        {message && <p className={message.ok ? styles.ok : styles.error} role="status">{message.text}</p>}
        <button type="submit" className={styles.primary} disabled={save.isPending || Object.keys(changed).length === 0}>
          설정 저장
        </button>
      </form>
    </Panel>
  )
}
