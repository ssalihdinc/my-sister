const $ = id => document.getElementById(id);
const view = $("view"), gl = view.getContext("webgl", { antialias: true });
const rnd = (a = 1) => (Math.random() - 0.5) * a;
const P = [];
const shade = (c, l) => c.map(v => v * l);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const LIGHT = unit([-0.42, 0.86, 0.45]);

// 11 float / vertex: [x, y, z, rgb(uint32->float), delay, fx, fy, fz, u, v, kind]
function surface(nu, nv, delay, shape, kind = 0) {
  const g = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv * 2 - 1;
    g.push({ u, v, ...shape(u, v) });
  }
  const at = (i, j) => g[Math.max(0, Math.min(nu, i)) * (nv + 1) + Math.max(0, Math.min(nv, j))];
  const rawN = g.map((_, idx) => {
    const i = (idx / (nv + 1)) | 0, j = idx % (nv + 1);
    const du = at(i + 1, j).p.map((x, k) => x - at(i - 1, j).p[k]);
    const dv = at(i, j + 1).p.map((x, k) => x - at(i, j - 1).p[k]);
    return unit(cross(du, dv));
  });
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const idx = i * (nv + 1) + j;
    const n0 = rawN[idx];
    const nAvg = unit([0, 1, 2].map(k =>
      n0[k] * 0.55 +
      (rawN[Math.max(0, i - 1) * (nv + 1) + j][k] +
       rawN[Math.min(nu, i + 1) * (nv + 1) + j][k] +
       rawN[i * (nv + 1) + Math.max(0, j - 1)][k] +
       rawN[i * (nv + 1) + Math.min(nv, j + 1)][k]) * 0.1125
    ));
    const ndl = nAvg[0] * LIGHT[0] + nAvg[1] * LIGHT[1] + nAvg[2] * LIGHT[2];
    const diff = 0.62 + 0.38 * Math.max(0, ndl);
    const sss = 0.18 * Math.pow(Math.max(0, -ndl * 0.6 + 0.45), 2.0);
    const [r, gg, b] = shade(at(i, j).c, diff + sss).map(x => Math.max(0, Math.min(255, x | 0)));
    at(i, j).rgb = (255 << 24 | b << 16 | gg << 8 | r) >>> 0;
  }
  const push = v => P.push(
    v.p[0], v.p[1], v.p[2], v.rgb, delay,
    v.from[0] - v.p[0], v.from[1] - v.p[1], v.from[2] - v.p[2],
    v.u, v.v, kind
  );
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++)
    [at(i, j), at(i + 1, j), at(i, j + 1), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)].forEach(push);
}

const TONES = [
  { edge: [255, 252, 254], mid: [248, 246, 236], core: [192, 212, 128], kind: 2 },
  { edge: [255, 238, 245], mid: [236, 98, 144],  core: [168, 26, 72],   kind: 1 },
  { edge: [254, 214, 230], mid: [218, 62, 118],  core: [142, 18, 58],   kind: 1 },
  { edge: [255, 246, 248], mid: [244, 152, 184], core: [196, 68, 114],  kind: 1 }
];

