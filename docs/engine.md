# Projection engine

The engine turns a plan (your accounts, savings, income, retirement age and experiences) into a year-by-year projection, and answers two questions on top of it: how much more could I spend, and what does one experience really cost? It lives in `src/engine`, and it's pure TypeScript: no screens, storage or network, and the same inputs always give the same outputs.

```ts
runProjection(plan) // yearly rows + summary
spendableEveryYear(plan) // most you could add to spending every year
spendableThisYear(plan) // most you could spend extra this year only
spendableInRetirement(plan) // most you could spend a year once retired
retirementNeed(plan) // your number: the least you need when you retire
impactOf(plan, experienceId) // the plan with and without one experience
```

## Units

- **Money** is integer cents of **today's dollars**. Nothing is inflated, so a $6,000 trip at 60 means $6,000 of today's spending power.
- **Rates** are yearly fractions, entered **before inflation**, the way they're quoted: `0.1` means 10%. The engine takes inflation out of returns and raises itself (see [Inflation and raises](#inflation-and-raises)).
- **Ages** are whole years. A projection covers every age from `startAge` (this year) to `endAge`, inclusive.

## Entering your numbers

- **Income:** gross, before tax and anything else comes out of your paycheck, in today's dollars. A salary usually ends when you retire, and the engine can end it there for you.
- **Raise:** each income's yearly raise, before inflation. Leave it blank to keep up with inflation, like Social Security; use 0 for a pension with no cost-of-living increase.
- **Expected return:** each account's yearly return, before inflation. New accounts start at 10% if invested (about the S&P 500's long-run average) and 0% for cash (what checking pays).
- **Inflation:** one rate for the whole plan, 3% to start, about the long-run US average.
- **Retirement age:** the first age you're retired. Before it, the engine works out what you live on from your pay and your savings; from it, you live on your retirement spending.
- **Tax rate:** your effective rate, which is last year's total tax (federal, state and FICA) ÷ gross income. Your deductions are already in it, because they lowered that tax. For example, $100,000 of salary with a $22,550 total tax bill gives 22.55%.
- **Your 401k:** add it under Savings as a share of your salary: your share (say 10%) and your employer's match (say 4%). Your share comes out before tax.
- **Roth, brokerage or regular savings:** add them under Savings too, as a share of an income or a fixed amount per month. They come out of take-home pay.
- **What you live on:** nothing to enter while you work. It's the take-home pay your savings leave, paycheck deductions like health insurance included.
- **Retirement spending:** what you'll live on each year once retired. Leave it out to keep living on what you did in your last working year.
- **Other costs:** only things outside what you live on, like college or a car. They're paid on top, from your accounts.
- **Experiences:** paid on top too, in today's dollars, in the years they happen. One placed in a season, rather than at an age, counts in the season's middle year (the earlier of two), or every year of it if it's yearly. Experiences for someday, or already done, aren't counted. `experienceYears` in `src/data` does this, for the projection and the chart alike.

A rate measured during your working years overstates tax in retirement. The standard deduction covers more of a smaller income, and FICA doesn't apply to pensions or Social Security. So until the engine models taxes properly, retirement results lean slightly conservative.

## One year

Each account is tracked separately. Every year follows the same steps:

```
pre-tax    = your contributions to 401k accounts
post-tax   = your contributions to every other account
tax        = round(max(income − pre-tax, 0) × taxRate)
take-home  = income − pre-tax − tax
living     = max(take-home − post-tax, 0)          while working
           = retirement spending                   once retired
leftover   = take-home − post-tax − living − other costs − experiences
```

- **Contributions** go into their accounts, with any employer match on top.
- **Living money** while working is whatever your savings leave. Once retired, it's your retirement spending, or by default what you lived on in your last working year. A salary or a savings amount set to end at retirement stops the year before your retirement age.
- **A positive leftover** goes to your leftover account. While working it's never positive, because living money takes the rest.
- **A negative leftover** is a shortfall, withdrawn from your accounts in order: cash, then brokerage, then 401k, then Roth. 401k money is taxed as it comes out, so it takes `needed ÷ (1 − taxRate)` to net what's needed, and the difference counts as tax. Whatever no account can cover takes the leftover account below zero. While working, the shortfall is your other costs and experiences: they come out of your accounts, not your paycheck.
- **Each account grows** at its own return after inflation: `growth = round(max(start + flows / 2, 0) × real return)`, where flows is everything put into or taken out of that account this year.

