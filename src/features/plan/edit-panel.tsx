import { Settings2Icon } from 'lucide-react'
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
          className="fixed right-0 bottom-0 z-40 flex w-full flex-col border-l bg-background shadow-[-24px_0_64px_-16px_oklch(0_0_0/55%)] duration-300 ease-out outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right sm:max-w-xl"
          style={{ top }}
        >
          <header className="flex items-center justify-between gap-4 border-b bg-card/60 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-brand/10 text-brand shadow-[inset_0_1px_0_0_oklch(1_0_0/6%)]">
                <Settings2Icon className="size-4" aria-hidden />
              </span>
              <div className="grid min-w-0 gap-0.5">
                <Dialog.Title className="font-heading text-lg leading-tight font-semibold tracking-tight">
                  Your plan
                </Dialog.Title>
                <Dialog.Description className="text-sm text-muted-foreground">
                  Save a change and watch the numbers above move.
                </Dialog.Description>
              </div>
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
