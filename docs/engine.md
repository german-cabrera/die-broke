# Projection engine

The engine turns a plan (your accounts, contributions, income, spending and experiences) into a year-by-year projection, and answers two questions on top of it: how much more could I spend, and what does one experience really cost? It lives in `src/engine`, and it's pure TypeScript: no screens, storage or network, and the same inputs always give the same outputs.

```ts
runProjection(plan) // yearly rows + summary
spendableEveryYear(plan) // most you could add to spending every year
spendableThisYear(plan) // most you could spend extra this year only
impactOf(plan, experienceId) // the plan with and without one experience
```

## Units

- **Money** is integer cents of **today's dollars**. Nothing is inflated, so a $6,000 trip at 60 means $6,000 of today's spending power.
- **Rates** are yearly fractions after inflation ("real"): `0.05` means 5% above inflation.
- **Ages** are whole years. A projection covers every age from `startAge` (this year) to `endAge`, inclusive.

## Entering your numbers

- **Income:** gross, before tax and anything else comes out of your paycheck.
- **Tax rate:** your effective rate, which is last year's total tax (federal, state and FICA) ÷ gross income. Your deductions are already in it, because they lowered that tax. For example, $100,000 of salary with a $22,550 total tax bill gives 22.55%.
- **Your 401k:** add it under Savings as a share of your salary: your share (say 10%) and your employer's match (say 4%). Your share comes out before tax.
- **Roth, brokerage or regular savings:** add them under Savings too, as a share of an income or a fixed yearly amount. They come out of take-home pay.
- **Leftover money:** whatever take-home pay is left goes to the account you pick under Savings, or your checking account if you don't pick one.
- **Paycheck deductions** other than tax and retirement contributions, like health insurance: count them as spending.

A rate measured during your working years overstates tax in retirement. The standard deduction covers more of a smaller income, and FICA doesn't apply to pensions or Social Security. So until the engine models taxes properly, retirement results lean slightly conservative.

## One year

Each account is tracked separately. Every year follows the same steps:

```
pre-tax    = your contributions to 401k accounts
post-tax   = your contributions to every other account
tax        = round(max(income − pre-tax, 0) × taxRate)
leftover   = income − pre-tax − tax − post-tax − spending − experiences
```

- **Contributions** go into their accounts, with any employer match on top.
- **A positive leftover** goes to your leftover account.
- **A negative leftover** is a shortfall, withdrawn from your accounts in order: cash, then brokerage, then 401k, then Roth. 401k money is taxed as it comes out, so it takes `needed ÷ (1 − taxRate)` to net what's needed, and the difference counts as tax. Whatever no account can cover takes the leftover account below zero.
- **Each account grows** at its own return: `growth = round(max(start + flows / 2, 0) × return)`, where flows is everything put into or taken out of that account this year.

The next year starts where this one ended. Each amount is rounded to the cent as it's computed, so every row adds up exactly.

**A worked year.** At 35 you have $250,000 in a brokerage account earning 5%, a $90,000 salary taxed at 22%, $45,000 of spending, and an $8,000 trip. With no contributions and no cash account, the leftover goes to the brokerage account:

```
tax       = 90,000 × 0.22                    = 19,800
leftover  = 90,000 − 19,800 − 45,000 − 8,000 = 17,200
growth    = (250,000 + 17,200 / 2) × 0.05    = 12,930
end       = 250,000 + 17,200 + 12,930        = 280,130
```

**The same year with a 401k.** Now you put 10% of your salary into a new 401k earning 5%, and your employer adds 4%:

```
pre-tax    = 90,000 × 0.10                          =  9,000
employer   = 90,000 × 0.04                          =  3,600
tax        = (90,000 − 9,000) × 0.22                = 17,820
leftover   = 90,000 − 9,000 − 17,820 − 45,000 − 8,000 = 10,180

brokerage  = 250,000 + 10,180 + (250,000 + 10,180 / 2) × 0.05 = 272,934.50
401k       = 12,600 + (12,600 / 2) × 0.05                     =  12,915.00
end        = 272,934.50 + 12,915.00                           = 285,849.50
```

That's $5,719.50 more than without the 401k: the $3,600 match, $1,980 of tax not paid this year, and the growth on both. The $12,915 in the 401k is pre-tax money: its tax is paid when it comes out.

Tests in `projection.test.ts` run both examples, so this document and the code can't drift apart.

## Accounts

- **Account types and how they're taxed:** cash and brokerage money is already taxed; 401k (or traditional IRA) money is pre-tax, taxed when it comes out; Roth money is never taxed again. Each row reports end balances grouped this way (`endByTaxCents`), so you can see how much of your portfolio is pre-tax.
- **Your home is left out.** You can't spend it without selling it, so it's never counted or withdrawn.
- **The leftover account** is the one you choose. Without a choice it's your first cash account, then your first brokerage account. With neither, the engine adds an empty cash account earning 0% (`UNASSIGNED_CASH_ID`).
- **The average return** (`expectedReturn`, shown next to spendable) weights each account's return by its starting balance. For example, $100,000 of cash at 0% plus $300,000 invested at 8% gives 6%. If every balance is zero, it's the plain average; with no accounts, it's 0%.

