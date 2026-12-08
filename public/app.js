const socket = io();
const appEl = document.getElementById("app");

// Lokaler Oberflaechen-Zustand
const ui = {
  stage: "home", // home | archive | role | playerPick | adminLogin | game
  quizId: null,
  role: null, // player | admin
  name: null,
  quizzes: [],
  players: [],
  error: "",
};

let serverState = null; // letzter Zustand vom Server
let clockOffset = 0; // serverNow - clientNow
let timerLoop = null;

// ---------- Datenladen ----------
async function loadLists() {
  ui.quizzes = await (await fetch("/api/quizzes")).json();
  ui.players = await (await fetch("/api/players")).json();
}

// ---------- Socket ----------
socket.on("state", (st) => {
  serverState = st;
  clockOffset = st.now - Date.now();
  if (ui.stage === "game") render();
});

function joinPlayer(name) {
  socket.emit("player:join", { quizId: ui.quizId, name }, (res) => {
    if (res && res.ok) {
      ui.role = "player";
      ui.name = name;
      ui.stage = "game";
      ui.error = "";
      render();
    } else {
      ui.error = (res && res.error) || "Beitritt fehlgeschlagen.";
      render();
    }
  });
}

function joinAdmin(password) {
  socket.emit("admin:join", { quizId: ui.quizId, password }, (res) => {
    if (res && res.ok) {
      ui.role = "admin";
      ui.stage = "game";
      ui.error = "";
      render();
    } else {
      ui.error = (res && res.error) || "Login fehlgeschlagen.";
      render();
    }
  });
}