function buildZambak(c, size, tone, delay, type) {
  const dir = unit([c[0] * 0.36, 1.32, c[2] * 0.36]);
  const U = unit([dir[1], -dir[0], 0]), V = cross(dir, U);
  const world = (a, rad, h) => [0, 1, 2].map(i => c[i] + U[i] * Math.cos(a) * rad + V[i] * Math.sin(a) * rad + dir[i] * h);

  surface(4, 6, delay, (u, v) => {
    const a = v * Math.PI;
    return { p: world(a, 0.04, -0.5 + u * 0.5), c: [64, 118, 56], from: world(0, 0, -0.55) };
  }, 3);

  if (type === 0) {
    const baseCol = tone === 0 ? [152, 186, 102] : [96, 152, 62];
    const tipCol = tone === 0 ? [246, 248, 232] : [232, 142, 170];
    for (let k = 0; k < 6; k++) {
      const a0 = k / 6 * Math.PI * 2 + rnd(0.08);
      surface(12, 8, delay + 0.08, (u, v) => {
        const env = Math.sin(Math.pow(u, 0.76) * Math.PI);
        const rad = size * 0.25 * env * (1 - 0.16 * v * v);
        const h = u * size * 1.62;
        const twist = 0.22 * u;
        const col = mix(baseCol, tipCol, Math.pow(u, 1.5));
        return { p: world(a0 + twist + v * 0.28, rad, h), c: col, from: world(a0, 0, -0.3) };
      }, 3);
    }
    return;
  }

  const pal = TONES[tone];
  const open = type === 1 ? 0.92 : 1.24;
  const recurve = type === 1 ? 0.42 : 0.88;

  for (let p = 0; p < 6; p++) {
    const inner = p % 2;
    const a0 = p / 6 * Math.PI * 2 + (inner ? 0.04 : -0.03) + rnd(0.05);
    const len = size * (inner ? 1.58 : 1.72) * (0.96 + rnd(0.08));
    const maxW = size * (inner ? 0.46 : 0.41);

    surface(18, 14, delay + inner * 0.08, (u, v) => {
      const angle = open * (0.28 * u + 0.92 * Math.pow(u, 1.55)) + recurve * Math.pow(Math.max(0, u - 0.48), 2.25) * 2.8;
      const widthEnv = Math.pow(Math.sin(Math.pow(u, 0.68) * Math.PI), 0.85);
      const undulate = Math.sin(u * 10 + p * 1.7) * 0.025 * Math.abs(v) * u;
      const rad = len * (0.12 * u + Math.sin(Math.min(1.95, angle)) * 0.82) + undulate;
      const h = len * Math.cos(Math.min(1.95, angle)) * 0.84 + 0.06 * size;
      const wAngle = (v * maxW * widthEnv) / (rad + 0.28);
      const keel = -0.14 * size * (1 - Math.abs(v)) * Math.sin(u * Math.PI) * 0.35;
      const rimLift = 0.09 * size * v * v * widthEnv * u;
      const edgeMix = Math.pow(Math.abs(v), 1.65);
      let col = u < 0.26
        ? mix(pal.core, pal.mid, u / 0.26)
        : mix(pal.mid, pal.edge, Math.pow((u - 0.26) / 0.74, 0.85));
      col = mix(col, pal.edge, edgeMix * (u > 0.14 ? 0.92 : 0.4));
      return { p: world(a0 + wAngle, rad, h + keel + rimLift), c: col, from: world(a0, 0.02, -0.35) };
    }, pal.kind);
  }

  const antherCol = tone === 0 ? [118, 36, 18] : [132, 58, 22];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.52 + rnd(0.06);
    const sLen = size * (type === 1 ? 0.9 : 1.12);
    surface(9, 4, delay + 0.28, (u, v) => {
      const droop = Math.pow(u, 2.2) * 0.28 * sLen;
      const r = u * sLen * (type === 1 ? 0.32 : 0.52);
      const h = u * sLen * 0.92 - droop;
      return { p: world(a + v * 0.035, r, h), c: mix([182, 212, 134], [250, 240, 226], u), from: world(a, 0, -0.2) };
    }, 3);
    const ar = sLen * (type === 1 ? 0.32 : 0.52);
    const ah = sLen * 0.92 - 0.28 * sLen;
    surface(5, 5, delay + 0.35, (u, v) => {
      const rad = 0.052 * size * Math.sin(u * Math.PI);
      const phi = v * Math.PI;
      return {
        p: world(a + Math.cos(phi) * rad / (ar + 0.1), ar + (u - 0.5) * 0.16 * size, ah + Math.sin(phi) * rad),
        c: antherCol, from: world(a, 0, 0)
      };
    }, 0);
  }

  surface(8, 4, delay + 0.3, (u, v) => ({
    p: world(v * Math.PI * 2, 0.028 * size * (1 - 0.35 * u), u * size * 1.18),
    c: mix([158, 198, 114], [242, 234, 194], u),
    from: world(0, 0, -0.2)
  }), 3);
}

