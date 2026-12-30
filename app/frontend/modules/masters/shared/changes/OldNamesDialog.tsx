/*
 * The question after a fabric, greige, vendor or accessory was given a new name: the rows that still say the old
 * one, and whether to change them too. The name itself is saved already, so leaving them is safe.
 */
import { AskDialog } from '../parts/AskDialog'
import { isOnlyOne, oldNamesQuestion } from './nameChanges'
import type { OldName } from './nameChanges'

export function OldNamesDialog({ oldNames, onLeave, onChange }: { oldNames: OldName[]; onLeave: () => void; onChange: () => void }) {
  const isOne = isOnlyOne(oldNames)
  return (
    <AskDialog title="Change the old name too?" isOpen backLabel={isOne ? 'Leave it' : 'Leave them'} onBack={onLeave} goLabel={isOne ? 'Change it too' : 'Change them too'} onGo={onChange}>
      <p>{oldNamesQuestion(oldNames)}</p>
    </AskDialog>
  )
}
