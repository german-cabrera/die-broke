# Projection engine

The engine turns a plan (your money, income, spending and experiences) into a year-by-year projection, and answers two questions on top of it: how much more could I spend, and what does one experience really cost? It lives in `src/engine`, and it's pure TypeScript: no screens, storage or network, and the same inputs always give the same outputs.

```ts
runProjection(plan)          // yearly rows + summary
spendableEveryYear(plan)     // most you could add to spending every year
spendableThisYear(plan)      // most you could spend extra this year only
impactOf(plan, experienceId) // the plan with and without one experience
```

## Units

- **Money** is integer cents of **today's dollars**. Nothing is inflated, so a $6,000 trip at 60 means $6,000 of today's spending power.
- **Rates** are yearly fractions after inflation ("real"): `0.05` means 5% above inflation.
- **Ages** are whole years. A projection covers every age from `startAge` (this year) to `endAge`, inclusive.

## Entering your numbers

- **Income:** gross, before tax and anything else comes out of your paycheck.
- **Tax rate:** your effective rate, which is last year's total tax (federal, state and FICA) ÷ gross income. Your deductions are already in it, because they lowered that tax. For example, $100,000 of salary with a $22,550 total tax bill gives 22.55%.
- **Paycheck deductions** other than tax and your 401k, like health insurance: count them as spending.
- **Your own 401k contributions:** don't enter them. Whatever's left after spending is saved, so they're already counted.
- **An employer 401k match:** add it as an income stream. Taxing it at your rate is right under a flat rate, because that money is taxed when you withdraw it.

A rate measured during your working years overstates tax in retirement. The standard deduction covers more of a smaller income, and FICA doesn't apply to pensions or Social Security. So until the engine models taxes properly, retirement results lean slightly conservative.

## One year

Every year follows the same four lines:

```
tax     = round(income × taxRate)
net     = income − tax − spending − experiences
growth  = round(max(start + net / 2, 0) × return)
end     = start + net + growth
```

The next year starts where this one ended. Each amount is rounded to the cent as it's computed, so every row adds up exactly.

**A worked year.** At 35 you have $250,000 earning 5%, a $90,000 salary taxed at 22%, $45,000 of spending, and an $8,000 trip:

```
tax     = 90,000 × 0.22                    = 19,800
net     = 90,000 − 19,800 − 45,000 − 8,000 = 17,200
growth  = (250,000 + 17,200 / 2) × 0.05    = 12,930
end     = 250,000 + 17,200 + 12,930        = 280,130
```

A test in `projection.test.ts` runs this exact example, so this document and the code can't drift apart.

## The starting portfolio

All accounts are pooled into one balance with one return:

- **Your home is left out.** You can't spend it without selling it.
- **401k balances count after tax.** That tax is still owed, so $100,000 in a 401k at a 25% rate counts as $75,000.
- **The return is a weighted average**, each account weighted by its after-tax balance. For example, $100,000 of cash at 0% plus $300,000 invested at 8% gives 6%. If every balance is zero, it's the plain average; with no accounts, it's 0%.

## Assumptions, and why

- **Saving is cash flow, not contributions.** Whatever is left after tax, spending and experiences is saved, and a shortfall is withdrawn. You can't save money you don't have, and retiring is simply your salary ending. This needs fewer inputs than a contribution amount for each account.
- **Cash flows happen through the year.** Growth is earned on the start-of-year balance plus half the year's cash flow. Counting it all at the start of the year overstates growth for savers, and counting it all at the end overstates it for retirees, so the middle is the honest default.
- **Income is taxed once, at one flat rate.** With a flat rate, paying tax when money is earned or when it's withdrawn comes out the same: a 401k gives `S × growth × (1 − t)`, and paying the tax up front gives `S × (1 − t) × growth`. So the engine taxes income as it's earned and doesn't tax withdrawals again. Existing 401k balances are the exception, since their tax is still owed (see above).
- **A negative balance earns nothing.** The engine doesn't model debt. A balance below zero is a warning that the plan runs short, and by how much.

## Outputs

`runProjection` returns one row per year:

- `age`, `startCents`, `growthCents`, `incomeCents`, `taxesCents`, `spendingCents`, `experiencesCents`, `endCents`
- `extraSpendingCents`: hypothetical extra spending, used by the spendable search; 0 in a normal run

It also returns a summary:

- **`peak`:** the highest end-of-year balance, and the age it happens at
- **`depletionAge`:** the first age that ends below zero, or `null` if the money lasts
- **`floorBreachAge`:** the first age that ends below your floor, or `null`
- **`endingCents`:** the balance at the end of `endAge`
- **`onTrack`:** true when no year ends below the floor and the ending meets your target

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
- **Taxes are one flat rate.** Deductions only count through the rate you measured, so changes to them (or to your income, as in retirement) aren't reflected. There are no brackets, required withdrawals, capital gains or Social Security rules, and a Roth and a 401k behave the same.
- **There's one portfolio.** There's no withdrawal order between accounts and no early-withdrawal penalties.
- **The home never becomes money,** even if you'd sell or downsize.
- **Everything inflates equally.** Healthcare that rises faster than inflation, for example, isn't modeled.
- **Steps are yearly,** with no annuities, Social Security claiming choices or gifting.

## Checking it against a spreadsheet

To compare with a spreadsheet you trust, make one row per age with these columns, in dollars:

```
Age | Start | Income | Tax | Spending | Experiences | Net | Growth | End
Tax    = ROUND(Income * TaxRate, 2)
Net    = Income - Tax - Spending - Experiences
Growth = ROUND(MAX(Start + Net / 2, 0) * Return, 2)
End    = Start + Net + Growth          (next row's Start = this row's End)
```

If the numbers match, add that plan as a test in `src/engine` so it stays checked.

## Code map

- `types.ts`: the plan, rows and summary types
- `projection.ts`: `runProjection`, `poolAccounts`
- `spendable.ts`: the spendable search
- `impact.ts`: `impactOf`
- `index.ts`: the public API; import from `@/engine` only
- `*.test.ts`: tests, with `test/plan.ts` helpers for building plans
