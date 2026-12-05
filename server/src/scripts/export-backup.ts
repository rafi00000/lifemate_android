/**
 * Read-only MongoDB -> LifeMate Local-First JSON Backup Exporter (Phase 0).
 *
 * Connects to MONGODB_URI from server/.env (or local server/.data/db with --local),
 * reads all domain data for one user WITHOUT modifying or deleting any MongoDB documents,
 * sanitizes dangling references, computes a SHA-256 integrity manifest, and writes a
 * backup JSON file that can be imported directly into the LifeMate Android app.
 *
 * Usage:
 *   npm --prefix server run export:backup -- --email demo@lifemate.app
 *   npm --prefix server run export:backup -- --local --out ../backups/lifemate-backup.json
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import mongoose from '../db/mongoose.js';
import { BillModel } from '../modules/bills/bill.model.js';
import { BudgetModel } from '../modules/budgets/budget.model.js';
import { ExpenseModel } from '../modules/expenses/expense.model.js';
import { GroceryItemModel, GroceryListModel } from '../modules/groceries/grocery.model.js';
import { NoteModel } from '../modules/notes/note.model.js';
import { TaskModel } from '../modules/tasks/task.model.js';
import { UserModel } from '../modules/users/user.model.js';

function parseArgs(argv: string[]) {
  let email: string | undefined;
  let out: string | undefined;
  let local = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--email' && argv[i + 1]) email = argv[++i]!.trim().toLowerCase();
    else if (arg === '--out' && argv[i + 1]) out = argv[++i];
    else if (arg === '--local') local = true;
  }
  return { email, out, local };
}

const iso = (d: Date | string | null | undefined, fallback: string) => {
  if (!d) return fallback;
  return d instanceof Date ? d.toISOString() : String(d);
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let mongoStop: (() => Promise<void>) | null = null;
  let uri = process.env.MONGODB_URI;

  if (args.local) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.resolve(import.meta.dirname, '../../.data/db');
    const mongo = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: 'wiredTiger' },
    });
    uri = mongo.getUri('lifemate');
    mongoStop = async () => {
      await mongo.stop({ doCleanup: false });
    };
  }

  if (!uri) {
    throw new Error('Set MONGODB_URI in server/.env or pass --local to export from server/.data/db.');
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  try {
    const users = await UserModel.find({}).lean();
    if (users.length === 0) throw new Error('No users found in the source MongoDB database.');

    const user = args.email
      ? users.find((u) => u.email.toLowerCase() === args.email)
      : users.length === 1
        ? users[0]
        : undefined;

    if (!user) {
      const list = users.map((u) => u.email).join(', ');
      throw new Error(`Multiple users exist (${list}). Pass --email <address> to choose which account to export.`);
    }

    const uid = user._id;
    const now = new Date().toISOString();

    const [tasks, expenses, budgets, bills, lists, notes] = await Promise.all([
      TaskModel.find({ user: uid }).sort({ createdAt: 1 }).lean(),
      ExpenseModel.find({ user: uid }).sort({ date: -1, _id: -1 }).lean(),
      BudgetModel.find({ user: uid }).sort({ month: 1 }).lean(),
      BillModel.find({ user: uid }).sort({ dueDate: 1 }).lean(),
      GroceryListModel.find({ $or: [{ owner: uid }, { members: uid }] }).sort({ updatedAt: -1 }).lean(),
      NoteModel.find({ user: uid }).sort({ pinned: -1, updatedAt: -1 }).lean(),
    ]);

    const listIds = lists.map((l) => l._id);
    const items = listIds.length
      ? await GroceryItemModel.find({ list: { $in: listIds } }).sort({ purchased: 1, createdAt: 1 }).lean()
      : [];

    const warnings: string[] = [];
    const billIdSet = new Set(bills.map((b) => String(b._id)));
    const expenseIdSet = new Set(expenses.map((e) => String(e._id)));

    const itemsByList = new Map<string, typeof items>();
    for (const item of items) {
      const key = String(item.list);
      const arr = itemsByList.get(key) ?? [];
      arr.push(item);
      itemsByList.set(key, arr);
    }

    const data = {
      profile: {
        name: user.name,
        currency: user.currency ?? 'BDT',
        defaultReminderTime: '09:00',
        createdAt: iso(user.createdAt, now),
        updatedAt: iso(user.updatedAt, now),
      },
      tasks: tasks.map((t) => ({
        id: String(t._id),
        title: t.title,
        notes: t.notes ?? '',
        priority: t.priority ?? 'medium',
        dueDate: t.dueDate ?? null,
        dueTime: t.dueTime ?? null,
        recurrence: t.recurrence ?? 'none',
        anchorDay: t.anchorDay ?? null,
        reminderMinutesBefore: t.reminderMinutesBefore ?? null,
        completed: Boolean(t.completed),
        completedAt: t.completedAt ? iso(t.completedAt, now) : null,
        completedOn: t.completedOn ?? null,
        previousDueDate: t.previousDueDate ?? null,
        createdAt: iso(t.createdAt, now),
        updatedAt: iso(t.updatedAt, now),
      })),
      expenses: expenses.map((e) => {
        let billId = e.bill ? String(e.bill) : null;
        if (billId && !billIdSet.has(billId)) {
          warnings.push(`Expense ${String(e._id)} referenced missing bill ${billId}; cleared.`);
          billId = null;
        }
        return {
          id: String(e._id),
          amount: e.amount,
          category: e.category,
          note: e.note ?? '',
          date: e.date,
          billId,
          createdAt: iso(e.createdAt, now),
          updatedAt: iso(e.updatedAt, now),
        };
      }),
      budgets: budgets.map((bg) => ({
        month: bg.month,
        overall: bg.overall ?? null,
        categories: (bg.categories ?? []).map((c) => ({ category: c.category, limit: c.limit })),
        createdAt: iso(bg.createdAt, now),
        updatedAt: iso(bg.updatedAt, now),
      })),
      bills: bills.map((b) => {
        let lastPayment: { dueDate: string; paidOn: string; expenseId: string | null } | null = null;
        if (b.lastPayment) {
          let expenseId = b.lastPayment.expense ? String(b.lastPayment.expense) : null;
          if (expenseId && !expenseIdSet.has(expenseId)) {
            warnings.push(`Bill "${b.name}" referenced missing expense ${expenseId}; cleared.`);
            expenseId = null;
          }
          lastPayment = {
            dueDate: b.lastPayment.dueDate,
            paidOn: b.lastPayment.paidOn,
            expenseId,
          };
        }
        return {
          id: String(b._id),
          name: b.name,
          amount: b.amount,
          category: b.category ?? 'bills',
          dueDate: b.dueDate,
          recurrence: b.recurrence ?? 'monthly',
          anchorDay: b.anchorDay,
          reminderDaysBefore: b.reminderDaysBefore ?? 1,
          notes: b.notes ?? '',
          isPaid: Boolean(b.isPaid),
          lastPayment,
          createdAt: iso(b.createdAt, now),
          updatedAt: iso(b.updatedAt, now),
        };
      }),
      groceryLists: lists.map((l) => {
        const lid = String(l._id);
        return {
          id: lid,
          name: l.name,
          createdAt: iso(l.createdAt, now),
          updatedAt: iso(l.updatedAt, now),
          items: (itemsByList.get(lid) ?? []).map((i) => ({
            id: String(i._id),
            listId: lid,
            name: i.name,
            quantity: i.quantity,
            unit: i.unit ?? '',
            purchased: Boolean(i.purchased),
            purchasedAt: i.purchasedAt ? iso(i.purchasedAt, now) : null,
            createdAt: iso(i.createdAt, now),
            updatedAt: iso(i.updatedAt, now),
          })),
        };
      }),
      notes: notes.map((n) => ({
        id: String(n._id),
        title: n.title ?? '',
        body: n.body ?? '',
        checklist: (n.checklist ?? []).map((c, idx) => ({
          id: c._id ? String(c._id) : `${String(n._id)}-item-${idx}`,
          text: c.text,
          done: Boolean(c.done),
        })),
        pinned: Boolean(n.pinned),
        createdAt: iso(n.createdAt, now),
        updatedAt: iso(n.updatedAt, now),
      })),
    };

    const checksum = createHash('sha256').update(JSON.stringify(data), 'utf8').digest('hex');
    const counts = {
      tasks: data.tasks.length,
      expenses: data.expenses.length,
      budgets: data.budgets.length,
      bills: data.bills.length,
      groceryLists: data.groceryLists.length,
      groceryItems: data.groceryLists.reduce((s, l) => s + l.items.length, 0),
      notes: data.notes.length,
    };
    const totalExpenseMinor = data.expenses.reduce((s, e) => s + e.amount, 0);

    const payload = {
      app: 'lifemate',
      schemaVersion: 1,
      exportedAt: now,
      source: 'mongodb-export',
      manifest: { counts, totalExpenseMinor, checksum },
      data,
    };

    const dateTag = now.slice(0, 10);
    const outPath = path.resolve(args.out ?? path.join(import.meta.dirname, `../../../backups/lifemate-backup-${dateTag}.json`));
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');

    console.log(`Exported LifeMate backup for ${user.email} -> ${outPath}`);
    console.log(`Counts:`, counts);
    console.log(`Total expenses (poisha): ${totalExpenseMinor}`);
    console.log(`SHA-256 checksum: ${checksum}`);
    if (warnings.length) {
      console.warn('Sanitization warnings:');
      for (const w of warnings) console.warn(`  - ${w}`);
    }
  } finally {
    await mongoose.disconnect();
    if (mongoStop) await mongoStop();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
