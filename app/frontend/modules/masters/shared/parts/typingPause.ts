/*
 * Hands over what was typed once the typing stops (Ravi, 25 Dec): looking through 9,377 SKUs for every single letter
 * held the letters back while a word was still being typed.
 */
export const TYPING_PAUSE_MS = 250

export type TypingPause = { typed: (text: string) => void; handOverNow: () => void; forget: () => void }

export function typingPause(handOver: (text: string) => void): TypingPause {
  let waiting: { text: string; timer: ReturnType<typeof setTimeout> } | undefined
  const forget = () => {
    clearTimeout(waiting?.timer)
    waiting = undefined
  }
  const handOverNow = () => {
    if (!waiting) return
    const { text } = waiting
    forget()
    handOver(text)
  }
  const typed = (text: string) => {
    forget()
    waiting = { text, timer: setTimeout(handOverNow, TYPING_PAUSE_MS) }
    if (text === '') handOverNow() /* an emptied box shows every row again at once */
  }
  return { typed, handOverNow, forget }
}
