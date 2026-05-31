import { Game } from "./core/Game";

const root = document.getElementById("app");
if (!root) throw new Error("#app container not found");

const game = new Game(root);
game.start();