function buildGreens() {
  for (let b = 0; b < 12; b++) {
    const a = b / 12 * Math.PI * 2 + 0.35;
    for (let n = 1; n < 8; n++) {
      const r = 1.65 + n * 0.16, side = n % 2 ? 0.16 : -0.16;
      const x = Math.cos(a) * r - Math.sin(a) * side, z = Math.sin(a) * r + Math.cos(a) * side, y = 0.25 + n * 0.1 - n * n * 0.008;
      surface(4, 10, 1.3 + n * 0.05, (u, v) => ({
        p: [x + Math.cos(v * 3.1416) * u * 0.15, y + u * u * 0.05, z + Math.sin(v * 3.1416) * u * 0.15],
        c: [118, 158, 138], from: [0, 0, 0]
      }), 3);
    }
    const d = a + 0.26;
    surface(14, 4, 1.1, (u, v) => {
      const r = 0.9 + u * 2.45, w = v * 0.12 * Math.sin(Math.PI * u);
      return {
        p: [Math.cos(d) * r - Math.sin(d) * w, 0.1 + u * 1.35 - u * u * 0.65, Math.sin(d) * r + Math.cos(d) * w],
        c: [46, 108, 54], from: [0, 0, 0]
      };
    }, 3);
  }
  for (let g = 0; g < 44; g++) {
    const a = g * 2.39996, q = 0.5 + Math.random() * 0.58;
    const x = Math.cos(a) * q * 2.0, z = Math.sin(a) * q * 2.0, y = (1 - q * q / 1.3) * 1.1 + 0.72;
    for (let i = 0; i < 6; i++) {
      const px = x + rnd(0.28), py = y + rnd(0.22), pz = z + rnd(0.28);
      surface(2, 4, 2.6 + Math.random(), (u, v) => ({
        p: [px + Math.cos(v * 3.1416) * u * 0.032, py + Math.sin(u * 3.14) * 0.02, pz + Math.sin(v * 3.1416) * u * 0.032],
        c: [255, 250, 242], from: [0, 0, 0]
      }), 0);
    }
  }
}

function buildLeaf(a, y, delay) {
  surface(14, 10, delay, (u, v) => {
    const w = 0.25 * Math.sin(Math.PI * Math.pow(u, 0.78)) * v, r = 1.0 + 1.55 * u;
    const p = [Math.cos(a) * r - Math.sin(a) * w, y + 0.65 * u - 0.35 * u * u + Math.abs(w) * 0.35, Math.sin(a) * r + Math.cos(a) * w];
    return { p, c: shade([70, 128, 66], Math.abs(v) < 0.12 ? 1.24 : 0.86 + 0.2 * u), from: [0, -0.5, 0] };
  }, 3);
}

function buildFan() {
  for (let s = 0; s < 14; s++) {
    const a = s / 14 * Math.PI * 2, lift = s % 2 * 0.14, col = s % 2 ? [252, 246, 240] : [242, 212, 220];
    surface(16, 12, s * 0.07, (u, v) => {
      const r = 0.4 + u * (2.55 + lift) * (1 - 0.34 * Math.abs(v)), b = a + v * 0.36;
      const y = -0.5 + u * u * 1.05 + lift * 0.5 + Math.abs(v) * 0.08 * u;
      return {
        p: [Math.cos(b) * r, y, Math.sin(b) * r], c: shade(col, 0.84 + 0.15 * u + 0.04 * v),
        from: [Math.cos(b) * r * 0.12, r * 0.7 - 0.6, Math.sin(b) * r * 0.12]
      };
    }, 0);
  }
}

