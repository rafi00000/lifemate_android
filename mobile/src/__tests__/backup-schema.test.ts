import { buildBackupFile, parseBackupJson, sha256Hex, type BackupData } from '@/services/backup/schema';

const sampleData = (): BackupData => ({
  profile: {
    name: 'Nadia',
    currency: 'BDT',
    defaultReminderTime: '09:00',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  tasks: [
    {
      id: 't1',
      title: 'Pay electricity bill',
      notes: '',
      priority: 'high',
      dueDate: '2026-04-12',
      dueTime: '10:00',
      recurrence: 'monthly',
      anchorDay: 12,
      reminderMinutesBefore: 30,
      completed: false,
      completedAt: null,
      completedOn: null,
      previousDueDate: null,
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ],
  bills: [
    {
      id: 'b1',
      name: 'DESCO',
      amount: 185000,
      category: 'bills',
      dueDate: '2026-05-10',
      recurrence: 'monthly',
      anchorDay: 10,
      reminderDaysBefore: 2,
      notes: '',
      isPaid: false,
      lastPayment: { dueDate: '2026-04-10', paidOn: '2026-04-10', expenseId: 'e1' },
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-10T00:00:00.000Z',
    },
  ],
  expenses: [
    {
      id: 'e1',
      amount: 185000,
      category: 'bills',
      note: 'DESCO',
      date: '2026-04-10',
      billId: 'b1',
      createdAt: '2026-04-10T00:00:00.000Z',
      updatedAt: '2026-04-10T00:00:00.000Z',
    },
  ],
  budgets: [
    {
      month: '2026-04',
      overall: 2500000,
      categories: [{ category: 'food', limit: 800000 }],
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ],
  groceryLists: [
    {
      id: 'g1',
      name: 'Weekly Market',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
      items: [
        {
          id: 'gi1',
          listId: 'g1',
          name: 'Miniket Rice',
          quantity: 5,
          unit: 'kg',
          purchased: false,
          purchasedAt: null,
          createdAt: '2026-04-01T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
        },
      ],
    },
  ],
  notes: [
    {
      id: 'n1',
      title: 'Packing list',
      body: 'Keep light',
      checklist: [{ id: 'c1', text: 'Charger', done: true }],
      pinned: true,
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ],
});

describe('backup schema & integrity', () => {
  it('computes FIPS 180-4 SHA-256 digests accurately (including Unicode)', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('hello world')).toBe('b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
    // Multi-byte UTF-8 (Taka sign + Bangla)
    const unicodeDigest = sha256Hex('৳12,345 LifeMate বাংলা');
    expect(unicodeDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex('৳12,345 LifeMate বাংলা')).toBe(unicodeDigest);
  });

  it('builds and validates a complete backup payload cleanly', () => {
    const file = buildBackupFile(sampleData(), 'mongodb-export', '2026-04-12T10:00:00.000Z');
    const result = parseBackupJson(JSON.stringify(file));
    expect(result.warnings).toEqual([]);
    expect(result.backup.manifest.counts).toEqual({
      tasks: 1,
      expenses: 1,
      budgets: 1,
      bills: 1,
      groceryLists: 1,
      groceryItems: 1,
      notes: 1,
    });
    expect(result.backup.manifest.totalExpenseMinor).toBe(185000);
  });

  it('rejects tampered payloads when checksum mismatches', () => {
    const file = buildBackupFile(sampleData(), 'local-sqlite');
    file.data.expenses[0]!.amount = 999999;
    expect(() => parseBackupJson(JSON.stringify(file))).toThrow(/integrity check failed/i);
  });

  it('sanitizes dangling bill/expense foreign keys with warnings', () => {
    const data = sampleData();
    data.expenses[0]!.billId = 'missing-bill';
    data.bills[0]!.lastPayment!.expenseId = 'missing-expense';
    const file = buildBackupFile(data, 'mongodb-export');
    const result = parseBackupJson(JSON.stringify(file));
    expect(result.backup.data.expenses[0]!.billId).toBeNull();
    expect(result.backup.data.bills[0]!.lastPayment!.expenseId).toBeNull();
    expect(result.warnings.length).toBe(2);
  });

  it('accepts legacy v1 backups without v2 tables for backward compatibility', () => {
    const data = sampleData();
    const v1File = {
      app: 'lifemate',
      schemaVersion: 1,
      exportedAt: '2026-04-12T10:00:00.000Z',
      source: 'mongodb-export',
      manifest: {
        counts: {
          tasks: 1,
          expenses: 1,
          budgets: 1,
          bills: 1,
          groceryLists: 1,
          groceryItems: 1,
          notes: 1,
        },
        totalExpenseMinor: 185000,
        checksum: sha256Hex(JSON.stringify(data)),
      },
      data,
    };
    const parsed = parseBackupJson(JSON.stringify(v1File));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.backup.schemaVersion).toBe(1);
    expect(parsed.backup.data.habits).toBeUndefined();
  });
});
