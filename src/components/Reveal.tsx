import { useCallback, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Props = {
  as?: 'div' | 'li' | 'article'
  delay?: number // ms, so items in a row come in one after the other
  className?: string
  children: ReactNode
}

// Slides its content up the first time it is scrolled into view (styles: .reveal
// in index.css). People who turned off animations see everything right away.
export default function Reveal({ as: Tag = 'div', delay = 0, className, children }: Props) {
  const [shown, setShown] = useState(false)

  const watch = useCallback((element: HTMLElement | null) => {
    if (!element) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <Tag ref={watch} className={cn('reveal', shown && 'reveal-shown', className)} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  )
}
