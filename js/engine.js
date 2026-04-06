import {
  NN, BP, BN, BB, BR, BQ, BK, WP, WN, WB, WR, WQ, WK,
  isWhite, isBlack, belongsTo,
} from "./piece.js";
import { White, Black } from "./player.js";
import { moves } from "./moves.js";
import { isInsufficientMaterial } from "./game.js";
import { inCheck } from "./attack.js";

let nodeCount = 0;
let searchDeadline = 0;
let searchAborted = false;
let progressCallback = null;
let lastProgressTime = 0;

/** Abort the current search (called from outside, e.g. worker). */
export function abortSearch() {
  searchAborted = true;
}

// Material values indexed by piece constant.
const MATERIAL = new Int16Array(13);
MATERIAL[WP] = 100;  MATERIAL[BP] = 100;
MATERIAL[WN] = 320;  MATERIAL[BN] = 320;
MATERIAL[WB] = 330;  MATERIAL[BB] = 330;
MATERIAL[WR] = 500;  MATERIAL[BR] = 500;
MATERIAL[WQ] = 900;  MATERIAL[BQ] = 900;
MATERIAL[WK] = 20000; MATERIAL[BK] = 20000;

// Piece-square tables from white's perspective (index 0 = a8, 63 = h1).
// For black pieces, the table is mirrored vertically (index = 63 - sq).

const PST_PAWN = new Int8Array([
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 25, 25, 10,  5,  5,
   0,  0,  0, 20, 20,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
]);

const PST_KNIGHT = new Int8Array([
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
]);

const PST_BISHOP = new Int8Array([
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
]);

const PST_ROOK = new Int8Array([
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
]);

const PST_QUEEN = new Int8Array([
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
]);

const PST_KING_MID = new Int8Array([
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20,
]);

// Map piece type to its PST (white perspective).
const PST = [];
PST[WP] = PST_PAWN;    PST[BP] = PST_PAWN;
PST[WN] = PST_KNIGHT;  PST[BN] = PST_KNIGHT;
PST[WB] = PST_BISHOP;  PST[BB] = PST_BISHOP;
PST[WR] = PST_ROOK;    PST[BR] = PST_ROOK;
PST[WQ] = PST_QUEEN;   PST[BQ] = PST_QUEEN;
PST[WK] = PST_KING_MID; PST[BK] = PST_KING_MID;

/**
 * Evaluates the board from white's perspective.
 * Positive = white advantage, negative = black advantage.
 */
export function evaluate(game) {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const piece = game.pos[sq];
    if (piece === NN) continue;
    if (isWhite(piece)) {
      score += MATERIAL[piece] + PST[piece][sq];
    } else {
      // Mirror the PST index for black (flip vertically).
      score -= MATERIAL[piece] + PST[piece][63 - sq];
    }
  }
  return score;
}

/**
 * Orders moves to improve alpha-beta pruning.
 * Captures are scored by MVV-LVA and sorted first.
 */
