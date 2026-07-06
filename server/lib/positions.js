// Fractional/gapped position helpers so a board move is a single UPDATE.
// New deals in an empty/append case get position = maxPosition + GAP.
// Moves between two neighbors get the midpoint. When the gap between neighbors
// shrinks below MIN_GAP, the caller should renumber the whole column.
const GAP = 1000;
const MIN_GAP = 1;

function nextAppendPosition(db, stageId) {
  const row = db.prepare('SELECT COALESCE(MAX(position), 0) AS m FROM deals WHERE stage_id = ?').get(stageId);
  return row.m + GAP;
}

// Compute a position for inserting a deal into `stageId` at zero-based index `index`
// among the *other* deals currently in that stage (already ordered by position).
// Returns { position, needsRenumber } — if needsRenumber is true, caller should
// renumber the stage's deals with GAP spacing and then use the returned index directly.
function computeInsertPosition(orderedPositions, index) {
  const n = orderedPositions.length;
  const clamped = Math.max(0, Math.min(index, n));

  if (n === 0) return { position: GAP, needsRenumber: false };

  if (clamped === 0) {
    const first = orderedPositions[0];
    const candidate = first - GAP;
    return { position: candidate, needsRenumber: false };
  }
  if (clamped === n) {
    const last = orderedPositions[n - 1];
    return { position: last + GAP, needsRenumber: false };
  }
  const before = orderedPositions[clamped - 1];
  const after = orderedPositions[clamped];
  const diff = after - before;
  if (diff < MIN_GAP) {
    return { position: null, needsRenumber: true };
  }
  return { position: before + diff / 2, needsRenumber: false };
}

function renumberStage(db, stageId) {
  const deals = db.prepare('SELECT id FROM deals WHERE stage_id = ? ORDER BY position ASC, id ASC').all(stageId);
  const stmt = db.prepare('UPDATE deals SET position = ? WHERE id = ?');
  const tx = db.transaction((rows) => {
    rows.forEach((d, i) => stmt.run((i + 1) * GAP, d.id));
  });
  tx(deals);
  return deals.map((d, i) => ({ id: d.id, position: (i + 1) * GAP }));
}

module.exports = { GAP, MIN_GAP, nextAppendPosition, computeInsertPosition, renumberStage };
