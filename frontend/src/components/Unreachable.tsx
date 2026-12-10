import EmptyState from './EmptyState'
import styles from './Unreachable.module.css'

/** Shown when the API cannot be reached, with a way to try again. */
export default function Unreachable({ title = '서버에 연결할 수 없어요', onRetry }: { title?: string; onRetry: () => void }) {
  return (
    <div className={styles.wrap}>
      <EmptyState
        title={title}
        body="잠시 뒤 다시 시도해 주세요. 계속 안 되면 관리자에게 알려주세요."
        action={<button type="button" className={styles.retry} onClick={onRetry}>다시 시도</button>}
      />
    </div>
  )
}
