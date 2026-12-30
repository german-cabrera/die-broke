# Die Broke

[![CI](https://github.com/german-cabrera/die-broke/actions/workflows/ci.yml/badge.svg)](https://github.com/german-cabrera/die-broke/actions/workflows/ci.yml)

A personal planner for money and experiences. It shows how the things you want to do in each season of life affect your portfolio, and how much you can safely spend on living.

Inspired by _Die With Zero_ by Bill Perkins (2020). Not affiliated with the book or its author.

**Status:** milestones 1 to 3 of 9 done. You can enter your plan (about you, accounts, income, savings, retirement and other costs) and your experiences, all saved in your browser. What you live on is worked out from your income and savings, so there are no expenses to list, and a paycheck view shows how: gross pay, 401(k) savings, taxes, take-home pay, other savings. Returns and raises are entered before inflation, the way they're quoted, with typical returns filled in. The plan is a dashboard built around your number: what you need when you retire, next to what you're on pace for, what you could spend a month once retired, and what's left at the end, each opening into its details in today's dollars and the dollars of its year. Balances are shown in each year's own dollars, as your statements will show them; spending is in today's dollars, and the retirement form shows what it will cost then. A chart you can move along year by year draws the climb to your number: your balance split into what you have, what you save and what it grows, with milestones on the way, and retirement at a glance beside it, on a scale of its own. A card shows how each year adds up, and a year-by-year table below has every number behind the chart. What moves your plan shows what you could spend a month once retired if you retired a couple of years sooner or later, the earliest you could retire on what you plan to spend, and what returns a point lower or higher, or saving a little more, would change. The plan itself opens in a panel, and each edit shows how far it moved the numbers. The Life tab puts your whole life on one timeline: your money from now to the end of your plan, and below it the seasons of your life, 5 years at a time until 50 and a decade after, suggested from your age, with your experiences placed in them. Each experience has its cost, once or every year, how physical it is, who it's with, its priority and status, and a rating once it's done. Pick one to see your money without it and what it does to your retirement: how much less you'd retire with, or how much more you'd need, and how many weeks of work it takes. Your plan's numbers stay pinned above, and each change shows how far it moved them. Next up: window alerts. See [Roadmap](#roadmap).

## The idea

- Money is a means to experiences, not the goal. The aim is to get the most out of life, not to die with the most money.
- Experiences pay a "memory dividend", so having them earlier is worth more.
- Life splits into seasons of 5 to 10 years (the book calls them time buckets), and some experiences only fit certain windows of health, age and free time.
- Net worth should peak at some point and then be spent down on purpose, with a safety cushion so you never run out.
- The app answers "What can I safely spend on living, and when?" rather than "Am I saving enough?"

## Planned features

- **Life timeline:** an age axis split into seasons, experiences placed in them, and the net-worth curve above.
- **Experience cards:** cost, one-off or recurring, target season or age, physical intensity, who it's with, priority, status and rating.
- **Spend-down projection:** accounts, savings, returns, income, a retirement age and retirement spending, projected to a chosen end age and aiming near zero.
- **Impact panel:** how each experience changes your net-worth peak, retirement date and ending balance, plus how many hours of work it costs.
- **What moves your plan:** what retiring a year sooner or later would let you spend, the earliest you could retire on what you plan to spend, and what saving more or returns a point lower or higher would change. It points out the lever that matters most.
- **Spendable:** how much more you could spend every year, or this year alone, while staying above your safety cushion and reaching your target. It's shown with the return it assumes.
- **Window alerts:** a season is closing, or a physical experience is drifting past your expected high-energy years.
- **Leftover-money warning:** money projected to be unspent at death.
- **Scenarios:** what-if changes (experiences switched off or moved) compared side by side.
- **Where you could retire:** countries ranked by the age you could retire there, with your number in each. Prices come from the World Bank's price levels by country, raised for what living there as an expat costs. Country averages only, not cities.
- **Export/import:** the whole plan as a JSON file, for backups and later migration.

## Tech stack

- **TypeScript** throughout
- **React + Vite**: a single-page app, installable as a PWA (`vite-plugin-pwa`)
- **Tailwind CSS + shadcn/ui** for styling and components
- **Custom SVG** for the net-worth chart and the life timeline
- **React Hook Form + Zod** for forms and validation
- **Dexie** (IndexedDB) for storage in the browser
- **Zustand** for the what-if sandbox
- **Vitest** for tests
- **Oxlint** for linting, including the architecture import rules, and **Prettier** for formatting
- **Husky**, **lint-staged** and **commitlint** for git hooks: staged files are formatted and linted, and commit messages are checked, on every commit

Added later, when hosting: **Supabase** (Postgres, login, row-level security), **TanStack Query**, and **Cloudflare Pages**.

## Architecture

The app runs locally first: everything runs in the browser and data stays on your machine.

```
src/
  engine/      projection math: pure TypeScript, no React or storage imports
  data/        all storage code; screens use only the hooks exported here
  features/    screens, one folder per area (plan, experiences)
  components/  shared UI; components/ui holds the shadcn/ui components
  lib/         small helpers: money, percents, form field parsing, a few hooks
```

### Rules

- Screens never touch storage directly. They call hooks in `src/data` (`useExperiences()`, `saveExperience()`), so storage can be swapped without changing screens.
- The engine is pure: the same inputs always give the same outputs, with no React, Dexie or network code.
- Money is stored as integer cents.
- Projections are in today's dollars (adjusted for inflation). Rates are entered before inflation, and the engine takes it out.
- Every record has an app-generated UUID and a `userId` (a fixed local id for now), so moving to Supabase needs no reshaping.
- What-if changes live in Zustand and never touch saved data unless saved as a scenario.

## Projection engine

`src/engine` is pure TypeScript: a plan goes in, and yearly rows and a summary come out. The full model, with formulas, a worked example and its limitations, is in **[docs/engine.md](docs/engine.md)**.

- **Accounts:** each account is tracked separately and grows at its own return, after inflation. Your home isn't counted. Balances are also reported as pre-tax (401k), Roth and taxable.
- **Savings first:** you say what you save into each account, as a share of an income (a 401k with an employer match, say) or a fixed amount. 401k savings come out of pay before tax; the rest come out of take-home pay. Whatever take-home pay is left is what you live on, so you never list your expenses.
- **Inflation and raises:** returns and raises are entered before inflation and turned into after-inflation rates. Each income has a yearly raise; blank keeps up with inflation, like Social Security, and 0 makes a pension without cost-of-living increases lose value.
- **Retirement:** at your retirement age, salaries and savings set to end then stop, and you live on your retirement spending: by default, what you lived on just before.
- **Cash flow:** other costs and experiences are paid on top of what you live on, out of your accounts. A shortfall is withdrawn: cash, then brokerage, then 401k (taxed as it comes out), then Roth. A surplus, such as Social Security beyond what you spend, goes to your leftover account (checking by default).
- **Timing:** year by year from your current age to your end age. Returns are earned on each account's start-of-year balance plus half the year's flows, and a negative balance earns nothing.
- **Taxes:** one flat effective rate, on income after pre-tax contributions and on 401k withdrawals.
- **Outputs:** the balance at each age, the peak and its age, the age money runs out (if it does), the first year below the safety cushion (the floor, in code), and the ending balance.
- **Spendable:** a binary search for the largest extra spending, every year or this year only, that stays above the safety cushion and ends at or above the target. Negative means you'd need to cut.
- **Your number:** the least you need when you retire, in today's dollars, to stay above the cushion and end at the target, and the most you could spend a year once retired.
- **Earliest retirement:** the first age you could retire on a given spending and stay on track, tried one age at a time.
- **Impact of an experience:** the plan run with and without it. The difference in the ending balance includes the growth that money would have earned.
- **Later:** Monte Carlo in a Web Worker, real tax rules, early-withdrawal penalties, contribution limits and required withdrawals.

## Data model

The Zod schemas in `src/data/schemas.ts` define every record, and every write is checked against them. Each record also has `id`, `userId`, `createdAt` and `updatedAt`.

- **profile** (one per user): birth date, end age, retirement age, retirement spending (blank keeps what you lived on before retiring), safety cushion (`floorCents`), target ending balance, tax rate, inflation, the last age of your high-energy years (60 to start)
- **accounts:** name, type (cash, brokerage, 401k, Roth, home), balance, expected return before inflation
- **contributions:** the account it goes into, then either a share of an income plus an employer share, or a fixed yearly amount (entered per month) with a start age and an end age or "at retirement"
- **income:** name, yearly amount before tax in today's dollars, start age, end age or "at retirement", yearly raise before inflation (blank keeps up with inflation) (salary, Social Security, pension)
- **spending** (shown as Other costs): costs on top of what you live on, like college or a car. Name, kind (survival or lifestyle), yearly amount, start age, end age
- **seasons:** name, start age, end age. Seasons don't overlap.
- **experiences:** title, cost in today's dollars (each year's, if yearly), once or yearly, when (a season, an age or ages, or someday), physical intensity (1–5), who it's with, priority (must, want, maybe), status (idea, planned, booked, done), rating (1–5, once done)
- **scenarios:** a name plus its changes, stored as JSON

## Roadmap

- [x] 1. Set up the app: Vite, Tailwind, shadcn/ui, and Dexie storage in `src/data`
- [x] 2. Projection engine, with hand-checked tests
- [x] 3. Your plan: profile, accounts, income and savings forms, and a plan page built around your number
- [ ] 4. Seasons, experiences and the life timeline, with what each experience costs you
- [ ] 5. What moves your plan: retiring sooner or later, saving more, and returns, with the earliest you could retire
- [ ] 6. Spendable, and side-by-side scenarios
- [ ] 7. Hosting: JSON export and import, Supabase with login, `src/data` rebuilt on Supabase + TanStack Query, deploy to Cloudflare Pages, install on phone
- [ ] 8. Where you could retire: your number and retirement age in each country
- [ ] 9. Polish

**Later**

- **Tax rate estimator:** suggests your effective rate from filing status, state and income, using the current year's brackets.
- **Tracking over time:** balances entered with a date, rolled forward from the last entry, with a history.
- **Prices below country level:** cities abroad, and US states and metro areas from the BEA's regional price parities.
- **Real tax model:** yearly brackets and deductions, capital gains on brokerage accounts, Social Security tax, the 10% penalty before 59½, contribution limits and required withdrawals.
- **Monte Carlo:** many runs with random returns, in a Web Worker, so "spendable" can come with a probability.

## Getting started

Requires Node.js 22 (see `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (Vitest)
npm run typecheck    # TypeScript, no build
npm run lint         # Oxlint; fails on warnings too
npm run format       # Prettier; format:check only reports
npm run build        # production build in dist/
```

## Before opening to others

- Turn on sign-ups, and add a landing page, a privacy policy and a disclaimer.
- Move Supabase to the paid plan; free projects pause when idle.

## Disclaimer

A personal project for planning and exploration. Not financial advice.
