import { Dialog } from 'radix-ui'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'

interface EditPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pixels from the top of the screen: the panel opens below the banner, so the banner stays in view. */
  top: number
  /** The changes in words, announced to screen readers as they happen. */
  changes: string
  children: ReactNode
}

/**
 * Where the plan is edited: a panel that slides in from the right over a
 * light veil, below the banner. Clicking the veil, Escape or Done closes it.
 */
export function EditPanel({ open, onOpenChange, top, changes, children }: EditPanelProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="fixed inset-x-0 bottom-0 z-40 bg-background/40 backdrop-blur-[1px] data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in"
          style={{ top }}
        />
        <Dialog.Content
          className="fixed right-0 bottom-0 z-40 flex w-full flex-col border-l bg-background shadow-2xl duration-300 ease-out outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right sm:max-w-xl"
          style={{ top }}
        >
          <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div className="grid gap-0.5">
              <Dialog.Title className="font-heading text-lg font-semibold">Your plan</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">
                Save a change and watch the numbers above move.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button>Done</Button>
            </Dialog.Close>
          </header>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
          <p className="sr-only" aria-live="polite">
            {changes}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
