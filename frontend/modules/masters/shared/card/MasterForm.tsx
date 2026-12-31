/*
 * The pop-up card that adds or edits one row of a master (Ravi, 21 Dec: a card
 * in the middle, not a side panel). The form is split into parts ("Basics",
 * "Selling" …) with a list on the left to jump between them; the SKU master's
 * shops are a brand × platform grid of Yes or No, with the Etsy shops and Custom below it. Every field is typed the way it is
 * kept (text, number, yes/no, list, date), plus the Active switch on an existing
 * row: rows are made inactive, never deleted (shops and accessories go with a Delete button instead). What must be right before a row is
 * kept is in formRules.ts; the card jumps to the first part with a problem.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter, HStack } from '@astryxdesign/core/Layout'
import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { Switch } from '@astryxdesign/core/Switch'
import type { FormSection, Master, MasterField, MasterRow } from '../masterShape'
import { blankRow, formSectionsFor, formSectionsOf, formTitleOf, inListOrder, rowNameOf, valuesInUse } from '../masterShape'
import { SHOP_ANSWERS, shopsOfNoBrand, SKU_BRANDS } from '../../sku/shops/shops'
import type { Shop } from '../../sku/shops/shops'
import { ACCESSORIES_KEY, cardProblemsOf, hasTypedOn, newRowId, newRowOf, PICTURES_KEY, rowOfCard } from './formRules'
import type { CardTyping, FormProblems } from './formRules'
import { accessoriesOf, accessoryKindsOf } from '../accessories/skuAccessories'
import { picksOfLine } from '../accessories/pickLists'
import { AccessoriesField } from '../accessories/AccessoriesField'
import { PicturesField } from '../../sku/pictures/PicturesField'
import { PresenceSection } from '../../sku/shops/WhereItIs'
import { FieldInput } from './FieldInput'
import type { FieldValue } from './FieldInput'
import { AskDialog } from '../parts/AskDialog'
import type { Picture } from '../../sku/pictures/pictures'
import { holdPage } from '../../../../shared/pageHold'

type Props = {
  master: Master
  editing: MasterRow | 'new' | null
  /* every row of the master, to stop a second row with the same code */
  rows: MasterRow[]
  /* quiet words under the boxes, by box, such as a fabric nobody has in the fabric list */
  notesOf?: (row: MasterRow) => Record<string, string>
  /* what stops the save beyond the card's own checks, by box, such as another colour's code in a new SKU */
  moreProblemsOf?: (row: MasterRow) => FormProblems
  onSave: (row: MasterRow) => void
  /* the save is on its way to the ERP: the button waits, and the card stays with what was typed */
  isSaving?: boolean
  onClose: () => void
}

/* One part of the card as the side list and the body both read it. */
type CardPart = { id: string; name: string; body: ReactNode }

