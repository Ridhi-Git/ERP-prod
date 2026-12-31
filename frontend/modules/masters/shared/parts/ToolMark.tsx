/*
 * The look the buttons above a master's table share (Ravi, 24 Dec: the grey ones were "too bland"):
 * a round pill in a soft section colour with its icon in a coloured disc, filled in once it is in use.
 *
 * Errors: nothing here saves or fails.
 */
import { Icon } from '@astryxdesign/core/Icon'
import type { IconType } from '@astryxdesign/core/Icon'

export function ToolMark({ icon }: { icon: IconType }) {
  return <span className="erp-tool-mark"><Icon icon={icon} size="xsm" color="inherit" /></span>
}
