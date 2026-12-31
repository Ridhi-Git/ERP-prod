/*
 * The menu under the R at the top right (Ravi, 18 Dec): Settings, the
 * light/dark switch, the Guide and Install app links the old ERP has, and
 * Sign out.
 *
 * Errors: ERP 2.0 has no guide, install or sign-in yet, so those three say
 * so in a short message instead of doing nothing.
 */
import { DropdownMenu, DropdownMenuItem, DropdownMenuDivider } from '@astryxdesign/core/DropdownMenu'
import { Avatar } from '@astryxdesign/core/Avatar'
import { useToast } from '@astryxdesign/core/Toast'
import {
  Cog6ToothIcon,
  MoonIcon,
  SunIcon,
  BookOpenIcon,
  ArrowDownTrayIcon,
  ArrowRightStartOnRectangleIcon,
} from '@heroicons/react/24/outline'

type Props = {
  isDark: boolean
  onToggleMode: () => void
  onOpenSettings: () => void
}

export function AccountMenu({ isDark, onToggleMode, onOpenSettings }: Props) {
  const toast = useToast()
  const notYet = (what: string) => () => toast({ body: `${what} isn't set up in ERP 2.0 yet.`, uniqueID: what })

  return (
    <DropdownMenu
      alignment="end"
      menuWidth={220}
      renderTrigger={(trigger) => (
        <button {...trigger} type="button" className="erp-account" aria-label="Your account">
          <Avatar name="Ravi" size="sm" />
        </button>
      )}
    >
      <DropdownMenuItem icon={Cog6ToothIcon} label="Settings" onClick={onOpenSettings} />
      <DropdownMenuItem
        icon={isDark ? SunIcon : MoonIcon}
        label={isDark ? 'Light screens' : 'Dark screens'}
        onClick={onToggleMode}
      />
      <DropdownMenuDivider />
      <DropdownMenuItem icon={BookOpenIcon} label="Guide" description="गाइड" onClick={notYet('The guide')} />
      <DropdownMenuItem icon={ArrowDownTrayIcon} label="Install app" onClick={notYet('Installing the app')} />
      <DropdownMenuDivider />
      <DropdownMenuItem icon={ArrowRightStartOnRectangleIcon} label="Sign out" onClick={notYet('Sign-in')} />
    </DropdownMenu>
  )
}
