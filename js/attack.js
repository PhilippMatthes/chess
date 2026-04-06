import { NN, BP, BN, BB, BR, BQ, BK, WP, WN, WB, WR, WQ, WK } from "./piece.js";
import { White } from "./player.js";
import { sqRank, sqFile } from "./moves.js";

/**
 * Reports whether the given square is attacked by any piece belonging to
 * the specified player. Used for castling validation and check detection.
 */
export function isAttacked(game, sq, by) {
  const r = sqRank(sq);
  const f = sqFile(sq);

  // Knight attacks
  const enemyKnight = by === White ? WN : BN;
  for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    const nr = r + dr, nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      if (game.pos[nr * 8 + nf] === enemyKnight) return true;
    }
  }

  // King attacks
  const enemyKing = by === White ? WK : BK;
  for (let dr = -1; dr <= 1; dr++) {
    for (let df = -1; df <= 1; df++) {
      if (dr === 0 && df === 0) continue;
      const nr = r + dr, nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        if (game.pos[nr * 8 + nf] === enemyKing) return true;
      }
    }
  }

  // Pawn attacks
  if (by === White) {
    if (r + 1 < 8) {
      if (f - 1 >= 0 && game.pos[(r + 1) * 8 + (f - 1)] === WP) return true;
      if (f + 1 < 8 && game.pos[(r + 1) * 8 + (f + 1)] === WP) return true;
    }
  } else {
    if (r - 1 >= 0) {
      if (f - 1 >= 0 && game.pos[(r - 1) * 8 + (f - 1)] === BP) return true;
      if (f + 1 < 8 && game.pos[(r - 1) * 8 + (f + 1)] === BP) return true;
    }
  }

  // Sliding pieces
  const [enemyBishop, enemyRook, enemyQueen] = by === White
    ? [WB, WR, WQ]
    : [BB, BR, BQ];

  // Diagonals (bishop + queen)
  for (const [dr, df] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let nr = r + dr, nf = f + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const piece = game.pos[nr * 8 + nf];
      if (piece !== NN) {
        if (piece === enemyBishop || piece === enemyQueen) return true;
        break;
      }
      nr += dr;
      nf += df;
    }
  }

  // Straights (rook + queen)
  for (const [dr, df] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let nr = r + dr, nf = f + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const piece = game.pos[nr * 8 + nf];
      if (piece !== NN) {
        if (piece === enemyRook || piece === enemyQueen) return true;
        break;
      }
      nr += dr;
      nf += df;
    }
  }

  return false;
}

/** Reports whether the given player's king is currently in check. */
export function inCheck(game, player) {
  const king = player === White ? WK : BK;
  for (let sq = 0; sq < 64; sq++) {
    if (game.pos[sq] === king) {
      return isAttacked(game, sq, !player);
    }
  }
  return false;
}
