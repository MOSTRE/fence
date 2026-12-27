# Fence

Fence is a small Slitherlink puzzle you can play in the browser. You get a grid with some numbers in it, and you draw one closed loop. Each number tells you how many of its four sides are part of the loop.

Play it here: https://mostre.github.io/fence/

No accounts, no ads, no build step. Open `index.html` and you are playing.

## How to play

- Tap an edge between two dots to draw a line.
- Tap a line again to cross it out. Tap once more to clear it.
- Right-click an edge to cross it out straight away.
- Every number tells you how many of the four edges around it are lines.
- The finished board has one closed loop. No loose ends, no crossings, no second loop.

Each puzzle has exactly one answer. The size buttons switch between 5×5, 7×7 and 9×9. Your progress and best times stay in your browser.

Every puzzle has a short address, for example `#/7/4821`. Share copies the link, so the same puzzle opens again on another device.

## How the puzzles are made

1. Grow a random blob of cells on the grid, starting from one cell.
2. Fill any holes, then take the outline of the blob as the loop.
3. Count how many outline edges touch each cell. Those counts become the numbers.
4. Hide the zeros, then check with a solver that only one loop fits the visible numbers. If more than one fits, show a zero and check again. If that is not enough, start over with a new blob.

The solver is a small backtracking search with two rules: a number cell knows its edge sum, and every dot on the loop has exactly two lines. It stops after finding two answers.

## Files

- `fence.js` — the puzzle engine: geometry, generator, solver and the win check. It also runs in Node.
- `app.js` — canvas drawing, taps, timer, saving and sharing.
- `index.html`, `style.css` — the page.
- `test/engine.test.js` — checks that generated puzzles are valid, have one answer, and that the win check rejects broken boards.

## Tests

```
node --test
```

Needs Node 18 or newer. No packages to install.

## License

MIT
