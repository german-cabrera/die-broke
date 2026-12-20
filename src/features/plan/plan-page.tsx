import { RecordList } from '@/components/record-list'
import {
  deleteAccount,
  deleteIncome,
  deleteSpending,
  useAccounts,
  useExperiences,
  useIncomes,
  usePlan,
  useProfile,
  useSpending,
} from '@/data'
import { formatCents } from '@/lib/money'
import { fractionToInput } from '@/lib/percent'

import { AccountForm } from './account-form'
import { IncomeForm } from './income-form'
import { accountTypeLabels, spendingKindLabels } from './labels'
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
  const experiences = useExperiences()
  const plan = usePlan()
  const planAges = plan ? { current: plan.startAge, end: plan.endAge } : null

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
