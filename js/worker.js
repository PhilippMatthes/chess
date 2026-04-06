import { bestMove, evaluate } from "./engine.js";

self.onmessage = (e) => {
  const { type, id, game, player, timeLimit } = e.data;

  if (type === "search") {
    if (game.pos && !(game.pos instanceof Uint8Array)) {
      game.pos = new Uint8Array(game.pos);
    }

    const result = bestMove(game, player, timeLimit, (progress) => {
      self.postMessage({ type: "progress", id, ...progress });
    });

    self.postMessage({ type: "done", id, result });
  } else if (type === "evaluate") {
    if (game.pos && !(game.pos instanceof Uint8Array)) {
      game.pos = new Uint8Array(game.pos);
    }
    self.postMessage({ type: "eval", id, score: evaluate(game) });
  }
};
