/*
 * The Download for Excel button of a list that also takes a filled sheet back (Ravi, 25 Dec: the import
 * goes in a drop-down under Download for Excel). A picked file only opens its review; nothing is saved here.
 */
import { useRef } from 'react'
import { DropdownMenu, DropdownMenuItem } from '@astryxdesign/core/DropdownMenu'
import { Icon } from '@astryxdesign/core/Icon'
import { ArrowDownTrayIcon, ArrowUpTrayIcon } from '@heroicons/react/24/outline'

/* `canEdit` is false until the rows are up, when a line could not be checked against them. */
export function ExcelMenu({ canEdit, onDownload, onImport }: { canEdit: boolean; onDownload: () => void; onImport: (file: File) => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  return (
    <>
      <DropdownMenu button={{ label: 'Download for Excel', className: 'erp-button-excel', icon: <Icon icon={ArrowDownTrayIcon} size="sm" color="inherit" /> }}>
        <DropdownMenuItem icon={ArrowDownTrayIcon} label="Download this list" onClick={onDownload} />
        <DropdownMenuItem icon={ArrowUpTrayIcon} label="Import from Excel" isDisabled={!canEdit} onClick={() => fileInput.current?.click()} />
      </DropdownMenu>
      {/* emptied after each pick, so the same file can be picked again once it is put right */}
      <input ref={fileInput} type="file" accept=".xlsx,.csv" aria-label="Filled Excel sheet" hidden
        onChange={(e) => { const file = e.target.files?.[0]; if (file) onImport(file); e.target.value = '' }} />
    </>
  )
}
