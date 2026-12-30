// The only entry point screens may import from src/data.
//
// Hooks return undefined while loading and re-render when data changes.
// Storage errors are thrown, for the app's error boundary to show.
export { deleteAccount, saveAccount, useAccounts } from './accounts'
export { deleteContribution, saveContribution, useContributions } from './contributions'
export {
  deleteExperience,
  experienceYears,
  saveExperience,
  useExperiences,
  type PaidYears,
} from './experiences'
export { deleteIncome, saveIncome, useIncomes } from './incomes'
export { ageOn, usePlan } from './plan'
export { saveProfile, saveRetirement, useProfile } from './profile'
export { addSeasons, deleteSeason, saveSeason, useSeasons } from './seasons'
export { deleteSpending, saveSpending, useSpending } from './spending'
// Input schemas, so forms validate with the same rules as storage.
export {
  aboutYouInputSchema,
  accountInputSchema,
  accountTypes,
  contributionInputSchema,
  contributionKinds,
  experienceInputSchema,
  experiencePriorities,
  experienceRecurrences,
  experienceStatuses,
  incomeInputSchema,
  retirementInputSchema,
  seasonInputSchema,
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
  Season,
  SeasonInput,
  Spending,
  SpendingInput,
} from './schemas'