## Assumptions, and why

- **Contributions are explicit, and the leftover is saved too.** You choose what goes into each account, which is how paychecks and savings plans actually work. Whatever take-home pay is left after that, and after spending, goes to the leftover account rather than vanishing. Retiring is still simply your salary ending: its contributions stop with it.
- **A fixed withdrawal order.** Already-taxed money first, Roth last, which is the conventional default and keeps the tax-free money growing longest.
- **Cash flows happen through the year.** Growth is earned on the start-of-year balance plus half the year's flows. Counting it all at the start of the year overstates growth for savers, and counting it all at the end overstates it for retirees, so the middle is the honest default.
- **One flat tax rate, on income and on 401k withdrawals.** Pre-tax contributions lower the income it applies to. With a flat rate, a 401k and a Roth still end up worth the same: `S × growth × (1 − t)` either way. What changes is when the tax shows up, which is why pre-tax balances are reported separately.
- **Employer money is added untaxed.** In a 401k it's taxed when it comes out. A match into a Roth account is never taxed, which is slightly optimistic, but rare.
- **A negative balance earns nothing.** The engine doesn't model debt. A balance below zero is a warning that the plan runs short, and by how much.

## Outputs

`runProjection` returns one row per year, totalled across your counted accounts:

- `age`, `startCents`, `incomeCents`, `taxesCents`, `spendingCents`, `experiencesCents`, `growthCents`, `endCents`
- `preTaxContributionsCents`, `postTaxContributionsCents`, `employerContributionsCents`
- `leftoverCents`: positive is saved, negative is a shortfall
- `withdrawalsCents`: taken out of accounts to cover a shortfall, including the tax on 401k money
- `accountEndCents`: each account's end balance, by id; `endByTaxCents`: end balances as pre-tax, Roth and taxable
- `extraSpendingCents`: hypothetical extra spending, used by the spendable search; 0 in a normal run

Every row satisfies `end = start + growth + income + employer − taxes − spending − experiences − extra`. Your own contributions and withdrawals only move money between your pay and your accounts.

It also returns `startByTaxCents`, today's balances grouped the same way as `endByTaxCents`, before the first year runs. `afterTaxCents(byTax, taxRate)` says what grouped balances would be worth after tax: pre-tax money at `1 − taxRate`, Roth and taxable money in full.

It also returns a summary:

- **`peak`:** the highest end-of-year balance, and the age it happens at
- **`depletionAge`:** the first age that ends below zero, or `null` if the money lasts
- **`floorBreachAge`:** the first age that ends below your floor, or `null`
- **`endingCents`:** the balance at the end of `endAge`
- **`onTrack`:** true when no year ends below the floor and the ending meets your target

Balances, the floor and the target all count pre-tax money in full, before the tax it still owes.

## Spendable

`spendableEveryYear` finds the largest amount you could add to spending in every year and still be on track. `spendableThisYear` does the same for a single extra amount this year. A negative answer means you'd need to cut that much.

They work by binary search. More spending never raises a balance, so there's a boundary: every amount below it keeps you on track, and every amount above it doesn't. The search starts with one amount on each side, then repeatedly tries the middle and keeps the half that still contains the boundary, until the two are one cent apart. That takes about 50 projections and gives the exact answer: the tests check that one more cent knocks the plan off track.

For example, $30,000 with no growth over three years gives $10,000 a year, or $30,000 this year. Add a $5,000 floor and $30,000 of income arriving at 32, and the answer every year is only $2,500. The floor at 31 is the limit, even though the total would allow much more.

**It's only as safe as the return it assumes.** Every account earns exactly its expected return every year, so the app shows this number alongside that return ("spendable at 5%"), not as a guarantee.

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
- **Everything inflates equally.** Healthcare that rises faster than inflation, for example, isn't modeled.
- **Steps are yearly,** with no annuities, Social Security claiming choices or gifting.

## Checking it against a spreadsheet

For a plan with one account and no contributions, make one row per age with these columns, in dollars:

```
Age | Start | Income | Tax | Spending | Experiences | Leftover | Growth | End
Tax      = ROUND(Income * TaxRate, 2)
Leftover = Income - Tax - Spending - Experiences
Growth   = ROUND(MAX(Start + Leftover / 2, 0) * Return, 2)
End      = Start + Leftover + Growth          (next row's Start = this row's End)
```

With more accounts, give each account its own Start, Flows, Growth and End columns, using the steps in [One year](#one-year). The app's year-by-year table shows the totals to compare against. If the numbers match, add that plan as a test in `src/engine` so it stays checked.

## Code map

- `types.ts`: the plan, rows and summary types
- `projection.ts`: `runProjection`, `leftoverAccount`, `averageReturn`, `afterTaxCents`
- `spendable.ts`: the spendable search
- `impact.ts`: `impactOf`
- `index.ts`: the public API; import from `@/engine` only
- `*.test.ts`: tests, with `test/plan.ts` helpers for building plans
