/*
 * The Accessories part of a SKU's card (Ravi, 23 Dec: type, length and how much
 * one piece uses, not yes/no ticks): one line per accessory, added and removed
 * with buttons. A ruffle's cloth is Fabric 2 and a piping's is Fabric 3 (24 Dec). What a line needs before it can be saved is in skuAccessories.ts.
 */
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Selector } from '@astryxdesign/core/Selector'
import { Icon } from '@astryxdesign/core/Icon'
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import type { Accessory } from './skuAccessories'
import type { AccessoryWords } from './pickLists'
import { PickOrType } from '../card/PickOrType'
import { ACCESSORY_UNITS, newAccessory } from './skuAccessories'

/* `kinds`: the accessories this list offers; `picksOf`: the types and sizes of each, from the Accessories page */
type Props = { name: string; kinds: string[]; picksOf: (kind: string) => AccessoryWords; lines: Accessory[]; problem?: string; onChange: (lines: Accessory[]) => void }

export function AccessoriesField({ name, kinds, picksOf, lines, problem, onChange }: Props) {
  const change = (id: string, part: Partial<Accessory>) => onChange(lines.map((line) => (line.id === id ? { ...line, ...part } : line)))
  return (
    <section className="erp-form-section" aria-label={name}>
      <Heading level={3}>{name}</Heading>
      <Text color="secondary">Choose Ruffle to fill in Fabric 2, and Piping for Fabric 3. A zip’s or hook’s number goes under Type.</Text>
      {lines.length === 0
        ? <Text color="secondary">None. The table shows a blank for this row.</Text>
        : <AccessoryLines kinds={kinds} picksOf={picksOf} lines={lines} onChange={change} onRemove={(id) => onChange(lines.filter((line) => line.id !== id))} />}
      {problem && <p className="erp-form-problem" role="alert">{problem}</p>}
      <div>
        <Button label="Add accessory" variant="secondary" size="sm" icon={<Icon icon={PlusIcon} size="sm" color="inherit" />}
          onClick={() => onChange([...lines, newAccessory(crypto.randomUUID())])} />
      </div>
    </section>
  )
}

function AccessoryLines({ kinds, picksOf, lines, onChange, onRemove }: {
  kinds: string[]
  picksOf: Props['picksOf']
  lines: Accessory[]
  onChange: (id: string, part: Partial<Accessory>) => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="erp-platform-grid-wrap">
      <table className="erp-platform-grid erp-accessory-grid">
        <thead>
          <tr>
            <th scope="col">Accessory</th>
            <th scope="col">Type or fabric</th>
            <th scope="col">Colour</th>
            <th scope="col">Length or size</th>
            <th scope="col">Used per piece</th>
            <th scope="col">Unit</th>
            <th aria-label="Remove" />
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr key={line.id}>
              <td><Selector label={`Accessory ${i + 1}`} isLabelHidden placeholder="Choose" options={line.kind && !kinds.includes(line.kind) ? [line.kind, ...kinds] : kinds} value={line.kind || undefined}
                onChange={(v) => onChange(line.id, { kind: v })} /></td>
              <td><LineWord label={`Accessory ${i + 1} type or fabric`} picks={picksOf(line.kind).types} value={line.type} onChange={(type) => onChange(line.id, { type })} /></td>
              <td><TextInput label={`Accessory ${i + 1} colour`} isLabelHidden value={line.colour} onChange={(colour) => onChange(line.id, { colour })} /></td>
              <td><LineWord label={`Accessory ${i + 1} length or size`} picks={picksOf(line.kind).sizes} value={line.size} onChange={(size) => onChange(line.id, { size })} /></td>
              <td><TextInput label={`Accessory ${i + 1} used per piece`} isLabelHidden inputMode="decimal" value={line.use} onChange={(use) => onChange(line.id, { use })} /></td>
              <td><Selector label={`Accessory ${i + 1} unit`} isLabelHidden placeholder="Unit" options={ACCESSORY_UNITS} value={line.unit || null}
                hasClear onChange={(v) => onChange(line.id, { unit: v ?? '' })} /></td>
              <td><Button label={`Remove accessory ${i + 1}`} isIconOnly variant="ghost" size="sm" icon={<Icon icon={TrashIcon} size="sm" color="inherit" />}
                onClick={() => onRemove(line.id)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* A drop-down where the Accessories page has words for this kind, else a box to type in. */
function LineWord({ label, picks, value, onChange }: { label: string; picks: string[]; value: string; onChange: (value: string) => void }) {
  if (picks.length === 0) return <TextInput label={label} isLabelHidden value={value} onChange={onChange} />
  return <PickOrType label={label} isLabelHidden picks={picks} value={value} onChange={onChange} />
}