function buildHandle() {
  surface(30, 120, 0.3, (u, v) => {
    const a = v * Math.PI, r = (0.32 + 1.3 * u) * (1 + 0.05 * Math.sin(a * 12) * u);
    return { p: [Math.cos(a) * r, -2.7 + u * 2.25, Math.sin(a) * r], c: [230, 196, 204], from: [0, -3, 0] };
  }, 0);
  for (const side of [-1, 1]) {
    surface(40, 6, 1.2, (u, v) => {
      const t = u * Math.PI * 2;
      return {
        p: [side * (0.45 - 0.43 * Math.cos(t)), -2.1 + 0.24 * Math.sin(t) + v * 0.08, 0.66],
        c: shade([196, 86, 124], 0.9 + 0.25 * Math.sin(t)), from: [0, -2.1, 0.6]
      };
    }, 0);
    surface(16, 4, 1.3, (u, v) => ({
      p: [side * (0.06 + u * 0.5) + v * 0.1, -2.15 - u * 1.1, 0.68 + u * 0.2],
      c: shade([196, 86, 124], 1 - 0.2 * u), from: [0, -2.1, 0.6]
    }), 0);
  }
}

function buildBouquet() {
  buildFan();
  buildHandle();
  surface(20, 60, 1, (u, v) => {
    const r = u * 1.82, a = v * Math.PI;
    return { p: [Math.cos(a) * r, (1 - (r / 2) ** 2) * 0.72, Math.sin(a) * r], c: [58, 102, 58], from: [0, 0, 0] };
  }, 3);
  for (let i = 0; i < 18; i++) buildLeaf(i / 18 * Math.PI * 2 + 0.15, 0.15, 1.05 + i * 0.03);
  buildGreens();

  for (let i = 0; i < 21; i++) {
    const q = Math.sqrt((i + 0.25) / 21), a = i * 2.39996;
    const tone = [1, 0, 2, 3, 1, 0][i % 6];
    const type = i % 5 === 0 ? 1 : 2;
    buildZambak(
      [Math.cos(a) * q * 1.82, (1 - q * q) * 1.15 + 0.55, Math.sin(a) * q * 1.82],
      0.58 + rnd(0.08), tone, 1.6 + i * 0.16, type
    );
  }
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.35;
    const rad = 0.75 + (i % 3) * 0.42;
    buildZambak(
      [Math.cos(a) * rad, 1.05 + (1 - rad / 2) * 0.7, Math.sin(a) * rad],
      0.6 + rnd(0.08), i % 2, 2.2 + i * 0.12, 0
    );
  }
}
buildBouquet();

