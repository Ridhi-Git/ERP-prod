/*
 * Where a SKU is in the company (Ravi, 21 Dec): a "Listed on" column in the SKU
 * master and a "Where it is" section in the SKU form. Only what this page really
 * knows is shown (Ravi, 23 Dec: no made-up figures). The platforms come from the
 * SKU's own ASIN and its shops; production, stock and sales class say
 * "Not connected yet" until they are read from the ERP.
 */
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import type { MasterRow } from '../../shared/masterShape'
import { platformsListedOn } from './shops'
import type { Shop } from './shops'
import { whereItIs } from './skuPresence'
import { PlatformChip } from './PlatformChip'

export function ListedOnMarks({ row, shops }: { row: MasterRow; shops: Shop[] }) {
  return (
    <span className="erp-presence">
      {platformsListedOn(row, shops).map((name) => <PlatformChip key={name} name={name} />)}
    </span>
  )
}

export function PresenceSection({ row, shops }: { row: MasterRow; shops: Shop[] }) {
  return (
    <section className="erp-where-it-is" aria-label="Where it is">
      <Heading level={3}>Where it is</Heading>
      <dl>
        {whereItIs(row, shops).map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Text color="secondary">Listed on is read from this SKU's ASIN and the shops that say Yes below.</Text>
    </section>
  )
}
