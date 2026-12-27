import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const START_DELAY = 400 // ms before the first letter
const LETTER_DELAY = 75 // ms between letters

// Types the text once, letter by letter, with a blinking cursor. Every letter is
// in the page from the start and only becomes visible, so line breaks never change
// while typing. Screen readers get the whole text at once; people who turned off
// animations see it right away.
export default function TypingText({ text }: { text: string }) {
  const [count, setCount] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? text.length : 0,
  )
  const done = count >= text.length

  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setCount(count + 1), count === 0 ? START_DELAY : LETTER_DELAY)
    return () => clearTimeout(timer)
  }, [count, done])

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {[...text].map((letter, i) => (
          <span
            key={i}
            className={cn(
              i >= count && 'invisible',
              // The cursor hangs on the last typed letter (before the first one at the start).
              i === Math.max(count - 1, 0) && 'typing-cursor',
              count === 0 && 'typing-cursor-start',
              done && 'typing-cursor-done',
            )}
          >
            {letter}
          </span>
        ))}
      </span>
    </>
  )
}
