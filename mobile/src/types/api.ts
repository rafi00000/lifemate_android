/** Shapes returned by the LifeMate API (see docs/API_CONTRACT.md). */

export type Id = string;
/** Calendar date "YYYY-MM-DD" in the user's local time. */
export type DateString = string;
/** Integer minor units (poisha). */
export type Money = number;

export interface User {
  id: Id;
  name: string;
  email: string;
  currency: 'BDT';
  createdAt: string;
}

export interface AuthPayload {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export type Priority = 'low' | 'medium' | 'high';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export interface Task {
  id: Id;
  title: string;
  notes: string;
  priority: Priority;
  dueDate: DateString | null;
  dueTime: string | null;
  recurrence: TaskRecurrence;
  anchorDay: number | null;
  reminderMinutesBefore: number | null;
  completed: boolean;
  completedAt: string | null;
  completedOn: DateString | null;
  previousDueDate: DateString | null;
  createdAt: string;
  updatedAt: string;
}

export type TaskInput = Pick<Task, 'title' | 'notes' | 'priority' | 'dueDate' | 'dueTime' | 'recurrence' | 'reminderMinutesBefore'>;

export const EXPENSE_CATEGORIES = [
  'food',
  'transport',
  'shopping',
  'bills',
  'health',
  'education',
  'entertainment',
  'housing',
  'other',
] as const;
export type BuiltInExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
/** Built-in slug ("food", ...) or user-created custom category id ("cat_..."). */
export type ExpenseCategory = string;

export interface CustomCategory {
  id: Id;
  name: string;
  icon: string;
  color: string;
  createdAt: string;
}

export interface Expense {
  id: Id;
  amount: Money;
  category: ExpenseCategory;
  note: string;
  date: DateString;
  bill: Id | null;
  receiptUri: string | null;
  walletId: Id | null;
  createdAt: string;
}

export type ExpenseInput = Pick<Expense, 'amount' | 'category' | 'note' | 'date'> & {
  receiptUri?: string | null;
  walletId?: Id | null;
};

export type BudgetState = 'ok' | 'warning' | 'over';

export interface BudgetStatus {
  limit: Money;
  spent: Money;
  remaining: Money;
  ratio: number;
  state: BudgetState;
}

export interface BudgetAlert {
  scope: 'overall' | ExpenseCategory;
  state: Exclude<BudgetState, 'ok'>;
  status: BudgetStatus;
}

export interface BudgetPlan {
  month: string;
  overall: Money | null;
  categories: { category: ExpenseCategory; limit: Money }[];
  inherited: boolean;
  sourceMonth: string | null;
}

export interface MonthSummary {
  month: string;
  total: Money;
  count: number;
  previousMonthTotal?: Money;
  byCategory: { category: ExpenseCategory; total: Money; count: number }[];
  daily: { date: DateString; total: Money }[];
  budget: {
    plan: BudgetPlan;
    overall: BudgetStatus | null;
    categories: (BudgetStatus & { category: ExpenseCategory })[];
  };
}

export type BillRecurrence = 'none' | 'weekly' | 'monthly' | 'yearly';

export interface Bill {
  id: Id;
  name: string;
  amount: Money;
  category: ExpenseCategory;
  dueDate: DateString;
  recurrence: BillRecurrence;
  anchorDay: number;
  reminderDaysBefore: number | null;
  notes: string;
  isPaid: boolean;
  lastPayment: { dueDate: DateString; paidOn: DateString; expense: Id | null } | null;
  createdAt: string;
  updatedAt: string;
}

export type BillInput = Pick<Bill, 'name' | 'amount' | 'category' | 'dueDate' | 'recurrence' | 'reminderDaysBefore' | 'notes'>;

export interface GroceryListSummary {
  id: Id;
  name: string;
  totalItems: number;
  pendingItems: number;
  updatedAt: string;
}

export interface GroceryItem {
  id: Id;
  list: Id;
  name: string;
  quantity: number;
  unit: string;
  purchased: boolean;
  purchasedAt: string | null;
  createdAt: string;
}

export interface GroceryListDetail extends GroceryListSummary {
  items: GroceryItem[];
}

export interface ChecklistItem {
  id?: Id;
  text: string;
  done: boolean;
}

export interface Note {
  id: Id;
  title: string;
  body: string;
  checklist: ChecklistItem[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NoteInput = Pick<Note, 'title' | 'body' | 'checklist' | 'pinned'>;

export interface Dashboard {
  today: DateString;
  tasks: { overdueCount: number; dueTodayCount: number; completedTodayCount: number; items: Task[] };
  spending: {
    month: string;
    total: Money;
    topCategories: { category: ExpenseCategory; total: Money; count: number }[];
    overallBudget: BudgetStatus | null;
    categoryWarnings: (BudgetStatus & { category: ExpenseCategory })[];
  };
  bills: { overdueCount: number; upcoming: Bill[]; totalDueSoon: Money };
  groceries: {
    pendingCount: number;
    lists: { id: Id; name: string; pendingItems: number }[];
    preview: Pick<GroceryItem, 'id' | 'name' | 'quantity' | 'unit' | 'list'>[];
  };
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

export interface Paged<T> {
  data: T[];
  nextCursor: string | null;
}

export interface Habit {
  id: Id;
  name: string;
  icon: string;
  color: string;
  targetPerWeek: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitWithStats extends Habit {
  completedToday: boolean;
  currentStreak: number;
  longestStreak: number;
  weekCount: number;
  /** Completed "YYYY-MM-DD" dates within the last 35 days. */
  recentDates: DateString[];
}

export interface SavingsGoal {
  id: Id;
  name: string;
  icon: string;
  color: string;
  targetAmount: Money;
  savedAmount: Money;
  targetDate: DateString | null;
  notes: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GoalTransaction {
  id: Id;
  goalId: Id;
  /** Positive = deposit, negative = withdrawal. */
  deltaAmount: Money;
  note: string;
  date: DateString;
  createdAt: string;
}

export type IouDirection = 'lent' | 'borrowed';

export interface Iou {
  id: Id;
  direction: IouDirection;
  personName: string;
  amount: Money;
  paidAmount: Money;
  note: string;
  date: DateString;
  dueDate: DateString | null;
  settled: boolean;
  settledOn: DateString | null;
  createdAt: string;
  updatedAt: string;
}

export interface IouPayment {
  id: Id;
  iouId: Id;
  amount: Money;
  note: string;
  date: DateString;
  expenseId: Id | null;
  createdAt: string;
}

export interface MonthlyDigest {
  month: string;
  spendingTotal: Money;
  previousSpendingTotal: Money;
  spendingDeltaPct: number | null;
  incomeTotal: Money;
  netWalletBalance: Money;
  tasksCompleted: number;
  tasksTotalRelevant: number;
  taskCompletionRate: number | null;
  bestTaskWeekday: string | null;
  committedUpcomingBills: Money;
  safeDailySpend: Money | null;
  habitCheckInsThisMonth: number;
  habitConsistencyPct: number | null;
  goalsTotalSaved: Money;
  goalsTotalTarget: Money;
  netOwedToMe: Money;
  netIOwe: Money;
}

export type WalletType = 'cash' | 'bkash' | 'nagad' | 'bank' | 'card' | 'other';

export interface Wallet {
  id: Id;
  name: string;
  type: WalletType;
  icon: string;
  color: string;
  balance: Money;
  createdAt: string;
  updatedAt: string;
}

export type WalletTransactionType = 'income' | 'transfer' | 'adjustment';

export interface WalletTransaction {
  id: Id;
  type: WalletTransactionType;
  walletId: Id;
  toWalletId: Id | null;
  amount: Money;
  source: string;
  note: string;
  date: DateString;
  createdAt: string;
}

export interface QuickSpend {
  id: Id;
  label: string;
  amount: Money;
  category: ExpenseCategory;
  walletId: Id | null;
  note: string;
  createdAt: string;
}

export type ImportantDateType = 'birthday' | 'anniversary' | 'exam' | 'renewal' | 'event';

export interface ImportantDate {
  id: Id;
  title: string;
  date: DateString;
  type: ImportantDateType;
  repeatsYearly: boolean;
  reminderDaysBefore: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ImportantDateCountdown extends ImportantDate {
  nextDate: DateString;
  daysUntil: number;
}

export type CalendarItemKind = 'task' | 'bill' | 'iou' | 'goal' | 'event';

export interface CalendarAgendaItem {
  id: string;
  kind: CalendarItemKind;
  date: DateString;
  title: string;
  subtitle?: string;
  amount?: Money;
  done?: boolean;
  color?: string;
  targetId: Id;
}

export interface CalendarMonthAgenda {
  month: string;
  itemsByDate: Record<DateString, CalendarAgendaItem[]>;
}

export interface GlobalSearchResults {
  tasks: Task[];
  expenses: Expense[];
  bills: Bill[];
  groceryLists: GroceryListSummary[];
  notes: Note[];
  habits: Habit[];
  goals: SavingsGoal[];
  ious: Iou[];
  importantDates: ImportantDate[];
}
