import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import type { CustomCategory } from '@/types/api';

interface CustomCategoryRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  created_at: string;
}

const mapRow = (r: CustomCategoryRow): CustomCategory => ({
  id: r.id,
  name: r.name,
  icon: r.icon,
  color: r.color,
  createdAt: r.created_at,
});

export async function listCustomCategories(): Promise<CustomCategory[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<CustomCategoryRow>('SELECT * FROM custom_categories ORDER BY created_at ASC');
  return rows.map(mapRow);
}

export async function createCustomCategory(input: { name: string; icon: string; color: string }): Promise<CustomCategory> {
  const name = input.name.trim();
  if (!name || name.length > 30) throw new LocalDbError('VALIDATION', 'Enter a category name (max 30 characters).');
  if (!/^#[0-9A-Fa-f]{6}$/.test(input.color)) throw new LocalDbError('VALIDATION', 'Choose a valid category color.');
  const icon = input.icon.trim() || 'tag';

  const db = await getDb();
  const countRow = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM custom_categories');
  if ((countRow?.c ?? 0) >= 24) throw new LocalDbError('VALIDATION', 'You can add up to 24 custom categories.');

  const id = `cat_${generateId().slice(0, 12)}`;
  const now = new Date().toISOString();
  await db.runAsync(
    'INSERT INTO custom_categories (id, name, icon, color, created_at) VALUES (?, ?, ?, ?, ?)',
    id,
    name,
    icon,
    input.color,
    now,
  );
  return { id, name, icon, color: input.color, createdAt: now };
}

export async function updateCustomCategory(
  id: string,
  patch: Partial<{ name: string; icon: string; color: string }>,
): Promise<CustomCategory> {
  const db = await getDb();
  const existing = await db.getFirstAsync<CustomCategoryRow>('SELECT * FROM custom_categories WHERE id = ?', id);
  if (!existing) throw new LocalDbError('NOT_FOUND', 'Category not found.');

  const name = patch.name !== undefined ? patch.name.trim() : existing.name;
  const icon = patch.icon !== undefined ? patch.icon.trim() : existing.icon;
  const color = patch.color ?? existing.color;
  if (!name || name.length > 30) throw new LocalDbError('VALIDATION', 'Enter a category name (max 30 characters).');
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) throw new LocalDbError('VALIDATION', 'Choose a valid category color.');

  await db.runAsync('UPDATE custom_categories SET name = ?, icon = ?, color = ? WHERE id = ?', name, icon, color, id);
  return { id, name, icon, color, createdAt: existing.created_at };
}

/**
 * Safely deletes a custom category and reassigns any linked expenses/bills to
 * "other" and cleans budget limits in a single transaction.
 */
export async function deleteCustomCategory(id: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`UPDATE expenses SET category = 'other' WHERE category = ?`, id);
    await db.runAsync(`UPDATE bills SET category = 'other' WHERE category = ?`, id);
    await db.runAsync('DELETE FROM budget_category_limits WHERE category = ?', id);
    const res = await db.runAsync('DELETE FROM custom_categories WHERE id = ?', id);
    if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Category not found.');
  });
}
