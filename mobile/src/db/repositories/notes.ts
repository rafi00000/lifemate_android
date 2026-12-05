import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import type { ChecklistItem, Note, NoteInput } from '@/types/api';

interface NoteRow {
  id: string;
  title: string;
  body: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}

interface ChecklistRow {
  id: string;
  note_id: string;
  position: number;
  text: string;
  done: number;
}

function validateNoteContent(title: string, body: string, checklist: ChecklistItem[]) {
  if (title.length > 120) throw new LocalDbError('VALIDATION', 'Title is too long.');
  if (body.length > 10_000) throw new LocalDbError('VALIDATION', 'Note is too long.');
  if (checklist.length > 100) throw new LocalDbError('VALIDATION', 'A checklist can have up to 100 items.');
  const cleanChecklist = checklist.filter((c) => c.text.trim().length > 0);
  if (!title.trim() && !body.trim() && cleanChecklist.length === 0) {
    throw new LocalDbError('VALIDATION', 'A note cannot be empty.');
  }
  for (const item of cleanChecklist) {
    if (item.text.trim().length > 200) throw new LocalDbError('VALIDATION', 'A checklist item is too long.');
  }
  return cleanChecklist;
}

export async function listNotes(search?: string): Promise<Note[]> {
  const db = await getDb();
  let rows: NoteRow[];
  if (search?.trim()) {
    const like = `%${search.trim().toLowerCase()}%`;
    rows = await db.getAllAsync<NoteRow>(
      `SELECT DISTINCT n.*
       FROM notes n
       LEFT JOIN note_checklist_items c ON c.note_id = n.id
       WHERE lower(n.title) LIKE ? OR lower(n.body) LIKE ? OR lower(c.text) LIKE ?
       ORDER BY n.pinned DESC, n.updated_at DESC`,
      like,
      like,
      like,
    );
  } else {
    rows = await db.getAllAsync<NoteRow>('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC');
  }

  if (rows.length === 0) return [];
  const allItems = await db.getAllAsync<ChecklistRow>(
    'SELECT * FROM note_checklist_items ORDER BY note_id, position ASC',
  );
  const byNote = new Map<string, ChecklistItem[]>();
  for (const c of allItems) {
    const arr = byNote.get(c.note_id) ?? [];
    arr.push({ id: c.id, text: c.text, done: c.done === 1 });
    byNote.set(c.note_id, arr);
  }
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    checklist: byNote.get(r.id) ?? [],
    pinned: r.pinned === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function getNote(id: string): Promise<Note> {
  const db = await getDb();
  const row = await db.getFirstAsync<NoteRow>('SELECT * FROM notes WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Note not found.');
  const items = await db.getAllAsync<ChecklistRow>(
    'SELECT * FROM note_checklist_items WHERE note_id = ? ORDER BY position ASC',
    id,
  );
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    checklist: items.map((c) => ({ id: c.id, text: c.text, done: c.done === 1 })),
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createNote(input: NoteInput): Promise<Note> {
  const title = input.title.trim();
  const body = input.body;
  const cleanChecklist = validateNoteContent(title, body, input.checklist);

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO notes (id, title, body, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      title,
      body,
      input.pinned ? 1 : 0,
      now,
      now,
    );
    for (let i = 0; i < cleanChecklist.length; i++) {
      const item = cleanChecklist[i]!;
      await db.runAsync(
        'INSERT INTO note_checklist_items (id, note_id, position, text, done) VALUES (?, ?, ?, ?, ?)',
        item.id ?? generateId(),
        id,
        i,
        item.text.trim(),
        item.done ? 1 : 0,
      );
    }
  });
  return getNote(id);
}

export async function updateNote(id: string, patch: Partial<NoteInput>): Promise<Note> {
  const db = await getDb();
  const existing = await getNote(id);
  const title = patch.title !== undefined ? patch.title.trim() : existing.title;
  const body = patch.body !== undefined ? patch.body : existing.body;
  const checklist = patch.checklist !== undefined ? patch.checklist : existing.checklist;
  const pinned = patch.pinned !== undefined ? patch.pinned : existing.pinned;

  // Enforce non-empty note invariant on update too (fixes server PATCH bug).
  const cleanChecklist = validateNoteContent(title, body, checklist);
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE notes SET title = ?, body = ?, pinned = ?, updated_at = ? WHERE id = ?',
      title,
      body,
      pinned ? 1 : 0,
      now,
      id,
    );
    if (patch.checklist !== undefined) {
      await db.runAsync('DELETE FROM note_checklist_items WHERE note_id = ?', id);
      for (let i = 0; i < cleanChecklist.length; i++) {
        const item = cleanChecklist[i]!;
        await db.runAsync(
          'INSERT INTO note_checklist_items (id, note_id, position, text, done) VALUES (?, ?, ?, ?, ?)',
          item.id ?? generateId(),
          id,
          i,
          item.text.trim(),
          item.done ? 1 : 0,
        );
      }
    }
  });
  return getNote(id);
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM notes WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Note not found.');
}
