import { createBrainScene, drawBrain, PALETTE } from "./brain.js";

const STATES = {
  idle: { label: "IDLE", why: "All quiet" },
  working: { label: "WORKING", why: "Quinn is on a task" },
  talking: { label: "TALKING", why: "Replying" },
  blocked: { label: "NEEDS JOSH", why: "Waiting on you" },
};

const canvas = document.getElementById("orb");
const ctx = canvas.getContext("2d");
const stateLabel = document.getElementById("stateLabel");
const stateWhy = document.getElementById("stateWhy");
const orbHit = document.getElementById("orbHit");
const askForm = document.getElementById("askForm");
const askInput = document.getElementById("ask");

const scene = createBrainScene();
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const view = {
  state: "idle",
  style: "brain",
  yaw: 0.08,
  pitch: -0.06,
  dragging: false,
  moved: false,
  lastX: 0,
  lastY: 0,
  userHeld: false,
  talkUntil: 0,
  sway: true,
};

function setAccent(state) {
  const pal = PALETTE[state] || PALETTE.idle;
  document.documentElement.style.setProperty("--accent", pal.a);
}

function setState(state, why) {
  if (!STATES[state]) state = "idle";
  view.state = state;
  const meta = STATES[state];
  stateLabel.textContent = meta.label;
  stateWhy.textContent = why || meta.why;
  setAccent(state);
  document.querySelectorAll("[data-state]").forEach((btn) => {
    const on = btn.dataset.state === state;
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function setStyle(style) {
  view.style = style;
  view.sway = style === "brain" || style === "aurora";
  if (view.sway) view.yaw = 0.06;
  document.querySelectorAll("[data-style]").forEach((btn) => {
    const on = btn.dataset.style === style;
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function resize() {
  const size = Math.max(280, Math.floor(orbHit.clientWidth * window.devicePixelRatio));
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
}

function frame(now) {
  resize();
  const t = now / 1000;
  if (!reduced && !view.dragging) {
    if ((view.style === "brain" || view.style === "aurora") && view.sway) {
      const sway = view.state === "working" ? 0.34 : 0.22;
      const speed = view.state === "working" ? 0.55 : 0.32;
      view.yaw = 0.06 + Math.sin(t * speed) * sway;
    } else if (view.style !== "brain" && view.style !== "aurora") {
      view.yaw += view.state === "working" ? 0.012 : 0.004;
    }
  }
  if (view.talkUntil && now > view.talkUntil && view.state === "talking") {
    setState("idle", "All quiet");
    view.talkUntil = 0;
  }
  drawBrain(ctx, scene, {
    cx: canvas.width / 2,
    cy: canvas.height / 2,
    radius: canvas.width * 0.36,
    yaw: view.yaw,
    pitch: view.pitch,
    time: t,
    state: view.state,
    style: view.style,
    reduced,
  });
  requestAnimationFrame(frame);
}

document.querySelectorAll("[data-state]").forEach((btn) => {
  btn.addEventListener("click", () => {
    view.userHeld = true;
    view.talkUntil = 0;
    setState(btn.dataset.state);
  });
});

document.querySelectorAll("[data-style]").forEach((btn) => {
  btn.addEventListener("click", () => setStyle(btn.dataset.style));
});

function pointerDown(event) {
  view.dragging = true;
  view.sway = false;
  view.moved = false;
  view.userHeld = true;
  view.lastX = event.clientX;
  view.lastY = event.clientY;
  orbHit.setPointerCapture(event.pointerId);
}

function pointerMove(event) {
  if (!view.dragging) return;
  const dx = event.clientX - view.lastX;
  const dy = event.clientY - view.lastY;
  if (Math.hypot(dx, dy) > 2) view.moved = true;
  view.yaw += dx * 0.008;
  if (view.style === "brain" || view.style === "aurora") {
    view.yaw = Math.max(-0.7, Math.min(0.7, view.yaw));
  }
  view.pitch = Math.max(-0.55, Math.min(0.55, view.pitch + dy * 0.008));
  view.lastX = event.clientX;
  view.lastY = event.clientY;
}

function pointerUp() {
  view.dragging = false;
}

orbHit.addEventListener("pointerdown", pointerDown);
orbHit.addEventListener("pointermove", pointerMove);
orbHit.addEventListener("pointerup", pointerUp);
orbHit.addEventListener("pointercancel", pointerUp);

orbHit.addEventListener("click", () => {
  if (view.moved) return;
  speak("Sample reply: I heard that. This preview is not connected to live QuinnOS.");
});

function speak(line) {
  view.userHeld = true;
  setState("talking", line);
  view.talkUntil = performance.now() + 4200;
}

askForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = askInput.value.trim();
  if (!text) return;
  speak(`Sample reply to “${text}”: noted. Live QuinnOS is not connected here.`);
  askInput.value = "";
});

const demo = ["idle", "working", "talking", "idle", "blocked"];
let demoIndex = 0;
if (!reduced) {
  window.setInterval(() => {
    if (view.userHeld || view.dragging) return;
    demoIndex = (demoIndex + 1) % demo.length;
    setState(demo[demoIndex]);
  }, 5200);
}

setState("idle");
setStyle("brain");
requestAnimationFrame(frame);
