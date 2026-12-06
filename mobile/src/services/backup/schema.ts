import type {
  BillRecurrence,
  ExpenseCategory,
  ImportantDateType,
  IouDirection,
  Priority,
  TaskRecurrence,
  WalletTransactionType,
  WalletType,
} from '@/types/api';

export const BACKUP_SCHEMA_VERSION = 3 as const;
export const BACKUP_APP_ID = 'lifemate' as const;
const SUPPORTED_VERSIONS = new Set<number>([1, 2, 3]);

export interface BackupProfile {
  name: string;
  currency: string;
  defaultReminderTime: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupTask {
  id: string;
  title: string;
  notes: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  recurrence: TaskRecurrence;
  anchorDay: number | null;
  reminderMinutesBefore: number | null;
  completed: boolean;
  completedAt: string | null;
  completedOn: string | null;
  previousDueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupExpense {
  id: string;
  amount: number;
  category: ExpenseCategory;
  note: string;
  date: string;
  billId: string | null;
  receiptUri?: string | null;
  walletId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupBudget {
  month: string;
  overall: number | null;
  categories: { category: ExpenseCategory; limit: number }[];
  createdAt: string;
  updatedAt: string;
}

export interface BackupBill {
  id: string;
  name: string;
  amount: number;
  category: ExpenseCategory;
  dueDate: string;
  recurrence: BillRecurrence;
  anchorDay: number;
  reminderDaysBefore: number | null;
  notes: string;
  isPaid: boolean;
  lastPayment: {
    dueDate: string;
    paidOn: string;
    expenseId: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupGroceryItem {
  id: string;
  listId: string;
  name: string;
  quantity: number;
  unit: string;
  purchased: boolean;
  purchasedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupGroceryList {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  items: BackupGroceryItem[];
}

export interface BackupNoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface BackupNote {
  id: string;
  title: string;
  body: string;
  checklist: BackupNoteChecklistItem[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupCustomCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  createdAt: string;
}

export interface BackupHabit {
  id: string;
  name: string;
  icon: string;
  color: string;
  targetPerWeek: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupHabitLog {
  habitId: string;
  date: string;
}

export interface BackupSavingsGoal {
  id: string;
  name: string;
  icon: string;
  color: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string | null;
  notes: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupGoalTransaction {
  id: string;
  goalId: string;
  deltaAmount: number;
  note: string;
  date: string;
  createdAt: string;
}

export interface BackupIou {
  id: string;
  direction: IouDirection;
  personName: string;
  amount: number;
  paidAmount: number;
  note: string;
  date: string;
  dueDate: string | null;
  settled: boolean;
  settledOn: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupIouPayment {
  id: string;
  iouId: string;
  amount: number;
  note: string;
  date: string;
  expenseId: string | null;
  createdAt: string;
}

export interface BackupWallet {
  id: string;
  name: string;
  type: WalletType;
  icon: string;
  color: string;
  balance: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackupWalletTransaction {
  id: string;
  type: WalletTransactionType;
  walletId: string;
  toWalletId: string | null;
  amount: number;
  source: string;
  note: string;
  date: string;
  createdAt: string;
}

export interface BackupQuickSpend {
  id: string;
  label: string;
  amount: number;
  category: ExpenseCategory;
  walletId: string | null;
  note: string;
  createdAt: string;
}

export interface BackupImportantDate {
  id: string;
  title: string;
  date: string;
  type: ImportantDateType;
  repeatsYearly: boolean;
  reminderDaysBefore: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupData {
  profile: BackupProfile;
  tasks: BackupTask[];
  expenses: BackupExpense[];
  budgets: BackupBudget[];
  bills: BackupBill[];
  groceryLists: BackupGroceryList[];
  notes: BackupNote[];
  customCategories?: BackupCustomCategory[];
  habits?: BackupHabit[];
  habitLogs?: BackupHabitLog[];
  savingsGoals?: BackupSavingsGoal[];
  goalTransactions?: BackupGoalTransaction[];
  ious?: BackupIou[];
  iouPayments?: BackupIouPayment[];
  wallets?: BackupWallet[];
  walletTransactions?: BackupWalletTransaction[];
  quickSpends?: BackupQuickSpend[];
  importantDates?: BackupImportantDate[];
}

export interface BackupCounts {
  tasks: number;
  expenses: number;
  budgets: number;
  bills: number;
  groceryLists: number;
  groceryItems: number;
  notes: number;
  customCategories?: number;
  habits?: number;
  savingsGoals?: number;
  ious?: number;
  wallets?: number;
  importantDates?: number;
}

export interface BackupManifest {
  counts: BackupCounts;
  totalExpenseMinor: number;
  checksum: string;
}

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  schemaVersion: 1 | 2 | typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  source: 'local-sqlite' | 'mongodb-export';
  manifest: BackupManifest;
  data: BackupData;
}

/**
 * Pure-JS SHA-256 (FIPS 180-4) so checksum computation is identical across
 * Android, iOS, Web, Node, and Jest with zero native crypto dependencies.
 */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(input);
  const out: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let cp = input.charCodeAt(i);
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < input.length) {
      cp = 0x10000 + (((cp & 0x3ff) << 10) | (input.charCodeAt(++i) & 0x3ff));
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return new Uint8Array(out);
}

export function sha256Hex(input: string): string {
  const bytes = utf8Bytes(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15]! >>> 7) | (w[i - 15]! << 25)) ^ ((w[i - 15]! >>> 18) | (w[i - 15]! << 14)) ^ (w[i - 15]! >>> 3);
      const s1 = ((w[i - 2]! >>> 17) | (w[i - 2]! << 15)) ^ ((w[i - 2]! >>> 19) | (w[i - 2]! << 13)) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

export function computeBackupManifest(data: BackupData): BackupManifest {
  const groceryItems = data.groceryLists.reduce((sum, l) => sum + l.items.length, 0);
  const totalExpenseMinor = data.expenses.reduce((sum, e) => sum + e.amount, 0);
  const counts: BackupCounts = {
    tasks: data.tasks.length,
    expenses: data.expenses.length,
    budgets: data.budgets.length,
    bills: data.bills.length,
    groceryLists: data.groceryLists.length,
    groceryItems,
    notes: data.notes.length,
  };
  if (data.customCategories !== undefined) counts.customCategories = data.customCategories.length;
  if (data.habits !== undefined) counts.habits = data.habits.length;
  if (data.savingsGoals !== undefined) counts.savingsGoals = data.savingsGoals.length;
  if (data.ious !== undefined) counts.ious = data.ious.length;
  if (data.wallets !== undefined) counts.wallets = data.wallets.length;
  if (data.importantDates !== undefined) counts.importantDates = data.importantDates.length;

  return {
    counts,
    totalExpenseMinor,
    checksum: sha256Hex(JSON.stringify(data)),
  };
}

export function buildBackupFile(data: BackupData, source: BackupFile['source'], exportedAt = new Date().toISOString()): BackupFile {
  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    source,
    manifest: computeBackupManifest(data),
    data,
  };
}

const PRIORITIES = new Set<string>(['low', 'medium', 'high']);
const TASK_RECURRENCES = new Set<string>(['none', 'daily', 'weekly', 'monthly']);
const BILL_RECURRENCES = new Set<string>(['none', 'weekly', 'monthly', 'yearly']);
const IOU_DIRECTIONS = new Set<string>(['lent', 'borrowed']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isValidCategory = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 40;
const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;
const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

export interface ParsedBackupResult {
  backup: BackupFile;
  warnings: string[];
}

/**
 * Strictly validates a v1 or v2 backup JSON string, verifies integrity checksum & counts,
 * and sanitizes any dangling cross-table references before restore.
 */
export function parseBackupJson(raw: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!isObj(parsed)) throw new Error('Backup file must be a JSON object.');
  if (parsed.app !== BACKUP_APP_ID) throw new Error('This file is not a LifeMate backup.');
  if (typeof parsed.schemaVersion !== 'number' || !SUPPORTED_VERSIONS.has(parsed.schemaVersion)) {
    throw new Error(`Unsupported backup version (${String(parsed.schemaVersion)}).`);
  }
  if (!isObj(parsed.data) || !isObj(parsed.manifest)) {
    throw new Error('Backup file is missing data or manifest.');
  }

  const d = parsed.data;
  if (!isObj(d.profile) || !isNonEmptyStr(d.profile.name)) {
    throw new Error('Backup profile is invalid.');
  }
  if (
    !Array.isArray(d.tasks) ||
    !Array.isArray(d.expenses) ||
    !Array.isArray(d.budgets) ||
    !Array.isArray(d.bills) ||
    !Array.isArray(d.groceryLists) ||
    !Array.isArray(d.notes)
  ) {
    throw new Error('Backup data tables are incomplete.');
  }

  // Verify checksum before any sanitization/defaulting so v1 & v2 files verify identically.
  const expectedChecksum = sha256Hex(JSON.stringify(d));
  if (parsed.manifest.checksum !== expectedChecksum) {
    throw new Error('Backup integrity check failed (file may be corrupted or modified).');
  }

  const warnings: string[] = [];
  const billIds = new Set<string>();
  const expenseIds = new Set<string>();
  const habitIds = new Set<string>();
  const goalIds = new Set<string>();
  const iouIds = new Set<string>();
  const walletIds = new Set<string>();

  for (const t of d.tasks) {
    if (!isObj(t) || !isNonEmptyStr(t.id) || !isNonEmptyStr(t.title) || !PRIORITIES.has(String(t.priority)) || !TASK_RECURRENCES.has(String(t.recurrence))) {
      throw new Error('Backup contains an invalid task record.');
    }
    if (t.dueDate !== null && (typeof t.dueDate !== 'string' || !DATE_RE.test(t.dueDate))) {
      throw new Error(`Invalid task due date on "${t.title}".`);
    }
    if (t.dueTime !== null && (typeof t.dueTime !== 'string' || !TIME_RE.test(t.dueTime))) {
      throw new Error(`Invalid task due time on "${t.title}".`);
    }
  }

  for (const b of d.bills) {
    if (
      !isObj(b) ||
      !isNonEmptyStr(b.id) ||
      !isNonEmptyStr(b.name) ||
      !isPosInt(b.amount) ||
      !isValidCategory(b.category) ||
      !BILL_RECURRENCES.has(String(b.recurrence)) ||
      typeof b.dueDate !== 'string' ||
      !DATE_RE.test(b.dueDate)
    ) {
      throw new Error('Backup contains an invalid bill record.');
    }
    billIds.add(b.id);
  }

  for (const e of d.expenses) {
    if (
      !isObj(e) ||
      !isNonEmptyStr(e.id) ||
      !isPosInt(e.amount) ||
      !isValidCategory(e.category) ||
      typeof e.date !== 'string' ||
      !DATE_RE.test(e.date)
    ) {
      throw new Error('Backup contains an invalid expense record.');
    }
    expenseIds.add(e.id);
  }

  for (const bg of d.budgets) {
    if (!isObj(bg) || typeof bg.month !== 'string' || !MONTH_RE.test(bg.month) || !Array.isArray(bg.categories)) {
      throw new Error('Backup contains an invalid budget record.');
    }
    if (bg.overall !== null && !isPosInt(bg.overall)) {
      throw new Error(`Invalid overall budget limit for ${bg.month}.`);
    }
    for (const c of bg.categories) {
      if (!isObj(c) || !isValidCategory(c.category) || !isPosInt(c.limit)) {
        throw new Error(`Invalid category budget limit for ${bg.month}.`);
      }
    }
  }

  for (const l of d.groceryLists) {
    if (!isObj(l) || !isNonEmptyStr(l.id) || !isNonEmptyStr(l.name) || !Array.isArray(l.items)) {
      throw new Error('Backup contains an invalid grocery list.');
    }
    for (const item of l.items) {
      if (!isObj(item) || !isNonEmptyStr(item.id) || !isNonEmptyStr(item.name) || typeof item.quantity !== 'number' || item.quantity < 0.01) {
        throw new Error(`Invalid grocery item in "${l.name}".`);
      }
    }
  }

  for (const n of d.notes) {
    if (!isObj(n) || !isNonEmptyStr(n.id) || typeof n.title !== 'string' || typeof n.body !== 'string' || !Array.isArray(n.checklist)) {
      throw new Error('Backup contains an invalid note record.');
    }
  }

  // Optional v2 tables
  if (d.customCategories !== undefined) {
    if (!Array.isArray(d.customCategories)) throw new Error('Backup custom categories table is invalid.');
    for (const c of d.customCategories) {
      if (!isObj(c) || !isNonEmptyStr(c.id) || !isNonEmptyStr(c.name) || !isNonEmptyStr(c.icon) || !isNonEmptyStr(c.color)) {
        throw new Error('Backup contains an invalid custom category.');
      }
    }
  }

  if (d.habits !== undefined) {
    if (!Array.isArray(d.habits)) throw new Error('Backup habits table is invalid.');
    for (const h of d.habits) {
      if (!isObj(h) || !isNonEmptyStr(h.id) || !isNonEmptyStr(h.name) || !isPosInt(h.targetPerWeek)) {
        throw new Error('Backup contains an invalid habit record.');
      }
      habitIds.add(h.id);
    }
  }

  if (d.habitLogs !== undefined) {
    if (!Array.isArray(d.habitLogs)) throw new Error('Backup habit logs table is invalid.');
    for (const l of d.habitLogs) {
      if (!isObj(l) || !isNonEmptyStr(l.habitId) || typeof l.date !== 'string' || !DATE_RE.test(l.date)) {
        throw new Error('Backup contains an invalid habit log.');
      }
    }
  }

  if (d.savingsGoals !== undefined) {
    if (!Array.isArray(d.savingsGoals)) throw new Error('Backup savings goals table is invalid.');
    for (const g of d.savingsGoals) {
      if (!isObj(g) || !isNonEmptyStr(g.id) || !isNonEmptyStr(g.name) || !isPosInt(g.targetAmount) || !isNonNegInt(g.savedAmount)) {
        throw new Error('Backup contains an invalid savings goal.');
      }
      goalIds.add(g.id);
    }
  }

  if (d.goalTransactions !== undefined) {
    if (!Array.isArray(d.goalTransactions)) throw new Error('Backup goal transactions table is invalid.');
    for (const tx of d.goalTransactions) {
      if (!isObj(tx) || !isNonEmptyStr(tx.id) || !isNonEmptyStr(tx.goalId) || typeof tx.deltaAmount !== 'number' || !Number.isInteger(tx.deltaAmount)) {
        throw new Error('Backup contains an invalid goal transaction.');
      }
    }
  }

  if (d.ious !== undefined) {
    if (!Array.isArray(d.ious)) throw new Error('Backup IOU table is invalid.');
    for (const iou of d.ious) {
      if (
        !isObj(iou) ||
        !isNonEmptyStr(iou.id) ||
        !IOU_DIRECTIONS.has(String(iou.direction)) ||
        !isNonEmptyStr(iou.personName) ||
        !isPosInt(iou.amount) ||
        !isNonNegInt(iou.paidAmount) ||
        typeof iou.date !== 'string' ||
        !DATE_RE.test(iou.date)
      ) {
        throw new Error('Backup contains an invalid IOU record.');
      }
      iouIds.add(iou.id);
    }
  }

  if (d.iouPayments !== undefined) {
    if (!Array.isArray(d.iouPayments)) throw new Error('Backup IOU payments table is invalid.');
    for (const p of d.iouPayments) {
      if (!isObj(p) || !isNonEmptyStr(p.id) || !isNonEmptyStr(p.iouId) || !isPosInt(p.amount) || typeof p.date !== 'string' || !DATE_RE.test(p.date)) {
        throw new Error('Backup contains an invalid IOU payment.');
      }
    }
  }

  // Optional v3 tables
  if (d.wallets !== undefined) {
    if (!Array.isArray(d.wallets)) throw new Error('Backup wallets table is invalid.');
    for (const w of d.wallets) {
      if (!isObj(w) || !isNonEmptyStr(w.id) || !isNonEmptyStr(w.name) || typeof w.balance !== 'number' || !Number.isInteger(w.balance)) {
        throw new Error('Backup contains an invalid wallet record.');
      }
      walletIds.add(w.id);
    }
  }

  if (d.walletTransactions !== undefined) {
    if (!Array.isArray(d.walletTransactions)) throw new Error('Backup wallet transactions table is invalid.');
    for (const tx of d.walletTransactions) {
      if (!isObj(tx) || !isNonEmptyStr(tx.id) || !isNonEmptyStr(tx.walletId) || !isPosInt(tx.amount) || typeof tx.date !== 'string' || !DATE_RE.test(tx.date)) {
        throw new Error('Backup contains an invalid wallet transaction.');
      }
    }
  }

  if (d.quickSpends !== undefined) {
    if (!Array.isArray(d.quickSpends)) throw new Error('Backup quick spends table is invalid.');
    for (const qs of d.quickSpends) {
      if (!isObj(qs) || !isNonEmptyStr(qs.id) || !isNonEmptyStr(qs.label) || !isPosInt(qs.amount) || !isValidCategory(qs.category)) {
        throw new Error('Backup contains an invalid quick-spend shortcut.');
      }
    }
  }

  if (d.importantDates !== undefined) {
    if (!Array.isArray(d.importantDates)) throw new Error('Backup important dates table is invalid.');
    for (const ev of d.importantDates) {
      if (!isObj(ev) || !isNonEmptyStr(ev.id) || !isNonEmptyStr(ev.title) || typeof ev.date !== 'string' || !DATE_RE.test(ev.date)) {
        throw new Error('Backup contains an invalid important date.');
      }
    }
  }

  // Deep-clone data so we can sanitize dangling FKs without mutating validated input.
  const cleanData = JSON.parse(JSON.stringify(d)) as BackupData;
  for (const e of cleanData.expenses) {
    if (e.billId && !billIds.has(e.billId)) {
      warnings.push(`Cleared missing bill reference on expense ${e.id}.`);
      e.billId = null;
    }
    if (e.walletId && !walletIds.has(e.walletId)) {
      warnings.push(`Cleared missing wallet reference on expense ${e.id}.`);
      e.walletId = null;
    }
  }
  for (const b of cleanData.bills) {
    if (b.lastPayment?.expenseId && !expenseIds.has(b.lastPayment.expenseId)) {
      warnings.push(`Cleared missing expense reference on bill "${b.name}".`);
      b.lastPayment.expenseId = null;
    }
  }
  if (cleanData.habitLogs) {
    const before = cleanData.habitLogs.length;
    cleanData.habitLogs = cleanData.habitLogs.filter((l) => habitIds.has(l.habitId));
    if (cleanData.habitLogs.length < before) warnings.push('Removed orphaned habit check-in log(s).');
  }
  if (cleanData.goalTransactions) {
    const before = cleanData.goalTransactions.length;
    cleanData.goalTransactions = cleanData.goalTransactions.filter((tx) => goalIds.has(tx.goalId));
    if (cleanData.goalTransactions.length < before) warnings.push('Removed orphaned goal transaction(s).');
  }
  if (cleanData.iouPayments) {
    const before = cleanData.iouPayments.length;
    cleanData.iouPayments = cleanData.iouPayments.filter((p) => iouIds.has(p.iouId));
    if (cleanData.iouPayments.length < before) warnings.push('Removed orphaned IOU payment(s).');
    for (const p of cleanData.iouPayments) {
      if (p.expenseId && !expenseIds.has(p.expenseId)) {
        warnings.push(`Cleared missing expense reference on IOU payment ${p.id}.`);
        p.expenseId = null;
      }
    }
  }
  if (cleanData.walletTransactions) {
    const before = cleanData.walletTransactions.length;
    cleanData.walletTransactions = cleanData.walletTransactions.filter((tx) => walletIds.has(tx.walletId));
    if (cleanData.walletTransactions.length < before) warnings.push('Removed orphaned wallet transaction(s).');
    for (const tx of cleanData.walletTransactions) {
      if (tx.toWalletId && !walletIds.has(tx.toWalletId)) {
        tx.toWalletId = null;
      }
    }
  }
  if (cleanData.quickSpends) {
    for (const qs of cleanData.quickSpends) {
      if (qs.walletId && !walletIds.has(qs.walletId)) qs.walletId = null;
    }
  }

  const backup = parsed as unknown as BackupFile;
  const computed = computeBackupManifest(cleanData);
  if (
    backup.manifest.totalExpenseMinor !== computed.totalExpenseMinor ||
    backup.manifest.counts.tasks !== computed.counts.tasks ||
    backup.manifest.counts.expenses !== computed.counts.expenses ||
    backup.manifest.counts.bills !== computed.counts.bills ||
    backup.manifest.counts.budgets !== computed.counts.budgets ||
    backup.manifest.counts.groceryLists !== computed.counts.groceryLists ||
    backup.manifest.counts.groceryItems !== computed.counts.groceryItems ||
    backup.manifest.counts.notes !== computed.counts.notes ||
    (backup.manifest.counts.customCategories !== undefined && backup.manifest.counts.customCategories !== computed.counts.customCategories) ||
    (backup.manifest.counts.habits !== undefined && backup.manifest.counts.habits !== computed.counts.habits) ||
    (backup.manifest.counts.savingsGoals !== undefined && backup.manifest.counts.savingsGoals !== computed.counts.savingsGoals) ||
    (backup.manifest.counts.ious !== undefined && backup.manifest.counts.ious !== computed.counts.ious) ||
    (backup.manifest.counts.wallets !== undefined && backup.manifest.counts.wallets !== computed.counts.wallets) ||
    (backup.manifest.counts.importantDates !== undefined && backup.manifest.counts.importantDates !== computed.counts.importantDates)
  ) {
    throw new Error('Backup manifest counts do not match data payload.');
  }

  return {
    backup: { ...backup, data: cleanData },
    warnings,
  };
}
