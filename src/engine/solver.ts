// Port of Swift `BFSSolver.solve`: breadth-first search over legal moves. Gives shortest solutions, so
// `path.length` is the optimal move count when the search completes within the caps.
import { applyAndResolve } from './resolver';
import { enumerateLegalMoves } from './slide';
import type { Board, Move } from './types';

export interface SolveOptions {
  stateCap?: number;
  maxDepth?: number;
}
export interface SolveResult {
  outcome: 'solved' | 'unsolvable' | 'capped';
  path: Move[];
  statesExplored: number;
}

/** Normalized state key: cell contents, remaining capacities, and cat positions/colors (ids and counters ignored). */
export function stateKey(b: Board): string {
  const parts: string[] = [];
  for (const c of b.cells) {
    if (c.kind === 'empty') continue;
    parts.push(
      `${c.col},${c.row},${c.kind},${c.color ?? ''},${c.pieceId ?? ''},${c.lock ?? ''},${c.clear ?? ''},${c.reveal ?? ''},${c.fuse ?? ''},${c.conv ?? ''},${c.starred ? 1 : 0}`,
    );
  }
  const caps = Object.keys(b.caps).sort().map(k => `${k}=${b.caps[k]}`);
  const cats = b.cats
    .map(t => `${t.row},${t.col},${t.color},${t.starred ? 1 : 0}`)
    .sort();
  return `${parts.join('|')}#${caps.join(',')}#${cats.join(';')}`;
}

export function solve(initial: Board, opts: SolveOptions = {}): SolveResult {
  const stateCap = opts.stateCap ?? 200_000;
  const maxDepth = opts.maxDepth ?? 64;
  if (initial.cats.length === 0) return { outcome: 'solved', path: [], statesExplored: 1 };

  interface Node { board: Board; parent: Node | null; move: Move | null; depth: number }
  const pathOf = (n: Node, last?: Move) => {
    const out: Move[] = last ? [last] : [];
    for (let x: Node | null = n; x && x.move; x = x.parent) out.push(x.move);
    return out.reverse();
  };
  const visited = new Set<string>([stateKey(initial)]);
  let frontier: Node[] = [{ board: initial, parent: null, move: null, depth: 0 }];
  let explored = 0;

  while (frontier.length) {
    const nextFrontier: Node[] = [];
    for (const node of frontier) {
      explored++;
      if (explored >= stateCap) return { outcome: 'capped', path: [], statesExplored: explored };
      if (node.depth >= maxDepth) continue;
      for (const move of enumerateLegalMoves(node.board)) {
        const r = applyAndResolve(move, node.board);
        if (r.outcome.kind === 'won') return { outcome: 'solved', path: pathOf(node, move), statesExplored: explored };
        if (r.outcome.kind === 'detonated' || r.outcome.kind === 'stranded') continue;
        const k = stateKey(r.board);
        if (visited.has(k)) continue;
        visited.add(k);
        nextFrontier.push({ board: r.board, parent: node, move, depth: node.depth + 1 });
      }
    }
    frontier = nextFrontier;
  }
  return { outcome: 'unsolvable', path: [], statesExplored: explored };
}
