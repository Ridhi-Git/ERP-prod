/*
 * A platform's name in its own colour, for the table's Platforms column and the side panel.
 *
 * Errors: nothing here saves or fails.
 */
export function PlatformChip({ name }: { name: string }) {
  return <span className="erp-platform-chip" data-platform={name}>{name}</span>
}
