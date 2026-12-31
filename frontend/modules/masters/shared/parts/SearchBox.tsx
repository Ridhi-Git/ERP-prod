/*
 * The search box over a long list. The letters show as they are typed; the list follows when the typing stops, and at once on Enter or when
 * the box is left, so a button pressed next never works on the rows of an older search.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TextInput } from '@astryxdesign/core/TextInput'
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { typingPause } from './typingPause'
import type { TypingPause } from './typingPause'

export function SearchBox({ className, label, placeholder, search, onSearch }: {
  className: string
  label: string
  placeholder: string
  search: string
  onSearch: (search: string) => void
}) {
  const [box, setBox] = useState({ text: search, search })
  /* the search was changed from outside, by Clear filters for one */
  if (box.search !== search) setBox({ text: search, search })

  const latestOnSearch = useRef(onSearch)
  useEffect(() => { latestOnSearch.current = onSearch }, [onSearch])
  const pause = useRef<TypingPause | undefined>(undefined)
  useEffect(() => {
    pause.current = typingPause((text) => {
      setBox({ text, search: text })
      latestOnSearch.current(text)
    })
    return () => pause.current?.forget()
  }, [])
  /* after a change from outside nothing typed before it may follow; letters typed while the list was still catching up do */
  const isAllHandedOver = box.text === search
  useLayoutEffect(() => { if (isAllHandedOver) pause.current?.forget() }, [search, isAllHandedOver])

  const type = (text: string) => {
    setBox((now) => ({ ...now, text }))
    pause.current?.typed(text)
  }
  return (
    <div className={className} onBlur={() => pause.current?.handOverNow()}>
      <TextInput label={label} isLabelHidden placeholder={placeholder} startIcon={MagnifyingGlassIcon} value={box.text} onChange={type}
        onEnter={() => pause.current?.handOverNow()} hasClear width="100%" />
    </div>
  )
}