export function MasterForm({ master, editing, rows, notesOf, moreProblemsOf, onSave, isSaving = false, onClose }: Props) {
  /* a row without an id is new too: a recipe that starts from its SKUs */
  const isNew = editing === 'new' || editing?.id === ''
  const [row, setRow] = useState<MasterRow>(() => blankRow(master))
  const [opened, setOpened] = useState(row) /* the row as the card opened, to tell whether anything was typed */
  const [triedToSave, setTriedToSave] = useState(false)
  const [isAsking, setIsAsking] = useState(false)
  const [isReadingPictures, setIsReadingPictures] = useState(false)
  const [refused, setRefused] = useState<string[]>([]) /* the boxes that stopped the last save */
  const [pictureLink, setPictureLink] = useState('')
  const [unreadDates, setUnreadDates] = useState<string[]>([]) /* the date boxes holding words that are no date */
  const [closedCount, setClosedCount] = useState(0)

  /* start each opening from the row being edited, or from a blank one; a closed card gets new boxes, as some keep typed words of their own */
  useEffect(() => {
    if (editing === null) return setClosedCount((count) => count + 1)
    const start = editing === 'new' ? blankRow(master) : editing
    setRow(start)
    setOpened(start)
    setTriedToSave(false)
    setIsAsking(false)
    setIsReadingPictures(false)
    setPictureLink('')
    setUnreadDates([])
    // eslint-disable-next-line react-hooks/exhaustive-deps -- not on a new `master`: another tab saving would empty a half-typed card
  }, [editing])

  const firstField = master.fields[0]
  const isFromErp = row.id.startsWith('db-')
  const card: CardTyping = { row, pictureLink, unreadDates }
  const problemsNow = (): FormProblems => ({ ...moreProblemsOf?.(row), ...cardProblemsOf(master, card, rows) })
  /* a card on its way out would call the row it just added a second one */
  const problems = triedToSave && editing !== null ? problemsNow() : {}
  const notes = notesOf?.(row) ?? {}
  const offers = useMemo(() => wordsOffered(master, rows), [master, rows])
  const hasTyped = editing !== null && (isReadingPictures || hasTypedOn(card, opened))
  useAskBeforeLeaving(hasTyped, () => setIsAsking(true))
  const askToClose = () => (hasTyped ? setIsAsking(true) : onClose())
  const setValue = (key: string, value: FieldValue) => setRow((now) => ({ ...now, values: { ...now.values, [key]: value } }))
  const markUnread = (key: string, isUnread: boolean) => setUnreadDates((now) => [...now.filter((k) => k !== key), ...(isUnread ? [key] : [])])

  useEffect(() => { if (refused.length > 0) showFirstProblem(master, refused) }, [master, refused])

  const save = () => {
    setTriedToSave(true)
    const found = Object.keys(problemsNow())
    if (found.length > 0) return setRefused(found)
    const kept = rowOfCard(master, card, isNew ? undefined : opened)
    onSave(isNew ? newRowOf(master, { ...kept, id: newRowId() }, rows) : kept)
  }

  /* a photo that is ready only after this card was closed belongs to no other card */
  const latestOpened = useRef(opened)
  useEffect(() => { latestOpened.current = opened }, [opened])
  const changePictures = (change: (now: Picture[]) => Picture[]) => {
    if (latestOpened.current === opened) setRow((now) => ({ ...now, pictures: change(now.pictures ?? []) }))
  }

  const fieldBox = (f: MasterField) => (
    <FieldInput
      key={f.key}
      field={f}
      value={row.values[f.key]}
      isRequired={f.isRequired === true || (f.key === firstField.key && !master.firstBoxOr)}
      hasAutoFocus={isNew && f.key === firstField.key}
      error={problems[f.key]}
      note={notes[f.key]}
      offers={offers[f.key]}
      fixedWhy={isFromErp && f.key === master.codeKey ? 'Orders, labels and stock go by this code, so it is not typed over here.' : master.fixedBoxOf?.(row, f.key)}
      onChange={(v) => setValue(f.key, v)}
      onUnreadChange={(isUnread) => markUnread(f.key, isUnread)}
    />
  )

  const parts: CardPart[] = [
    ...(master.shops && !isNew ? [{ id: 'where', name: 'Where it is', body: <PresenceSection row={row} shops={master.shops} /> }] : []),
    ...(master.hasPictures ? [{ id: 'pictures', name: 'Pictures', body: (
      <PicturesField pictures={row.pictures ?? []} link={pictureLink} linkProblem={problems[PICTURES_KEY]} onLinkChange={setPictureLink}
        onChange={changePictures} onReading={(isReading) => { if (latestOpened.current === opened) setIsReadingPictures(isReading) }} />
    ) }] : []),
    ...formSectionsFor(master, row, opened).map((s) => ({ id: partId(s), name: s.name, body: s.isAccessories ? (
      <AccessoriesField name={s.name} kinds={accessoryKindsOf(master)} picksOf={(kind) => picksOfLine(master, kind)} lines={accessoriesOf(row)} problem={problems[ACCESSORIES_KEY]} onChange={(accessories) => setRow((now) => ({ ...now, accessories }))} />
    ) : (
      <FormPart section={s}>
        {s.isPlatformGrid
          ? <ShopBoxes shops={master.shops ?? []} values={row.values} onChange={setValue} />
          : <div className="erp-form-grid">{s.fields.map(fieldBox)}</div>}
      </FormPart>
    ) })),
    ...(!isNew && !master.deleting && !master.isOneRow && !master.hasNoState ? [{ id: 'status', name: 'Status', body: (
      <FormPart section={{ name: 'Status', keys: [] }}>
        <Switch
          label="Active"
          description="Turn off to retire this row. It stays in the list as inactive."
          value={row.isActive}
          onChange={(on) => setRow((now) => ({ ...now, isActive: on }))}
        />
      </FormPart>
    ) }] : []),
  ]

  const title = formTitleOf(master, isNew)
  const code = rowNameOf(master, row).trim()
  return (
    <>
    <Dialog isOpen={editing !== null} onOpenChange={(open) => !open && askToClose()} purpose="form"
      width={CARD_WIDTH} maxHeight={CARD_MAX_HEIGHT}>
      <Layout
        header={<DialogHeader title={title} subtitle={!isNew && code ? code : undefined} onOpenChange={(open) => !open && askToClose()} hasDivider />}
        content={
          <LayoutContent>
            <div key={closedCount} className="erp-form-card">
              <nav className="erp-form-parts" aria-label="Parts of the form">
                {parts.map((part) => (
                  <Button key={part.id} label={part.name} variant="ghost" size="sm" onClick={() => showPart(part.id)} />
                ))}
              </nav>
              <div className="erp-form-body">
                {parts.map((part) => <div key={part.id} id={part.id} className="erp-form-part">{part.body}</div>)}
              </div>
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Cancel" variant="secondary" onClick={askToClose} />
              <Button label={isSaving ? 'Saving…' : isNew ? 'Add' : 'Save changes'} variant="primary" isDisabled={isReadingPictures || isSaving} onClick={save} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
    <AskDialog title="Close without saving?" isOpen={isAsking && editing !== null} backLabel="Keep editing" onBack={() => setIsAsking(false)}
      goLabel="Throw changes away" onGo={onClose}>
      What you typed on this card is not saved yet.
    </AskDialog>
    </>
  )
}

/* By box, the words other rows have for the same thing, such as every label type used so far. */
const wordsOffered = (master: Master, rows: MasterRow[]): Record<string, string[]> =>
  Object.fromEntries(master.fields.flatMap(({ key, wordsFrom, offers = [] }) => (wordsFrom ? [[key, inListOrder([...offers, ...wordsFrom.flatMap((from) => valuesInUse(rows, from))])]] : [])))

/* Back, another section or closing the tab ask first while something typed is not saved. */
function useAskBeforeLeaving(hasTyped: boolean, ask: () => void) {
  const latestAsk = useRef(ask)
  useEffect(() => { latestAsk.current = ask })
  useEffect(() => {
    if (!hasTyped) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    const letGo = holdPage(() => latestAsk.current())
    return () => {
      window.removeEventListener('beforeunload', warn)
      letGo()
    }
  }, [hasTyped])
}

/* wide enough for two boxes side by side, never wider than a phone screen less its margins */
const CARD_WIDTH = 'min(960px, calc(100vw - 32px))'
const CARD_MAX_HEIGHT = 'calc(100vh - 64px)'

const partId = (section: FormSection) => `part-${section.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

/* The first part of the card that holds one of these problems. */
function partWithProblem(master: Master, problemKeys: string[]): string {
  const sections = formSectionsOf(master)
  const section = sections.find((s) => (s.isAccessories ? problemKeys.includes(ACCESSORIES_KEY) : s.keys.some((k) => problemKeys.includes(k))))
  return partId(section ?? sections[0])
}

/* To the red box itself: on a phone the start of its part may be a whole screen above it. Accessory lines have no red box of their own. */
function showFirstProblem(master: Master, problemKeys: string[]) {
  const box = document.querySelector<HTMLElement>('dialog[open] .erp-form-card [aria-invalid="true"]')
  if (!box) return showPart(partWithProblem(master, problemKeys))
  box.scrollIntoView({ block: 'center' })
  box.focus({ preventScroll: true })
}

/* The side list jumps the card to a part. */
function showPart(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function FormPart({ section, children }: { section: FormSection; children: ReactNode }) {
  return (
    <section aria-label={section.name} className="erp-form-section">
      <Heading level={3}>{section.name}</Heading>
      {children}
    </section>
  )
}

type ShopAnswers = { values: MasterRow['values']; onChange: (key: string, value: FieldValue) => void }
type ShopsAndAnswers = ShopAnswers & { shops: Shop[] }

/* The brands' own shops as a grid, then the Etsy shops, any other shop and Custom, which belong to no one brand. The shops are those of the Company details page. */
function ShopBoxes({ shops, values, onChange }: ShopsAndAnswers) {
  return (
    <>
      <Text color="secondary">Every shop uses this same SKU. Say Yes where it is sold.</Text>
      <BrandShopGrid shops={shops.filter((shop) => SKU_BRANDS.includes(shop.seller))} values={values} onChange={onChange} />
      <Text color="secondary">Etsy, other shops and Custom, whichever brand the SKU is</Text>
      <div className="erp-form-grid">
        {shopsOfNoBrand(shops).map((shop) => <YesOrNo key={shop.key} shop={shop} values={values} onChange={onChange} />)}
      </div>
    </>
  )
}

/* Platforms down the side, brands across the top; a brand without a shop there has an empty place. */
function BrandShopGrid({ shops, values, onChange }: ShopsAndAnswers) {
  if (shops.length === 0) return null
  const platforms = [...new Set(shops.map((shop) => shop.platform))]
  return (
    <div className="erp-platform-grid-wrap">
      <table className="erp-platform-grid">
        <thead>
          <tr>
            <th scope="col">Platform</th>
            {SKU_BRANDS.map((brand) => <th key={brand} scope="col">{brand}</th>)}
          </tr>
        </thead>
        <tbody>
          {platforms.map((platform) => (
            <tr key={platform}>
              <th scope="row">{platform}</th>
              {SKU_BRANDS.map((brand) => {
                const shop = shops.find((one) => one.seller === brand && one.platform === platform)
                return <td key={brand}>{shop && <YesOrNo shop={shop} values={values} onChange={onChange} isInGrid />}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* A list and not a switch: a shop nobody has answered for stays blank. In the grid its name stands on the sides. */
function YesOrNo({ shop, values, onChange, isInGrid = false }: ShopAnswers & { shop: Shop; isInGrid?: boolean }) {
  return (
    <Selector label={shop.platform === 'Etsy' ? shop.seller : shop.label} isLabelHidden={isInGrid} options={SHOP_ANSWERS} value={String(values[shop.key] ?? '') || null} hasClear
      placeholder="Yes or No" onChange={(answer) => onChange(shop.key, answer ?? '')} />
  )
}