// ---- WebGL Shader ----
const program = gl.createProgram();
for (const [type, code] of [[gl.VERTEX_SHADER, `
attribute vec3 pos, from;
attribute vec4 color;
attribute float delay;
attribute vec3 uvKind;
uniform float T, fov, yaw, pitch;
uniform vec2 size, center;
varying vec3 tint, vUvKind;
void main() {
  float grow = smoothstep(delay, delay + 1.7, T);
  float open = smoothstep(delay + 1.1, delay + 3.0, T);
  float e = 1.0 - grow;
  vec3 p = pos + from * (1.0 - open);
  float a = e * e * 6.0;
  p.xz = vec2(p.x * cos(a) - p.z * sin(a), p.x * sin(a) + p.z * cos(a)) * (1.0 + e * 1.4);
  p.y += -e * 3.5 + sin(e * 3.14159) * 1.3;
  float x = p.x * cos(yaw) - p.z * sin(yaw), z = p.x * sin(yaw) + p.z * cos(yaw);
  float y = p.y * cos(pitch) - z * sin(pitch), depth = p.y * sin(pitch) + z * cos(pitch) + 10.0;
  float s = fov / depth;
  vec2 screen = center + vec2(x, -y) * s;
  gl_Position = vec4(screen.x / size.x * 2.0 - 1.0, 1.0 - screen.y / size.y * 2.0, (depth - 10.0) / 10.0, 1.0);
  if (T < delay) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  tint = mix(vec3(1.0, 0.84, 0.52), color.rgb, smoothstep(0.35, 1.0, grow));
  tint += vec3(0.24, 0.17, 0.08) * sin(open * 3.14159);
  vUvKind = uvKind;
}`], [gl.FRAGMENT_SHADER, `
precision mediump float;
varying vec3 tint, vUvKind;
void main() {
  float u = vUvKind.x, v = vUvKind.y, kind = vUvKind.z;
  vec3 col = tint;
  float vein = exp(-abs(v) * 16.0) * smoothstep(0.05, 0.85, u) * 0.14;
  col += vec3(0.95, 0.92, 0.82) * vein;
  if (kind > 0.5 && kind < 1.5) {
    float spotMask = smoothstep(0.12, 0.24, u) * (1.0 - smoothstep(0.54, 0.72, u)) * (1.0 - smoothstep(0.35, 0.72, abs(v)));
    float specks = smoothstep(0.84, 0.98, sin(u * 135.0 + v * 22.0) * cos(v * 68.0 - u * 18.0)) * spotMask;
    col = mix(col, vec3(0.42, 0.04, 0.16), specks * 0.78);
    col += vec3(1.0, 0.94, 0.96) * pow(abs(v), 3.0) * 0.12;
  } else if (kind > 1.5 && kind < 2.5) {
    col = mix(col, vec3(0.68, 0.82, 0.42), exp(-u * 6.5) * 0.22);
  } else if (kind > 2.5) {
    col *= (0.94 + 0.08 * sin(u * 12.0));
  }
  gl_FragColor = vec4(col, 1.0);
}`]]) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, code);
  gl.compileShader(shader);
  gl.attachShader(program, shader);
}
gl.linkProgram(program);
gl.useProgram(program);

const STRIDE = 44, count = P.length / 11;
const data = new Float32Array(P), colors = new Uint32Array(data.buffer);
for (let i = 0; i < count; i++) colors[i * 11 + 3] = P[i * 11 + 3];
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

for (const [name, n, offset, byte] of [
  ["pos", 3, 0], ["color", 4, 12, true], ["delay", 1, 16], ["from", 3, 20], ["uvKind", 3, 32]
]) {
  const at = gl.getAttribLocation(program, name);
  if (at >= 0) {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, n, byte ? gl.UNSIGNED_BYTE : gl.FLOAT, !!byte, STRIDE, offset);
  }
}
const U = {};
for (const n of ["T", "fov", "yaw", "pitch", "size", "center"]) U[n] = gl.getUniformLocation(program, n);
gl.enable(gl.DEPTH_TEST);

// ---- etkileşim ve katmanlar ----
let T = 0, last = 0, yaw = 0, pitch = -0.82, zoom = 1, running = false, drag = null;
const layer = () => {
  const c = document.createElement("canvas");
  c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none";
  return [c, c.getContext("2d")];
};
const [back, bg] = layer(), [front, fg] = layer();
view.before(back);
view.after(front);
const stars = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() }));
const sparks = [];
let burst = false;

function drawSky(t, W, H, cx, cy) {
  const sky = bg.createRadialGradient(cx, cy, W * 0.03, cx, cy, Math.max(W, H) * 0.85);
  sky.addColorStop(0, "#1d4539"); sky.addColorStop(0.45, "#0b1e18"); sky.addColorStop(1, "#040907");
  bg.fillStyle = sky;
  bg.fillRect(0, 0, W, H);
  for (const p of stars) {
    bg.fillStyle = `rgba(255,244,220,${0.18 + 0.55 * Math.abs(Math.sin(t * (0.5 + p.s) + p.s * 9))})`;
    bg.beginPath(); bg.arc(p.x * W, p.y * H, 0.7 + p.s * 1.4, 0, 7); bg.fill();
  }
  const R = Math.min(W, H) * 0.34 * ss(0.5, 6, T);
  bg.save(); bg.translate(cx, cy);
  bg.strokeStyle = "rgba(226,198,146,0.22)"; bg.lineWidth = 1.2;
  bg.beginPath(); bg.arc(0, 0, R, 0, 7); bg.stroke();
  bg.strokeStyle = "rgba(226,198,146,0.12)"; bg.setLineDash([4, 10]);
  bg.beginPath(); bg.arc(0, 0, R * 1.12, t * 0.04, t * 0.04 + 7); bg.stroke();
  bg.restore();
}

