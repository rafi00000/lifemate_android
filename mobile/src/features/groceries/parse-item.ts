export const GROCERY_UNITS = ['', 'kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'packet'] as const;

const UNIT_PATTERN = '(kg|g|l|ml|pcs|dozen|packet)';
const LEADING_WITH_UNIT = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*${UNIT_PATTERN}\\s+(.+)$`, 'i');
const LEADING_PLAIN = /^(\d+(?:\.\d+)?)\s+(.+)$/;
const TRAILING_WITH_UNIT = new RegExp(`^(.+?)\\s+[x×]?(\\d+(?:\\.\\d+)?)\\s*${UNIT_PATTERN}$`, 'i');
const TRAILING_EXPLICIT_X = /^(.+?)\s+[x×](\d+(?:\.\d+)?)$/i;

const normaliseUnit = (u?: string) => (!u ? '' : u.toLowerCase() === 'l' ? 'L' : u.toLowerCase());
const clampQty = (n: number) => (Number.isFinite(n) && n >= 0.01 && n <= 9999 ? Math.round(n * 100) / 100 : null);

/**
 * Parses natural shopping input:
 * "2 kg rice", "500 ml milk", "rice 2kg", "eggs x12", "3 apples" -> name, quantity, unit.
 * Avoids misparsing product names with bare trailing numbers like "Omega 3" or "Formula 1",
 * and rejects out-of-range quantities (0 or > 9999).
 */
export function parseQuickItem(raw: string): { name: string; quantity: number; unit: string } {
  const text = raw.trim().replace(/^[-*•\[\]x✓\s]+/, '').replace(/\s+/g, ' ').trim();
  if (!text) return { name: raw.trim(), quantity: 1, unit: '' };

  const leadUnit = text.match(LEADING_WITH_UNIT);
  if (leadUnit) {
    const qty = clampQty(Number(leadUnit[1]));
    if (qty !== null) return { quantity: qty, unit: normaliseUnit(leadUnit[2]), name: leadUnit[3]!.trim() };
  }

  const leadPlain = text.match(LEADING_PLAIN);
  if (leadPlain) {
    const qty = clampQty(Number(leadPlain[1]));
    // Avoid treating 4-digit years ("2026 calendar") as quantities.
    if (qty !== null && qty < 1900) return { quantity: qty, unit: '', name: leadPlain[2]!.trim() };
  }

  const trailUnit = text.match(TRAILING_WITH_UNIT);
  if (trailUnit) {
    const qty = clampQty(Number(trailUnit[2]));
    if (qty !== null) return { name: trailUnit[1]!.trim(), quantity: qty, unit: normaliseUnit(trailUnit[3]) };
  }

  const trailX = text.match(TRAILING_EXPLICIT_X);
  if (trailX) {
    const qty = clampQty(Number(trailX[2]));
    if (qty !== null) return { name: trailX[1]!.trim(), quantity: qty, unit: '' };
  }

  return { name: text, quantity: 1, unit: '' };
}

/** Parses multi-line pasted checklists into clean items. */
export function parsePastedGroceryText(text: string): { name: string; quantity: number; unit: string }[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^#{1,3}\s/.test(line))
    .map(parseQuickItem)
    .filter((item) => item.name.length > 0);
}