function orderMoves(game, gameMoves, player) {
  const scored = gameMoves.map(m => {
    let score = 0;
    // Check for captures: find squares where opponent piece disappeared
    for (let sq = 0; sq < 64; sq++) {
      if (belongsTo(game.pos[sq], !player) && !belongsTo(m.pos[sq], !player)) {
        score += MATERIAL[game.pos[sq]]; // captured piece value
      }
    }
    return { m, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map(s => s.m);
}

/**
 * Minimax search with alpha-beta pruning.
 * Returns the evaluation score for the position.
 */
function alphabeta(game, player, depth, alpha, beta, maximizing) {
  if (searchAborted) return 0;
  nodeCount++;

  // 50-move rule draw
  if ((game.halfMoveClock || 0) >= 100) return 0;

  const allMoves = moves(game, player);

  // Terminal: no legal moves
  if (allMoves.length === 0) {
    if (inCheck(game, player)) {
      // Checkmate — penalize by depth so engine prefers faster mates
      return maximizing ? -20000 + (100 - depth) : 20000 - (100 - depth);
    }
    return 0; // Stalemate
  }

  if (depth === 0) return evaluate(game);

  // Check time periodically (every 4096 nodes) to avoid overhead
  if ((nodeCount & 4095) === 0) {
    const now = Date.now();
    if (now >= searchDeadline) {
      searchAborted = true;
      return 0;
    }
    // Fire progress callback ~every 100ms
    if (progressCallback && now - lastProgressTime >= 100) {
      lastProgressTime = now;
      progressCallback({ nodes: nodeCount });
    }
  }

  const ordered = orderMoves(game, allMoves, player);
  const nextPlayer = !player;

  if (maximizing) {
    let value = -Infinity;
    for (const m of ordered) {
      value = Math.max(value, alphabeta(m, nextPlayer, depth - 1, alpha, beta, false));
      if (searchAborted) return value;
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return value;
  } else {
    let value = Infinity;
    for (const m of ordered) {
      value = Math.min(value, alphabeta(m, nextPlayer, depth - 1, alpha, beta, true));
      if (searchAborted) return value;
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value;
  }
}

/**
 * Iterative deepening search. Searches progressively deeper until the time
 * budget is exhausted, then returns the best result from the deepest
 * completed search.
 *
 * @param {Game} game - current game state
 * @param {Player} player - the player to move
 * @param {number} timeLimit - time budget in ms (default 2000)
 * @param {Function|null} onProgress - optional callback fired with { nodes, score?, depth? }
 * @returns {{ game: Game, score: number, nodes: number, depth: number }}
 */
export function bestMove(game, player, timeLimit = 2000, onProgress = null) {
  nodeCount = 0;
  searchAborted = false;
  searchDeadline = Date.now() + timeLimit;
  progressCallback = onProgress;
  lastProgressTime = Date.now();

  const allMoves = moves(game, player);
  if (allMoves.length === 0) return null;
  if (allMoves.length === 1) {
    // Only one legal move — play it immediately
    return { game: allMoves[0], score: evaluate(allMoves[0]), nodes: 1, depth: 0 };
  }

  const maximizing = player === White;
  const nextPlayer = !player;
  let bestResult = null;

  for (let depth = 1; depth <= 20; depth++) {
    if (Date.now() >= searchDeadline) break;

    const ordered = bestResult
      ? reorderWithBest(allMoves, bestResult.game, game, player)
      : orderMoves(game, allMoves, player);

    let best = null;
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    const scored = []; // collect all (move, score) pairs for randomness
    searchAborted = false;

    for (const m of ordered) {
      if (Date.now() >= searchDeadline) {
        searchAborted = true;
        break;
      }
      const score = alphabeta(m, nextPlayer, depth - 1, alpha, beta, !maximizing);
      if (searchAborted) break;

      scored.push({ game: m, score });
      if (maximizing) {
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
        alpha = Math.max(alpha, bestScore);
      } else {
        if (score < bestScore) {
          bestScore = score;
          best = m;
        }
        beta = Math.min(beta, bestScore);
      }
    }

    // Only use this depth's result if the search completed fully
    if (!searchAborted && best) {
      // Pick randomly among moves within 5cp of the best score
      const candidates = scored.filter(s =>
        maximizing ? (s.score >= bestScore - 5) : (s.score <= bestScore + 5)
      );
      if (candidates.length > 1) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        bestResult = { game: pick.game, score: pick.score, depth };
      } else {
        bestResult = { game: best, score: bestScore, depth };
      }

      // Fire progress with full depth info
      if (onProgress) {
        onProgress({ nodes: nodeCount, score: bestResult.score, depth });
      }
    }
  }

  progressCallback = null;

  if (!bestResult) {
    // Fallback: return the first legal move
    bestResult = { game: allMoves[0], score: evaluate(allMoves[0]), depth: 0 };
  }

  return { ...bestResult, nodes: nodeCount };
}

/**
 * Reorders moves so the previous best move is searched first (improves pruning).
 */
function reorderWithBest(allMoves, prevBest, game, player) {
  const ordered = orderMoves(game, allMoves, player);
  // Find the previous best move in the list and move it to front
  const idx = ordered.findIndex(m => m.pos.every((v, i) => v === prevBest.pos[i]));
  if (idx > 0) {
    const [best] = ordered.splice(idx, 1);
    ordered.unshift(best);
  }
  return ordered;
}

/**
 * Checks if the game is an automatic draw.
 * @param {Game} game - current position
 * @param {Map<string, number>} positionCounts - map of positionKey → occurrence count
 * @param {string} currentKey - positionKey for the current position
 * @returns {string|null} draw reason or null
 */
export function checkDraw(game, positionCounts, currentKey) {
  if (positionCounts && positionCounts.get(currentKey) >= 3) return "threefold repetition";
  if ((game.halfMoveClock || 0) >= 100) return "50-move rule";
  if (isInsufficientMaterial(game)) return "insufficient material";
  return null;
}

/**
 * Returns true if the AI should offer a draw based on the evaluation and game phase.
 * Only offers in the late game (few pieces remaining) when the score is near equal.
 */
export function wantsDraw(game, score) {
  if (Math.abs(score) > 50) return false;
  // Count non-king, non-pawn pieces (major + minor) to gauge game phase
  let minorMajor = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = game.pos[sq];
    if (p !== NN && p !== WP && p !== BP && p !== WK && p !== BK) minorMajor++;
  }
  // Late game: 4 or fewer minor/major pieces remain (e.g. each side has ≤2)
  return minorMajor <= 4;
}
