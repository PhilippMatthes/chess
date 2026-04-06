import { NN, BP, BN, BB, BR, BQ, BK, WP, WN, WB, WR, WQ, WK, isWhite } from "./piece.js";
import { White, Black } from "./player.js";
import { inCheck } from "./attack.js";
import { moves } from "./moves.js";

/**
 * Creates a new Game representing the initial setup of a standard chess game
 * with all pieces in their starting positions and all castling rights enabled.
 */
export function newGame() {
  return {
    pos: new Uint8Array([
      BR, BN, BB, BQ, BK, BB, BN, BR,
      BP, BP, BP, BP, BP, BP, BP, BP,
      NN, NN, NN, NN, NN, NN, NN, NN,
      NN, NN, NN, NN, NN, NN, NN, NN,
      NN, NN, NN, NN, NN, NN, NN, NN,
      NN, NN, NN, NN, NN, NN, NN, NN,
      WP, WP, WP, WP, WP, WP, WP, WP,
      WR, WN, WB, WQ, WK, WB, WN, WR,
    ]),
    castleWK: true,
    castleWQ: true,
    castleBK: true,
    castleBQ: true,
    enPassantSquare: -1,
    halfMoveClock: 0,
  };
}

/**
 * Returns a string key uniquely identifying the position for repetition detection.
 * Includes board, castling rights, and en passant — but NOT halfMoveClock.
 */
export function positionKey(game) {
  return game.pos.join(",") + "|" +
    (game.castleWK ? 1 : 0) + (game.castleWQ ? 1 : 0) +
    (game.castleBK ? 1 : 0) + (game.castleBQ ? 1 : 0) + "|" +
    game.enPassantSquare;
}

/**
 * Returns true if the position has insufficient material for either side to
 * deliver checkmate: K vs K, K+B vs K, K+N vs K, K+B vs K+B (same-color bishops).
 */
export function isInsufficientMaterial(game) {
  const whites = [];
  const blacks = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = game.pos[sq];
    if (p === NN) continue;
    if (isWhite(p)) whites.push({ piece: p, sq });
    else blacks.push({ piece: p, sq });
  }
  // K vs K
  if (whites.length === 1 && blacks.length === 1) return true;
  // K+minor vs K
  if (whites.length === 1 && blacks.length === 2) {
    const minor = blacks.find(e => e.piece !== BK);
    if (minor && (minor.piece === BN || minor.piece === BB)) return true;
  }
  if (blacks.length === 1 && whites.length === 2) {
    const minor = whites.find(e => e.piece !== WK);
    if (minor && (minor.piece === WN || minor.piece === WB)) return true;
  }
  // K+B vs K+B same-color bishops
  if (whites.length === 2 && blacks.length === 2) {
    const wb = whites.find(e => e.piece === WB);
    const bb = blacks.find(e => e.piece === BB);
    if (wb && bb) {
      const wColor = ((wb.sq >> 3) + (wb.sq & 7)) % 2;
      const bColor = ((bb.sq >> 3) + (bb.sq & 7)) % 2;
      if (wColor === bColor) return true;
    }
  }
  return false;
}

/**
 * Returns the player who has won by checkmate, or null if no winner yet.
 */
export function wins(game) {
  for (const player of [White, Black]) {
    const opponent = !player;
    if (inCheck(game, opponent) && moves(game, opponent).length === 0) {
      return player;
    }
  }
  return null;
}
