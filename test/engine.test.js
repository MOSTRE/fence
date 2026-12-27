const test = require('node:test');
const assert = require('node:assert/strict');
const Fence = require('../fence.js');

function clueSum(n, loop) {
  const counts = Fence.countsForLoop(n, loop);
  return counts;
}

for (const size of [5, 7, 9]) {
  test(`size ${size}: puzzle has a valid unique solution`, () => {
    for (const seed of [1, 42, 1337]) {
      const puzzle = Fence.generate(size, seed);
      const counts = clueSum(size, puzzle.solution);

      // every revealed clue matches the loop
      for (let i = 0; i < size * size; i++) {
        if (puzzle.clues[i] >= 0) assert.equal(counts[i], puzzle.clues[i]);
      }

      // the loop is closed and single
      assert.equal(Fence.isSingleLoop(size, puzzle.solution), true);

      // and it is the only solution to the revealed clues
      assert.equal(Fence.countSolutions(size, puzzle.clues, 2), 1);
    }
  });
}

test('same seed gives the same puzzle, different seeds differ', () => {
  const a = Fence.generate(7, 2024);
  const b = Fence.generate(7, 2024);
  const c = Fence.generate(7, 2025);
  assert.deepEqual(Array.from(a.clues), Array.from(b.clues));
  assert.notDeepEqual(Array.from(a.clues), Array.from(c.clues));
});

test('checkProgress accepts only a finished loop that fits the clues', () => {
  const n = 7;
  const puzzle = Fence.generate(n, 99);
  const solved = new Int8Array(Fence.edgeCount(n));
  for (let e = 0; e < solved.length; e++) solved[e] = puzzle.solution[e] ? 1 : 0;
  assert.equal(Fence.checkProgress(n, puzzle.clues, solved), true);

  // an empty board is not solved
  const empty = new Int8Array(Fence.edgeCount(n)).fill(-1);
  assert.equal(Fence.checkProgress(n, puzzle.clues, empty), false);

  // one wrong cross instead of a line breaks it
  const broken = solved.slice();
  for (let e = 0; e < broken.length; e++) if (broken[e] === 1) { broken[e] = 2; break; }
  assert.equal(Fence.checkProgress(n, puzzle.clues, broken), false);
});
