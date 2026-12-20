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
import { leftoverAccount, UNASSIGNED_CASH_ID } from '@/engine'
import { formatCents } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { AccountForm } from './account-form'
import { ContributionForm } from './contribution-form'
import { IncomeForm } from './income-form'
import { accountTypeLabels, spendingKindLabels } from './labels'
import { LeftoverAccountSelect } from './leftover-account-select'
import { ProfileForm } from './profile-form'
import { ProjectionCard } from './projection-card'
import { SpendingForm } from './spending-form'

const ages = (from: number, through: number) => `ages ${from}–${through}`

/** Everything the projection needs, entered and edited in one place. */
export function PlanPage() {
  const profile = useProfile()
  const accounts = useAccounts()
  const incomes = useIncomes()
  const spending = useSpending()
  const contributions = useContributions()
  const experiences = useExperiences()
  const plan = usePlan()
  const planAges = plan ? { current: plan.startAge, end: plan.endAge } : null

  const nameOf = (items: { id: string; name: string }[] | undefined, id: string) =>
    items?.find((item) => item.id === id)?.name ?? 'Deleted'
  const savingsAccounts = accounts?.filter((account) => account.type !== 'home') ?? []
  const leftoverChoices = savingsAccounts.filter(
    (account) => account.type === 'cash' || account.type === 'taxable',
  )
  const automatic = plan ? leftoverAccount({ ...plan, leftoverAccountId: null }) : null
  const describeSavings = (contribution: Contribution) =>
    contribution.kind === 'fixed'
      ? `${formatCents(contribution.yearlyCents)} a year, ${ages(contribution.startAge, contribution.endAge)}`
      : `${fractionToInput(contribution.percent)}% of ${nameOf(incomes, contribution.incomeId)}` +
        (contribution.employerPercent > 0
          ? `, employer adds ${fractionToInput(contribution.employerPercent)}%`
          : '')

  return (
    <div className="grid gap-6">
      <ProjectionCard plan={plan} experiences={experiences} />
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
          secondary: `${formatCents(income.yearlyCents)} a year, ${ages(income.startAge, income.endAge)}`,
        })}
        renderForm={(income, close) => (
          <IncomeForm income={income} ages={planAges} onDone={close} />
        )}
        onDelete={deleteIncome}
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
        footer={
          profile && automatic ? (
            <LeftoverAccountSelect
              accounts={leftoverChoices}
              chosenId={profile.leftoverAccountId}
              automaticName={
                automatic.id === UNASSIGNED_CASH_ID
                  ? 'a new cash account'
                  : nameOf(accounts, automatic.id)
              }
            />
          ) : null
        }
      />
      <RecordList
        title="Spending"
        description="What you spend each year, in today's dollars."
        items={spending}
        emptyText="No spending yet."
        addLabel="Add spending"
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
