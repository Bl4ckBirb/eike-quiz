const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");
const { QUIZZES } = require("./quizzes");

// ---- Konfiguration (spaeter per Umgebungsvariablen / .env ueberschreibbar) ----
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Quizgott";
const QUESTION_SECONDS = 120; // Start-Timer pro Frage
const RUSH_SECONDS = 30; // Timer springt hierauf, wenn alle bis auf einer abgegeben haben

// Die 8 festen Spielernamen. Hier kannst du sie umbenennen.
const PLAYER_NAMES = [
  "Spieler 1",
  "Spieler 2",
  "Spieler 3",
  "Spieler 4",
  "Spieler 5",
  "Spieler 6",
  "Spieler 7",
  "Spieler 8",
];

// ---------------------------------------------------------------------------
const app = express();
app.use(express.static(path.join(__dirname, "public")));

const server = http.createServer(app);
const io = new Server(server);

// Spielzustand (im Arbeitsspeicher -> beim Serverneustart weg.
// Persistenz / mehrere Tage kommt im naechsten Schritt.)
let game = null;

function resetGame(quizId) {
  const quiz = QUIZZES[quizId];
  if (!quiz) return;
  game = {
    quizId,
    started: false,
    currentIndex: 0,
    submissions: {}, // { [idx]: { name: { answer, at } } }
    marks: {}, // { [idx]: { name: "correct" | "wrong" } }
    adjust: {}, // { name: integer }  manuelle +/- Punkte
    revealed: {}, // { [idx]: true }
    timerEnd: null, // ms-Zeitstempel, gilt fuer currentIndex
    activePlayers: new Set(), // Namen, die ein Geraet belegt haben
  };
  PLAYER_NAMES.forEach((n) => (game.adjust[n] = 0));
}

function currentQuiz() {
  return game ? QUIZZES[game.quizId] : null;
}

function activeList() {
  return game ? Array.from(game.activePlayers) : [];
}

function submittedNames(idx) {
  return Object.keys((game.submissions && game.submissions[idx]) || {});
}

function allSubmitted(idx) {
  const active = activeList();
  if (active.length === 0) return false;
  const subs = submittedNames(idx);
  return active.every((n) => subs.includes(n));
}

function timeExpired() {
  return game && game.timerEnd !== null && Date.now() >= game.timerEnd;
}

// Phase fuer die aktuelle Frage
function currentPhase() {
  if (!game || !game.started) return "lobby";
  const idx = game.currentIndex;
  if (game.revealed[idx]) return "answers";
  if (allSubmitted(idx) || timeExpired()) return "locked";
  return "question";
}

function startTimerForCurrent() {
  const idx = game.currentIndex;
  if (game.revealed[idx] || allSubmitted(idx)) {
    game.timerEnd = null;
  } else {
    game.timerEnd = Date.now() + QUESTION_SECONDS * 1000;
  }
}

function scoreFor(name) {
  const quiz = currentQuiz();
  let s = game.adjust[name] || 0;
  if (!quiz) return s;
  quiz.questions.forEach((q, idx) => {
    const m = game.marks[idx] && game.marks[idx][name];
    if (m === "correct") s += q.points || 1;
  });
  return s;
}

function scoreboard() {
  return PLAYER_NAMES.map((name) => ({
    name,
    score: scoreFor(name),
    active: game.activePlayers.has(name),
  }));
}

// Baut den Zustand, den ein bestimmter Empfaenger sehen darf.
function stateFor(role, name) {
  if (!game) return { screen: "no-game" };
  const quiz = currentQuiz();
  const idx = game.currentIndex;
  const phase = currentPhase();
  const q = quiz.questions[idx];
  const isAdmin = role === "admin";
  const showAllAnswers = isAdmin || phase === "answers";

  // Antworten zusammenstellen
  const subs = game.submissions[idx] || {};
  let answers = [];
  if (showAllAnswers) {
    answers = activeList().map((n) => ({
      name: n,
      answer: subs[n] ? subs[n].answer : null,
      mark: (game.marks[idx] && game.marks[idx][n]) || null,
    }));
  }

  const payload = {
    screen: "game",
    quizId: game.quizId,
    title: quiz.title,
    role,
    name: name || null,
    started: game.started,
    phase,
    currentIndex: idx,
    totalQuestions: quiz.questions.length,
    points: q.points || 1,
    question: {
      text: q.text,
      type: q.type,
      options: q.type === "abc" ? q.options : null,
    },
    timerEnd: game.timerEnd,
    now: Date.now(),
    activePlayers: activeList(),
    submittedNames: submittedNames(idx),
    scoreboard: scoreboard(),
    canReveal: phase === "locked" && !game.revealed[idx],
  };

  // Musterloesung nur fuer den Spielleiter
  if (isAdmin) payload.correct = q.correct || null;

  if (showAllAnswers) payload.answers = answers;

  // Eigene Antwort fuer den Spieler
  if (role === "player" && name) {
    payload.myAnswer = subs[name] ? subs[name].answer : null;
  }

  return payload;
}

