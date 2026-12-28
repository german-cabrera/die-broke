import { ErrorBoundary } from '@/components/error-boundary'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ExperiencesPage } from '@/features/experiences/experiences-page'
import { PlanPage } from '@/features/plan/plan-page'

function App() {
  return (
    // The plan is a dashboard, so it gets the width of the screen.
    <main className="mx-auto flex min-h-svh max-w-7xl flex-col gap-6 px-4 py-10">
      <header>
        <h1 className="font-heading text-2xl font-semibold">Die Broke</h1>
        <p className="text-muted-foreground">Plan your money and your experiences together.</p>
      </header>
      <ErrorBoundary>
        <Tabs defaultValue="plan">
          <TabsList>
            <TabsTrigger value="plan">Plan</TabsTrigger>
            <TabsTrigger value="experiences">Experiences</TabsTrigger>
          </TabsList>
          <TabsContent value="plan">
            <PlanPage />
          </TabsContent>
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

export default App