function drawFront(dt, t, W, H, cx, cy) {
  fg.clearRect(0, 0, W, H);
  const M = Math.min(W, H);
  if (T < 7) for (let i = 0; i < 8; i++) {
    const u = (T * 0.45 + i / 8) % 1, a = u * 11 + i * 0.7, r = M * (0.44 - 0.28 * u);
    sparks.push({ x: cx + Math.cos(a) * r, y: cy + M * 0.38 - u * M * 0.58 + Math.sin(a) * r * 0.25, vx: 0, vy: 12, life: 1, size: 2.3, hue: 42 });
  }
  if (T > 6.6 && !burst) {
    burst = true;
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * 6.283, v = (0.2 + Math.random() * 0.75) * M * 0.65;
      sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.8, size: 2.6 + Math.random() * 3.4, hue: i % 3 ? 342 : 42 });
    }
  }
  if (T > 8 && Math.random() < dt * 6) sparks.push({ x: Math.random() * W, y: -10, vx: rnd(26), vy: H * 0.065, life: 8, size: 2.8 + Math.random() * 3.4, hue: 342 });
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.life -= dt * 0.9;
    if (p.life <= 0 || p.y > H + 20) { sparks.splice(i, 1); continue; }
    p.x += (p.vx + Math.sin(t + p.size) * 10) * dt;
    p.y += p.vy * dt;
    if (Math.abs(p.vx) > 40) { p.vx *= 0.96; p.vy *= 0.96; }
    fg.fillStyle = `hsla(${p.hue},85%,76%,${Math.min(1, p.life)})`;
    fg.beginPath(); fg.ellipse(p.x, p.y, p.size, p.size * 0.55, t + p.size, 0, 7); fg.fill();
  }
}
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function resize() {
  const s = Math.min((devicePixelRatio || 1) * 1.5, 2);
  view.width = Math.round(innerWidth * s);
  view.height = Math.round(innerHeight * s);
  back.width = front.width = view.width;
  back.height = front.height = view.height;
  gl.viewport(0, 0, view.width, view.height);
}
addEventListener("resize", resize);
resize();
view.onpointerdown = e => drag = e;
view.onpointerup = view.onpointercancel = view.onpointerleave = () => drag = null;
view.onpointermove = e => {
  if (!drag) return;
  yaw += (e.clientX - drag.clientX) * 0.008;
  pitch = Math.max(-1.35, Math.min(0, pitch - (e.clientY - drag.clientY) * 0.005));
  drag = e;
};
addEventListener("wheel", e => zoom = Math.max(0.6, Math.min(2.4, zoom - e.deltaY * 0.001)), { passive: true });

let refused = 0;
const pleas = ["Emin misin Eylül?", "Bir daha düşün bence", "Abin senin için yaptı", "Çok güzel ama", "Hadi evet de"];
$("no").onclick = () => {
  $("no").textContent = pleas[refused % pleas.length];
  $("yes").style.fontSize = 19 + ++refused * 9 + "px";
  if (refused >= 6) $("yes").classList.add("full");
};
$("yes").onclick = () => {
  $("yes").classList.remove("full");
  $("start").classList.add("opening");
  setTimeout(() => $("start").classList.add("gone"), 8500);
  setTimeout(() => { last = performance.now(); running = true; }, 9200);
};