The next year starts where this one ended. Each amount is rounded to the cent as it's computed, so every row adds up exactly.

The worked examples here set inflation to 0, so every rate is used as given.

**A worked year.** At 35 you have $250,000 in a brokerage account earning 5%, a $90,000 salary taxed at 22%, and you plan to retire at 55. You put $12,000 a year into the brokerage account, and you take an $8,000 trip. With no cash account, the trip is withdrawn from the brokerage account:

```
tax        = 90,000 × 0.22                       = 19,800
take-home  = 90,000 − 19,800                     = 70,200
living     = 70,200 − 12,000                     = 58,200
leftover   = 70,200 − 12,000 − 58,200 − 8,000    = −8,000
flows      = 12,000 − 8,000                      =  4,000
growth     = (250,000 + 4,000 / 2) × 0.05        = 12,600
end        = 250,000 + 4,000 + 12,600            = 266,600
```

You live on $58,200 without listing a single expense. The trip shows up as money out of your accounts, which is what the app measures.

**The same year with a 401k.** Now you also put 10% of your salary into a new 401k earning 5%, and your employer adds 4%:

```
pre-tax    = 90,000 × 0.10                       =  9,000
employer   = 90,000 × 0.04                       =  3,600
tax        = (90,000 − 9,000) × 0.22             = 17,820
take-home  = 90,000 − 9,000 − 17,820             = 63,180
living     = 63,180 − 12,000                     = 51,180
leftover   = 63,180 − 12,000 − 51,180 − 8,000    = −8,000

brokerage  = 266,600, as before
401k       = 12,600 + (12,600 / 2) × 0.05        =  12,915
end        = 266,600 + 12,915                    = 279,515
```

The 401k adds $12,915 to your accounts but lowers what you live on by only $7,020: the $9,000 you put in, minus the $1,980 of tax you don't pay this year. The $3,600 match costs you nothing. The $12,915 is pre-tax money: its tax is paid when it comes out.

**Retiring.** At 55 the salary, the 401k savings and the $12,000 a year stop. With no retirement spending set, you keep living on $51,180 a year, now withdrawn from your accounts: brokerage first, then the 401k.

Tests in `projection.test.ts` run both examples, so this document and the code can't drift apart.

## Inflation and raises

Results stay in today's dollars, so the engine turns each rate entered before inflation into one after it:

```
real rate = (1 + rate) ÷ (1 + inflation) − 1
```

It's not just the rate minus inflation: a dollar earning 10% is worth $1.10 a year later, which buys what $1.10 ÷ 1.03 buys today. The result is rounded to 12 decimals to clear floating-point noise, so 8.15% with 3% inflation is exactly 5% (`realRate` in the code).

- **Returns:** $100,000 at 10% with 3% inflation grows by 1.10 ÷ 1.03 − 1 = 6.796%, or $6,796.12 of today's dollars in a year. Cash at 0% loses $291.26 of every $10,000.
- **Raises:** each income is `amount × (1 + real raise) ^ years`, counted from its first projected year: its start age, or now if it has already started. A $100,000 salary with 5% raises and 3% inflation is $101,941.75 next year and $103,921.20 the year after. Each year is worked out from the amount you entered, so rounding never builds up.
- **Blank raise:** the income keeps up with inflation, so it's flat in today's dollars.
- **A 0% raise:** the income loses value. A $20,000 pension with no cost-of-living increase is worth $19,417.48 of today's dollars in its second year.
- **Savings as a share of an income** grow with it. Fixed savings, other costs, experiences and retirement spending stay flat in today's dollars: they keep up with inflation.

Tests in `projection.test.ts` run these examples too.

### Future dollars

