import { useMemo } from 'react'

import { RecordList } from '@/components/record-list'
import {
  deleteAccount,
  deleteContribution,
  deleteIncome,
  deleteSpending,
  useAccounts,
  useContributions,
  useExperiences,
  useIncomes,
  usePlan,
  useProfile,
  useSpending,
  type Contribution,
} from '@/data'
import { runProjection, type Plan, type Projection } from '@/engine'
import { formatCents } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { AccountForm } from './account-form'
import { ContributionForm } from './contribution-form'
import { IncomeForm } from './income-form'
import { accountTypeLabels, spendingKindLabels } from './labels'
import { PaycheckBreakdown } from './paycheck-breakdown'
import { ProfileForm } from './profile-form'
import { ProjectionCard } from './projection-card'
import { stopsAtRetirement } from './retirement'
import { RetirementCard } from './retirement-card'
import { SpendingForm } from './spending-form'

const ages = (from: number, through: number | null) =>
  through === null ? `from ${from} until you retire` : `ages ${from}–${through}`

/** The projection, and everything it needs, entered and edited in one place. */
export function PlanPage() {
  const experiences = useExperiences()
  const plan = usePlan()
  const projection = useMemo(() => (plan ? runProjection(plan) : plan), [plan])
  return (
    <div className="grid gap-6">
      <ProjectionCard plan={plan} projection={projection} experiences={experiences} />
      <PlanForms plan={plan} projection={projection} />
    </div>
  )
}

interface PlanFormsProps {
  /** undefined while loading, null until there's a usable profile. */
  plan: Plan | null | undefined
  /** runProjection(plan), for the paycheck and retirement numbers. */
  projection: Projection | null | undefined
}

/** The cards where you enter your plan: about you, accounts, income, savings, retirement and other costs. */
export function PlanForms({ plan, projection }: PlanFormsProps) {
  const profile = useProfile()
  const accounts = useAccounts()
  const incomes = useIncomes()
  const spending = useSpending()
  const contributions = useContributions()
  const planAges = plan
    ? { current: plan.startAge, retirement: plan.retirementAge, end: plan.endAge }
    : null

  const nameOf = (items: { id: string; name: string }[] | undefined, id: string) =>
    items?.find((item) => item.id === id)?.name ?? 'Deleted'
  const savingsAccounts = accounts?.filter((account) => account.type !== 'home') ?? []
  const describeSavings = (contribution: Contribution) =>
    contribution.kind === 'fixed'
      ? `${formatCents(Math.round(contribution.yearlyCents / 12))} a month, ${ages(contribution.startAge, contribution.endAge)}`
      : `${fractionToInput(contribution.percent)}% of ${nameOf(incomes, contribution.incomeId)}` +
        (contribution.employerPercent > 0
          ? `, employer adds ${fractionToInput(contribution.employerPercent)}%`
          : '')

  // What you live on, worked out from income and savings: now, and in the
  // last working year (what retirement spending defaults to).
  const working = plan && projection && plan.startAge < plan.retirementAge
  const livingNowCents = working ? projection.rows[0].livingCents : null
  const lastWorkingRow = working
    ? projection.rows.find((row) => row.age === plan.retirementAge - 1)
    : undefined

  return (
    <div className="grid gap-6">
      {profile !== undefined && <ProfileForm profile={profile} />}
      <RecordList
        title="Accounts"
        description="What you have today, and the return you expect from each."
        items={accounts}
        emptyText="No accounts yet."
        addLabel="Add an account"
        describe={(account) => ({
          primary: account.name,
          secondary: `${accountTypeLabels[account.type]} · ${formatCents(account.balanceCents)} · ${fractionToInput(account.expectedReturn)}% a year`,
        })}
        renderForm={(account, close) => <AccountForm account={account} onDone={close} />}
        onDelete={deleteAccount}
      />
      <RecordList
        title="Income"
        description="Money coming in: salary, pension, Social Security."
        items={incomes}
        emptyText="No income yet."
        addLabel="Add income"
        describe={(income) => ({
          primary: income.name,
          secondary: `${formatCents(income.yearlyCents)} a year, ${ages(income.startAge, income.endAge)}, ${
            income.raiseRate === null
              ? 'rises with inflation'
              : `${fractionToInput(income.raiseRate)}% raises`
          }`,
        })}
        renderForm={(income, close) => (
          <IncomeForm income={income} ages={planAges} onDone={close} />
        )}
        onDelete={deleteIncome}
        footer={
          plan && working && projection.rows[0].incomeCents > 0 ? (
            <PaycheckBreakdown row={projection.rows[0]} taxRate={plan.taxRate} />
          ) : null
        }
      />
      <RecordList
        title="Savings"
        description="What you put into each account every year. 401(k) savings come out of your pay before tax."
        items={contributions}
        emptyText="No savings yet. Add your 401(k), or regular transfers to a Roth or brokerage account."
        addLabel="Add savings"
        describe={(contribution) => ({
          primary: nameOf(accounts, contribution.accountId),
          secondary: describeSavings(contribution),
        })}
        renderForm={(contribution, close) => (
          <ContributionForm
            contribution={contribution}
            accounts={savingsAccounts}
            incomes={incomes ?? []}
            ages={planAges}
            onDone={close}
          />
        )}
        onDelete={deleteContribution}
      />
      {profile !== undefined && (
        <RetirementCard
          profile={profile}
          ages={planAges}
          livingNowCents={livingNowCents}
          lastWorkingLivingCents={lastWorkingRow?.livingCents ?? null}
          atRetirementCents={lastWorkingRow?.endCents ?? null}
          stops={stopsAtRetirement(incomes ?? [], contributions ?? [], accounts ?? [])}
        />
      )}
      <RecordList
        title="Other costs"
        description="Costs outside what you live on, like college, a car or a wedding. They're paid on top, from your accounts."
        items={spending}
        emptyText="None yet. What you live on is worked out from your income and savings, so you don't list everyday spending here."
        addLabel="Add a cost"
        describe={(item) => ({
          primary: item.name,
          secondary: `${spendingKindLabels[item.kind]} · ${formatCents(item.yearlyCents)} a year, ${ages(item.startAge, item.endAge)}`,
        })}
        renderForm={(item, close) => (
          <SpendingForm spending={item} ages={planAges} onDone={close} />
        )}
        onDelete={deleteSpending}
      />
    </div>
  )
}
