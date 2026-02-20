import { genPlayers } from "./player.js";

const CONFIG_PATH = "config.json";
const USE_PROGRESSIVE_SQUARE = true;
const AUTO_RUNNING = false;

class Game {
    eqSet = (xs, ys) =>
        xs.size === ys.size &&
        [...xs].every((x) => ys.has(x));

    constructor(players, screenElm, useProgressiveSquare = true, autoRunning = false, eliminationOrder = [], eliminateTimeSep = 1000) {
        this.players = players;
        this.screenElm = screenElm;
        this.useProgressiveSquare = useProgressiveSquare;
        this.eliminationOrder = eliminationOrder;
        this.autoRunning = autoRunning && eliminationOrder.length > 0;
        this.eliminateTimeSep = eliminateTimeSep;

        let playerIds = this.players.map((_, id) => id);
        this.canEliminateAll = this.eqSet(new Set(eliminationOrder), new Set(playerIds))

        // elimination click sound
        this.eliminateSound = new Audio("sg-sound-effect.ogg");
        this.eliminateSound.preload = "auto";

        // reset / revive sound
        this.resetSound = new Audio("sg-sound-effect-rev.ogg");
        this.resetSound.preload = "auto";

        // reset logic belongs ONLY to resetSound
        // this.resetSound.addEventListener("ended", () => {
        //     this.resurrectAllPlayers();
        //     this.refreshScreen();
        // });
        
        this.refreshScreen();

        onresize = () => {
            this.resetDimensions();
        };

        document.body.addEventListener("click", (e) => {
            if (e.target !== e.currentTarget) {
                return;
            }

            this.toggleAuto();
        });

        if (eliminationOrder.length > 0) {
            this.runEliminateLoop();
        }
    }

    pauseAuto = () => {
        this.autoRunning = false;
    }

    // cannot be resume because it's not guaranteed that the players are in the same state as before
    restartAuto = () => {
        this.autoRunning = true;
        //this.reGame();
    };
    toggleAuto = () => {
        if (this.autoRunning) {
            this.pauseAuto();
        }
        else {
            this.restartAuto();
        }
    };

    getNumOfAlivePlayers = () => this.players.filter((player) => player.isAlive()).length;
    resurrectAllPlayers = () => this.players.forEach((player) => player.setAlive(true));

    // some squares may be empty if the number of players is not a perfect square (e.g. 37 players, 7x7 grid, 12 empty squares)
    getSquareSideSize = () => Math.ceil(Math.sqrt(this.players.filter((player) => player.isAlive()).length));

    // reGame() {
    //     this.resetSound.currentTime = 0;
    //     this.resetSound.play().then(() => {
    //         this.clearPressAnywhereText();
    //     });
    // }

    clearPressAnywhereText() {
        let pressAnywhereText = document.getElementById("pressAnywhereText");
        if (pressAnywhereText) {
            pressAnywhereText.style.display = "none";
        }
    }

    async runEliminateLoop() {
        while (1) {
            while (!this.autoRunning || !document.hasFocus()) {
                await new Promise(r => setTimeout(r, 1000));
            }

            for (let i = 0; i < this.eliminationOrder.length; i++) {
                await new Promise(r => setTimeout(r, this.eliminateTimeSep));

                if (!this.autoRunning) {
                    break;
                }

                while (!document.hasFocus()) {
                    await new Promise(r => setTimeout(r, 1000));
                }

                let playerId = this.eliminationOrder[i];
                let eliminated = this.tryToEliminatePlayer(playerId);

                if (!eliminated) {
                    console.log(`Player ${playerId} is already dead`);
                    break;
                }
            }
            if (!this.canEliminateAll) {
                await new Promise(r => setTimeout(r, this.eliminateTimeSep * 3));
                // this.reGame();
            }
            await new Promise(r => setTimeout(r, this.eliminateTimeSep * 3));

        }
    }

    resetDimensions = () => {
        let squareSideSize = this.getSquareSideSize();
        let screen = this.screenElm;
        screen.style.gridTemplateColumns = `repeat(${squareSideSize}, 1fr)`;

        let squareDiagonal = Math.ceil((squareSideSize + .5) * Math.sqrt(2));
        let vx = Math.floor(100 / (squareDiagonal));
        let useVWorVH = document.documentElement.clientHeight < document.documentElement.clientWidth ? "vh" : "vw";

        let squares = screen.querySelectorAll(".square");
        squares.forEach((square) => { square.style.height = `${vx}${useVWorVH}`; square.style.margin = `${vx / 40}${useVWorVH}`; });

        let text = screen.querySelectorAll(".text");
        text.forEach((text) => {
            text.style.transform = `rotate(45deg) translateY(${vx / 3}${useVWorVH})`;
            text.style.fontSize = `${vx / 3}${useVWorVH}`;
        });
    }

    numIsSquare = (num) => Math.sqrt(num) % 1 === 0;