The app can also show a projection in future dollars: what each year's amounts will actually say. `inFutureDollars(projection, plan)` restates the rows for that, and the engine itself still works in today's dollars.

- **Each year's Start and flows** grow by `(1 + inflation) ^ years from now`. **Its End**, a year later, grows by one more year: the end of age 36 is the start of age 37. So each Start still equals the year before's End.
- **Growth** is whatever makes the row add up, so it's the growth a statement would show, inflation included. $100,000 at 3% with 3% inflation is flat in today's dollars, but reads $103,000, $106,090 and $109,272.70 at the ends of the next three years. Cash at 0% reads the same amount every year.
- **The peak and ending balance** are found again in future dollars, where the peak usually comes later. When the money runs out, or falls below the safety cushion, doesn't change.
- **The safety cushion and target** are measured at the end of a year, like the balance. Experience costs are converted for the year they're paid. Spendable stays in today's dollars.

Tests in `dollars.test.ts` run these examples.

## Accounts

- **Account types and how they're taxed:** cash and brokerage money is already taxed; 401k (or traditional IRA) money is pre-tax, taxed when it comes out; Roth money is never taxed again. Each row reports end balances grouped this way (`endByTaxCents`), so you can see how much of your portfolio is pre-tax.
- **Your home is left out.** You can't spend it without selling it, so it's never counted or withdrawn.
- **The leftover account** takes any surplus, such as Social Security that's more than you spend, and is where an uncovered shortfall shows. It's your first cash account, otherwise your first brokerage account. With neither, the engine adds an empty cash account that keeps up with inflation, 0% after it (`UNASSIGNED_CASH_ID`).
- **The average return** (`expectedReturn`, shown next to spendable) weights each account's return before inflation by its starting balance. For example, $100,000 of cash at 0% plus $300,000 invested at 8% gives 6%. If every balance is zero, it's the plain average; with no accounts, it's 0%.

## Assumptions, and why

- **Savings first.** You say what you save into each account, which is how paychecks and savings plans actually work, and the rest of your take-home pay is what you live on. Most people know what they save far better than what they spend, and leaving something out errs on the cautious side: unlisted savings count as spent, not saved.
- **Rates before inflation, results after it.** Returns and raises are quoted before inflation, so that's how they're entered; results in today's dollars are what you can compare with your life now.
- **Amounts are today's dollars, and raises start now.** An income that started years ago isn't raised for those years: the amount you enter is what it is today.
- **Retirement spending defaults to what you live on just before retiring.** It's the simplest honest guess, and you can set your own. Spending often falls with age; a curve for that is a later option.
- **Other costs and experiences are on top.** They're the choices the app is for, so their cost always shows up in your balances, even while you're working.
- **A fixed withdrawal order.** Already-taxed money first, Roth last, which is the conventional default and keeps the tax-free money growing longest.
- **Cash flows happen through the year.** Growth is earned on the start-of-year balance plus half the year's flows. Counting it all at the start of the year overstates growth for savers, and counting it all at the end overstates it for retirees, so the middle is the honest default.
- **One flat tax rate, on income and on 401k withdrawals.** Pre-tax contributions lower the income it applies to. With a flat rate, a 401k and a Roth still end up worth the same: `S × growth × (1 − t)` either way. What changes is when the tax shows up, which is why pre-tax balances are reported separately.
- **Employer money is added untaxed.** In a 401k it's taxed when it comes out. A match into a Roth account is never taxed, which is slightly optimistic, but rare.
- **A negative balance earns nothing.** The engine doesn't model debt. A balance below zero is a warning that the plan runs short, and by how much.

## Outputs

`runProjection` returns one row per year, totalled across your counted accounts:

- `age`, `startCents`, `incomeCents`, `taxesCents`, `growthCents`, `endCents`
- `incomeTaxCents`: the part of `taxesCents` that's on income, as a paycheck shows it; the rest is tax on 401k withdrawals
- `livingCents`: what you live on; `spendingCents`: other costs; `experiencesCents`
- `preTaxContributionsCents`, `postTaxContributionsCents`, `employerContributionsCents`
- `leftoverCents`: positive is saved, negative is a shortfall; never positive while working
- `withdrawalsCents`: taken out of accounts to cover a shortfall, including the tax on 401k money
- `accountEndCents`: each account's end balance, by id; `endByTaxCents`: end balances as pre-tax, Roth and taxable
- `extraSpendingCents`: hypothetical extra spending, used by the spendable search; 0 in a normal run

