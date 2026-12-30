/*
 * One question with two answers: the safe one first, then the one that goes ahead.
 * Bulk edit, the add/edit card and Reload ask with it before anything typed is lost.
 */
import type { ReactNode } from 'react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter, HStack } from '@astryxdesign/core/Layout'
import { Button } from '@astryxdesign/core/Button'

export const ASK_WIDTH = 'min(460px, calc(100vw - 24px))'

export function AskDialog({ title, isOpen, width = ASK_WIDTH, children, backLabel, onBack, goLabel, isGoOff, onGo }: {
  title: string
  isOpen: boolean
  width?: string
  children: ReactNode
  backLabel: string
  onBack: () => void
  goLabel: string
  isGoOff?: boolean
  onGo: () => void
}) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onBack()} purpose="form" width={width}>
      <Layout
        header={<DialogHeader title={title} onOpenChange={(open) => !open && onBack()} hasDivider />}
        content={<LayoutContent>{children}</LayoutContent>}
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label={backLabel} variant="secondary" onClick={onBack} />
              <Button label={goLabel} variant="primary" isDisabled={isGoOff} onClick={onGo} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
