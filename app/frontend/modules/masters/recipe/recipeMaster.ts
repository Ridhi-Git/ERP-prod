/*
 * The BOM page's description: its boxes, columns and filters. It was called Recipe bucket until 28 Dec (Ravi: "rename the recipe
 * bucket to BOM"); rows kept on a PC and the ERP's table still go by `recipe`, so the code does too.
 */
import { RectangleStackIcon, BeakerIcon, Squares2X2Icon, RectangleGroupIcon, Bars3BottomLeftIcon, ArrowsPointingOutIcon, ArchiveBoxIcon } from '@heroicons/react/24/outline'
import { productOf, recipeNameOf, SKU_COUNT_COLUMN } from './recipes.ts'
import { hasAccessory } from '../shared/accessories/skuAccessories.ts'
import { extraFabricOf, extraFabricUseOf, fillerOf, yesWhenIn, TRIM_FABRICS } from '../shared/accessories/skuColumns.ts'
import { DYEING_FIELDS, FABRIC_1_DYEING, PIPING_DYEING, RUFFLE_DYEING } from '../shared/accessories/dyeing.ts'
import { PACKING_FIELDS, PACKING_KEYS } from '../shared/accessories/packingBoxes.ts'
import type { Master } from '../shared/masterShape.ts'
import { text, number, choice, required, wide, own, isBlank, tick } from '../shared/masterShape.ts'

/* ==== RECIPE BUCKET ==== */

/* The recipe a product takes in every colour. Its columns stand in the SKU master's groups and words, so the two pages read alike. */
export const RECIPE_BUCKET: Master = {
  id: 'recipe',
  name: 'BOM',
  about: 'Bill of materials: what each product takes in every colour, from cloth to packing.',
  icon: BeakerIcon,
  addLabel: 'New BOM',
  searchHint: 'Search category, size, fabric…',
  hasExcel: true,
  hasAccessories: true,
  hasRecipeGaps: true,
  rowNameOf: recipeNameOf,
  rowKeyOf: productOf,
  fields: [
    own(wide(text('subtype', 'Sub category'))), own(wide(required(text('articleType', 'Category')))), own(required(text('size', 'Size'))),
    text('fabric', 'Fabric 1'), { ...number('consumption', 'Consumption'), unit: 'm', mustBeAboveZero: true }, ...DYEING_FIELDS,
    /* a list and not a switch: a recipe may not have been told yet, which is not the same as "no" */
    choice('cuttingRequired', 'Cutting required', ['Yes', 'No']),
    text('packOf', 'Pack of'), ...PACKING_FIELDS,
  ],
  workedColumns: [
    { key: 'fabric2', label: 'Fabric 2', value: extraFabricOf('Ruffle'), isWide: true },
    { key: 'fabric2Use', label: 'Fabric 2 consumption', value: extraFabricUseOf('Ruffle'), unit: 'm' },
    /* the piping's cloth goes by the design's colour, so a recipe only says that there is one */
    { key: 'fabric3', label: 'Piping', value: yesWhenIn('Piping') },
    { key: 'fabric3Use', label: 'Piping consumption', value: extraFabricUseOf('Piping'), unit: 'm' },
    { key: 'filler', label: 'Filler', value: fillerOf },
  ],
  usualColumns: [
    { name: 'Product', tone: 'shipping', keys: ['articleType', 'size', SKU_COUNT_COLUMN] },
    { name: 'Fabric 1 and cutting', tone: 'corporate', keys: ['fabric', FABRIC_1_DYEING, 'consumption', 'cuttingRequired'] },
    { name: 'Fabric 2 (ruffle)', tone: 'masters', keys: ['fabric2', RUFFLE_DYEING, 'fabric2Use'] },
    { name: 'Fabric 3 (piping)', tone: 'production', keys: ['fabric3', PIPING_DYEING, 'fabric3Use'] },
    { name: 'Accessories', tone: 'shipping', keys: ['accessories', 'filler'] },
    { name: 'Packaging', tone: 'store', keys: ['packOf', ...PACKING_KEYS] },
  ],
  formSections: [
    { name: 'Product', keys: ['articleType', 'subtype', 'size'] },
    { name: 'Fabric and cutting', keys: ['fabric', FABRIC_1_DYEING, 'consumption', RUFFLE_DYEING, PIPING_DYEING, 'cuttingRequired'] },
    { name: 'Ruffle and accessories', keys: [], isAccessories: true },
    { name: 'Packaging', keys: ['packOf', ...PACKING_KEYS] },
  ],
  filterFields: [
    { key: 'articleType', icon: Squares2X2Icon, tone: 'shipping' },
    { key: 'subtype', icon: RectangleGroupIcon, tone: 'production' },
    { key: 'fabric', icon: Bars3BottomLeftIcon, tone: 'corporate' },
    { key: 'size', icon: ArrowsPointingOutIcon, tone: 'store' },
  ],
  panelFields: [
    TRIM_FABRICS,
    { key: 'packOf',icon: RectangleStackIcon, tone: 'production' },
    { key: 'polybagType', icon: ArchiveBoxIcon, tone: 'masters' },
  ],
  filterTicks: [
    { name: 'Needs', ticks: [
      tick('cutting', 'Cutting required', (row) => row.values.cuttingRequired === 'Yes'), tick('zip', 'With zip', hasAccessory('Zip')),
      tick('ruffle', 'Ruffle', hasAccessory('Ruffle')), tick('piping', 'Piping', hasAccessory('Piping')), tick('filler', 'Needs filler', hasAccessory('Filler')),
    ] },
    { name: 'To check', ticks: [tick('noCloth', 'Fabric or consumption missing', (row) => isBlank('fabric')(row) || isBlank('consumption')(row))] },
  ],
}