    isSquareAlivesNum() {
        return this.numIsSquare(this.getNumOfAlivePlayers());
    }

    clickSquare(playerId) {
        if (this.autoRunning) {
            return;
        }
        this.tryToEliminatePlayer(playerId);
    }

    // returns true if the player was eliminated
    tryToEliminatePlayer(playerId) {
        if (!this.players[playerId]?.isAlive()) {
            return false;
        }

        let squareElm = this.screenElm.querySelector(`[playerId="${playerId}"]`);
        let audio1 = new Audio("sg-sound-effect.ogg");

        this.eliminateSound.currentTime = 0;
        this.eliminateSound.play().then(() => {
        this.clearPressAnywhereText();
        });

        this.players[playerId].setAlive(false);

        if (this.getNumOfAlivePlayers() > 0) {
            squareElm.classList.add("gone");

            // if (this.useProgressiveSquare && this.isSquareAlivesNum()) {
            //     squareElm.addEventListener("transitionend", () => {
            //         this.refreshScreen();
            //     });
            // }
        }
        // eliminated last player alive
        else {
            // maybe there's a bettet way to do the animation
            squareElm.style.scale = "2";
            squareElm.querySelector(".pic").style.filter = "none";
           // this.reGame();
        }
        this.renderGraveyard(); // update graveyard whenever someone is eliminated
        return true;
    }

    refreshScreen() {
        this.screenElm.innerHTML = "";
        let numOfSquares = this.getSquareSideSize() ** 2;

        let alivePlayerIds = this.players
            .map((player, i) => { if (player.isAlive()) { return i; } })
            .filter((id) => id != null);

        let squaresOrder = alivePlayerIds.concat(Array(numOfSquares - alivePlayerIds.length).fill(-1));
        squaresOrder.sort(() => Math.random() - 0.5);

        for (let i = 0; i < numOfSquares; i++) {
            let squareDiv = document.createElement("div");
            squareDiv.classList.add("square");

            let order = squaresOrder[i];

            if (order == -1 || order >= this.players.length) {
                squareDiv.classList.add("empty");
                this.screenElm.appendChild(squareDiv);
                continue;
            }

            let player = this.players[order];

            squareDiv.setAttribute("playerId", order);
            squareDiv.setAttribute("playerNumber", player.getNumber());
            if (!player.isAlive()) {
                squareDiv.classList.add("gone");
            }

            let picDiv = document.createElement("div");
            picDiv.classList.add("pic");
            picDiv.style.backgroundImage = `url(${player.getPicUrl()})`;

            let textDiv = document.createElement("div");
            textDiv.classList.add("text");
            textDiv.textContent = player.getNumber().toString().padStart(3, "0");

            squareDiv.appendChild(picDiv);
            squareDiv.appendChild(textDiv);

            squareDiv.addEventListener("click", this.clickSquare.bind(this, order));

            this.screenElm.appendChild(squareDiv);
        }
        this.resetDimensions();
    }

    revivePlayer(playerId) {
        const player = this.players[playerId];
        if (!player || player.isAlive()) {
            return false; // invalid or already alive
        }
    
        player.setAlive(true);
        this.refreshScreen();
        return true;
    }

    /**
 * Revive a player by ID or string identifier
 */
    revivePlayer(playerId) {
        const player = this.players[playerId];
        if (!player || player.isAlive()) return false;
    
        player.setAlive(true);
    
        // Update main grid
        const square = this.screenElm.querySelector(`[playerId="${playerId}"]`);
        if (square) {
            square.classList.remove("gone");
            const pic = square.querySelector(".pic");
            if (pic) pic.style.filter = "";
            square.style.transform = "scale(1.2)";
            setTimeout(() => (square.style.transform = ""), 200);
        }
    
        // Refresh graveyard
        this.renderGraveyard();
        return true;
    }

/**
 * Build or refresh the graveyard UI
 */
renderGraveyard() {
    const graveyard = document.getElementById("graveyard");
    graveyard.innerHTML = "";

    this.players
        .forEach((player, index) => {
            if (!player.isAlive()) {
                const div = document.createElement("div");
                div.classList.add("graveyard-player");
                div.textContent = player.getNumber().toString().padStart(3, "0"); // or player.name
                div.style.backgroundImage = `url(${player.getPicUrl()})`;

                // Use the correct index from the main players array
                div.addEventListener("click", () => this.revivePlayer(index));

                graveyard.appendChild(div);
            }
        });
}
}

async function main() {
    let players = await genPlayers(CONFIG_PATH);
    let playerIds = players.map((_, id) => id);
    let eliminationOrder = []
    let game = new Game(players, document.getElementById("screen"), USE_PROGRESSIVE_SQUARE, AUTO_RUNNING, eliminationOrder);
    window.game = game;

    document.getElementById("refreshBtn")
    .addEventListener("click", () => {
        game.refreshScreen();
    });
}

document.addEventListener("DOMContentLoaded", function () {
    main();
});