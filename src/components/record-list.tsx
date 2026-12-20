import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface RecordListProps<T extends { id: string }> {
  title: string
  description: string
  /** undefined while loading. */
  items: T[] | undefined
  emptyText: string
  addLabel: string
  /** The two lines shown for each item. */
  describe: (item: T) => { primary: string; secondary: string }
  /** The add form (no item) or edit form; it calls close when done or cancelled. */
  renderForm: (item: T | undefined, close: () => void) => ReactNode
  onDelete: (id: string) => Promise<void>
  /** Shown at the bottom of the card, below the add button. */
  footer?: ReactNode
}

const NEW = 'new'

/** A card listing saved records, with add, edit and delete. One form is open at a time. */
export function RecordList<T extends { id: string }>({
  title,
  description,
  items,
  emptyText,
  addLabel,
  describe,
  renderForm,
  onDelete,
  footer,
}: RecordListProps<T>) {
  // The id of the item being edited, NEW when adding, or null.
  const [editing, setEditing] = useState<string | null>(null)
  const close = () => setEditing(null)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {items === undefined ? null : items.length === 0 && editing !== NEW ? (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="divide-y">
            {items.map((item) =>
              editing === item.id ? (
                <li key={item.id} className="py-3">
                  {renderForm(item, close)}
                </li>
              ) : (
                <li key={item.id} className="flex items-center justify-between gap-4 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{describe(item).primary}</p>
                    <p className="text-sm text-muted-foreground">{describe(item).secondary}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(item.id)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onDelete(item.id)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
        {editing === NEW ? (
          renderForm(undefined, close)
        ) : (
          <Button variant="outline" className="justify-self-start" onClick={() => setEditing(NEW)}>
            {addLabel}
          </Button>
        )}
        {footer}
      </CardContent>
    </Card>
  )
}
