import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import Panel from '../../components/Panel'
import { api } from '../../lib/api'
import { formatKst } from '../../lib/format'
import styles from './admin.module.css'

const SOURCES = [
  { id: 'official', label: '공식 사이트', help: '일정 · 대진 · 결과 · 순위' },
  { id: 'private', label: '사설 사이트', help: '배당 기준 베팅 풀' },
] as const

export default function AdminScrape() {
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: ['admin', 'scrape'], queryFn: () => api.adminScrapeStatus().then((r) => r.statuses) })
  const [result, setResult] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [snapNote, setSnapNote] = useState<string | null>(null)

  const scrape = useMutation({
    mutationFn: (source: 'official' | 'private') => api.adminScrape(source),
    onSuccess: (r) => {
      setResult(JSON.stringify(r.result))
      queryClient.invalidateQueries()
    },
    onError: () => setResult('수집을 실행하지 못했어요'),
  })

  const snapshot = useMutation({
    mutationFn: () => api.adminCreateSnapshot(name.trim()),
    onSuccess: (r) => {
      setSnapNote(`"${r.snapshot.name}"을 발표했어요. 랭킹 화면에서 볼 수 있어요.`)
      setName('')
      queryClient.invalidateQueries({ queryKey: ['snapshots'] })
    },
  })

  const submitSnapshot = (e: FormEvent) => {
    e.preventDefault()
    snapshot.mutate()
  }

  return (
    <div className={styles.stack}>
      <Panel title="데이터 수집">
        <ul className={styles.list}>
          {SOURCES.map((s) => {
            const row = status.data?.find((x) => x.source === s.id)
            return (
              <li key={s.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <span><span className={styles.itemTitle}>{s.label}</span> <span className={styles.meta}>{s.help}</span></span>
                  <button type="button" className={styles.ghost} disabled={scrape.isPending} onClick={() => scrape.mutate(s.id)}>
                    지금 수집
                  </button>
                </div>
                <p className={styles.meta}>
                  마지막 성공 {row?.last_success_at ? formatKst(row.last_success_at) : '없음'}
                  {row?.last_run_at && ` · 마지막 실행 ${formatKst(row.last_run_at)}`}
                </p>
                {row?.last_error && <p className={styles.error}>{row.last_error}</p>}
              </li>
            )
          })}
        </ul>
        {result && <p className={styles.meta} role="status" style={{ marginTop: 10 }}>결과: {result}</p>}
      </Panel>

      <Panel title="순위 발표">
        <form className={styles.form} onSubmit={submitSnapshot}>
          <div className={styles.field}>
            <label htmlFor="snap-name">발표 이름</label>
            <input id="snap-name" className={styles.input} placeholder="정규 시즌 중간 순위" value={name} onChange={(e) => setName(e.target.value)} />
            <small>지금 순위를 그대로 저장해요. 이후 포인트가 바뀌어도 발표한 순위는 그대로 남아요.</small>
          </div>
          {snapNote && <p className={styles.ok} role="status">{snapNote}</p>}
          <button type="submit" className={styles.primary} disabled={!name.trim() || snapshot.isPending}>발표하기</button>
        </form>
      </Panel>
    </div>
  )
}
