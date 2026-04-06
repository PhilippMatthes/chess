/** Piece constants representing chess pieces (or empty squares).
 * Values 1-6 are black pieces, 7-12 are white pieces, 0 is empty. */
export const NN = 0;
export const BP = 1;
export const BN = 2;
export const BB = 3;
export const BR = 4;
export const BQ = 5;
export const BK = 6;
export const WP = 7;
export const WN = 8;
export const WB = 9;
export const WR = 10;
export const WQ = 11;
export const WK = 12;

/** Reports whether the piece is a white piece. */
export function isWhite(f) { return f >= WP && f <= WK; }

/** Reports whether the piece is a black piece. */
export function isBlack(f) { return f >= BP && f <= BK; }

/** Reports whether the piece belongs to the given player. */
export function belongsTo(f, player) {
  return player === White ? isWhite(f) : isBlack(f);
}

// Import White here to avoid circular dependency — player.js has no imports.
import { White } from "./player.js";
