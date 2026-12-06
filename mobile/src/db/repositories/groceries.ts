import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import { alertsForExpenseDelta, getExpense } from './expenses';
import type { BudgetAlert, Expense, ExpenseCategory, GroceryItem, GroceryListDetail, GroceryListSummary } from '@/types/api';
import { monthKey } from '@/utils/date';

interface GroceryListAggRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  total_items: number;
  pending_items: number;
}

interface GroceryItemRow {
  id: string;
  list_id: string;
  name: string;
  quantity: number;
  unit: string;
  purchased: number;
  purchased_at: string | null;
  created_at: string;
}

const mapSummary = (r: GroceryListAggRow): GroceryListSummary => ({
  id: r.id,
  name: r.name,
  totalItems: r.total_items,
  pendingItems: r.pending_items,
  updatedAt: r.updated_at,
});

const mapItem = (r: GroceryItemRow): GroceryItem => ({
  id: r.id,
  list: r.list_id,
  name: r.name,
  quantity: r.quantity,
  unit: r.unit,
  purchased: r.purchased === 1,
  purchasedAt: r.purchased_at,
  createdAt: r.created_at,
});

export async function listGroceryLists(): Promise<GroceryListSummary[]> {
  const db = await getDb();
  // Single LEFT JOIN aggregation — zero N+1 queries.
  const rows = await db.getAllAsync<GroceryListAggRow>(
    `SELECT l.id, l.name, l.created_at, l.updated_at,
            COUNT(i.id) AS total_items,
            COALESCE(SUM(CASE WHEN i.purchased = 0 THEN 1 ELSE 0 END), 0) AS pending_items
     FROM grocery_lists l
     LEFT JOIN grocery_items i ON i.list_id = l.id
     GROUP BY l.id
     ORDER BY l.updated_at DESC`,
  );
  return rows.map(mapSummary);
}

export async function getGroceryList(id: string): Promise<GroceryListDetail> {
  const db = await getDb();
  const list = await db.getFirstAsync<{ id: string; name: string; created_at: string; updated_at: string }>(
    'SELECT * FROM grocery_lists WHERE id = ?',
    id,
  );
  if (!list) throw new LocalDbError('NOT_FOUND', 'Grocery list not found.');

  const rows = await db.getAllAsync<GroceryItemRow>(
    'SELECT * FROM grocery_items WHERE list_id = ? ORDER BY purchased ASC, created_at ASC',
    id,
  );
  const items = rows.map(mapItem);
  const pendingItems = items.filter((i) => !i.purchased).length;

  return {
    id: list.id,
    name: list.name,
    totalItems: items.length,
    pendingItems,
    updatedAt: list.updated_at,
    items,
  };
}

export async function createGroceryList(name: string): Promise<GroceryListSummary> {
  const clean = name.trim();
  if (!clean || clean.length > 60) throw new LocalDbError('VALIDATION', 'Enter a list name (max 60 characters).');
  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  await db.runAsync(
    'INSERT INTO grocery_lists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    id,
    clean,
    now,
    now,
  );
  return { id, name: clean, totalItems: 0, pendingItems: 0, updatedAt: now };
}

export async function renameGroceryList(id: string, name: string): Promise<GroceryListDetail> {
  const clean = name.trim();
  if (!clean || clean.length > 60) throw new LocalDbError('VALIDATION', 'Enter a list name (max 60 characters).');
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.runAsync('UPDATE grocery_lists SET name = ?, updated_at = ? WHERE id = ?', clean, now, id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Grocery list not found.');
  return getGroceryList(id);
}

export async function deleteGroceryList(id: string): Promise<void> {
  const db = await getDb();
  // ON DELETE CASCADE deletes grocery_items atomically.
  const res = await db.runAsync('DELETE FROM grocery_lists WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Grocery list not found.');
}

function validateItem(name: string, quantity: number, unit: string) {
  const cleanName = name.trim();
  if (!cleanName || cleanName.length > 100) throw new LocalDbError('VALIDATION', 'Enter an item name (max 100 characters).');
  if (!Number.isFinite(quantity) || quantity < 0.01 || quantity > 9999) {
    throw new LocalDbError('VALIDATION', 'Quantity must be between 0.01 and 9999.');
  }
  if (unit.trim().length > 12) throw new LocalDbError('VALIDATION', 'Unit is too long.');
}

export async function addGroceryItem(
  listId: string,
  input: { name: string; quantity?: number; unit?: string },
): Promise<GroceryItem> {
  const quantity = input.quantity ?? 1;
  const unit = (input.unit ?? '').trim();
  validateItem(input.name, quantity, unit);

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const countRow = await db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) AS c FROM grocery_items WHERE list_id = ?',
      listId,
    );
    if ((countRow?.c ?? 0) >= 300) {
      throw new LocalDbError('VALIDATION', 'This list is full. Clear bought items first.');
    }
    await db.runAsync(
      `INSERT INTO grocery_items (id, list_id, name, quantity, unit, purchased, purchased_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
      id,
      listId,
      input.name.trim(),
      quantity,
      unit,
      now,
      now,
    );
    await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
  });

  const row = await db.getFirstAsync<GroceryItemRow>('SELECT * FROM grocery_items WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Item not found.');
  return mapItem(row);
}

export async function addGroceryItemsBatch(
  listId: string,
  items: { name: string; quantity: number; unit: string }[],
): Promise<number> {
  if (items.length === 0) return 0;
  const db = await getDb();
  const now = new Date().toISOString();
  let added = 0;

  await db.withTransactionAsync(async () => {
    const countRow = await db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) AS c FROM grocery_items WHERE list_id = ?',
      listId,
    );
    const available = Math.max(0, 300 - (countRow?.c ?? 0));
    const slice = items.slice(0, available);
    for (const item of slice) {
      const cleanName = item.name.trim();
      if (!cleanName || cleanName.length > 100) continue;
      const qty = Number.isFinite(item.quantity) && item.quantity >= 0.01 && item.quantity <= 9999 ? item.quantity : 1;
      const unit = item.unit.trim().slice(0, 12);
      await db.runAsync(
        `INSERT INTO grocery_items (id, list_id, name, quantity, unit, purchased, purchased_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
        generateId(),
        listId,
        cleanName,
        qty,
        unit,
        now,
        now,
      );
      added++;
    }
    if (added > 0) {
      await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
    }
  });
  return added;
}

