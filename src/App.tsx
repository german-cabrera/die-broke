import { useEffect } from 'react'

import { ErrorBoundary } from '@/components/error-boundary'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ExperiencesPage } from '@/features/experiences/experiences-page'
import { PlanPage } from '@/features/plan/plan-page'
import { WorkingPlanPage } from '@/features/working/working-plan-page'
import { useLocationHash } from '@/lib/use-location-hash'

function App() {
  // The working copy is where screen changes are tried before they replace
  // the current ones. It has its own address, so both can be open side by side.
  const working = useLocationHash() === 'working'
  useEffect(() => {
    document.title = working ? 'Die Broke · Working' : 'Die Broke'
  }, [working])

  return (
    // The plan is a dashboard, so it gets the width of the screen.
    <main className="mx-auto flex min-h-svh max-w-7xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Die Broke</h1>
          <p className="text-muted-foreground">Plan your money and your experiences together.</p>
        </div>
        <VersionSwitch working={working} />
      </header>
      {working && (
        <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Working copy: changes being tried before they replace Current. It uses the same saved
          plan, so an edit here shows up there too.
        </p>
      )}
      <ErrorBoundary>
        <Tabs defaultValue="plan">
          <TabsList>
            <TabsTrigger value="plan">Plan</TabsTrigger>
            <TabsTrigger value="experiences">Experiences</TabsTrigger>
          </TabsList>
          <TabsContent value="plan">{working ? <WorkingPlanPage /> : <PlanPage />}</TabsContent>
          <TabsContent value="experiences">
            {/* Forms read best in a column, not across the whole screen. */}
            <div className="max-w-2xl">
              <ExperiencesPage />
            </div>
          </TabsContent>
        </Tabs>
      </ErrorBoundary>
      <footer className="text-xs text-muted-foreground">Saved in this browser only.</footer>
    </main>
  )
}

const versions = [
  { href: '#current', label: 'Current', working: false },
  { href: '#working', label: 'Working', working: true },
]

/** Links between the current screens and the working copy. */
function VersionSwitch({ working }: { working: boolean }) {
  return (
    <nav aria-label="Version" className="inline-flex rounded-lg bg-muted p-[3px] text-sm">
      {versions.map((version) => {
        const active = version.working === working
        return (
          <a
            key={version.href}
            href={version.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-md border px-2.5 py-0.5 font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
              active
                ? 'border-input bg-input/30 text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {version.label}
          </a>
        )
      })}
    </nav>
  )
}

export default App