function emitState() {
  for (const [, s] of io.of("/").sockets) {
    if (!s.data || !s.data.role) continue;
    s.emit("state", stateFor(s.data.role, s.data.name));
  }
}

// Sekundentakt: haelt Countdown + Sperre bei allen synchron,
// solange eine Frage laeuft.
setInterval(() => {
  if (game && game.started) emitState();
}, 1000);

io.on("connection", (socket) => {
  socket.on("player:join", ({ quizId, name }, cb) => {
    if (!QUIZZES[quizId]) return cb && cb({ ok: false, error: "Unbekanntes Quiz." });
    if (!PLAYER_NAMES.includes(name))
      return cb && cb({ ok: false, error: "Unbekannter Spieler." });

    // Aktives Quiz bestimmen
    if (!game) resetGame(quizId);
    if (game.quizId !== quizId) {
      if (game.started)
        return cb && cb({ ok: false, error: "Es laeuft gerade ein anderes Quiz." });
      resetGame(quizId);
    }

    socket.data = { role: "player", name };
    game.activePlayers.add(name);
    cb && cb({ ok: true });
    emitState();
  });

  socket.on("admin:join", ({ quizId, password }, cb) => {
    if (!QUIZZES[quizId]) return cb && cb({ ok: false, error: "Unbekanntes Quiz." });
    if (password !== ADMIN_PASSWORD)
      return cb && cb({ ok: false, error: "Falsches Passwort." });

    if (!game || game.quizId !== quizId) resetGame(quizId);
    socket.data = { role: "admin", name: null };
    cb && cb({ ok: true });
    emitState();
  });

  // --- Spieler ---
  socket.on("player:submit", ({ answer }) => {
    if (!game || !game.started) return;
    if (socket.data.role !== "player") return;
    if (currentPhase() !== "question") return; // nach Sperre nichts mehr annehmen
    const idx = game.currentIndex;
    if (!game.submissions[idx]) game.submissions[idx] = {};
    game.submissions[idx][socket.data.name] = { answer, at: Date.now() };

    // 30s-Regel: wenn alle bis auf einer abgegeben haben
    const active = activeList().length;
    const subs = submittedNames(idx).length;
    if (active >= 2 && subs === active - 1 && game.timerEnd) {
      const rushEnd = Date.now() + RUSH_SECONDS * 1000;
      if (game.timerEnd > rushEnd) game.timerEnd = rushEnd;
    }
    emitState();
  });

  // --- Spielleiter ---
  socket.on("admin:start", () => {
    if (!game || socket.data.role !== "admin") return;
    game.started = true;
    game.currentIndex = 0;
    startTimerForCurrent();
    emitState();
  });

  socket.on("admin:nav", ({ dir }) => {
    if (!game || socket.data.role !== "admin") return;
    const n = currentQuiz().questions.length;
    let idx = game.currentIndex + (dir === "next" ? 1 : -1);
    idx = Math.max(0, Math.min(n - 1, idx));
    game.currentIndex = idx;
    startTimerForCurrent();
    emitState();
  });

  socket.on("admin:reveal", () => {
    if (!game || socket.data.role !== "admin") return;
    if (currentPhase() !== "locked") return;
    game.revealed[game.currentIndex] = true;
    game.timerEnd = null;
    emitState();
  });

  socket.on("admin:mark", ({ name, value }) => {
    if (!game || socket.data.role !== "admin") return;
    const idx = game.currentIndex;
    if (!game.marks[idx]) game.marks[idx] = {};
    if (game.marks[idx][name] === value) {
      delete game.marks[idx][name]; // nochmal klicken = Markierung weg
    } else {
      game.marks[idx][name] = value; // "correct" | "wrong"
    }
    emitState();
  });

  socket.on("admin:adjust", ({ name, delta }) => {
    if (!game || socket.data.role !== "admin") return;
    if (!(name in game.adjust)) game.adjust[name] = 0;
    game.adjust[name] += delta;
    emitState();
  });

  socket.on("admin:reset", ({ quizId }) => {
    if (socket.data.role !== "admin") return;
    resetGame(quizId || (game && game.quizId));
    emitState();
  });

  socket.on("disconnect", () => {
    // Namen bewusst NICHT freigeben: bei Reconnect / Browser-Wechsel
    // soll der Punktestand erhalten bleiben.
  });
});

// Liste der Quizze fuer die Startseite
app.get("/api/quizzes", (req, res) => {
  res.json(
    Object.values(QUIZZES).map((q) => ({
      id: q.id,
      title: q.title,
      count: q.questions.length,
    }))
  );
});

// Spielernamen fuer die Auswahl
app.get("/api/players", (req, res) => {
  res.json(PLAYER_NAMES);
});

server.listen(PORT, () => {
  console.log(`Pubquiz laeuft auf http://localhost:${PORT}`);
});