Every row satisfies `end = start + growth + income + employer − taxes − living − other costs − experiences − extra`. Your own contributions and withdrawals only move money between your pay and your accounts.

It also returns `startByTaxCents`, today's balances grouped the same way as `endByTaxCents`, before the first year runs. `afterTaxCents(byTax, taxRate)` says what grouped balances would be worth after tax: pre-tax money at `1 − taxRate`, Roth and taxable money in full.

It also returns a summary:

- **`peak`:** the highest end-of-year balance, and the age it happens at
- **`depletionAge`:** the first age that ends below zero, or `null` if the money lasts
- **`floorBreachAge`:** the first age that ends below your floor (the app calls it your safety cushion), or `null`
- **`endingCents`:** the balance at the end of `endAge`
- **`onTrack`:** true when no year ends below the floor and the ending meets your target

Balances, the floor and the target all count pre-tax money in full, before the tax it still owes.

## Spendable

`spendableEveryYear` finds the largest amount you could add to spending in every year and still be on track. `spendableThisYear` does the same for a single extra amount this year. A negative answer means you'd need to cut that much.

They work by binary search. More spending never raises a balance, so there's a boundary: every amount below it keeps you on track, and every amount above it doesn't. The search starts with one amount on each side, then repeatedly tries the middle and keeps the half that still contains the boundary, until the two are one cent apart. That takes about 50 projections and gives the exact answer: the tests check that one more cent knocks the plan off track.

For example, $30,000 with no growth over three years gives $10,000 a year, or $30,000 this year. Add a $5,000 floor and $30,000 of income arriving at 32, and the answer every year is only $2,500. The floor at 31 is the limit, even though the total would allow much more.

**It's only as safe as the return it assumes.** Every account earns exactly its expected return every year, so the app shows this number alongside that return ("Assumes 9% a year before inflation"), not as a guarantee.

`spendableInRetirement` asks the retirement question instead: the most you could spend a year once retired, in place of your retirement spending, and stay on track. It uses the same search, from zero up. For example, $30,000 with no growth, one working year with nothing coming in and two retired years, gives $15,000 a year. A $4,000 cushion makes it $13,000. If a working year is already below the cushion, no retirement spending fixes it, so the answer is null.

## Your number

`retirementNeed` finds the least you need when you retire, in today's dollars, for every retired year to end at or above the safety cushion and the plan to end at or above the target. If you're retired already, it's what you need now.

It runs the projection with `balanceAtRetirementCents`, which sets the total at the start of retirement and keeps each account's share of what you're on pace for. If there's nothing to take shares from, it all goes to the leftover account. It then searches for the smallest total that works, to the cent. Everything before retirement stays as planned. After it, retirement spending, incomes such as Social Security, other costs, experiences and tax on 401k withdrawals all count. The mix matters: money in a 401k needs more, because withdrawals are taxed.

It also returns `path`, the balance at the end of each year with exactly that much: it starts at your number and comes down to your target. The chart draws it as the "enough" line, so the gap between it and your projected balance is money you'd never spend.

For example, two retired years at $10,000 with no growth need $20,000, or $25,000 with a $5,000 cushion. At 10% growth, the year's withdrawal comes out over the year, so growth is earned on the start minus half of it: end at 31 = N − $10,000 + (N − $5,000) × 10%, and the same again at 32. Ending at zero or more needs N ≥ $18,223.14. From a 401k at a 20% tax rate, each $10,000 takes $12,500, so you need $25,000.

## Earliest retirement

`earliestRetirementAge` finds the earliest age you could retire on a given yearly spending and stay on track: no year below the cushion, and an ending at or above the target. It tries each age in turn, starting with retiring this year, one projection each, and returns the first that works, or null if none through the end of the plan does. Salaries and savings set to end at retirement stop at the age tried; everything else stays as planned.

