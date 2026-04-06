import { clonePosition } from "./position.js";
import {
  NN, BP, BN, BB, BR, BQ, BK, WP, WN, WB, WR, WQ, WK,
  isWhite, isBlack, belongsTo,
} from "./piece.js";
import { White, Black } from "./player.js";
import { isAttacked, inCheck } from "./attack.js";

/** Returns the rank index (0 = rank 8, 7 = rank 1) for a board square. */
export function sqRank(sq) { return (sq >> 3); }

/** Returns the file index (0 = a-file, 7 = h-file) for a board square. */
export function sqFile(sq) { return sq & 7; }

/**
 * Creates a new Game by moving a piece from src to dst.
 * Handles en passant captures, double pawn push targets,
 * castling rook movement, and castling rights revocation.
 */
export function makeMove(game, src, dst, promoteTo) {
  const ng = cloneGame(game);
  ng.enPassantSquare = -1;

  const piece = ng.pos[src];
  const captured = ng.pos[dst];

  // Half-move clock: reset on pawn move or capture, increment otherwise
  if (piece === WP || piece === BP || captured !== NN) {
    ng.halfMoveClock = 0;
  } else {
    ng.halfMoveClock = (game.halfMoveClock || 0) + 1;
  }

  ng.pos[src] = NN;
  ng.pos[dst] = promoteTo !== NN ? promoteTo : piece;

  // En passant capture
  if ((piece === WP || piece === BP) && dst === game.enPassantSquare) {
    if (piece === WP) {
      ng.pos[dst + 8] = NN;
    } else {
      ng.pos[dst - 8] = NN;
    }
  }

  // Double pawn push
  if (piece === WP && sqRank(src) - sqRank(dst) === 2) {
    ng.enPassantSquare = src - 8;
  }
  if (piece === BP && sqRank(dst) - sqRank(src) === 2) {
    ng.enPassantSquare = src + 8;
  }

  // Castling rook movement
  if (piece === WK && src === 60) {
    if (dst === 62) { ng.pos[63] = NN; ng.pos[61] = WR; }
    if (dst === 58) { ng.pos[56] = NN; ng.pos[59] = WR; }
  }
  if (piece === BK && src === 4) {
    if (dst === 6) { ng.pos[7] = NN; ng.pos[5] = BR; }
    if (dst === 2) { ng.pos[0] = NN; ng.pos[3] = BR; }
  }

  // Revoke castling rights
  if (piece === WK) { ng.castleWK = false; ng.castleWQ = false; }
  if (piece === BK) { ng.castleBK = false; ng.castleBQ = false; }
  if (src === 63 || dst === 63) ng.castleWK = false;
  if (src === 56 || dst === 56) ng.castleWQ = false;
  if (src === 7 || dst === 7) ng.castleBK = false;
  if (src === 0 || dst === 0) ng.castleBQ = false;

  return ng;
}

/** Clones a Game (deep-copies the position array). */
export function cloneGame(game) {
  return {
    pos: clonePosition(game.pos),
    castleWK: game.castleWK,
    castleWQ: game.castleWQ,
    castleBK: game.castleBK,
    castleBQ: game.castleBQ,
    enPassantSquare: game.enPassantSquare,
    halfMoveClock: game.halfMoveClock,
  };
}

/**
 * Returns all legal moves for the given player as an array of new Game states.
 * Includes pawn double push, en passant, promotion (Q/R/B/N), and castling.
 */
export function moves(game, player) {
  const result = [];

  for (let sq = 0; sq < 64; sq++) {
    const piece = game.pos[sq];
    if (!belongsTo(piece, player)) continue;

    const r = sqRank(sq);
    const f = sqFile(sq);

    switch (piece) {
      case WP: whitePawnMoves(game, sq, r, f, result); break;
      case BP: blackPawnMoves(game, sq, r, f, result); break;
      case WN: case BN: knightMoves(game, sq, r, f, player, result); break;
      case WB: case BB: slidingMoves(game, sq, r, f, player, [[-1,-1],[-1,1],[1,-1],[1,1]], result); break;
      case WR: case BR: slidingMoves(game, sq, r, f, player, [[-1,0],[1,0],[0,-1],[0,1]], result); break;
      case WQ: case BQ: slidingMoves(game, sq, r, f, player, [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]], result); break;
      case WK: kingMoves(game, sq, r, f, White, result); break;
      case BK: kingMoves(game, sq, r, f, Black, result); break;
    }
  }

  return result.filter(m => !inCheck(m, player));
}

