// The only entry point screens may import from src/data.
//
// Hooks return undefined while loading and re-render when data changes.
// Storage errors are thrown, for the app's error boundary to show.
export { deleteAccount, saveAccount, useAccounts } from './accounts'
export { deleteContribution, saveContribution, useContributions } from './contributions'
export { deleteExperience, saveExperience, useExperiences } from './experiences'
export { deleteIncome, saveIncome, useIncomes } from './incomes'
export { ageOn, usePlan } from './plan'
export { saveProfile, saveRetirement, useProfile } from './profile'
export { deleteSpending, saveSpending, useSpending } from './spending'
// Input schemas, so forms validate with the same rules as storage.
export {
  aboutYouInputSchema,
  accountInputSchema,
  accountTypes,
  contributionInputSchema,
  contributionKinds,
  experienceInputSchema,
  incomeInputSchema,
  retirementInputSchema,
  spendingInputSchema,
  spendingKinds,
} from './schemas'
export type {
  AboutYouInput,
  Account,
  AccountInput,
  Contribution,
  ContributionInput,
  Experience,
  ExperienceInput,
  Income,
  IncomeInput,
  Profile,
  RetirementInput,
  Spending,
  SpendingInput,
} from './schemas'
