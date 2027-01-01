import { ChartSplineIcon, CompassIcon, LockKeyholeIcon } from 'lucide-react'

import { ErrorBoundary } from '@/components/error-boundary'
import { Logo } from '@/components/logo'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LifePage } from '@/features/experiences/life-page'
import { PlanPage } from '@/features/plan/plan-page'

function App() {
  return (
    <Tabs defaultValue="plan" className="min-h-svh gap-0">
      <header className="border-b border-border/70">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
          <h1>
            <Logo />
          </h1>
          <TabsList aria-label="Pages">
            <TabsTrigger value="plan">
              <ChartSplineIcon aria-hidden />
              Plan
            </TabsTrigger>
            <TabsTrigger value="life">
              <CompassIcon aria-hidden />
              Life
            </TabsTrigger>
          </TabsList>
          <p
            className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground"
            title="Everything stays in this browser. Nothing is sent anywhere."
          >
            <LockKeyholeIcon className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Private to this device</span>
          </p>
        </div>
      </header>
      {/* Both tabs are dashboards, so they get the width of the screen. */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-10 sm:px-6">
        <ErrorBoundary>
          <TabsContent value="plan" className="animate-in duration-300 fade-in-0">
            <PlanPage />
          </TabsContent>
          <TabsContent value="life" className="animate-in duration-300 fade-in-0">
            <LifePage />
          </TabsContent>
        </ErrorBoundary>
      </main>
      <footer className="border-t border-border/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <span>Saved in this browser only. A planning tool, not financial advice.</span>
          <span>Inspired by Die With Zero, by Bill Perkins.</span>
        </div>
      </footer>
    </Tabs>
  )
}

export default App
