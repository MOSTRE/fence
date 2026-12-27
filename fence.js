// Fence — a small Slitherlink engine.
// Edges are indexed in two blocks: horizontals first, then verticals.
// Works in a browser (window.Fence) and in Node (module.exports).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Fence = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function edgeCount(n) {
    return 2 * n * (n + 1);
  }

  // horizontal edge from (r,c) to (r,c+1)
  function hEdge(n, r, c) {
    return r * n + c;
  }

  // vertical edge from (r,c) to (r+1,c)
  function vEdge(n, r, c) {
    return n * (n + 1) + r * (n + 1) + c;
  }

  function cellEdges(n, r, c) {
    return [hEdge(n, r, c), hEdge(n, r + 1, c), vEdge(n, r, c), vEdge(n, r, c + 1)];
  }

  function edgeGeometry(n, e) {
    const W = n + 1;
    const split = n * W;
    if (e < split) {
      const r = Math.floor(e / n);
      const c = e % n;
      return { r1: r, c1: c, r2: r, c2: c + 1 };
    }
    const k = e - split;
    const r = Math.floor(k / W);
    const c = k % W;
    return { r1: r, c1: c, r2: r + 1, c2: c };
  }

  function edgeCells(n, e) {
    const split = n * (n + 1);
    const out = [];
    if (e < split) {
      const r = Math.floor(e / n);
      const c = e % n;
      if (r > 0) out.push((r - 1) * n + c);
      if (r < n) out.push(r * n + c);
    } else {
      const k = e - split;
      const r = Math.floor(k / (n + 1));
      const c = k % (n + 1);
      if (c > 0) out.push(r * n + c - 1);
      if (c < n) out.push(r * n + c);
    }
    return out;
  }

  // A random region of cells. Its outline is the loop.
  function growRegion(n, rng) {
    const N = n * n;
    const lo = Math.max(3, Math.round(N * 0.3));
    const hi = Math.max(lo + 1, Math.round(N * 0.72));
    const target = lo + Math.floor(rng() * (hi - lo + 1));
    const region = new Uint8Array(N);
    const frontier = [];
    const start = Math.floor(rng() * N);
    region[start] = 1;
    let size = 1;

    function addNeighbours(idx) {
      const r = Math.floor(idx / n);
      const c = idx % n;
      if (r > 0) frontier.push(idx - n);
      if (r < n - 1) frontier.push(idx + n);
      if (c > 0) frontier.push(idx - 1);
      if (c < n - 1) frontier.push(idx + 1);
    }
    addNeighbours(start);

    while (size < target && frontier.length) {
      // Sometimes take the most connected of a few candidates, so the
      // region grows in chunks instead of long thin snakes.
      let pick = Math.floor(rng() * frontier.length);
      if (rng() < 0.6) {
        for (let k = 0; k < 2; k++) {
          const other = Math.floor(rng() * frontier.length);
          if (region[frontier[other]]) continue;
          if (region[frontier[pick]] ||
              countRegionNeighbours(frontier[other]) > countRegionNeighbours(frontier[pick])) {
            pick = other;
          }
        }
      }
      const idx = frontier[pick];
      frontier[pick] = frontier[frontier.length - 1];
      frontier.pop();
      if (region[idx]) continue;
      region[idx] = 1;
      size++;
      addNeighbours(idx);
    }

    function countRegionNeighbours(idx) {
      const r = Math.floor(idx / n);
      const c = idx % n;
      let count = 0;
      if (r > 0 && region[idx - n]) count++;
      if (r < n - 1 && region[idx + n]) count++;
      if (c > 0 && region[idx - 1]) count++;
      if (c < n - 1 && region[idx + 1]) count++;
      return count;
    }

    // Fill any holes so the outline is one closed loop.
    const outside = new Uint8Array(N);
    const stack = [];
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / n);
      const c = i % n;
      if ((r === 0 || c === 0 || r === n - 1 || c === n - 1) && !region[i] && !outside[i]) {
        outside[i] = 1;
        stack.push(i);
      }
    }
    while (stack.length) {
      const idx = stack.pop();
      const r = Math.floor(idx / n);
      const c = idx % n;
      const next = [];
      if (r > 0) next.push(idx - n);
      if (r < n - 1) next.push(idx + n);
      if (c > 0) next.push(idx - 1);
      if (c < n - 1) next.push(idx + 1);
      for (const j of next) {
        if (!region[j] && !outside[j]) {
          outside[j] = 1;
          stack.push(j);
        }
      }
    }
    for (let i = 0; i < N; i++) {
      if (!region[i] && !outside[i]) region[i] = 1;
    }
    return region;
  }

  // Edges on the outline of a region.
  function outlineEdges(n, region) {
    const loop = new Uint8Array(edgeCount(n));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!region[r * n + c]) continue;
        if (r === 0 || !region[(r - 1) * n + c]) loop[hEdge(n, r, c)] = 1;
        if (r === n - 1 || !region[(r + 1) * n + c]) loop[hEdge(n, r + 1, c)] = 1;
        if (c === 0 || !region[r * n + c - 1]) loop[vEdge(n, r, c)] = 1;
        if (c === n - 1 || !region[r * n + c + 1]) loop[vEdge(n, r, c + 1)] = 1;
      }
    }
    return loop;
  }

  function countsForLoop(n, loop) {
    const counts = new Int8Array(n * n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let sum = 0;
        for (const e of cellEdges(n, r, c)) sum += loop[e];
        counts[r * n + c] = sum;
      }
    }
    return counts;
  }

  // True when the marked edges make exactly one closed loop.
  function isSingleLoop(n, loop) {
    const W = n + 1;
    const degree = new Uint8Array(W * W);
    let first = -1;
    let edgeTotal = 0;
    for (let e = 0; e < loop.length; e++) {
      if (!loop[e]) continue;
      edgeTotal++;
      const g = edgeGeometry(n, e);
      degree[g.r1 * W + g.c1]++;
      degree[g.r2 * W + g.c2]++;
      if (first === -1) first = g.r1 * W + g.c1;
    }
    if (first === -1) return false;
    for (let i = 0; i < degree.length; i++) {
      if (degree[i] !== 0 && degree[i] !== 2) return false;
    }
    // Walk the loop from the first vertex. Every edge must be reachable.
    const seen = new Uint8Array(W * W);
    let cur = first;
    let prevEdge = -1;
    let used = 0;
    for (;;) {
      seen[cur] = 1;
      const r = Math.floor(cur / W);
      const c = cur % W;
      const incident = [];
      if (r > 0) incident.push(vEdge(n, r - 1, c));
      if (r < n) incident.push(vEdge(n, r, c));
      if (c > 0) incident.push(hEdge(n, r, c - 1));
      if (c < n) incident.push(hEdge(n, r, c));
      let nextEdge = -1;
      for (const e of incident) {
        if (e !== prevEdge && loop[e]) {
          nextEdge = e;
          break;
        }
      }
      if (nextEdge === -1) return false;
      used++;
      const g = edgeGeometry(n, nextEdge);
      const a = g.r1 * W + g.c1;
      const b = g.r2 * W + g.c2;
      const nxt = a === cur ? b : a;
      prevEdge = nextEdge;
      cur = nxt;
      if (cur === first) break;
      if (used > edgeTotal) return false;
    }
    return used === edgeTotal;
  }

  // ---- Solver -------------------------------------------------------------

  function makeSolver(n, clues) {
    const E = edgeCount(n);
    const W = n + 1;
    const V = W * W;
    const cellEdgeLists = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) cellEdgeLists.push(cellEdges(n, r, c));
    }
    const vertexEdgeLists = [];
    for (let r = 0; r < W; r++) {
      for (let c = 0; c < W; c++) {
        const list = [];
        if (r > 0) list.push(vEdge(n, r - 1, c));
        if (r < n) list.push(vEdge(n, r, c));
        if (c > 0) list.push(hEdge(n, r, c - 1));
        if (c < n) list.push(hEdge(n, r, c));
        vertexEdgeLists.push(list);
      }
    }
    const ends = [];
    const edgeCellList = [];
    const edgeVertList = [];
    for (let e = 0; e < E; e++) {
      const g = edgeGeometry(n, e);
      ends.push([g.r1 * W + g.c1, g.r2 * W + g.c2]);
      edgeCellList.push(edgeCells(n, e));
      edgeVertList.push([g.r1 * W + g.c1, g.r2 * W + g.c2]);
    }

    function clone(st) {
      return { val: st.val.slice(), parent: st.parent.slice(), closed: st.closed };
    }

    function find(st, x) {
      while (st.parent[x] !== x) {
        st.parent[x] = st.parent[st.parent[x]];
        x = st.parent[x];
      }
      return x;
    }

    function assign(st, e, v, q) {
      const cur = st.val[e];
      if (cur !== -1) return cur === v;
      if (v === 1 && st.closed) return false;
      st.val[e] = v;
      if (v === 1) {
        const a = ends[e][0];
        const b = ends[e][1];
        const ra = find(st, a);
        const rb = find(st, b);
        if (ra === rb) {
          // This edge closes a loop. Nothing else may be drawn.
          st.closed = 1;
          for (let i = 0; i < E; i++) {
            if (i !== e && st.val[i] === -1) {
              if (!assign(st, i, 0, q)) return false;
            }
          }
        } else {
          st.parent[ra] = rb;
        }
      }
      for (const cell of edgeCellList[e]) q.push(cell);
      for (const vertex of edgeVertList[e]) q.push(n * n + vertex);
      return true;
    }

    function propagate(st, q) {
      while (q.length) {
        const item = q.pop();
        if (item < n * n) {
          const clue = clues[item];
          if (clue < 0) continue;
          const list = cellEdgeLists[item];
          let on = 0;
          let unknown = 0;
          for (const e of list) {
            const v = st.val[e];
            if (v === 1) on++;
            else if (v === -1) unknown++;
          }
          if (on > clue || on + unknown < clue) return false;
          if (on === clue) {
            for (const e of list) if (st.val[e] === -1 && !assign(st, e, 0, q)) return false;
          } else if (on + unknown === clue) {
            for (const e of list) if (st.val[e] === -1 && !assign(st, e, 1, q)) return false;
          }
        } else {
          const list = vertexEdgeLists[item - n * n];
          let on = 0;
          let unknown = 0;
          for (const e of list) {
            const v = st.val[e];
            if (v === 1) on++;
            else if (v === -1) unknown++;
          }
          if (on > 2) return false;
          if (on === 2) {
            for (const e of list) if (st.val[e] === -1 && !assign(st, e, 0, q)) return false;
          } else if (on === 1) {
            if (unknown === 0) return false;
            if (unknown === 1) {
              for (const e of list) if (st.val[e] === -1 && !assign(st, e, 1, q)) return false;
            }
          } else if (unknown === 1) {
            for (const e of list) if (st.val[e] === -1 && !assign(st, e, 0, q)) return false;
          }
        }
      }
      return true;
    }

    function pickBranch(st) {
      // Prefer an edge in the revealed cell with the fewest open edges left.
      let bestEdge = -1;
      let bestOpen = 99;
      for (let i = 0; i < n * n; i++) {
        if (clues[i] < 0) continue;
        let open = 0;
        let first = -1;
        for (const e of cellEdgeLists[i]) {
          if (st.val[e] === -1) {
            open++;
            if (first === -1) first = e;
          }
        }
        if (open > 0 && open < bestOpen) {
          bestOpen = open;
          bestEdge = first;
        }
      }
      if (bestEdge !== -1) return bestEdge;
      for (let e = 0; e < E; e++) if (st.val[e] === -1) return e;
      return -1;
    }

    function search(st, limit, out) {
      const e = pickBranch(st);
      if (e === -1) {
        out.push(st.val.slice());
        return;
      }
      for (const v of [1, 0]) {
        if (out.length >= limit) return;
        const child = clone(st);
        const q = [];
        if (assign(child, e, v, q) && propagate(child, q)) search(child, limit, out);
      }
    }

    return {
      solve(limit) {
        const st = { val: new Int8Array(E).fill(-1), parent: Int32Array.from({ length: V }, (_, i) => i), closed: 0 };
        const q = [];
        for (let i = 0; i < n * n; i++) if (clues[i] >= 0) q.push(i);
        for (let i = 0; i < V; i++) q.push(n * n + i);
        const out = [];
        if (propagate(st, q)) search(st, limit, out);
        return out;
      }
    };
  }

  function countSolutions(n, clues, limit) {
    return makeSolver(n, clues).solve(limit || 2).length;
  }

  function solveFirst(n, clues) {
    const found = makeSolver(n, clues).solve(1);
    return found.length ? found[0] : null;
  }

  // ---- Generator ----------------------------------------------------------

  // Returns { size, seed, clues, solution, attempts }.
  // clues uses -1 for cells with no number.
  function generate(n, seed) {
    const rng = mulberry32(seed);
    for (let attempt = 0; attempt < 80; attempt++) {
      const region = growRegion(n, rng);
      const loop = outlineEdges(n, region);
      if (!isSingleLoop(n, loop)) continue;
      const full = countsForLoop(n, loop);
      const clues = new Int8Array(n * n);
      const blanks = [];
      for (let i = 0; i < n * n; i++) {
        if (full[i] > 0) clues[i] = full[i];
        else {
          clues[i] = -1;
          blanks.push(i);
        }
      }
      if (countSolutions(n, clues, 2) === 1) {
        return { size: n, seed: seed >>> 0, clues, solution: loop, attempts: attempt + 1 };
      }
      shuffle(blanks, rng);
      for (const idx of blanks) {
        clues[idx] = 0;
        if (countSolutions(n, clues, 2) === 1) {
          return { size: n, seed: seed >>> 0, clues, solution: loop, attempts: attempt + 1 };
        }
      }
    }
    throw new Error('could not build a unique puzzle for size ' + n + ' seed ' + seed);
  }

  // Checks a player's edge set against the revealed clues.
  function checkProgress(n, clues, edges) {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const clue = clues[r * n + c];
        if (clue < 0) continue;
        let sum = 0;
        for (const e of cellEdges(n, r, c)) sum += edges[e] === 1 ? 1 : 0;
        if (sum !== clue) return false;
      }
    }
    const loop = new Uint8Array(edges.length);
    for (let e = 0; e < edges.length; e++) loop[e] = edges[e] === 1 ? 1 : 0;
    return isSingleLoop(n, loop);
  }

  return {
    mulberry32,
    edgeCount,
    hEdge,
    vEdge,
    cellEdges,
    edgeGeometry,
    edgeCells,
    countsForLoop,
    isSingleLoop,
    countSolutions,
    solveFirst,
    generate,
    checkProgress
  };
});
