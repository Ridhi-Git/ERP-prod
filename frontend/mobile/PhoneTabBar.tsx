/*
 * On a phone the six sections move from the top tab row to a bar at the
 * bottom of the screen, where a thumb reaches them and all six stay in view
 * (Ravi, 18 Dec: "make it work on the phone too"). Astryx has no bottom bar,
 * so this one is plain buttons styled with Astryx's own colour and motion
 * settings (see .erp-phone-bar in index.css).
 */
import { useEffect, useState } from 'react'
import type { ComponentType, SVGProps } from 'react'
import { Icon } from '@astryxdesign/core/Icon'

/* Phones and narrow windows; matches where the top tabs stop fitting on one line. */
const PHONE_QUERY = '(max-width: 640px)'

export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia(PHONE_QUERY).matches)
  useEffect(() => {
    const list = window.matchMedia(PHONE_QUERY)
    const follow = () => setIsPhone(list.matches)
    list.addEventListener('change', follow)
    return () => list.removeEventListener('change', follow)
  }, [])
  return isPhone
}

type BarSection = { id: string; name: string; icon: ComponentType<SVGProps<SVGSVGElement>> }
type Props = { sections: BarSection[]; currentId: string; onOpen: (id: string) => void }

export function PhoneTabBar({ sections, currentId, onOpen }: Props) {
  return (
    <nav className="erp-phone-bar" aria-label="Sections">
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          className="erp-phone-tab"
          aria-current={s.id === currentId ? 'page' : undefined}
          onClick={() => onOpen(s.id)}
        >
          <span className="erp-phone-tab-icon">
            <Icon icon={s.icon} size="sm" />
          </span>
          <span className="erp-phone-tab-name">{s.name}</span>
        </button>
      ))}
    </nav>
  )
}