// ---------- Helfer ----------
function h(html) {
  return html;
}
function esc(s) {
  return String(s == null ? "" : s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}
function typeLabel(t) {
  return { abc: "Multiple Choice", schaetzen: "Schaetzen", genau: "Genaue Antwort" }[t] || t;
}
function remainingMs() {
  if (!serverState || !serverState.timerEnd) return null;
  return serverState.timerEnd - (Date.now() + clockOffset);
}
function fmtTime(ms) {
  if (ms == null) return "--:--";
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

// ============================================================
// RENDER
// ============================================================
function render() {
  if (ui.stage === "home") return renderHome();
  if (ui.stage === "archive") return renderArchive();
  if (ui.stage === "role") return renderRole();
  if (ui.stage === "playerPick") return renderPlayerPick();
  if (ui.stage === "adminLogin") return renderAdminLogin();
  if (ui.stage === "game") return renderGame();
}

function shell(inner) {
  appEl.innerHTML = `
    <div class="brand">Reudenboys</div>
    <div class="title-xl">🎉 Pubquiz</div>
    ${inner}
  `;
}

function renderHome() {
  const tiles = ui.quizzes
    .map(
      (q) => `<div class="tile" data-quiz="${esc(q.id)}">${esc(q.title)}
        <small>${q.count} Fragen</small></div>`
    )
    .join("");
  shell(`
    <div class="card">
      <h2>Welches Quiz?</h2>
      <div class="grid">${tiles}</div>
    </div>
    <div class="card center">
      <span class="link" id="archiveLink">📚 Alte Quizze anschauen</span>
    </div>
  `);
  document.querySelectorAll(".tile[data-quiz]").forEach((el) =>
    el.addEventListener("click", () => {
      ui.quizId = el.dataset.quiz;
      ui.stage = "role";
      render();
    })
  );
  document.getElementById("archiveLink").addEventListener("click", () => {
    ui.stage = "archive";
    render();
  });
}

function renderArchive() {
  const rows = ui.quizzes
    .map((q) => `<div class="score"><div class="n">${esc(q.title)}</div><div class="p">${q.count}</div><div class="n">Fragen</div></div>`)
    .join("");
  shell(`
    <div class="card">
      <h2>Alte Quizze</h2>
      <p class="muted">Hier werden spaeter gespielte Quizze mit Endstand gespeichert.
      Aktuell gibt es noch keine Speicherung – das bauen wir im naechsten Schritt (Datenbank).</p>
      <div class="scoreboard">${rows}</div>
    </div>
    <button class="btn secondary" id="back">Zurueck</button>
  `);
  document.getElementById("back").addEventListener("click", () => {
    ui.stage = "home";
    render();
  });
}

function renderRole() {
  const quiz = ui.quizzes.find((q) => q.id === ui.quizId);
  shell(`
    <div class="card center">
      <div class="badge">${esc(quiz ? quiz.title : ui.quizId)}</div>
      <h2 style="margin-top:14px">Wer bist du?</h2>
      <div class="grid">
        <div class="tile" id="asPlayer">🙋 Spieler</div>
        <div class="tile" id="asAdmin">🎙️ Spielleiter</div>
      </div>
    </div>
    <button class="btn secondary" id="back">Zurueck</button>
  `);
  document.getElementById("asPlayer").addEventListener("click", () => {
    ui.stage = "playerPick";
    render();
  });
  document.getElementById("asAdmin").addEventListener("click", () => {
    ui.stage = "adminLogin";
    render();
  });
  document.getElementById("back").addEventListener("click", () => {
    ui.stage = "home";
    render();
  });
}

function renderPlayerPick() {
  const taken = serverState && serverState.activePlayers ? serverState.activePlayers : [];
  const tiles = ui.players
    .map((n) => {
      const isTaken = taken.includes(n);
      return `<div class="tile ${isTaken ? "taken" : ""}" data-name="${esc(n)}">
        ${esc(n)}<small>${isTaken ? "bereits belegt" : "frei"}</small></div>`;
    })
    .join("");
  shell(`
    <div class="card">
      <h2>Waehle deinen Namen</h2>
      <div class="grid">${tiles}</div>
      <div class="err">${esc(ui.error)}</div>
    </div>
    <button class="btn secondary" id="back">Zurueck</button>
  `);
  document.querySelectorAll(".tile[data-name]").forEach((el) =>
    el.addEventListener("click", () => {
      if (el.classList.contains("taken")) {
        // Erlauben (z.B. Geraetewechsel), aber Hinweis
        if (!confirm(`${el.dataset.name} ist schon belegt. Trotzdem uebernehmen?`)) return;
      }
      joinPlayer(el.dataset.name);
    })
  );
  document.getElementById("back").addEventListener("click", () => {
    ui.stage = "role";
    ui.error = "";
    render();
  });
  // Spielerliste aktuell halten
  socket.emit("peek"); // harmlos; Server ignoriert unbekannte Events
}

function renderAdminLogin() {
  shell(`
    <div class="card">
      <h2>Spielleiter-Login</h2>
      <input type="password" id="pw" placeholder="Passwort" />
      <div style="height:12px"></div>
      <button class="btn" id="go">Anmelden</button>
      <div class="err">${esc(ui.error)}</div>
    </div>
    <button class="btn secondary" id="back">Zurueck</button>
  `);
  const pw = document.getElementById("pw");
  pw.focus();
  const submit = () => joinAdmin(pw.value);
  document.getElementById("go").addEventListener("click", submit);
  pw.addEventListener("keydown", (e) => e.key === "Enter" && submit());
  document.getElementById("back").addEventListener("click", () => {
    ui.stage = "role";
    ui.error = "";
    render();
  });
}

// ---------------- SPIEL ----------------
function renderGame() {
  if (!serverState || serverState.screen !== "game") {
    shell(`<div class="card"><div class="wait">Verbinde…</div></div>`);
    return;
  }
  const st = serverState;
  const rush = (() => {
    const r = remainingMs();
    return r != null && r <= 30000;
  })();

  const topbar = `
    <div class="topbar">
      <div class="badge">${esc(st.title)}</div>
      <div class="badge">Frage ${st.currentIndex + 1} / ${st.totalQuestions}</div>
      <div class="badge">${esc(ui.role === "admin" ? "Spielleiter" : ui.name)}</div>
      ${
        st.phase === "question"
          ? `<div class="timer ${rush ? "rush" : ""}">
               <div class="t" id="tval">${fmtTime(remainingMs())}</div>
               <div class="bar ${rush ? "rush" : ""}"><span id="tbar"></span></div>
             </div>`
          : ""
      }
    </div>`;

  let body = "";
  if (ui.role === "admin") body = renderAdminBody(st);
  else body = renderPlayerBody(st);

  appEl.innerHTML = topbar + body + renderScoreboard(st);

  wireGame(st);
  startTimerLoop();
}

function questionCard(st, forAdmin) {
  const correct =
    forAdmin && st.correct
      ? `<div class="correcthint">Musterloesung: ${esc(st.correct)}</div>`
      : "";
  return `
    <div class="card">
      <div class="question">${esc(st.question.text)}</div>
      <div class="qmeta">
        <span>Art: ${typeLabel(st.question.type)}</span>
        <span>•</span>
        <span>${st.points} Punkt(e)</span>
      </div>
      ${correct}
    </div>`;
}

function renderPlayerBody(st) {
  if (!st.started) {
    return `<div class="card"><div class="wait">⏳ Das Quiz startet gleich durch den Spielleiter…</div></div>`;
  }

  let input = "";
  if (st.phase === "question") {
    if (st.question.type === "abc") {
      input = `<div class="grid">${st.question.options
        .map(
          (o) =>
            `<button class="option ${
              st.myAnswer === o ? "selected" : ""
            }" data-opt="${esc(o)}">${esc(o)}</button>`
        )
        .join("")}</div>
        <div class="hint">Tippe eine Antwort an. Du kannst sie bis zum Ende aendern.</div>`;
    } else {
      input = `
        <div class="row">
          <input type="text" id="ansInput" placeholder="Deine Antwort…" value="${esc(
            st.myAnswer || ""
          )}" />
          <button class="btn small" id="ansSend">Abgeben</button>
        </div>
        <div class="hint">${
          st.myAnswer != null ? "Abgegeben – aenderbar bis zum Ende." : "Noch nicht abgegeben."
        }</div>`;
    }
  } else if (st.phase === "locked") {
    input = `<div class="wait">✋ Zeit vorbei. Warte auf den Spielleiter…</div>
      ${st.myAnswer != null ? `<div class="hint">Deine Antwort: <b>${esc(st.myAnswer)}</b></div>` : `<div class="hint">Du hast nichts abgegeben.</div>`}`;
  } else if (st.phase === "answers") {
    input = renderAnswerList(st, false);
  }

  return questionCard(st, false) + `<div class="card">${input}</div>`;
}

function renderAdminBody(st) {
  const nav = `
    <div class="row" style="margin-bottom:12px">
      <button class="btn ghost small" id="prev" ${
        st.currentIndex === 0 ? "disabled" : ""
      }>◀ Vorherige</button>
      <div class="spacer"></div>
      ${
        !st.started
          ? `<button class="btn small" id="start">▶ Quiz starten</button>`
          : ""
      }
      ${
        st.canReveal
          ? `<button class="btn small" id="reveal">👁 Antworten anschauen</button>`
          : ""
      }
      <div class="spacer"></div>
      <button class="btn ghost small" id="next" ${
        st.currentIndex === st.totalQuestions - 1 ? "disabled" : ""
      }>Naechste ▶</button>
    </div>`;

  const statusLine = !st.started
    ? `<div class="hint">Noch nicht gestartet.</div>`
    : `<div class="hint">${st.submittedNames.length} / ${st.activePlayers.length} haben abgegeben${
        st.phase === "locked" ? " – Zeit/alle fertig" : ""
      }</div>`;

  return (
    `<div class="card">${nav}${questionCardInner(st)}</div>` +
    `<div class="card"><h3>Abgegebene Antworten</h3>${statusLine}${renderAnswerList(
      st,
      true
    )}</div>`
  );
}

// Fragekarte-Inhalt fuer Admin (inkl. Musterloesung) ohne eigene .card-Huelle
function questionCardInner(st) {
  const correct = st.correct
    ? `<div class="correcthint">Musterloesung: ${esc(st.correct)}</div>`
    : "";
  return `
    <div class="question">${esc(st.question.text)}</div>
    <div class="qmeta">
      <span>Art: ${typeLabel(st.question.type)}</span><span>•</span>
      <span>${st.points} Punkt(e)</span>
    </div>${correct}`;
}

function renderAnswerList(st, forAdmin) {
  if (!st.answers || st.answers.length === 0) {
    return `<div class="hint">Noch keine Antworten.</div>`;
  }
  const canMark = forAdmin && st.phase === "answers";
  const cards = st.answers
    .map((a) => {
      const cls = a.mark === "correct" ? "correct" : a.mark === "wrong" ? "wrong" : "";
      const markBtns = canMark
        ? `<div class="mark-btns">
             <button class="btn good small" data-mark="correct" data-name="${esc(
               a.name
             )}">✓ Richtig</button>
             <button class="btn bad small" data-mark="wrong" data-name="${esc(
               a.name
             )}">✗ Falsch</button>
           </div>`
        : "";
      return `<div class="answer ${cls}">
        <div class="who">${esc(a.name)}</div>
        <div class="val">${a.answer == null ? "—" : esc(a.answer)}</div>
        ${markBtns}
      </div>`;
    })
    .join("");
  return `<div class="answers">${cards}</div>`;
}

function renderScoreboard(st) {
  const isAdmin = ui.role === "admin";
  const cards = st.scoreboard
    .map((s) => {
      const adj = isAdmin
        ? `<div class="adj">
             <button class="btn good" data-adj="1" data-name="${esc(s.name)}">+</button>
             <button class="btn bad" data-adj="-1" data-name="${esc(s.name)}">−</button>
           </div>`
        : "";
      return `<div class="score ${s.active ? "" : "off"}">
        <div class="n">${esc(s.name)}</div>
        <div class="p">${s.score}</div>
        ${adj}
      </div>`;
    })
    .join("");
  return `<div class="card"><h3>Punktestand</h3><div class="scoreboard">${cards}</div></div>`;
}

// ---------- Events verdrahten ----------
function wireGame(st) {
  const on = (id, ev, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(ev, fn);
  };

  // Spieler
  on("ansSend", "click", () => {
    const v = document.getElementById("ansInput").value.trim();
    socket.emit("player:submit", { answer: v });
  });
  const ansInput = document.getElementById("ansInput");
  if (ansInput)
    ansInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter")
        socket.emit("player:submit", { answer: ansInput.value.trim() });
    });
  document.querySelectorAll("[data-opt]").forEach((el) =>
    el.addEventListener("click", () =>
      socket.emit("player:submit", { answer: el.dataset.opt })
    )
  );

  // Admin
  on("start", "click", () => socket.emit("admin:start"));
  on("prev", "click", () => socket.emit("admin:nav", { dir: "prev" }));
  on("next", "click", () => socket.emit("admin:nav", { dir: "next" }));
  on("reveal", "click", () => socket.emit("admin:reveal"));
  document.querySelectorAll("[data-mark]").forEach((el) =>
    el.addEventListener("click", () =>
      socket.emit("admin:mark", { name: el.dataset.name, value: el.dataset.mark })
    )
  );
  document.querySelectorAll("[data-adj]").forEach((el) =>
    el.addEventListener("click", () =>
      socket.emit("admin:adjust", {
        name: el.dataset.name,
        delta: parseInt(el.dataset.adj, 10),
      })
    )
  );
}

// ---------- Timer-Anzeige ----------
function startTimerLoop() {
  if (timerLoop) clearInterval(timerLoop);
  timerLoop = setInterval(() => {
    if (!serverState || serverState.phase !== "question") return;
    const tval = document.getElementById("tval");
    const tbar = document.getElementById("tbar");
    const r = remainingMs();
    if (tval) tval.textContent = fmtTime(r);
    if (tbar) {
      const frac = Math.max(0, Math.min(1, (r || 0) / (120 * 1000)));
      tbar.style.width = frac * 100 + "%";
    }
  }, 250);
}

// ---------- Start ----------
loadLists().then(render);
