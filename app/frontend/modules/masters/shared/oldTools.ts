/*
 * Which old-screen tools each list offers inside the ERP (review, 30 Dec: with the switch on, staff must still reach what the new
 * pages have not rebuilt). The ERP opens its own screen or window for them; nothing is done here.
 *
 * Errors: none. Without the ERP, or on a list with no such tool, nothing is offered.
 */
import type { ErpHost, OldTool } from '../../../../database/erpHost.ts'

export type OldToolChoice = { tool: OldTool; label: string; isForAdmin?: boolean }

const OLD_TOOLS: Record<string, OldToolChoice[]> = {
  sku: [
    { tool: 'customSkus', label: 'Custom SKUs: add, edit, fill from look-alikes' },
    { tool: 'customCodes', label: 'Custom-order SKUs' },
    { tool: 'fabricPrinting', label: 'Fabric for printing: add, edit, import' },
  ],
  recipe: [{ tool: 'recipes', label: 'Upload BOMs, seed from the SKUs' }],
  'greige-rfd': [{ tool: 'fabrics', label: 'Fabrics with their products' }],
  vendors: [{ tool: 'printers', label: 'Printers & logins', isForAdmin: true }],
}

export function oldToolsFor(listId: string, host: ErpHost | undefined): OldToolChoice[] {
  if (!host?.openOld) return []
  return (OLD_TOOLS[listId] ?? []).filter((choice) => !choice.isForAdmin || host.user.rights.admin)
}