const source = [buildZambak, buildGreens, surface, buildFan, buildHandle, buildBouquet].join("\n\n").split("\n");
const message = "Bu zambaklar senin için, iyi ki varsın Eylül";
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
  last = now;
  if (running) {
    T += dt;
    if (!drag) yaw += dt * 0.16;
    const W = view.width, H = view.height, wide = innerWidth > 960;
    const cam = ss(0, 9, T);
    const values = { T, yaw, pitch: pitch + (1 - cam) * 0.6, fov: (0.86 + 0.18 * cam) * Math.min(W * (wide ? 1.05 : 1.5), H * 1.25) * zoom };
    for (const k in values) if (U[k]) gl.uniform1f(U[k], values[k]);
    if (U.size) gl.uniform2f(U.size, W, H);
    const cx = W * (wide ? 0.52 : 0.5), cy = H * 0.55;
    if (U.center) gl.uniform2f(U.center, cx, cy);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    drawSky(now / 1000, W, H, cx, cy * 0.96);
    drawFront(dt, now / 1000, W, H, cx, cy * 0.96);
    const n = Math.floor(T * 5) % source.length;
    $("code").textContent = source.slice(Math.max(0, n - 26), n + 1).join("\n");
    $("msg").textContent = T > 9 ? message.slice(0, Math.floor((T - 9) * 14)) : "";
    $("sign").classList.toggle("show", T > 13);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$("start").addEventListener("pointermove", e =>
  document.querySelector(".box").style.setProperty("--ry", -35 + (e.clientX / innerWidth - 0.5) * 70 + "deg"));

const party = $("party"), pg = party.getContext("2d");
const flakes = Array.from({ length: 130 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: Math.random(), kind: i % 4 }));
function decorate(now) {
  const t = now / 1000, W = party.width = innerWidth, H = party.height = innerHeight;
  pg.clearRect(0, 0, W, H);
  for (const f of flakes) {
    const fall = f.kind === 0;
    const x = (f.x + Math.sin(t * 0.5 + f.s * 9) * 0.02) * W;
    const y = ((f.y + t * (fall ? 0.025 + f.s * 0.03 : -0.006) + 1000) % 1) * H;
    pg.beginPath();
    if (fall) {
      pg.fillStyle = `rgba(240,170,190,${0.35 + f.s * 0.45})`;
      pg.ellipse(x, y, 5 + f.s * 7, 3 + f.s * 3, t * 0.8 + f.s * 7, 0, 7);
    } else {
      const big = f.kind === 1 && f.s > 0.6;
      pg.fillStyle = `rgba(255,222,170,${(big ? 0.12 : 0.7) * Math.abs(Math.sin(t * (0.4 + f.s) + f.s * 20))})`;
      pg.arc(x, y, big ? 8 + f.s * 16 : 0.8 + f.s * 1.6, 0, 7);
    }
    pg.fill();
  }
  for (const [top, sag, n] of [[0, 70, 22], [10, 115, 16]]) {
    pg.strokeStyle = "rgba(216,180,122,0.35)";
    pg.beginPath(); pg.moveTo(0, top); pg.quadraticCurveTo(W / 2, top + sag * 2, W, top); pg.stroke();
    for (let i = 1; i < n; i++) {
      const u = i / n, x = u * W, y = top + 4 * sag * u * (1 - u) + 7;
      const glow = 0.55 + 0.45 * Math.sin(t * 2 + i * 1.7 + sag);
      pg.shadowColor = "#ffd58a"; pg.shadowBlur = 16 * glow;
      pg.fillStyle = `rgba(255,226,165,${0.45 + 0.55 * glow})`;
      pg.beginPath(); pg.arc(x, y, 4, 0, 7); pg.fill();
    }
    pg.shadowBlur = 0;
  }
  if (!running) requestAnimationFrame(decorate);
}
requestAnimationFrame(decorate);