function whitePawnMoves(game, sq, r, f, out) {
  if (r - 1 >= 0 && game.pos[sq - 8] === NN) {
    if (r - 1 === 0) {
      for (const promo of [WQ, WR, WB, WN]) out.push(makeMove(game, sq, sq - 8, promo));
    } else {
      out.push(makeMove(game, sq, sq - 8, NN));
    }
    if (r === 6 && game.pos[sq - 16] === NN) {
      out.push(makeMove(game, sq, sq - 16, NN));
    }
  }
  for (const df of [-1, 1]) {
    const nf = f + df;
    if (nf < 0 || nf >= 8) continue;
    const dst = sq - 8 + df;
    if (isBlack(game.pos[dst]) || dst === game.enPassantSquare) {
      if (r - 1 === 0) {
        for (const promo of [WQ, WR, WB, WN]) out.push(makeMove(game, sq, dst, promo));
      } else {
        out.push(makeMove(game, sq, dst, NN));
      }
    }
  }
}

function blackPawnMoves(game, sq, r, f, out) {
  if (r + 1 < 8 && game.pos[sq + 8] === NN) {
    if (r + 1 === 7) {
      for (const promo of [BQ, BR, BB, BN]) out.push(makeMove(game, sq, sq + 8, promo));
    } else {
      out.push(makeMove(game, sq, sq + 8, NN));
    }
    if (r === 1 && game.pos[sq + 16] === NN) {
      out.push(makeMove(game, sq, sq + 16, NN));
    }
  }
  for (const df of [-1, 1]) {
    const nf = f + df;
    if (nf < 0 || nf >= 8) continue;
    const dst = sq + 8 + df;
    if (isWhite(game.pos[dst]) || dst === game.enPassantSquare) {
      if (r + 1 === 7) {
        for (const promo of [BQ, BR, BB, BN]) out.push(makeMove(game, sq, dst, promo));
      } else {
        out.push(makeMove(game, sq, dst, NN));
      }
    }
  }
}

function knightMoves(game, sq, r, f, player, out) {
  for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    const nr = r + dr, nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const dst = nr * 8 + nf;
      if (!belongsTo(game.pos[dst], player)) {
        out.push(makeMove(game, sq, dst, NN));
      }
    }
  }
}

function slidingMoves(game, sq, r, f, player, dirs, out) {
  for (const [dr, df] of dirs) {
    let nr = r + dr, nf = f + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const dst = nr * 8 + nf;
      const target = game.pos[dst];
      if (belongsTo(target, player)) break;
      out.push(makeMove(game, sq, dst, NN));
      if (target !== NN) break;
      nr += dr;
      nf += df;
    }
  }
}

function kingMoves(game, sq, r, f, player, out) {
  for (const [dr, df] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
    const nr = r + dr, nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const dst = nr * 8 + nf;
      if (!belongsTo(game.pos[dst], player)) {
        out.push(makeMove(game, sq, dst, NN));
      }
    }
  }

  if (player === White && sq === 60 && !inCheck(game, White)) {
    if (game.castleWK && game.pos[61] === NN && game.pos[62] === NN &&
        !isAttacked(game, 61, Black) && !isAttacked(game, 62, Black)) {
      out.push(makeMove(game, 60, 62, NN));
    }
    if (game.castleWQ && game.pos[59] === NN && game.pos[58] === NN && game.pos[57] === NN &&
        !isAttacked(game, 59, Black) && !isAttacked(game, 58, Black)) {
      out.push(makeMove(game, 60, 58, NN));
    }
  }
  if (player === Black && sq === 4 && !inCheck(game, Black)) {
    if (game.castleBK && game.pos[5] === NN && game.pos[6] === NN &&
        !isAttacked(game, 5, White) && !isAttacked(game, 6, White)) {
      out.push(makeMove(game, 4, 6, NN));
    }
    if (game.castleBQ && game.pos[3] === NN && game.pos[2] === NN && game.pos[1] === NN &&
        !isAttacked(game, 3, White) && !isAttacked(game, 2, White)) {
      out.push(makeMove(game, 4, 2, NN));
    }
  }
}
