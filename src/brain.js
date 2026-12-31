const TAU = Math.PI * 2;

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hemispherePoint(rand, side) {
  const theta = rand() * TAU;
  const phi = Math.acos(2 * rand() - 1);
  const shell = 0.72 + rand() * 0.28;
  let x = Math.sin(phi) * Math.cos(theta) * 0.34 * shell;
  let y = Math.cos(phi) * 0.5 * shell;
  let z = Math.sin(phi) * Math.sin(theta) * 0.42 * shell;
  const gyri = Math.sin(y * 16 + z * 9 + side * 2) * 0.028;
  x = side * (0.3 + Math.abs(x)) + gyri * side;
  y += Math.sin(x * 11) * 0.02;
  if (side < 0) x = Math.min(x, -0.045);
  else x = Math.max(x, 0.045);
  const r = Math.hypot(x, y, z);
  if (r > 0.9) {
    const s = 0.9 / r;
    x *= s;
    y *= s;
    z *= s;
  }
  return { x, y, z, side };
}

function buildBrain(count) {
  const rand = mulberry32(0x51a17);
  const nodes = [];
  for (let i = 0; i < count; i += 1) {
    nodes.push(hemispherePoint(rand, i % 2 === 0 ? -1 : 1));
  }
  const edges = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const links = [];
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      if (a.side !== b.side) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d < 0.2) links.push({ j, d });
    }
    links.sort((p, q) => p.d - q.d);
    for (const link of links.slice(0, 2)) {
      edges.push({
        a: i,
        b: link.j,
        phase: rand(),
        speed: 0.28 + rand() * 0.65,
      });
    }
  }
  const bridges = [];
  for (let i = 0; i < 10; i += 1) {
    const left = nodes.findIndex((n, idx) => n.side < 0 && idx % 17 === i);
    const right = nodes.findIndex((n, idx) => n.side > 0 && idx % 19 === i);
    if (left >= 0 && right >= 0) bridges.push({ a: left, b: right, phase: rand(), speed: 0.4 });
  }
  return { nodes, edges: edges.concat(bridges) };
}

function rotate(p, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;
  return { x: x1, y: y2, z: z2 };
}

function project(p, cx, cy, scale) {
  const depth = 1.7;
  const k = depth / (depth - p.z);
  return {
    x: cx + p.x * scale * k,
    y: cy + p.y * scale * k,
    k,
    z: p.z,
  };
}

export const PALETTE = {
  idle: { a: "#4CC9F0", b: "#B48CFF", glow: "rgba(76,201,240,0.28)" },
  working: { a: "#3DFFAA", b: "#4CC9F0", glow: "rgba(61,255,170,0.30)" },
  talking: { a: "#B48CFF", b: "#4CC9F0", glow: "rgba(180,140,255,0.32)" },
  blocked: { a: "#FF5C7A", b: "#FFD27A", glow: "rgba(255,92,122,0.34)" },
};

export function createBrainScene() {
  return buildBrain(240);
}

export function drawBrain(ctx, scene, view) {
  const { cx, cy, radius, yaw, pitch, time, state, style, reduced } = view;
  const pal = PALETTE[state] || PALETTE.idle;
  const breath = reduced
    ? 1
    : state === "talking"
      ? 1 + Math.sin(time * 7.2) * 0.045
      : state === "working"
        ? 1 + Math.sin(time * 2.6) * 0.03
        : 1 + Math.sin(time * 1.05) * 0.025;
  const scale = radius * 1.18 * breath;

  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius * 1.18);
  halo.addColorStop(0, pal.glow);
  halo.addColorStop(1, "rgba(5,7,15,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.18, 0, TAU);
  ctx.fill();

  if (style === "reactor") drawRings(ctx, cx, cy, radius, time, pal, state, reduced, false);
  if (style === "halo") drawHalo(ctx, cx, cy, radius, time, pal, reduced);
  if (style === "brain" || style === "aurora") {
    drawLobes(ctx, cx, cy, radius, yaw, pitch, pal, breath);
  }
  drawGlassShine(ctx, cx, cy, radius);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.94, 0, TAU);
  ctx.clip();

  const showNetwork = style !== "halo";
  const projected = scene.nodes.map((node) => {
    const r = rotate(node, yaw, pitch);
    return { ...project(r, cx, cy, scale), side: node.side, z: r.z };
  });

  if (showNetwork) {
    ctx.lineCap = "round";
    const activity = state === "working" ? 1.9 : state === "talking" ? 1.4 : state === "blocked" ? 0.65 : 0.5;
    const nodeAlpha = style === "reactor" ? 0.45 : 1;
    for (const edge of scene.edges) {
      const a = projected[edge.a];
      const b = projected[edge.b];
      const depth = (a.z + b.z) * 0.5;
      const alpha = (0.1 + Math.max(0, depth + 0.35) * 0.35) * nodeAlpha;
      ctx.strokeStyle = hexAlpha(depth > 0 ? pal.a : pal.b, alpha);
      ctx.lineWidth = style === "reactor" ? 0.8 : 1.35;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      if (!reduced && style !== "reactor") {
        const t = (edge.phase + time * edge.speed * activity) % 1;
        ctx.fillStyle = hexAlpha("#ffffff", 0.55);
        ctx.beginPath();
        ctx.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 1.35, 0, TAU);
        ctx.fill();
      }
    }

    const order = projected.map((p, i) => ({ p, i })).sort((l, r) => l.p.z - r.p.z);
    for (const { p } of order) {
      const size = (style === "brain" || style === "aurora" ? 2.6 : 1.5) * p.k * (p.z > 0 ? 1.15 : 0.9);
      ctx.fillStyle = hexAlpha(p.side < 0 ? pal.a : pal.b, (0.72 + Math.max(0, p.z + 0.15) * 0.28) * nodeAlpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, TAU);
      ctx.fill();
    }
  }

  if (style === "aurora") drawAurora(ctx, cx, cy, radius, time, pal, reduced);
  ctx.restore();

  const coreR = (style === "halo" ? 0.16 : style === "reactor" ? 0.2 : 0.15) * radius * breath;
  drawCore(ctx, cx, cy, coreR, pal, time, state, reduced);
  if (style === "brain") drawFissure(ctx, cx, cy, radius, yaw, pal);
  drawGlassRim(ctx, cx, cy, radius, pal);
  ctx.restore();
}

