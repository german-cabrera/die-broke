import { cva } from 'class-variance-authority'

// Kept apart from tabs.tsx so that file exports only components,
// which React Fast Refresh needs to hot-reload it.
export const tabsListVariants = cva(
  'group/tabs-list inline-flex w-fit items-center justify-center gap-0.5 rounded-full p-1 text-muted-foreground group-data-horizontal/tabs:h-10 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none',
  {
    variants: {
      variant: {
        default: 'border border-border bg-foreground/[0.03]',
        line: 'gap-1 bg-transparent',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)