export async function updateGroceryItem(
  listId: string,
  itemId: string,
  patch: Partial<Pick<GroceryItem, 'name' | 'quantity' | 'unit' | 'purchased'>>,
): Promise<GroceryItem> {
  const db = await getDb();
  const existing = await db.getFirstAsync<GroceryItemRow>(
    'SELECT * FROM grocery_items WHERE id = ? AND list_id = ?',
    itemId,
    listId,
  );
  if (!existing) throw new LocalDbError('NOT_FOUND', 'Item not found.');

  const name = patch.name !== undefined ? patch.name.trim() : existing.name;
  const quantity = patch.quantity ?? existing.quantity;
  const unit = patch.unit !== undefined ? patch.unit.trim() : existing.unit;
  validateItem(name, quantity, unit);

  const purchased = patch.purchased !== undefined ? (patch.purchased ? 1 : 0) : existing.purchased;
  const now = new Date().toISOString();
  const purchasedAt =
    patch.purchased !== undefined ? (patch.purchased ? now : null) : existing.purchased_at;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE grocery_items
       SET name = ?, quantity = ?, unit = ?, purchased = ?, purchased_at = ?, updated_at = ?
       WHERE id = ? AND list_id = ?`,
      name,
      quantity,
      unit,
      purchased,
      purchasedAt,
      now,
      itemId,
      listId,
    );
    await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
  });

  const updated = await db.getFirstAsync<GroceryItemRow>('SELECT * FROM grocery_items WHERE id = ?', itemId);
  if (!updated) throw new LocalDbError('NOT_FOUND', 'Item not found.');
  return mapItem(updated);
}

export async function deleteGroceryItem(listId: string, itemId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync('DELETE FROM grocery_items WHERE id = ? AND list_id = ?', itemId, listId);
    if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Item not found.');
    await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
  });
}

export async function clearPurchasedItems(listId: string): Promise<{ removed: number; restoredItems: GroceryItem[] }> {
  const db = await getDb();
  const now = new Date().toISOString();
  const boughtRows = await db.getAllAsync<GroceryItemRow>(
    'SELECT * FROM grocery_items WHERE list_id = ? AND purchased = 1 ORDER BY created_at ASC',
    listId,
  );
  if (boughtRows.length === 0) return { removed: 0, restoredItems: [] };

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM grocery_items WHERE list_id = ? AND purchased = 1', listId);
    await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
  });
  return { removed: boughtRows.length, restoredItems: boughtRows.map(mapItem) };
}

export async function restoreGroceryItems(listId: string, items: GroceryItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const item of items) {
      await db.runAsync(
        `INSERT OR IGNORE INTO grocery_items
          (id, list_id, name, quantity, unit, purchased, purchased_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id,
        listId,
        item.name,
        item.quantity,
        item.unit,
        item.purchased ? 1 : 0,
        item.purchasedAt,
        item.createdAt,
        now,
      );
    }
    await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
  });
}

/**
 * One-tap Grocery Checkout -> Expense: atomically logs the shopping trip as an
 * Expense and optionally clears bought items from the cart in one SQLite transaction.
 */
export async function checkoutCartToExpense(
  listId: string,
  input: { amount: number; category: ExpenseCategory; date: string; note: string; clearCart: boolean; walletId?: string | null },
): Promise<{ expense: Expense; removed: number; restoredItems: GroceryItem[]; alerts: BudgetAlert[] }> {
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid total amount.');
  }
  const db = await getDb();
  const boughtRows = input.clearCart
    ? await db.getAllAsync<GroceryItemRow>(
        'SELECT * FROM grocery_items WHERE list_id = ? AND purchased = 1 ORDER BY created_at ASC',
        listId,
      )
    : [];

  const expenseId = generateId();
  const now = new Date().toISOString();

  const walletId = input.walletId ?? null;
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO expenses (id, amount, category, note, date, bill_id, receipt_uri, wallet_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
      expenseId,
      input.amount,
      input.category.trim(),
      input.note.trim().slice(0, 200),
      input.date,
      walletId,
      now,
      now,
    );
    if (walletId) {
      await db.runAsync(
        'UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?',
        input.amount,
        now,
        walletId,
      );
    }
    if (input.clearCart && boughtRows.length > 0) {
      await db.runAsync('DELETE FROM grocery_items WHERE list_id = ? AND purchased = 1', listId);
      await db.runAsync('UPDATE grocery_lists SET updated_at = ? WHERE id = ?', now, listId);
    }
  });

  const expense = await getExpense(expenseId);
  const alerts = await alertsForExpenseDelta(monthKey(input.date), expense.category, expense.amount, expense.amount);
  return {
    expense,
    removed: boughtRows.length,
    restoredItems: boughtRows.map(mapItem),
    alerts,
  };
}
