/* Classic Nokia 3310 Snake II — Logic engine + authentic 84x60 dot-matrix LCD renderer */
(function (root) {
  "use strict";

  // Logical Nokia-style pixel buffer: 84 x 60, rendered 4x scaled onto 336 x 240 canvas.
  const LCD_W = 84;
  const LCD_H = 60;
  const SCALE = 4;

  // Playfield grid: 20 x 12 cells, each 4x4 logical pixels = 80 x 48 inside 2px frame.
  const GRID_W = 20;
  const GRID_H = 12;
  const CELL = 4;
  const FIELD_X = 2;
  const FIELD_Y = 10;

  // Authentic Nokia monochrome LCD olive-green palette.
  const COL_BG = "#9ab33b";
  const COL_BG_LIGHT = "#a5c938";
  const COL_BG_DIM = "#7b8c52";
  const COL_PX = "#1f2b0d";
  const COL_GHOST = "rgba(31, 43, 13, 0.07)";

  // Nokia 3310 speed curve (ms per movement tick for levels 1..9).
  const LEVEL_MS = {
    1: 310,
    2: 265,
    3: 225,
    4: 190,
    5: 158,
    6: 132,
    7: 110,
    8: 92,
    9: 76,
  };

  const DIRS = {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 },
  };

  const OPPOSITE = {
    UP: "DOWN",
    DOWN: "UP",
    LEFT: "RIGHT",
    RIGHT: "LEFT",
  };

  // Classic crisp 3x5 pixel bitmap font (authentic monochrome Nokia LCD legibility).
  const FONT_3X5 = {
    "0": ["111", "101", "101", "101", "111"],
    "1": ["010", "110", "010", "010", "111"],
    "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "111", "001", "111"],
    "4": ["101", "101", "111", "001", "001"],
    "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"],
    "7": ["111", "001", "001", "010", "010"],
    "8": ["111", "101", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"],
    A: ["010", "101", "111", "101", "101"],
    B: ["110", "101", "110", "101", "110"],
    C: ["111", "100", "100", "100", "111"],
    D: ["110", "101", "101", "101", "110"],
    E: ["111", "100", "110", "100", "111"],
    F: ["111", "100", "110", "100", "100"],
    G: ["111", "100", "101", "101", "111"],
    H: ["101", "101", "111", "101", "101"],
    I: ["111", "010", "010", "010", "111"],
    J: ["001", "001", "001", "101", "111"],
    K: ["101", "101", "110", "101", "101"],
    L: ["100", "100", "100", "100", "111"],
    M: ["101", "111", "111", "101", "101"],
    N: ["111", "101", "101", "101", "101"],
    O: ["111", "101", "101", "101", "111"],
    P: ["111", "101", "111", "100", "100"],
    Q: ["111", "101", "101", "111", "001"],
    R: ["111", "101", "110", "101", "101"],
    S: ["111", "100", "111", "001", "111"],
    T: ["111", "010", "010", "010", "010"],
    U: ["101", "101", "101", "101", "111"],
    V: ["101", "101", "101", "101", "010"],
    W: ["101", "101", "111", "111", "101"],
    X: ["101", "101", "010", "101", "101"],
    Y: ["101", "101", "010", "010", "010"],
    Z: ["111", "001", "010", "100", "111"],
    ":": ["000", "010", "000", "010", "000"],
    "!": ["010", "010", "010", "000", "010"],
    "-": ["000", "000", "111", "000", "000"],
    ".": ["000", "000", "000", "000", "010"],
    "<": ["001", "010", "100", "010", "001"],
    ">": ["100", "010", "001", "010", "100"],
    "/": ["001", "001", "010", "100", "100"],
    " ": ["000", "000", "000", "000", "000"],
  };

  // Pure headless game engine (also testable in Node without a DOM).
  class SnakeEngine {
    constructor(options = {}) {
      this.gridW = options.gridW || GRID_W;
      this.gridH = options.gridH || GRID_H;
      this.rng = options.rng || Math.random;
      this.level = clampInt(options.level != null ? options.level : 5, 1, 9);
      this.walls = options.walls != null ? Boolean(options.walls) : true;
      this.sound = options.sound != null ? Boolean(options.sound) : true;
      this.highScore = clampInt(options.highScore != null ? options.highScore : 0, 0, 9999);
      this.newBest = false;

      // Modes: "TITLE", "MENU", "PLAYING", "PAUSED", "DYING", "GAMEOVER", "WIN"
      this.mode = "TITLE";
      this.menuIndex = 0;

      // Gameplay state
      this.snake = [];
      this.bulges = new Set(); // Track swallowed food cell keys moving down body
      this.dir = "RIGHT";
      this.inputQueue = [];
      this.food = null;
      this.bonus = null; // { x, y, ticksLeft, maxTicks }
      this.foodEaten = 0;
      this.score = 0;
      this.growPending = 0;
      this.graceArmed = false; // Authentic Nokia 1-tick collision save window
      this.deathBlinkTicks = 0;
      this.deathBlinkVisible = true;
      this.mouthOpen = false;
      this.lastTickEvents = [];

      this.initBoard();
    }

    initBoard() {
      const midY = Math.floor(this.gridH / 2);
      const startX = Math.floor(this.gridW / 2) - 2;
      this.snake = [
        { x: startX + 3, y: midY },
        { x: startX + 2, y: midY },
        { x: startX + 1, y: midY },
        { x: startX, y: midY },
      ];
      this.bulges = new Set();
      this.dir = "RIGHT";
      this.inputQueue = [];
      this.foodEaten = 0;
      this.score = 0;
      this.growPending = 0;
      this.newBest = false;
      this.graceArmed = false;
      this.deathBlinkTicks = 0;
      this.deathBlinkVisible = true;
      this.bonus = null;
      this.food = this.spawnFreeCell();
      this.mouthOpen = this.isHeadAdjacentToFood();
    }

    startGame() {
      this.initBoard();
      this.mode = "PLAYING";
      this.lastTickEvents = ["start"];
    }

    getTickIntervalMs() {
      return LEVEL_MS[this.level] || 158;
    }

    setLevel(level) {
      this.level = clampInt(level, 1, 9);
    }

    cycleLevel(delta = 1) {
      let next = this.level + delta;
      if (next > 9) next = 1;
      if (next < 1) next = 9;
      this.level = next;
    }

    toggleWalls() {
      this.walls = !this.walls;
    }

    toggleSound() {
      this.sound = !this.sound;
    }

    queueDirection(nextDir) {
      if (!DIRS[nextDir]) return false;
      if (this.mode !== "PLAYING") return false;

      const lastPlanned =
        this.inputQueue.length > 0
          ? this.inputQueue[this.inputQueue.length - 1]
          : this.dir;

      if (nextDir === lastPlanned || nextDir === OPPOSITE[lastPlanned]) {
        return false;
      }

      if (this.inputQueue.length < 2) {
        this.inputQueue.push(nextDir);
      } else {
        // Replace second queued turn if player corrects quickly before the next tick.
        if (nextDir !== OPPOSITE[this.inputQueue[0]] && nextDir !== this.inputQueue[0]) {
          this.inputQueue[1] = nextDir;
        }
      }
      return true;
    }

    spawnFreeCell() {
      const occupied = new Set(this.snake.map((seg) => key(seg.x, seg.y)));
      if (this.food) occupied.add(key(this.food.x, this.food.y));
      if (this.bonus) occupied.add(key(this.bonus.x, this.bonus.y));

      const free = [];
      for (let y = 0; y < this.gridH; y++) {
        for (let x = 0; x < this.gridW; x++) {
          if (!occupied.has(key(x, y))) {
            free.push({ x, y });
          }
        }
      }
      if (free.length === 0) return null;
      const idx = Math.floor(this.rng() * free.length);
      return free[idx];
    }

    computeNextHead(direction) {
      const head = this.snake[0];
      const delta = DIRS[direction];
      let nx = head.x + delta.x;
      let ny = head.y + delta.y;
      let hitWall = false;

      if (this.walls) {
        if (nx < 0 || nx >= this.gridW || ny < 0 || ny >= this.gridH) {
          hitWall = true;
        }
      } else {
        nx = (nx + this.gridW) % this.gridW;
        ny = (ny + this.gridH) % this.gridH;
      }

      return { x: nx, y: ny, hitWall };
    }

    willCollide(nx, ny, hitWall, movingIntoTailAllowed) {
      if (hitWall) return true;
      const limit = movingIntoTailAllowed ? this.snake.length - 1 : this.snake.length;
      for (let i = 0; i < limit; i++) {
        if (this.snake[i].x === nx && this.snake[i].y === ny) {
          return true;
        }
      }
      return false;
    }

    isHeadAdjacentToFood() {
      const targets = [];
      if (this.food) targets.push(this.food);
      if (this.bonus) targets.push(this.bonus);
      if (targets.length === 0 || this.snake.length === 0) return false;

      const next = this.computeNextHead(this.dir);
      if (next.hitWall) return false;
      return targets.some((t) => t.x === next.x && t.y === next.y);
    }

    step() {
      this.lastTickEvents = [];

      if (this.mode === "DYING") {
        this.deathBlinkTicks += 1;
        this.deathBlinkVisible = this.deathBlinkTicks % 2 === 0;
        if (this.deathBlinkTicks >= 6) {
          this.deathBlinkVisible = true;
          this.mode = "GAMEOVER";
          this.lastTickEvents.push("gameover");
        }
        return this.lastTickEvents;
      }

      if (this.mode !== "PLAYING") return this.lastTickEvents;

      if (this.inputQueue.length > 0) {
        const candidate = this.inputQueue.shift();
        if (candidate !== OPPOSITE[this.dir]) {
          this.dir = candidate;
        }
      }

      const next = this.computeNextHead(this.dir);
      const willEatFood =
        !next.hitWall && this.food && next.x === this.food.x && next.y === this.food.y;
      const willEatBonus =
        !next.hitWall && this.bonus && next.x === this.bonus.x && next.y === this.bonus.y;

      const growing = this.growPending > 0 || willEatFood;
      const collides = this.willCollide(next.x, next.y, next.hitWall, !growing);

      if (collides) {
        if (!this.graceArmed) {
          // Authentic Nokia single-tick grace window lets the player steer away last second.
          this.graceArmed = true;
          this.lastTickEvents.push("warn");
          return this.lastTickEvents;
        }
        this.graceArmed = false;
        this.mode = "DYING";
        this.deathBlinkTicks = 0;
        this.deathBlinkVisible = false;
        this.lastTickEvents.push("crash");
        return this.lastTickEvents;
      }

      this.graceArmed = false;

      // Advance snake head.
      const prevHeadKey = key(this.snake[0].x, this.snake[0].y);
      this.snake.unshift({ x: next.x, y: next.y });

      if (growing) {
        if (this.growPending > 0 && !willEatFood) {
          this.growPending -= 1;
        }
      } else {
        const removed = this.snake.pop();
        this.bulges.delete(key(removed.x, removed.y));
      }

      // Tick bonus critter countdown if active.
      if (this.bonus && !willEatBonus) {
        this.bonus.ticksLeft -= 1;
        if (this.bonus.ticksLeft <= 0) {
          this.bonus = null;
        }
      }

      if (willEatFood) {
        this.bulges.add(prevHeadKey);
        this.foodEaten += 1;
        this.addScore(1);
        this.lastTickEvents.push("eat");

        if (this.snake.length >= this.gridW * this.gridH) {
          this.food = null;
          this.bonus = null;
          this.mode = "WIN";
          this.lastTickEvents.push("win");
          return this.lastTickEvents;
        }

        this.food = this.spawnFreeCell();

        // Every 5 apples, spawn a classic Nokia blinking bonus critter.
        if (this.foodEaten % 5 === 0 && !this.bonus) {
          const spot = this.spawnFreeCell();
          if (spot) {
            this.bonus = {
              x: spot.x,
              y: spot.y,
              ticksLeft: 24,
              maxTicks: 24,
            };
            this.lastTickEvents.push("bonusSpawn");
          }
        }
      }

      if (willEatBonus) {
        this.bulges.add(prevHeadKey);
        const bonusPts = Math.max(2, Math.ceil((this.bonus.ticksLeft / this.bonus.maxTicks) * 5));
        this.addScore(bonusPts);
        this.bonus = null;
        this.lastTickEvents.push("bonus");
      }

      this.mouthOpen = this.isHeadAdjacentToFood();
      return this.lastTickEvents;
    }

    addScore(points) {
      this.score = Math.min(9999, this.score + points);
      if (this.score > this.highScore) {
        this.highScore = this.score;
        if (!this.newBest) {
          this.newBest = true;
          this.lastTickEvents.push("newBest");
        }
      }
    }
  }

  function key(x, y) {
    return `${x},${y}`;
  }

  function clampInt(val, min, max) {
    const n = Math.round(Number(val));
    if (Number.isNaN(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  // Export headless engine for Node tests before checking DOM.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { SnakeEngine, LEVEL_MS, GRID_W, GRID_H };
  }

  if (typeof document === "undefined") {
    return;
  }

  // =========================
  // Browser App & LCD Canvas
  // =========================
  const STORAGE_KEY = "nokia-snake-3310-v1";
  const saved = loadState();

  const canvas = document.getElementById("lcdCanvas");
  const ctx = canvas.getContext("2d");
  const screenGlass = document.getElementById("screenGlass");

  const audio = new root.NokiaAudio();
  audio.setEnabled(saved.sound);

  const engine = new SnakeEngine({
    level: saved.level,
    walls: saved.walls,
    sound: saved.sound,
    highScore: saved.highScore,
  });

  // Backlight states: "normal", "on", "off"
  let backlightMode = saved.backlight || "normal";
  applyBacklight();

  const MENU_ITEMS = [
    { id: "resume", label: () => (hasActiveRun() ? "RESUME" : "PLAY") },
    { id: "restart", label: () => "NEW GAME" },
    { id: "level", label: () => `LEVEL: ${engine.level}` },
    { id: "walls", label: () => `WALLS: ${engine.walls ? "ON" : "OFF"}` },
    { id: "sound", label: () => `SOUND: ${engine.sound ? "ON" : "OFF"}` },
  ];

  let rafId = null;
  let lastFrameTime = performance.now();
  let accumulator = 0;
  let animTime = 0;
  let pausedReturnMode = "TITLE";

  function hasActiveRun() {
    return engine.mode === "PAUSED" || (engine.mode === "MENU" && pausedReturnMode === "PLAYING");
  }

  function loadState() {
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          highScore: clampInt(parsed.highScore || 0, 0, 9999),
          level: clampInt(parsed.level || 5, 1, 9),
          walls: parsed.walls !== undefined ? Boolean(parsed.walls) : true,
          sound: parsed.sound !== undefined ? Boolean(parsed.sound) : true,
          backlight:
            parsed.backlight === "on" || parsed.backlight === "off"
              ? parsed.backlight
              : "normal",
        };
      }
    } catch (_err) {
      // Ignore storage access errors (private browsing / restricted file URL).
    }
    return { highScore: 0, level: 5, walls: true, sound: true, backlight: "normal" };
  }

  function persistState() {
    try {
      root.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          highScore: engine.highScore,
          level: engine.level,
          walls: engine.walls,
          sound: engine.sound,
          backlight: backlightMode,
        })
      );
    } catch (_err) {
      // Ignore storage errors.
    }
  }

  function applyBacklight() {
    screenGlass.classList.toggle("backlight-on", backlightMode === "on");
    screenGlass.classList.toggle("backlight-off", backlightMode === "off");
  }

  function cycleBacklight() {
    audio.click();
    if (backlightMode === "normal") backlightMode = "on";
    else if (backlightMode === "on") backlightMode = "off";
    else backlightMode = "normal";
    applyBacklight();
    persistState();
  }

  function getBgColor() {
    return backlightMode === "on"
      ? COL_BG_LIGHT
      : backlightMode === "off"
        ? COL_BG_DIM
        : COL_BG;
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev === "eat") audio.eat();
      else if (ev === "bonus") audio.bonus();
      else if (ev === "bonusSpawn") audio.bonusSpawn();
      else if (ev === "warn") audio.warn();
      else if (ev === "crash") audio.crash();
      else if (ev === "win") audio.win();
      else if (ev === "gameover" && engine.newBest) audio.newBest();
    }
    if (
      events.includes("eat") ||
      events.includes("bonus") ||
      events.includes("gameover") ||
      events.includes("win")
    ) {
      persistState();
    }
  }

  // Pixel drawing helpers (strict 1x1 logical pixels on 84x60 grid).
  function px(x, y, color = COL_PX) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= LCD_W || iy >= LCD_H) return;
    ctx.fillStyle = color;
    ctx.fillRect(ix * SCALE, iy * SCALE, SCALE, SCALE);
  }

  function rect(x, y, w, h, color = COL_PX) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x) * SCALE, Math.floor(y) * SCALE, Math.floor(w) * SCALE, Math.floor(h) * SCALE);
  }

  function drawText(str, x, y, color = COL_PX) {
    const text = String(str).toUpperCase();
    let cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const glyph = FONT_3X5[ch] || FONT_3X5[" "];
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          if (glyph[r][c] === "1") {
            px(cx + c, cy + r, color);
          }
        }
      }
      cx += 4;
    }
  }

  function textWidth(str) {
    if (!str.length) return 0;
    return str.length * 4 - 1;
  }

  function drawCenteredText(str, y, color = COL_PX) {
    drawText(str, Math.floor((LCD_W - textWidth(str)) / 2), y, color);
  }

  function clearLcd() {
    ctx.fillStyle = getBgColor();
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Extremely faint unlit LCD ghost segments across the playfield for authenticity.
    for (let y = FIELD_Y; y < FIELD_Y + GRID_H * CELL; y += 2) {
      for (let x = FIELD_X; x < FIELD_X + GRID_W * CELL; x += 2) {
        px(x, y, COL_GHOST);
      }
    }
  }

  function drawBorder(solid) {
    const left = FIELD_X - 1;
    const top = FIELD_Y - 1;
    const right = FIELD_X + GRID_W * CELL;
    const bottom = FIELD_Y + GRID_H * CELL;

    if (solid) {
      rect(left, top, right - left + 1, 1);
      rect(left, bottom, right - left + 1, 1);
      rect(left, top, 1, bottom - top + 1);
      rect(right, top, 1, bottom - top + 1);
    } else {
      // Dashed border indicates wrap-around mode (Walls: OFF).
      for (let x = left; x <= right; x++) {
        if (x % 3 !== 1) {
          px(x, top);
          px(x, bottom);
        }
      }
      for (let y = top; y <= bottom; y++) {
        if (y % 3 !== 1) {
          px(left, y);
          px(right, y);
        }
      }
    }
  }

  function drawTopHud() {
    const scoreStr = String(engine.score).padStart(4, "0");
    drawText(scoreStr, 2, 2);

    // Tiny classic sound icon next to score if muted shows crossed slash.
    const iconX = 21;
    px(iconX, 3);
    px(iconX, 4);
    px(iconX + 1, 2);
    px(iconX + 1, 3);
    px(iconX + 1, 4);
    px(iconX + 1, 5);
    if (engine.sound) {
      px(iconX + 3, 2);
      px(iconX + 3, 3);
      px(iconX + 3, 4);
      px(iconX + 3, 5);
    } else {
      px(iconX + 2, 2);
      px(iconX + 3, 3);
      px(iconX + 2, 4);
      px(iconX + 3, 5);
    }

    // Active bonus critter countdown indicator in middle of status bar.
    if (engine.bonus) {
      const bx = 29;
      const fill = Math.ceil((engine.bonus.ticksLeft / engine.bonus.maxTicks) * 14);
      drawBugIcon(bx, 2, Math.floor(animTime / 140) % 2 === 0);
      rect(bx + 6, 3, 16, 3);
      rect(bx + 7, 4, 14, 1, getBgColor());
      if (fill > 0) rect(bx + 7, 4, fill, 1, COL_PX);
    } else {
      drawText(`L${engine.level}`, 39, 2);
    }

    // High score on the top right (2px gap between HI and digits for clarity).
    const bestDigits = String(engine.highScore).padStart(4, "0");
    const bestW = textWidth("HI") + 2 + textWidth(bestDigits);
    const bestX = LCD_W - bestW - 2;
    drawText("HI", bestX, 2);
    drawText(bestDigits, bestX + textWidth("HI") + 2, 2);

    // Subtle divider bar under status HUD.
    rect(1, 8, LCD_W - 2, 1);
  }

  function drawBugIcon(x, y, alt) {
    if (alt) {
      px(x + 1, y);
      px(x + 3, y);
      px(x, y + 1);
      rect(x + 1, y + 1, 3, 2);
      px(x + 4, y + 1);
      px(x + 1, y + 3);
      px(x + 3, y + 3);
    } else {
      px(x, y);
      px(x + 4, y);
      rect(x + 1, y + 1, 3, 2);
      px(x, y + 2);
      px(x + 4, y + 2);
      px(x + 1, y + 3);
      px(x + 3, y + 3);
    }
  }

  function drawFood(food) {
    if (!food) return;
    const fx = FIELD_X + food.x * CELL;
    const fy = FIELD_Y + food.y * CELL;
    // Classic Nokia 3310 diamond / cross food dot.
    px(fx + 1, fy);
    px(fx, fy + 1);
    px(fx + 2, fy + 1);
    px(fx + 1, fy + 2);
    // Tiny subtle pulse on center pixel
    if (Math.floor(animTime / 380) % 2 === 0) {
      px(fx + 1, fy + 1);
    }
  }

  function drawBonus(bonus) {
    if (!bonus) return;
    const blink = Math.floor(animTime / 140) % 2 === 0;
    const urgent = bonus.ticksLeft <= 6;
    if (urgent && Math.floor(animTime / 80) % 2 === 0) return;

    const fx = FIELD_X + bonus.x * CELL;
    const fy = FIELD_Y + bonus.y * CELL;
    const bgCol = getBgColor();
    if (blink) {
      rect(fx, fy, 4, 4);
      px(fx + 1, fy + 1, bgCol);
      px(fx + 2, fy + 2, bgCol);
    } else {
      px(fx + 1, fy);
      px(fx + 2, fy);
      px(fx, fy + 1);
      px(fx + 3, fy + 1);
      px(fx, fy + 2);
      px(fx + 3, fy + 2);
      px(fx + 1, fy + 3);
      px(fx + 2, fy + 3);
      px(fx + 1, fy + 1);
      px(fx + 2, fy + 2);
    }
  }

  function drawSnake() {
    if (engine.mode === "DYING" && !engine.deathBlinkVisible) return;

    const len = engine.snake.length;
    const bgCol = getBgColor();

    function fieldPx(x, y) {
      if (x < FIELD_X || x >= FIELD_X + GRID_W * CELL) return;
      if (y < FIELD_Y || y >= FIELD_Y + GRID_H * CELL) return;
      px(x, y);
    }

    for (let i = len - 1; i >= 0; i--) {
      const seg = engine.snake[i];
      const sx = FIELD_X + seg.x * CELL;
      const sy = FIELD_Y + seg.y * CELL;
      const isHead = i === 0;
      const isTail = i === len - 1;
      const isBulge = engine.bulges.has(key(seg.x, seg.y));

      if (isHead) {
        drawHead(sx, sy, engine.dir, engine.mouthOpen, bgCol);
      } else if (isBulge) {
        // Bulging segment where swallowed food travels down the body!
        rect(sx, sy, 4, 4);
        px(sx + 1, sy + 1, bgCol);
      } else if (isTail) {
        // Slightly tapered classic tail end.
        rect(sx + 1, sy + 1, 2, 2);
        const prev = engine.snake[i - 1];
        if (prev) {
          const dx = prev.x - seg.x;
          const dy = prev.y - seg.y;
          if (dx === 1 || dx < -1) rect(sx + 2, sy + 1, 2, 2);
          else if (dx === -1 || dx > 1) {
            rect(sx, sy + 1, 2, 2);
            fieldPx(sx - 1, sy + 1);
            fieldPx(sx - 1, sy + 2);
          } else if (dy === 1 || dy < -1) rect(sx + 1, sy + 2, 2, 2);
          else if (dy === -1 || dy > 1) {
            rect(sx + 1, sy, 2, 2);
            fieldPx(sx + 1, sy - 1);
            fieldPx(sx + 2, sy - 1);
          }
        }
      } else {
        // Classic Nokia segmented body block (notched joints between segments).
        rect(sx, sy, 3, 3);
        // Subtle inner stipple on alternating segments.
        if (i % 2 === 0) {
          px(sx + 1, sy + 1, bgCol);
        }
        // Connect smoothly to next segment forward so snake reads as a continuous Nokia chain.
        const prev = engine.snake[i - 1];
        const next = engine.snake[i + 1];
        [prev, next].forEach((nb) => {
          if (!nb) return;
          const dx = nb.x - seg.x;
          const dy = nb.y - seg.y;
          if (dx === 1 || dx < -1) {
            fieldPx(sx + 3, sy);
            fieldPx(sx + 3, sy + 2);
          } else if (dx === -1 || dx > 1) {
            fieldPx(sx - 1, sy);
            fieldPx(sx - 1, sy + 2);
          } else if (dy === 1 || dy < -1) {
            fieldPx(sx, sy + 3);
            fieldPx(sx + 2, sy + 3);
          } else if (dy === -1 || dy > 1) {
            fieldPx(sx, sy - 1);
            fieldPx(sx + 2, sy - 1);
          }
        });
      }
    }
  }

  function drawHead(sx, sy, dir, mouthOpen, bgCol) {
    rect(sx, sy, 4, 4);
    if (dir === "RIGHT") {
      px(sx + 1, sy + 1, bgCol); // Eye
      if (mouthOpen) {
        px(sx + 3, sy + 1, bgCol);
        px(sx + 3, sy + 2, bgCol);
      } else {
        px(sx + 3, sy, bgCol);
        px(sx + 3, sy + 3, bgCol);
      }
    } else if (dir === "LEFT") {
      px(sx + 2, sy + 1, bgCol);
      if (mouthOpen) {
        px(sx, sy + 1, bgCol);
        px(sx, sy + 2, bgCol);
      } else {
        px(sx, sy, bgCol);
        px(sx, sy + 3, bgCol);
      }
    } else if (dir === "UP") {
      px(sx + 1, sy + 2, bgCol);
      if (mouthOpen) {
        px(sx + 1, sy, bgCol);
        px(sx + 2, sy, bgCol);
      } else {
        px(sx, sy, bgCol);
        px(sx + 3, sy, bgCol);
      }
    } else {
      px(sx + 1, sy + 1, bgCol);
      if (mouthOpen) {
        px(sx + 1, sy + 3, bgCol);
        px(sx + 2, sy + 3, bgCol);
      } else {
        px(sx, sy + 3, bgCol);
        px(sx + 3, sy + 3, bgCol);
      }
    }
  }

  function drawOverlayBox(x, y, w, h) {
    const bgCol = getBgColor();
    rect(x - 1, y - 1, w + 2, h + 2, bgCol);
    rect(x, y, w, h, COL_PX);
    rect(x + 1, y + 1, w - 2, h - 2, bgCol);
  }

  // Crisp 5x5 title logo so "SNAKE" has real diagonal N and K strokes.
  const TITLE_LOGO = {
    S: ["11111", "10000", "11111", "00001", "11111"],
    N: ["10001", "11001", "10101", "10011", "10001"],
    A: ["01110", "10001", "11111", "10001", "10001"],
    K: ["10001", "10010", "11100", "10010", "10001"],
    E: ["11111", "10000", "11110", "10000", "11111"],
  };

  function drawTitleLogo(y, color) {
    const word = "SNAKE";
    const totalW = word.length * 5 + (word.length - 1) * 2;
    let cx = Math.floor((LCD_W - totalW) / 2);
    for (let i = 0; i < word.length; i++) {
      const rows = TITLE_LOGO[word[i]];
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          if (rows[r][c] === "1") px(cx + c, y + r, color);
        }
      }
      cx += 7;
    }
  }

  function drawTitleScreen() {
    drawBorder(true);
    const bgCol = getBgColor();

    // Classic pixel "SNAKE" title banner.
    rect(12, 12, 60, 9);
    drawTitleLogo(14, bgCol);

    // Decorative connected retro snake strip slithering toward food.
    const sy = 25;
    const waveOffset = Math.floor(animTime / 260) % 2;
    for (let i = 0; i < 11; i++) {
      const bx = 18 + i * 4;
      const by = sy + (i % 2 === waveOffset ? 0 : 1);
      rect(bx, by, 3, 3);
      if (i % 2 === 0 && i < 10) px(bx + 1, by + 1, bgCol);
      // Connect segments smoothly into a continuous Nokia chain.
      if (i < 10) {
        px(bx + 3, by + 1);
      } else {
        px(bx + 3, by + 1);
        px(bx + 3, by + 2);
      }
    }
    // Snake head (mouth open toward food)
    rect(62, sy, 4, 4);
    px(63, sy + 1, bgCol);
    px(65, sy + 1, bgCol);
    px(65, sy + 2, bgCol);
    // Little dot food
    px(70, sy + 1);
    px(69, sy + 2);
    px(71, sy + 2);
    px(70, sy + 3);

    drawCenteredText(`LVL ${engine.level} ${engine.walls ? "BOX" : "WRAP"}`, 34);

    // Blinking start prompt.
    if (Math.floor(animTime / 480) % 2 === 0) {
      drawCenteredText("PRESS OK", 42);
    }

    // Soft-key footer bar labels (2px above border at y=58).
    drawText("START", 4, 51);
    drawText("MENU", LCD_W - textWidth("MENU") - 4, 51);
  }

  function drawMenuScreen() {
    drawBorder(true);
    drawCenteredText("OPTIONS", 12);
    rect(10, 18, LCD_W - 20, 1);

    const bgCol = getBgColor();
    const startY = 21;
    MENU_ITEMS.forEach((item, idx) => {
      const y = startY + idx * 7;
      const label = item.label();
      if (idx === engine.menuIndex) {
        rect(8, y - 1, LCD_W - 16, 7, COL_PX);
        drawCenteredText(label, y, bgCol);
      } else {
        drawCenteredText(label, y, COL_PX);
      }
    });
  }

  function drawPausedOverlay() {
    drawOverlayBox(16, 20, 52, 24);
    drawCenteredText("PAUSED", 24);
    if (Math.floor(animTime / 500) % 2 === 0) {
      drawCenteredText("OK:PLAY", 33);
    } else {
      drawCenteredText("ESC:MENU", 33);
    }
  }

  function drawGameOverOverlay() {
    drawOverlayBox(10, 16, 64, 34);
    drawCenteredText(engine.mode === "WIN" ? "YOU WIN!" : "GAME OVER", 20);
    drawCenteredText(`SCORE ${engine.score}`, 28);
    drawCenteredText(engine.newBest ? "NEW BEST!" : `BEST ${engine.highScore}`, 35);
    if (Math.floor(animTime / 480) % 2 === 0) {
      drawCenteredText("OK:RETRY", 42);
    }
  }

  function render() {
    clearLcd();
    drawTopHud();

    if (engine.mode === "TITLE") {
      drawTitleScreen();
      return;
    }

    if (engine.mode === "MENU") {
      drawMenuScreen();
      return;
    }

    drawBorder(engine.walls);
    drawFood(engine.food);
    drawBonus(engine.bonus);
    drawSnake();

    if (engine.mode === "PAUSED") {
      drawPausedOverlay();
    } else if (engine.mode === "GAMEOVER" || engine.mode === "WIN") {
      drawGameOverOverlay();
    }
  }

  // Controls & input routing
  function triggerDirection(dir) {
    audio.unlock();
    if (engine.mode === "PLAYING") {
      engine.queueDirection(dir);
      return;
    }

    if (engine.mode === "MENU") {
      if (dir === "UP") {
        engine.menuIndex = (engine.menuIndex - 1 + MENU_ITEMS.length) % MENU_ITEMS.length;
        audio.menuMove();
      } else if (dir === "DOWN") {
        engine.menuIndex = (engine.menuIndex + 1) % MENU_ITEMS.length;
        audio.menuMove();
      } else if (dir === "LEFT" || dir === "RIGHT") {
        const selected = MENU_ITEMS[engine.menuIndex].id;
        const delta = dir === "RIGHT" ? 1 : -1;
        if (selected === "level") {
          engine.cycleLevel(delta);
          audio.menuMove();
          persistState();
        } else if (selected === "walls") {
          engine.toggleWalls();
          audio.menuMove();
          persistState();
        } else if (selected === "sound") {
          engine.toggleSound();
          audio.setEnabled(engine.sound);
          audio.menuMove();
          persistState();
        }
      }
      return;
    }

    if (engine.mode === "TITLE") {
      if (dir === "LEFT" || dir === "RIGHT") {
        engine.cycleLevel(dir === "RIGHT" ? 1 : -1);
        audio.menuMove();
        persistState();
      } else if (dir === "UP" || dir === "DOWN") {
        engine.toggleWalls();
        audio.menuMove();
        persistState();
      }
    }
  }

  function triggerOk() {
    audio.unlock();
    if (engine.mode === "TITLE") {
      audio.click();
      engine.startGame();
      accumulator = 0;
      return;
    }

    if (engine.mode === "PLAYING") {
      audio.click();
      engine.mode = "PAUSED";
      return;
    }

    if (engine.mode === "PAUSED") {
      audio.click();
      engine.mode = "PLAYING";
      accumulator = 0;
      return;
    }

    if (engine.mode === "GAMEOVER" || engine.mode === "WIN") {
      audio.click();
      engine.startGame();
      accumulator = 0;
      return;
    }

    if (engine.mode === "MENU") {
      const selected = MENU_ITEMS[engine.menuIndex].id;
      audio.click();
      if (selected === "resume") {
        if (pausedReturnMode === "PLAYING") {
          engine.mode = "PLAYING";
          accumulator = 0;
        } else {
          engine.startGame();
          accumulator = 0;
        }
      } else if (selected === "restart") {
        engine.startGame();
        accumulator = 0;
      } else if (selected === "level") {
        engine.cycleLevel(1);
        persistState();
      } else if (selected === "walls") {
        engine.toggleWalls();
        persistState();
      } else if (selected === "sound") {
        engine.toggleSound();
        audio.setEnabled(engine.sound);
        if (engine.sound) audio.click();
        persistState();
      }
    }
  }

  function triggerMenu() {
    audio.unlock();
    audio.click();
    if (engine.mode === "MENU") {
      engine.mode = pausedReturnMode === "PLAYING" ? "PAUSED" : "TITLE";
      return;
    }
    if (engine.mode === "PLAYING" || engine.mode === "PAUSED") {
      pausedReturnMode = "PLAYING";
      engine.menuIndex = 0;
      engine.mode = "MENU";
      return;
    }
    pausedReturnMode = "TITLE";
    engine.menuIndex = 0;
    engine.mode = "MENU";
  }

  function triggerAction(action) {
    if (action === "ok") {
      triggerOk();
    } else if (action === "back" || action === "menu") {
      triggerMenu();
    } else if (action === "mute") {
      audio.unlock();
      engine.toggleSound();
      audio.setEnabled(engine.sound);
      if (engine.sound) audio.click();
      persistState();
    } else if (action === "backlight") {
      cycleBacklight();
    } else if (action === "speed") {
      audio.unlock();
      engine.cycleLevel(1);
      audio.menuMove();
      persistState();
    } else if (action === "walls") {
      audio.unlock();
      if (engine.mode === "TITLE" || engine.mode === "MENU" || engine.mode === "PAUSED") {
        engine.toggleWalls();
        audio.menuMove();
        persistState();
      }
    } else if (action === "restart") {
      audio.unlock();
      audio.click();
      engine.startGame();
      accumulator = 0;
    }
  }

  function flashButton(selector) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.add("pressed");
    setTimeout(() => el.classList.remove("pressed"), 110);
  }

  // Keyboard support (Arrows, WASD, Nokia 2468/5, Enter, Space, Esc, M, L).
  document.addEventListener("keydown", (event) => {
    const k = event.key;
    const lower = k.toLowerCase();

    if (k === "ArrowUp" || lower === "w" || k === "2") {
      event.preventDefault();
      flashButton(k === "2" ? '[data-key="2"]' : ".dpad-up");
      triggerDirection("UP");
    } else if (k === "ArrowDown" || lower === "s" || k === "8") {
      event.preventDefault();
      flashButton(k === "8" ? '[data-key="8"]' : ".dpad-down");
      triggerDirection("DOWN");
    } else if (k === "ArrowLeft" || lower === "a" || k === "4") {
      event.preventDefault();
      flashButton(k === "4" ? '[data-key="4"]' : ".dpad-left");
      triggerDirection("LEFT");
    } else if (k === "ArrowRight" || lower === "d" || k === "6") {
      event.preventDefault();
      flashButton(k === "6" ? '[data-key="6"]' : ".dpad-right");
      triggerDirection("RIGHT");
    } else if (k === "Enter" || k === " " || k === "5" || lower === "p") {
      event.preventDefault();
      flashButton(k === "5" ? '[data-key="5"]' : "#btnSoftLeft");
      triggerOk();
    } else if (k === "Escape") {
      event.preventDefault();
      flashButton("#btnSoftRight");
      triggerMenu();
    } else if (lower === "m" || k === "#") {
      event.preventDefault();
      flashButton('[data-key="#"]');
      triggerAction("mute");
    } else if (lower === "l" || k === "*") {
      event.preventDefault();
      flashButton('[data-key="*"]');
      triggerAction("backlight");
    } else if (lower === "r" || k === "0") {
      event.preventDefault();
      flashButton('[data-key="0"]');
      triggerAction("restart");
    }
  });

  // Pointer / touch buttons on the phone body.
  document.querySelectorAll("[data-dir]").forEach((btn) => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      triggerDirection(btn.getAttribute("data-dir"));
    });
  });

  document.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      triggerAction(btn.getAttribute("data-action"));
    });
  });

  // Touch swipe controls directly on the LCD screen.
  let touchStartX = null;
  let touchStartY = null;

  screenGlass.addEventListener("pointerdown", (e) => {
    touchStartX = e.clientX;
    touchStartY = e.clientY;
  });

  screenGlass.addEventListener("pointerup", (e) => {
    if (touchStartX === null || touchStartY === null) return;
    const dx = e.clientX - touchStartX;
    const dy = e.clientY - touchStartY;
    touchStartX = null;
    touchStartY = null;

    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 18) {
      // Tap LCD to start/resume/retry quickly.
      if (engine.mode !== "PLAYING" && engine.mode !== "MENU") {
        triggerOk();
      }
      return;
    }
    if (absX > absY) {
      triggerDirection(dx > 0 ? "RIGHT" : "LEFT");
    } else {
      triggerDirection(dy > 0 ? "DOWN" : "UP");
    }
  });

  // Main requestAnimationFrame fixed-step loop.
  function loop(now) {
    const dt = Math.min(100, now - lastFrameTime);
    lastFrameTime = now;
    animTime += dt;

    if (engine.mode === "PLAYING") {
      accumulator += dt;
      const stepMs = engine.getTickIntervalMs();
      while (accumulator >= stepMs && engine.mode === "PLAYING") {
        accumulator -= stepMs;
        handleEvents(engine.step());
      }
    } else if (engine.mode === "DYING") {
      accumulator += dt;
      const blinkMs = 155;
      while (accumulator >= blinkMs && engine.mode === "DYING") {
        accumulator -= blinkMs;
        handleEvents(engine.step());
      }
    }

    render();
    rafId = root.requestAnimationFrame(loop);
  }

  // Expose minimal handle for debugging/verification.
  root.nokiaSnake = { engine, render, SnakeEngine, triggerDirection, triggerOk, triggerMenu };

  render();
  rafId = root.requestAnimationFrame(loop);

  root.addEventListener("beforeunload", () => {
    if (rafId !== null) root.cancelAnimationFrame(rafId);
  });
})(typeof window !== "undefined" ? window : globalThis);