function drawLobes(ctx, cx, cy, radius, yaw, pitch, pal, breath) {
  const turn = Math.cos(yaw);
  const tilt = Math.sin(pitch) * radius * 0.08;
  for (const side of [-1, 1]) {
    const ox = side * radius * 0.28 * (0.62 + Math.abs(turn) * 0.38);
    const rx = radius * 0.38 * breath * (0.82 + Math.abs(turn) * 0.18);
    const ry = radius * 0.5 * breath;
    const g = ctx.createRadialGradient(cx + ox, cy + tilt, radius * 0.04, cx + ox, cy, rx * 1.2);
    g.addColorStop(0, hexAlpha(side < 0 ? pal.a : pal.b, 0.34));
    g.addColorStop(0.72, hexAlpha(side < 0 ? pal.a : pal.b, 0.12));
    g.addColorStop(1, "rgba(5,7,15,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx + ox, cy + tilt, rx * 1.15, ry * 1.08, side * 0.12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(side < 0 ? pal.a : pal.b, 0.55);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function drawFissure(ctx, cx, cy, radius, yaw, pal) {
  const lean = Math.sin(yaw) * radius * 0.04;
  ctx.strokeStyle = hexAlpha(pal.b, 0.45);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx + lean, cy - radius * 0.46);
  ctx.quadraticCurveTo(cx - lean, cy, cx + lean * 0.4, cy + radius * 0.44);
  ctx.stroke();
}

function drawCore(ctx, cx, cy, r, pal, time, state, reduced) {
  const g = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.32, r * 0.08, cx, cy, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.38, pal.a);
  g.addColorStop(1, pal.b);
  ctx.globalAlpha = state === "blocked" && !reduced ? 0.75 + Math.sin(time * 3.2) * 0.2 : 0.96;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawGlassRim(ctx, cx, cy, radius, pal) {
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.98, 0, TAU);
  ctx.strokeStyle = hexAlpha(pal.a, 0.75);
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawGlassShine(ctx, cx, cy, radius) {
  const shine = ctx.createRadialGradient(
    cx - radius * 0.34,
    cy - radius * 0.4,
    radius * 0.02,
    cx - radius * 0.22,
    cy - radius * 0.28,
    radius * 0.42,
  );
  shine.addColorStop(0, "rgba(255,255,255,0.16)");
  shine.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.96, 0, TAU);
  ctx.fill();
}

function drawRings(ctx, cx, cy, radius, time, pal, state, reduced, subtle) {
  const spins = reduced
    ? [0.2, -0.4, 0.8]
    : [
        time * (state === "working" ? 1.5 : 0.28),
        -time * (state === "working" ? 1.05 : 0.2),
        time * (state === "talking" ? 0.8 : 0.42),
      ];
  const rings = subtle
    ? [[1.04, pal.a, 1.2]]
    : [
        [1.08, pal.a, 2.4],
        [0.9, pal.b, 3],
        [0.7, pal.a, 2],
      ];
  rings.forEach((ring, i) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spins[i] || 0);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * ring[0], radius * ring[0] * 0.9, 0, subtle ? 0 : -0.2, subtle ? TAU : Math.PI * 1.25);
    ctx.strokeStyle = hexAlpha(ring[1], subtle ? 0.4 : 0.9);
    ctx.lineWidth = ring[2];
    ctx.stroke();
    ctx.restore();
  });
}

function drawHalo(ctx, cx, cy, radius, time, pal, reduced) {
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.78, 0, TAU);
  ctx.strokeStyle = hexAlpha(pal.a, 0.9);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.92, 0, TAU);
  ctx.strokeStyle = hexAlpha(pal.b, 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();
  const ang = reduced ? 0.5 : time * 0.85;
  for (const [offset, color, size, orbit] of [
    [0, pal.a, 7, 0.92],
    [Math.PI, pal.b, 4.5, 0.92],
    [Math.PI / 2, pal.a, 3.2, 0.78],
  ]) {
    const a = ang + offset;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * radius * orbit, cy + Math.sin(a) * radius * orbit, size, 0, TAU);
    ctx.fill();
  }
}

function drawAurora(ctx, cx, cy, radius, time, pal, reduced) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.94, 0, TAU);
  ctx.clip();
  const drift = reduced ? 0.2 : time * 0.45;
  for (const [ox, oy, color, spin] of [
    [-0.2, -0.1, pal.a, 1],
    [0.18, 0.14, pal.b, -1.3],
    [0.02, -0.22, pal.a, 0.7],
  ]) {
    const g = ctx.createRadialGradient(
      cx + Math.cos(drift * spin) * radius * ox,
      cy + Math.sin(drift * spin) * radius * oy,
      radius * 0.04,
      cx + ox * radius * 0.2,
      cy,
      radius * 0.62,
    );
    g.addColorStop(0, hexAlpha(color, 0.34));
    g.addColorStop(1, "rgba(5,7,15,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  ctx.restore();
}

function hexAlpha(hex, alpha) {
  const n = hex.replace("#", "");
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}