The spending is passed in, not left to follow what you lived on before retiring, so every age is measured against the same amount. The plan page passes what you plan to spend, and also asks with returns a point lower or higher, or with a little more saved.

For example, $10,000 in cash with no growth, from 30 to 33, earning $20,000 a year and saving $10,000 of it until retiring. On $10,000 a year, retiring at 31 leaves $20,000 for three years, which falls short, and retiring at 32 leaves $30,000 for two, so the answer is 32. A $15,000 cushion moves it to 33.

Near a tipping point a year makes a large difference. If what you have at retirement is close to what its growth can pay out each year, one more year of saving and growth can tip the balance from slowly shrinking to slowly growing, and decades of compounding turn that into "runs out" against "lasts". The page shows what you could spend at each nearby age, which changes gradually, rather than only whether the money lasts.

## Impact of an experience

`impactOf` runs the plan with and without one experience:

- **`paidCents`:** what you pay for it, adding up every year it happens inside the plan
- **`endingCostCents`:** how much lower your ending balance is. This is usually more than you paid, because the money would have kept growing. A $6,000 trip at 30 with $100,000 earning 5% costs $6,457.50 by 31.
- **`peakCostCents`:** how much lower your peak is. It's zero if the experience comes after the peak.

## Limitations

- **Returns are fixed.** Real markets vary, and a bad decade early in retirement hurts more than the average suggests. Monte Carlo (many runs with random returns) is planned.
- **Taxes are one flat rate.** Deductions only count through the rate you measured, so changes to them (or to your income, as in retirement) aren't reflected. There are no brackets, capital gains, tax on brokerage growth or Social Security rules, so a Roth and a 401k end up worth the same.
- **No retirement-account rules yet:** no 10% penalty for withdrawing before 59½, no contribution limits and no required minimum withdrawals.
- **The withdrawal order is fixed,** and the floor and target don't yet subtract the tax pre-tax money still owes.
- **The home never becomes money,** even if you'd sell or downsize.
- **Living money while working is what your savings leave.** A raise is all spent unless your savings rise too: a share of income rises with it, a fixed amount doesn't.
- **Retirement spending is one flat amount** for every retired year, unless you add other costs.
- **One inflation rate for everything.** Incomes can beat or trail it through their raises, but everything else keeps up with it exactly. Healthcare that rises faster than inflation, for example, isn't modeled.
- **Steps are yearly,** with no annuities, Social Security claiming choices or gifting.

## Checking it against a spreadsheet

For a plan with one cash or brokerage account, a fixed amount saved into it, and a retirement age, make one row per age with these columns, in dollars:

```
Age | Start | Income | Tax | Saved | Living | Other | Experiences | Leftover | Growth | End
Tax      = ROUND(Income * TaxRate, 2)
Living   = MAX(Income - Tax - Saved, 0) while working, your retirement spending after
Leftover = Income - Tax - Saved - Living - Other - Experiences
Growth   = ROUND(MAX(Start + (Saved + Leftover) / 2, 0) * Real, 2)   with Real = (1 + Return) / (1 + Inflation) - 1
End      = Start + Saved + Leftover + Growth   (next row's Start = this row's End)
```

With more accounts, give each account its own Start, Flows, Growth and End columns, using the steps in [One year](#one-year). The app's year-by-year table shows the totals to compare against. If the numbers match, add that plan as a test in `src/engine` so it stays checked.

## Code map

- `types.ts`: the plan, rows and summary types
- `projection.ts`: `runProjection`, `realRate`, `leftoverAccount`, `averageReturn`, `afterTaxCents`
- `dollars.ts`: `inFutureDollars`, `inflationFactor`, `toFutureCents`
- `spendable.ts`: the spendable searches, every year, this year and in retirement
- `number.ts`: `retirementNeed`, your number
- `earliest.ts`: `earliestRetirementAge`
- `impact.ts`: `impactOf`
- `index.ts`: the public API; import from `@/engine` only
- `*.test.ts`: tests, with `test/plan.ts` helpers for building plans
