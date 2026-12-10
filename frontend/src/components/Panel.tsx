import { useId, type ReactNode } from 'react'

import styles from './Panel.module.css'

interface Props {
  title: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
  as?: 'section' | 'article'
}

/** A counter panel: full hairline border, brass tick before the heading. */
export default function Panel({ title, aside, children, className = '', as: Tag = 'section' }: Props) {
  const id = useId()
  return (
    <Tag className={`${styles.panel} ${className}`} aria-labelledby={id}>
      <header className={styles.head}>
        <h2 className={styles.title} id={id}>{title}</h2>
        {aside && <div className={styles.aside}>{aside}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </Tag>
  )
}
