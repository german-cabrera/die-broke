import { Component, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
}

interface State {
  error: unknown
}

/**
 * Shows a message instead of a blank page when something below it throws
 * while rendering, such as a storage error from a data hook. React needs a
 * class component for this; there's no hook equivalent.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error }
  }

  render() {
    const { error } = this.state
    if (error === null) return this.props.children
    return (
      <div role="alert" className="grid gap-3 rounded-lg border border-destructive/50 p-4">
        <p className="font-medium">Something went wrong.</p>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error ? error.message : String(error)}
        </p>
        <Button variant="outline" className="justify-self-start" onClick={() => location.reload()}>
          Reload
        </Button>
      </div>
    )
  }
}
