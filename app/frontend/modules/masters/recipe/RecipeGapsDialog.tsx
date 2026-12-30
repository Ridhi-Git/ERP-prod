/*
 * The products that have SKUs but no BOM yet (Ravi, 24 Dec: "make the recipe bucket better"),
 * the ones with the most SKUs first. "Add BOM" opens the usual form, already holding what the
 * product's SKUs agree on. Which products these are is worked out in recipes.ts.
 */
import { useState } from 'react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Text } from '@astryxdesign/core/Text'
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { toolLook } from '../shared/parts/toolLook'
import { matchesSearch } from '../shared/masterRules'
import type { ProductWithoutRecipe } from './recipes'

/* `products` is undefined while this PC has no copy of the SKU master, so nobody can say which ones lack a recipe. */
/* `unplaced`: SKUs that belong to no product, as their category, sub category or size is blank. */
type Props = { unplaced: number; onShowUnplaced: () => void; products?: ProductWithoutRecipe[]; onAdd: (product: ProductWithoutRecipe) => void; onClose: () => void }

export function RecipeGapsDialog({ products: known, unplaced, onShowUnplaced, onAdd, onClose }: Props) {
  const products = known ?? []
  const [search, setSearch] = useState('')
  const found = products.filter((p) => matchesSearch([p.articleType, p.subtype, p.size].join(' '), search))

  return (
    <Dialog isOpen onOpenChange={(open) => !open && onClose()} width="min(720px, calc(100vw - 32px))" maxHeight="calc(100vh - 64px)">
      <Layout
        header={<DialogHeader title="Products without a BOM" subtitle="A new BOM starts with what all its SKUs agree on." onOpenChange={(open) => !open && onClose()} hasDivider />}
        content={
          <LayoutContent>
            <div className="erp-recipe-gaps">
              <TextInput label="Search products" isLabelHidden placeholder="Search category, sub category, size…" startIcon={MagnifyingGlassIcon}
                value={search} onChange={setSearch} hasClear width="100%" />
              {unplaced > 0 && (
                <p className="erp-recipe-unplaced">
                  <span>{`${unplaced.toLocaleString('en-IN')} ${unplaced === 1 ? 'SKU has' : 'SKUs have'} no category, sub category or size, so no BOM can be found for ${unplaced === 1 ? 'it' : 'them'}.`}</span>
                  <Button label="Show" size="sm" className={toolLook('shipping', false)} onClick={onShowUnplaced} />
                </p>
              )}
              {found.length === 0 && <Text color="secondary">{emptyText(known)}</Text>}
              <ul>
                {found.map((p) => (
                  <li key={p.product}>
                    <span className="erp-recipe-gap-name">
                      <strong>{p.subtype}</strong>
                      <span>{p.articleType} · {p.size}</span>
                    </span>
                    <span className="erp-recipe-gap-count">{p.skus.length.toLocaleString('en-IN')} {p.skus.length === 1 ? 'SKU' : 'SKUs'}</span>
                    <Button label="Add BOM" tooltip={`Add the BOM for ${p.subtype} ${p.size}`} size="sm" className={toolLook('shipping', false)} onClick={() => onAdd(p)} />
                  </li>
                ))}
              </ul>
            </div>
          </LayoutContent>
        }
      />
    </Dialog>
  )
}

function emptyText(products: ProductWithoutRecipe[] | undefined): string {
  if (!products) return 'The SKUs are not on this PC yet. Open SKU master once, then come back here.'
  return products.length === 0 ? 'Every product has its BOM.' : 'No product matches this search.'
}
