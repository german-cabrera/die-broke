import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { deleteExperience, saveExperience, useExperiences } from '@/data'
import { formatCents, parseDollars } from '@/lib/money'

function App() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col gap-6 px-4 py-10">
      <header>
        <h1 className="font-heading text-2xl font-semibold">Die Broke</h1>
        <p className="text-muted-foreground">Plan your money and your experiences together.</p>
      </header>
      <AddExperienceForm />
      <ExperienceList />
      <footer className="text-xs text-muted-foreground">Saved in this browser only.</footer>
    </main>
  )
}

function AddExperienceForm() {
  const [title, setTitle] = useState('')
  const [cost, setCost] = useState('')
  const [age, setAge] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const costCents = parseDollars(cost)
    const targetAge = age.trim() === '' ? null : Number(age)
    if (title.trim() === '') return setError('Give it a name.')
    if (costCents === null) return setError('Enter a cost like 4500 or 1,250.50.')
    if (
      targetAge !== null &&
      !(Number.isInteger(targetAge) && targetAge >= 0 && targetAge <= 120)
    ) {
      return setError('Age should be a whole number from 0 to 120.')
    }
    await saveExperience({ title: title.trim(), costCents, targetAge })
    setTitle('')
    setCost('')
    setAge('')
    setError(null)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add an experience</CardTitle>
        <CardDescription>Something you want to do, and roughly what it costs.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="title">Experience</Label>
            <Input
              id="title"
              placeholder="Two weeks in Japan"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="cost">Cost ($)</Label>
              <Input
                id="cost"
                inputMode="decimal"
                placeholder="6,000"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="age">At age (optional)</Label>
              <Input
                id="age"
                inputMode="numeric"
                placeholder="35"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="justify-self-start">
            Add
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function ExperienceList() {
  const experiences = useExperiences()
  if (experiences === undefined) return null

  const totalCents = experiences.reduce((sum, e) => sum + e.costCents, 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your experiences</CardTitle>
        <CardDescription>
          {experiences.length === 0
            ? 'Nothing yet. Add the first one above.'
            : `${experiences.length} planned, ${formatCents(totalCents)} in total.`}
        </CardDescription>
      </CardHeader>
      {experiences.length > 0 && (
        <CardContent>
          <ul className="divide-y">
            {experiences.map((experience) => (
              <li key={experience.id} className="flex items-center justify-between gap-4 py-2">
                <div>
                  <p className="font-medium">{experience.title}</p>
                  <p className="text-muted-foreground">
                    {formatCents(experience.costCents)}
                    {experience.targetAge !== null && ` at age ${experience.targetAge}`}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => deleteExperience(experience.id)}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  )
}

export default App
