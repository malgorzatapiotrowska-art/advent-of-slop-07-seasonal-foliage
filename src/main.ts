// Seasonal foliage: the toy factory from day 6, abandoned. Ivy climbs the walls, leaves and snow blow in through the
// broken roof, and mushrooms take over, flushing and fading with the seasons. Click to scatter spores.
export {};

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const PW = 1600;
const PH = 900;
const FLOOR = 600;
const TAU = Math.PI * 2;

const canvas = document.createElement('canvas');
app.append(canvas);
const c2 = canvas.getContext('2d');
if (c2 === null) throw new Error('No 2D canvas');
const ctx: CanvasRenderingContext2D = c2;

// cover the window; the panorama is cropped at the sides on tall screens
let sc = 1;
let ox = 0;
let oy = 0;
function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  sc = Math.max(w / PW, h / PH);
  ox = (w - PW * sc) / 2;
  oy = (h - PH * sc) / 2;
  ctx.setTransform(sc * dpr, 0, 0, sc * dpr, ox * dpr, oy * dpr);
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- helpers
let seed = 7;
const rnd = (): number => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)] as T;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
function circle(x: number, y: number, r: number, fill?: string): void {
  if (fill !== undefined) ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fill();
}
function hex(c: string): [number, number, number] {
  if (c.startsWith('rgb')) {
    const [r, g, b] = (c.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);
    return [r ?? 0, g ?? 0, b ?? 0];
  }
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, k: number): string {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  return `rgb(${Math.round(lerp(r1, r2, k))},${Math.round(lerp(g1, g2, k))},${Math.round(lerp(b1, b2, k))})`;
}
function gear(x: number, y: number, r: number, teeth: number, a: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.8;
    const a0 = (i / (teeth * 2)) * TAU;
    const a1 = ((i + 1) / (teeth * 2)) * TAU;
    ctx.lineTo(Math.cos(a0) * rad, Math.sin(a0) * rad);
    ctx.lineTo(Math.cos(a1) * rad, Math.sin(a1) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.35, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- seasons
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
let year = 0.35; // 0..1 is one year; starts in late spring
let speed = 1; // years per 90 seconds
let paused = false;
const YEAR_SECONDS = 90;
/** Smooth season weights. 0 spring, 1 summer, 2 autumn, 3 winter. */
function seasonPos(): number {
  return (year % 1) * 4;
}
function seasonIndex(): number {
  return Math.floor(seasonPos()) % 4;
}
/** How much of each season there is now, blending across the borders. */
function weights(): [number, number, number, number] {
  const p = seasonPos();
  const w: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const centre = i + 0.5;
    let d = Math.abs(p - centre);
    d = Math.min(d, 4 - d);
    w[i] = Math.max(0, 1 - Math.max(0, d - 0.3) / 0.7);
  }
  const sum = w[0] + w[1] + w[2] + w[3];
  return w.map((x) => x / sum) as [number, number, number, number];
}
function seasonal(vals: [number, number, number, number]): number {
  const w = weights();
  return vals[0] * w[0] + vals[1] * w[1] + vals[2] * w[2] + vals[3] * w[3];
}
function seasonalColor(cols: [string, string, string, string]): string {
  const p = seasonPos();
  const i = Math.floor(p) % 4;
  const k = p - Math.floor(p);
  // blend only in the last third of each season
  const j = (i + 1) % 4;
  const t = Math.max(0, (k - 0.66) / 0.34);
  return mix(cols[i] as string, cols[j] as string, t);
}

// ---------------------------------------------------------------- mushrooms
type Kind = 'agaric' | 'inkcap' | 'chanterelle' | 'morel' | 'puffball' | 'glowcap' | 'bracket' | 'oyster';
const KINDS: Record<Kind, { name: string; season: [number, number, number, number]; wall: boolean }> = {
  agaric: { name: 'Fly agaric', season: [0.1, 0.5, 1.6, 0], wall: false },
  inkcap: { name: 'Shaggy inkcap', season: [0.2, 0.4, 1.4, 0], wall: false },
  chanterelle: { name: 'Chanterelle', season: [0.1, 1.4, 0.9, 0], wall: false },
  morel: { name: 'Morel', season: [1.6, 0.2, 0, 0], wall: false },
  puffball: { name: 'Puffball (click it)', season: [0.1, 0.7, 1.2, 0], wall: false },
  glowcap: { name: 'Ghost glowcap', season: [0.6, 0.4, 0.9, 1.1], wall: false },
  bracket: { name: 'Turkey-tail bracket', season: [0.4, 0.4, 0.9, 0.3], wall: true },
  oyster: { name: 'Oyster mushroom', season: [0.5, 0.3, 1, 0.4], wall: true },
};
interface Shroom {
  kind: Kind;
  x: number;
  y: number;
  size: number;
  g: number; // growth 0..1
  life: number; // seconds of maturity left
  decay: number; // 0..1 once dying
  hue: number;
  lean: number;
  dir: 1 | -1; // brackets: which way they stick out
}
let shrooms: Shroom[] = [];
interface Node {
  x: number;
  y: number;
  px: number;
  py: number;
  energy: number;
}
let nodes: Node[] = [];
interface Particle {
  kind: 'leaf' | 'snow' | 'spore' | 'dust' | 'petal' | 'rain';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  va: number;
  life: number;
  col: string;
}
let parts: Particle[] = [];

const depth = (y: number): number => 0.85 + 0.75 * ((y - FLOOR) / (PH - FLOOR));

// places on walls and machines where brackets and oysters can take hold, and teddy heads for tiny caps
const WALL_SPOTS: [number, number, 1 | -1][] = [];
for (let i = 0; i < 10; i++) WALL_SPOTS.push([368, 330 + i * 26, -1]); // left edge of the gear board
for (let i = 0; i < 10; i++) WALL_SPOTS.push([562, 330 + i * 26, 1]); // right edge
for (let i = 0; i < 8; i++) WALL_SPOTS.push([640, 300 + i * 36, -1]); // shop wall
for (let i = 0; i < 8; i++) WALL_SPOTS.push([960, 300 + i * 36, 1]);
for (let i = 0; i < 8; i++) WALL_SPOTS.push([1374, 310 + i * 32, -1]); // wrapper box
const TEDDY_HEADS: [number, number][] = [
  [1060, 546],
  [1112, 560],
  [1180, 552],
];

function spawn(kind: Kind, x: number, y: number, dir: 1 | -1 = 1): void {
  if (shrooms.length > 230) return;
  shrooms.push({
    kind,
    x,
    y,
    size: kind === 'glowcap' ? rand(0.5, 0.9) : rand(0.7, 1.25),
    g: 0,
    life: rand(14, 30),
    decay: 0,
    hue: Math.random(),
    lean: rand(-0.18, 0.18),
    dir,
  });
}
function addNodes(x: number, y: number, n: number, energy = 1): void {
  for (let i = 0; i < n; i++) {
    const nx = Math.max(20, Math.min(PW - 20, x + rand(-40, 40)));
    const ny = Math.max(FLOOR + 14, Math.min(PH - 10, y + rand(-14, 14)));
    nodes.push({ x: nx, y: ny, px: x, py: y, energy });
  }
  if (nodes.length > 420) nodes = nodes.slice(-420);
}
function chooseKind(wall: boolean): Kind {
  const opts = (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].wall === wall);
  const ws = opts.map((k) => seasonal(KINDS[k].season));
  const total = ws.reduce((a, b) => a + b, 0);
  if (total < 0.02) return opts[0] as Kind;
  let r = Math.random() * total;
  for (let i = 0; i < opts.length; i++) {
    r -= ws[i] as number;
    if (r <= 0) return opts[i] as Kind;
  }
  return opts[0] as Kind;
}

// ---------------------------------------------------------------- ivy
interface Vine {
  pts: [number, number][];
  leaves: { i: number; side: number; s: number; ph: number }[];
}
const vines: Vine[] = [];
function growVine(x: number, y: number, len: number, drift: number): void {
  const pts: [number, number][] = [[x, y]];
  let a = -Math.PI / 2;
  for (let i = 0; i < len; i++) {
    a += (rnd() - 0.5) * 0.6 + drift * 0.02;
    a = Math.max(-Math.PI * 0.9, Math.min(-Math.PI * 0.1, a));
    const [px, py] = pts[pts.length - 1] as [number, number];
    pts.push([px + Math.cos(a) * 9, py + Math.sin(a) * 9]);
  }
  const leaves: Vine['leaves'] = [];
  for (let i = 2; i < pts.length; i += 2) leaves.push({ i, side: i % 4 === 0 ? 1 : -1, s: 0.7 + rnd() * 0.6, ph: rnd() * 10 });
  vines.push({ pts, leaves });
}
growVine(30, FLOOR, 52, 1);
growVine(210, FLOOR, 40, -1);
growVine(600, FLOOR, 30, 1);
growVine(1010, FLOOR - 10, 44, 0);
growVine(1330, FLOOR, 36, -1);
growVine(1560, FLOOR, 56, -1);
growVine(700, 230, 18, 2); // over the shop roof
growVine(890, 240, 20, -2);

// ---------------------------------------------------------------- scene
const dustMotes = Array.from({ length: 60 }, () => ({ x: rand(1050, 1350), y: rand(0, FLOOR), r: rand(0.6, 2), p: rand(0, TAU) }));
const cracks: [number, number][][] = [];
for (let i = 0; i < 14; i++) {
  let x = rnd() * PW;
  let y = 40 + rnd() * 500;
  const c: [number, number][] = [[x, y]];
  for (let j = 0; j < 6; j++) {
    x += (rnd() - 0.5) * 30;
    y += rnd() * 26;
    c.push([x, y]);
  }
  cracks.push(c);
}

function skyColors(): [string, string] {
  return [
    seasonalColor(['#9cc7e8', '#5aa9e6', '#e8a25c', '#9aa6b5']),
    seasonalColor(['#e2f0d9', '#cde9f7', '#f6d39b', '#dde3ea']),
  ];
}
function foliageColor(k: number): string {
  // k varies leaf to leaf
  const spring = mix('#8fd16a', '#b6e27f', k);
  const summer = mix('#3f8f3a', '#2f7a33', k);
  const autumn = k < 0.33 ? '#d9481c' : k < 0.66 ? '#f0a020' : '#b5651d';
  const winter = '#6b5a45';
  return seasonalColor([spring, summer, autumn, winter]);
}
/** 0..1: how many leaves are still on in this season */
function leafCover(): number {
  return seasonal([0.75, 1, 0.8, 0.08]);
}

function drawWindow(wx: number, t: number): void {
  const ww = 300;
  const [top, bottom] = skyColors();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(wx, 380);
  ctx.lineTo(wx, 180);
  ctx.arc(wx + ww / 2, 180, ww / 2, Math.PI, 0);
  ctx.lineTo(wx + ww, 380);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 30, 0, 380);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // the tree outside
  ctx.strokeStyle = '#3b2a20';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(wx + 230, 400);
  ctx.quadraticCurveTo(wx + 200, 250, wx + 120, 160);
  ctx.moveTo(wx + 205, 280);
  ctx.quadraticCurveTo(wx + 260, 200, wx + 300, 170);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(wx + 150, 190);
  ctx.lineTo(wx + 80, 120);
  ctx.moveTo(wx + 160, 200);
  ctx.lineTo(wx + 190, 90);
  ctx.stroke();
  const cover = leafCover();
  for (let i = 0; i < 90; i++) {
    const r1 = ((i * 97) % 89) / 89;
    if (r1 > cover) continue;
    const lx = wx + 60 + ((i * 53) % 240);
    const ly = 70 + ((i * 31) % 170) + Math.sin(t * 1.5 + i) * 2;
    circle(lx, ly, 9 + (i % 4), foliageColor(((i * 7) % 10) / 10));
  }
  if (seasonIndex() === 0) for (let i = 0; i < 20; i++) circle(wx + 60 + ((i * 71) % 240), 80 + ((i * 41) % 160), 3, '#ffd6e8');
  // ground and snow
  ctx.fillStyle = seasonalColor(['#7bbf5a', '#5ea347', '#9a8a3a', '#f2f5fa']);
  ctx.beginPath();
  ctx.ellipse(wx + ww / 2, 400, ww * 0.8, 60, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  // broken frame and panes
  ctx.strokeStyle = '#2b1d16';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(wx, 380);
  ctx.lineTo(wx, 180);
  ctx.arc(wx + ww / 2, 180, ww / 2, Math.PI, 0);
  ctx.lineTo(wx + ww, 380);
  ctx.closePath();
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, 30);
  ctx.lineTo(wx + ww / 2, 380);
  ctx.moveTo(wx, 260);
  ctx.lineTo(wx + ww * 0.62, 268);
  ctx.stroke();
  // grimy glass left in some panes, with shards
  ctx.fillStyle = 'rgba(120,130,110,0.45)';
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, 260);
  ctx.lineTo(wx + ww, 262);
  ctx.lineTo(wx + ww, 380);
  ctx.lineTo(wx + ww * 0.8, 380);
  ctx.lineTo(wx + ww * 0.72, 320);
  ctx.lineTo(wx + ww * 0.6, 340);
  ctx.lineTo(wx + ww / 2, 300);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(wx + 6, 380);
  ctx.lineTo(wx + 40, 330);
  ctx.lineTo(wx + 70, 380);
  ctx.closePath();
  ctx.fill();
}

function drawScene(t: number): void {
  // wall
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, '#2a2422');
  wall.addColorStop(1, '#4a3a30');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, PW, FLOOR);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let y = 80; y < FLOOR; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PW, y);
    ctx.stroke();
    for (let x = ((y / 26) % 2) * 30; x < PW; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 26);
      ctx.stroke();
    }
  }
  // damp stains and missing bricks
  for (const [sx, sy, r] of [
    [140, 470, 90],
    [700, 120, 70],
    [1250, 500, 110],
    [480, 200, 60],
  ] as const) {
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, 'rgba(40,70,40,0.4)');
    g.addColorStop(1, 'rgba(40,70,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.fillStyle = '#1a1412';
  for (const [bx, by] of [
    [90, 132],
    [150, 158],
    [1460, 236],
    [610, 418],
    [1500, 470],
  ] as const)
    ctx.fillRect(bx, by, 56, 24);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  for (const c of cracks) {
    ctx.beginPath();
    c.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  drawWindow(170, t);
  drawWindow(1130, t);
  // roof beams, one fallen
  ctx.fillStyle = '#21170f';
  ctx.fillRect(0, 0, PW, 34);
  for (let x = 0; x < PW; x += 200) if (x !== 1200) ctx.fillRect(x, 0, 18, FLOOR);
  // a hole in the roof with sky
  const [top] = skyColors();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.moveTo(1080, 0);
  ctx.lineTo(1330, 0);
  ctx.lineTo(1300, 30);
  ctx.lineTo(1220, 18);
  ctx.lineTo(1150, 34);
  ctx.closePath();
  ctx.fill();
  // tattered bunting
  const cols = ['#7a3b33', '#8a7a3c', '#3f5f3f', '#3a4d66'];
  for (let x = 0; x < PW; x += 36) {
    if (x > 1060 && x < 1360) continue;
    const sag = Math.sin(((x % 400) / 400) * Math.PI) * 30;
    ctx.fillStyle = cols[(x / 36) % 4] as string;
    ctx.beginPath();
    ctx.moveTo(x, 48 + sag);
    ctx.lineTo(x + 26, 48 + sag);
    ctx.lineTo(x + 13 + Math.sin(t + x) * 2, 48 + sag + (x % 108 === 0 ? 10 : 22));
    ctx.fill();
  }
  // floor
  const fl = ctx.createLinearGradient(0, FLOOR, 0, PH);
  fl.addColorStop(0, '#3e2c1f');
  fl.addColorStop(1, '#5e4630');
  ctx.fillStyle = fl;
  ctx.fillRect(0, FLOOR, PW, PH - FLOOR);
  ctx.strokeStyle = 'rgba(20,10,5,0.35)';
  for (let i = -10; i <= 30; i++) {
    ctx.beginPath();
    ctx.moveTo(PW / 2 + i * 60, FLOOR);
    ctx.lineTo(PW / 2 + (i - 10) * 160 + 800, PH);
    ctx.stroke();
  }
  // moss patches, greener in spring and summer
  const moss = seasonalColor(['#5f8a3a', '#4f7a30', '#6b6a2e', '#55604a']);
  ctx.fillStyle = moss;
  ctx.globalAlpha = 0.55;
  for (const [mx, my, mr] of [
    [120, 640, 120],
    [520, 700, 90],
    [880, 660, 140],
    [1320, 720, 110],
    [300, 820, 160],
    [1100, 850, 180],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(mx, my, mr, mr * 0.25, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // puddle under the roof hole
  const pud = ctx.createRadialGradient(1215, 760, 10, 1215, 760, 140);
  pud.addColorStop(0, seasonIndex() === 3 ? 'rgba(220,235,245,0.7)' : 'rgba(150,190,210,0.45)');
  pud.addColorStop(1, 'rgba(150,190,210,0)');
  ctx.fillStyle = pud;
  ctx.beginPath();
  ctx.ellipse(1215, 760, 150, 34, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, FLOOR, PW, 8);
}

function drawRuins(t: number): void {
  // gear board, rusted; one gear has fallen off
  ctx.fillStyle = '#3a2a20';
  ctx.fillRect(370, 320, 190, 280);
  gear(420, 380, 42, 12, 0.3, '#7a4a28');
  gear(500, 410, 34, 10, 1.1, '#6a5a50');
  gear(440, 480, 30, 9, 0.2, '#8a5330');
  ctx.strokeStyle = 'rgba(160,80,30,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(420, 420);
  ctx.lineTo(424, 470);
  ctx.moveTo(500, 444);
  ctx.lineTo(497, 520);
  ctx.stroke();
  ctx.save();
  ctx.translate(560, 640);
  ctx.scale(1, 0.45);
  gear(0, 0, 30, 9, 0.6, '#7a4a28');
  ctx.restore();

  // the old shop, sagging
  ctx.save();
  ctx.translate(800, FLOOR);
  ctx.rotate(-0.025);
  ctx.translate(-800, -FLOOR);
  ctx.fillStyle = '#6e5a44';
  ctx.fillRect(640, 290, 320, FLOOR - 290);
  for (let f = 0; f < 2; f++)
    for (let i = 0; i < 4; i++) {
      const wx = 662 + i * 75;
      const wy = 310 + f * 80;
      ctx.fillStyle = '#1a1410';
      ctx.fillRect(wx, wy, 52, 44);
      ctx.fillStyle = '#3a2c20';
      ctx.fillRect(wx + 24, wy, 4, 44);
      if ((f + i) % 3 === 0) {
        ctx.fillStyle = 'rgba(160,170,150,0.35)';
        ctx.fillRect(wx + 28, wy, 24, 30);
      }
    }
  // roof, caved
  ctx.fillStyle = '#2f2238';
  ctx.beginPath();
  ctx.moveTo(620, 294);
  ctx.lineTo(760, 214);
  ctx.lineTo(800, 250);
  ctx.lineTo(840, 220);
  ctx.lineTo(980, 294);
  ctx.closePath();
  ctx.fill();
  // stopped clock
  circle(800, 262, 20, '#a8a08a');
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(800, 262);
  ctx.lineTo(800, 248);
  ctx.moveTo(800, 262);
  ctx.lineTo(810, 266);
  ctx.stroke();
  // door ajar, dark inside
  ctx.fillStyle = '#0e0a08';
  ctx.fillRect(766, 520, 68, 80);
  ctx.fillStyle = '#4a2e1c';
  ctx.beginPath();
  ctx.moveTo(766, 520);
  ctx.lineTo(742, 530);
  ctx.lineTo(742, 606);
  ctx.lineTo(766, 600);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // hanging sign, one chain broken
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(700, 480);
  ctx.lineTo(706, 500);
  ctx.stroke();
  ctx.save();
  ctx.translate(706, 500);
  ctx.rotate(0.32 + Math.sin(t * 0.8) * 0.02);
  ctx.fillStyle = '#9c8650';
  ctx.fillRect(0, 0, 210, 26);
  ctx.fillStyle = '#3a2412';
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('GO DBER  & C .', 20, 19);
  ctx.restore();

  // leaning coil tower
  ctx.save();
  ctx.translate(270, FLOOR);
  ctx.rotate(0.16);
  ctx.strokeStyle = '#7a6a5e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const k = i / 60;
    const x = Math.sin(k * 14 * Math.PI) * 28;
    const y = -k * 230;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#6a2a22';
  ctx.fillRect(-34, -248, 68, 18);
  ctx.restore();

  // conveyor, stopped, teddies slumped
  ctx.fillStyle = '#2a2f33';
  ctx.fillRect(1020, 590, 220, 22);
  ctx.fillStyle = '#1c2124';
  ctx.fillRect(1030, 610, 8, 50);
  ctx.fillRect(1220, 610, 8, 50);
  const teds: [number, number, number][] = [
    [1060, 580, -0.3],
    [1112, 590, 0.5],
    [1180, 584, 0.1],
  ];
  for (const [tx, ty, a] of teds) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(a);
    ctx.fillStyle = '#7a5434';
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 15, 0, 0, TAU);
    ctx.fill();
    circle(0, -22, 11, '#7a5434');
    circle(-8, -31, 4.5, '#7a5434');
    circle(8, -31, 4.5, '#7a5434');
    circle(0, -18, 4, '#b89c78');
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -26);
    ctx.lineTo(-2, -22);
    ctx.moveTo(-2, -26);
    ctx.lineTo(-6, -22);
    ctx.stroke();
    circle(4, -24, 1.6, '#111');
    ctx.restore();
  }
  // one teddy fell off
  ctx.save();
  ctx.translate(1270, 690);
  ctx.rotate(1.4);
  ctx.fillStyle = '#6d4a2e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 15, 0, 0, TAU);
  ctx.fill();
  circle(0, -22, 11, '#6d4a2e');
  circle(-8, -31, 4.5, '#6d4a2e');
  ctx.restore();

  // the old gift wrapper box, faded
  ctx.fillStyle = '#334a35';
  ctx.fillRect(1376, 300, 160, 300);
  ctx.fillStyle = '#6a3330';
  ctx.fillRect(1446, 300, 20, 300);
  ctx.fillRect(1376, 410, 160, 18);
  ctx.fillStyle = '#7a6a3a';
  ctx.beginPath();
  ctx.ellipse(1440, 300, 30, 10, -0.5, 0, TAU);
  ctx.fill();

  // toppled dominoes
  const dcols = ['#7a3b33', '#8a7a3c', '#3f5f3f', '#3a4d66'];
  for (let i = 0; i < 9; i++) {
    ctx.save();
    ctx.translate(140 + i * 17, 720 + (i % 2) * 4);
    ctx.rotate(1.2 + (i % 3) * 0.1);
    ctx.fillStyle = dcols[i % 4] as string;
    ctx.fillRect(-4, -40, 9, 40);
    ctx.restore();
  }
}

function drawVines(t: number): void {
  const cover = leafCover();
  for (const v of vines) {
    ctx.strokeStyle = '#3d3020';
    ctx.lineWidth = 3;
    ctx.beginPath();
    v.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    v.leaves.forEach((l, n) => {
      if (((n * 37) % 100) / 100 > cover) return;
      const p = v.pts[l.i] as [number, number];
      const sway = Math.sin(t * 1.4 + l.ph) * 0.15;
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(l.side * 0.9 + sway);
      ctx.fillStyle = foliageColor((l.ph % 1) * 1);
      ctx.beginPath();
      const s = 9 * l.s;
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s, -s * 0.2, s * 1.4, -s * 1.2);
      ctx.quadraticCurveTo(s * 0.1, -s * 1.2, 0, 0);
      ctx.fill();
      ctx.restore();
    });
  }
}

// ---------------------------------------------------------------- mushroom drawing
function drawShroom(m: Shroom, t: number, glowPass: boolean): void {
  const s = (m.kind === 'bracket' || m.kind === 'oyster' ? 1 : depth(m.y)) * m.size;
  const g = Math.min(1, m.g);
  const d = m.decay;
  if (glowPass && m.kind !== 'glowcap') return;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.scale(s, s);
  ctx.globalAlpha = 1 - d * 0.85;
  const droop = d * 0.6;
  switch (m.kind) {
    case 'agaric': {
      const h = 46 * g;
      ctx.rotate(m.lean + droop * 0.4);
      ctx.fillStyle = mix('#f3eee2', '#a89c86', d);
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.quadraticCurveTo(-7, -h * 0.5, -4, -h);
      ctx.lineTo(4, -h);
      ctx.quadraticCurveTo(7, -h * 0.5, 7, 0);
      ctx.fill();
      ctx.fillStyle = mix('#ece4d2', '#8a7e6c', d);
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.72, 8, 3, 0, 0, TAU);
      ctx.fill();
      const r = 26 * g;
      const flat = lerp(1, 0.45, g);
      ctx.fillStyle = mix(mix('#d42a1e', '#e8571c', m.hue), '#5a3020', d);
      ctx.beginPath();
      ctx.ellipse(0, -h, r, r * flat, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,235,0.92)';
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i + 0.5) * (Math.PI / 7);
        const k = 0.55 + ((i * 3) % 4) * 0.1;
        circle(Math.cos(a) * r * k, -h + Math.sin(a) * r * flat * k, 2.6 * g);
      }
      break;
    }
    case 'inkcap': {
      const h = 40 * g;
      ctx.rotate(m.lean);
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(-3, -h, 6, h);
      const ch = 40 * g;
      ctx.fillStyle = mix('#f7f4ee', '#d8d2c4', m.hue);
      ctx.beginPath();
      ctx.moveTo(-9 * g, -h + 4);
      ctx.quadraticCurveTo(-12 * g, -h - ch * 0.8, 0, -h - ch);
      ctx.quadraticCurveTo(12 * g, -h - ch * 0.8, 9 * g, -h + 4);
      ctx.closePath();
      ctx.fill();
      // shaggy scales
      ctx.fillStyle = 'rgba(180,150,110,0.6)';
      for (let i = 0; i < 6; i++) circle(((i % 3) - 1) * 5 * g, -h - ch * (0.25 + i * 0.1), 1.6 * g);
      // ink as it ages
      const ink = Math.max(d, (m.life < 6 ? (6 - m.life) / 6 : 0) * 0.6);
      if (ink > 0) {
        ctx.fillStyle = `rgba(20,20,25,${0.9 * ink})`;
        ctx.beginPath();
        ctx.moveTo(-10 * g, -h + 5);
        ctx.quadraticCurveTo(0, -h - ch * ink * 0.6, 10 * g, -h + 5);
        ctx.fill();
        circle(-8 * g, -h + 10 + ink * 6, 2 * ink);
        circle(7 * g, -h + 12 + ink * 9, 1.8 * ink);
      }
      break;
    }
    case 'chanterelle': {
      ctx.rotate(m.lean);
      const col = mix(mix('#f2a623', '#f6c24a', m.hue), '#7a5a20', d);
      ctx.fillStyle = col;
      const h = 28 * g;
      const w = 20 * g;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(-5, -h * 0.6, -w, -h);
      ctx.quadraticCurveTo(0, -h - 6 * g, w, -h);
      ctx.quadraticCurveTo(5, -h * 0.6, 4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,90,10,0.5)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 1.2, -2);
        ctx.lineTo(i * w * 0.35, -h + 2);
        ctx.stroke();
      }
      break;
    }
    case 'morel': {
      ctx.rotate(m.lean);
      const h = 18 * g;
      ctx.fillStyle = '#efe4cc';
      ctx.fillRect(-5, -h, 10, h);
      const ch = 36 * g;
      ctx.fillStyle = mix('#8a6a40', '#5a4024', m.hue);
      ctx.beginPath();
      ctx.moveTo(-9 * g, -h);
      ctx.quadraticCurveTo(-11 * g, -h - ch * 0.7, 0, -h - ch);
      ctx.quadraticCurveTo(11 * g, -h - ch * 0.7, 9 * g, -h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(40,25,10,0.55)';
      for (let r = 0; r < 4; r++)
        for (let c = -1; c <= 1; c++) circle(c * 4.5 * g + (r % 2) * 2, -h - 6 - r * 8 * g, 1.7 * g);
      break;
    }
    case 'puffball': {
      const r = 18 * g * (1 - d * 0.5);
      ctx.fillStyle = mix('#f5f2e8', '#8a7a60', d);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.9, r, r * 0.9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,175,150,0.6)';
      for (let i = 0; i < 6; i++) circle(Math.cos(i) * r * 0.5, -r * 0.9 + Math.sin(i * 2) * r * 0.4, 1.4 * g);
      break;
    }
    case 'glowcap': {
      const glow = seasonal([0.5, 0.35, 0.7, 1]) * (0.75 + 0.25 * Math.sin(t * 2 + m.hue * 10));
      for (let i = 0; i < 3; i++) {
        const dx = (i - 1) * 9;
        const h = (16 + ((i * 7) % 5) * 3) * g;
        ctx.strokeStyle = 'rgba(200,240,240,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dx * 0.3, 0);
        ctx.quadraticCurveTo(dx * 0.5, -h * 0.5, dx, -h);
        ctx.stroke();
        if (glowPass) {
          ctx.shadowColor = `rgba(90,255,220,${glow})`;
          ctx.shadowBlur = 22;
        }
        ctx.fillStyle = `rgba(${Math.round(110 + 80 * glow)},255,${Math.round(210 + 30 * glow)},${0.55 + glow * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(dx, -h, 7 * g, 5 * g, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      break;
    }
    case 'bracket': {
      ctx.scale(m.dir, 1);
      const cols = ['#5a3a22', '#a8743c', '#e2c49a', '#3e2a1c', '#c49464'];
      for (let i = 0; i < 3; i++) {
        const w = (26 - i * 4) * g;
        const yy = -i * 13;
        cols.forEach((col, k) => {
          ctx.fillStyle = mix(col, '#3a3a30', d);
          ctx.beginPath();
          ctx.ellipse(0, yy, w * (1 - k * 0.17), w * 0.42 * (1 - k * 0.17), 0, 0, Math.PI);
          ctx.fill();
        });
      }
      break;
    }
    case 'oyster': {
      ctx.scale(m.dir, 1);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = mix(mix('#d8d2c8', '#b8b2c8', m.hue), '#6a6a60', d);
        ctx.beginPath();
        ctx.ellipse(6 * i * g, -i * 12, 18 * g, 9 * g, 0.3, 0, Math.PI * 1.2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,110,100,0.5)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(6 * i * g, -i * 12);
        ctx.lineTo(6 * i * g + 14 * g, -i * 12 + 6 * g);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

function drawMycelium(): void {
  ctx.strokeStyle = 'rgba(235,230,215,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const n of nodes) {
    ctx.moveTo(n.px, n.py);
    ctx.quadraticCurveTo((n.px + n.x) / 2 + 6, (n.py + n.y) / 2 - 4, n.x, n.y);
  }
  ctx.stroke();
}

// ---------------------------------------------------------------- update
let spawnAcc = 0;
function update(dt: number, t: number): void {
  if (!paused) year += (dt * speed) / YEAR_SECONDS;
  const sdt = paused ? 0 : dt * speed;
  const winter = weights()[3];

  // growth and decay
  for (const m of shrooms) {
    const pref = seasonal(KINDS[m.kind].season);
    if (m.g < 1) m.g += sdt * 0.25 * Math.max(0.15, pref);
    else if (m.decay === 0) {
      m.life -= sdt * (1 + winter * 3 * (m.kind === 'glowcap' ? 0.1 : 1)) * (pref < 0.1 ? 4 : 1);
      if (m.life <= 0) {
        m.decay = 0.001;
        // leaves spores behind
        if (m.kind !== 'bracket' && m.kind !== 'oyster' && Math.random() < 0.6) addNodes(m.x, Math.max(m.y, FLOOR + 20), 2, 0.6);
      }
    } else {
      m.decay += sdt * 0.12;
    }
  }
  shrooms = shrooms.filter((m) => m.decay < 1);

  // the mycelium fruits
  spawnAcc += sdt;
  while (spawnAcc > 0.12) {
    spawnAcc -= 0.12;
    const fertility = seasonal([0.6, 0.6, 1.4, 0.15]);
    if (nodes.length > 0 && Math.random() < 0.22 * fertility) {
      const n = pick(nodes);
      const kind = chooseKind(false);
      if (seasonal(KINDS[kind].season) > 0.05) {
        const crowded = shrooms.some((m) => Math.abs(m.x - n.x) < 12 && Math.abs(m.y - n.y) < 6);
        if (!crowded) spawn(kind, n.x + rand(-6, 6), n.y);
      }
    }
    if (Math.random() < 0.05 * fertility) {
      const [wx, wy, dir] = pick(WALL_SPOTS);
      if (!shrooms.some((m) => m.x === wx && Math.abs(m.y - wy) < 20)) spawn(chooseKind(true), wx, wy, dir);
    }
    if (Math.random() < 0.012 * fertility) {
      const [hx, hy] = pick(TEDDY_HEADS);
      if (!shrooms.some((m) => Math.abs(m.x - hx) < 8 && Math.abs(m.y - hy) < 8)) spawn(pick(['agaric', 'glowcap'] as const), hx, hy);
    }
    // the network creeps on its own
    if (nodes.length > 0 && Math.random() < 0.3 * fertility) {
      const n = pick(nodes);
      addNodes(n.x, n.y, 1, n.energy * 0.9);
    }
  }

  // weather through the roof and windows
  const w = weights();
  if (Math.random() < dt * (6 * w[2] + 1.5 * w[1] + 2 * w[0])) {
    const fromWin = Math.random() < 0.5;
    parts.push({
      kind: w[0] > 0.5 ? 'petal' : 'leaf',
      x: fromWin ? rand(180, 460) : rand(1100, 1320),
      y: fromWin ? rand(150, 360) : 0,
      vx: rand(10, 50),
      vy: rand(20, 60),
      r: rand(4, 8),
      a: rand(0, TAU),
      va: rand(-3, 3),
      life: 0,
      col: w[0] > 0.5 ? '#ffd0e4' : foliageColor(Math.random()),
    });
  }
  if (Math.random() < dt * 40 * w[3]) {
    parts.push({ kind: 'snow', x: rand(1100, 1340), y: 0, vx: rand(-8, 8), vy: rand(30, 60), r: rand(1.5, 3.5), a: 0, va: 0, life: 0, col: '#fff' });
  }
  if (raining > 0) {
    raining -= dt;
    for (let i = 0; i < 6; i++)
      parts.push({ kind: 'rain', x: rand(1110, 1320), y: 0, vx: -20, vy: 900, r: 1, a: 0, va: 0, life: 0, col: 'rgba(200,220,255,0.6)' });
  }
  for (const p of parts) {
    p.life += dt;
    if (p.kind === 'leaf' || p.kind === 'petal') {
      p.vx += Math.sin(t * 2 + p.y * 0.02) * 20 * dt;
      p.a += p.va * dt;
    }
    if (p.kind === 'spore') {
      p.vx *= 0.97;
      p.vy = p.vy * 0.97 - 6 * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const ground = p.kind === 'spore' ? PH + 50 : FLOOR + 20 + ((p.x * 7) % 260);
    if (p.y > ground && p.kind !== 'spore') {
      p.y = ground;
      p.vx = 0;
      p.vy = 0;
      p.va = 0;
    }
  }
  parts = parts.filter((p) => {
    if (p.kind === 'rain') return p.y < FLOOR + 200;
    if (p.kind === 'spore') return p.life < 3;
    if (p.kind === 'snow') return p.life < 14;
    return p.life < 12;
  });
  if (parts.length > 700) parts = parts.slice(-700);
}

// ---------------------------------------------------------------- draw
function drawParticles(): void {
  for (const p of parts) {
    if (p.kind === 'rain') {
      ctx.strokeStyle = p.col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 2, p.y - 14);
      ctx.stroke();
      continue;
    }
    const fade = p.kind === 'spore' ? 1 - p.life / 3 : Math.min(1, (12 - p.life) / 3);
    ctx.globalAlpha = Math.max(0, fade);
    if (p.kind === 'leaf' || p.kind === 'petal') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else circle(p.x, p.y, p.r, p.col);
  }
  ctx.globalAlpha = 1;
}

function drawLight(t: number): void {
  // shaft of light from the roof hole
  const w = weights();
  const strength = 0.12 + 0.12 * w[1] + 0.06 * w[0] - 0.05 * w[3];
  const tint = seasonalColor(['#fff6d8', '#fff2c0', '#ffc878', '#dfe8f5']);
  const [r, g, b] = (tint.match(/\d+/g) ?? ['255', '255', '255']).map(Number) as [number, number, number];
  const grad = ctx.createLinearGradient(0, 0, 0, 800);
  grad.addColorStop(0, `rgba(${r},${g},${b},${strength})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(1090, 0);
  ctx.lineTo(1320, 0);
  ctx.lineTo(1400, 800);
  ctx.lineTo(1030, 800);
  ctx.closePath();
  ctx.fill();
  for (const m of dustMotes) {
    const x = m.x + Math.sin(t * 0.3 + m.p) * 20;
    const y = (m.y + t * 6) % FLOOR;
    circle(x, y, m.r, `rgba(255,240,200,${0.25 + 0.2 * Math.sin(t + m.p)})`);
  }
  // overall mood
  ctx.fillStyle = seasonalColor(['#f0f8e0', '#fff4d0', '#ff9a40', '#2a3a5a']);
  ctx.globalAlpha = seasonal([0.04, 0.05, 0.1, 0.22]);
  ctx.fillRect(0, 0, PW, PH);
  ctx.globalAlpha = 1;
  // vignette
  const v = ctx.createRadialGradient(PW / 2, PH / 2, PH * 0.3, PW / 2, PH / 2, PH);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, PW, PH);
}

// ---------------------------------------------------------------- input
let raining = 0;
let hover: Shroom | null = null;
let mouse: [number, number] = [-1, -1];
function toWorld(e: MouseEvent): [number, number] {
  return [(e.clientX - ox) / sc, (e.clientY - oy) / sc];
}
function hitShroom(x: number, y: number): Shroom | null {
  let best: Shroom | null = null;
  let bd = 1e9;
  for (const m of shrooms) {
    if (m.g < 0.3) continue;
    const s = (m.kind === 'bracket' || m.kind === 'oyster' ? 1 : depth(m.y)) * m.size;
    const cy = m.y - (m.kind === 'bracket' || m.kind === 'oyster' ? 10 : 35) * s;
    const dd = Math.hypot(x - m.x, (y - cy) * 1.3);
    if (dd < 30 * s && dd < bd) {
      bd = dd;
      best = m;
    }
  }
  return best;
}
function sporeBurst(x: number, y: number, n: number, col = 'rgba(240,235,210,0.8)'): void {
  for (let i = 0; i < n; i++)
    parts.push({ kind: 'spore', x, y, vx: rand(-90, 90), vy: rand(-110, -10), r: rand(1.5, 3.5), a: 0, va: 0, life: 0, col });
}
canvas.addEventListener('pointermove', (e) => {
  mouse = toWorld(e);
  hover = hitShroom(mouse[0], mouse[1]);
  canvas.style.cursor = hover ? 'pointer' : 'crosshair';
});
canvas.addEventListener('pointerdown', (e) => {
  const [x, y] = toWorld(e);
  const m = hitShroom(x, y);
  if (m !== null && m.kind === 'puffball' && m.decay === 0) {
    sporeBurst(m.x, m.y - 18 * depth(m.y) * m.size, 50, 'rgba(170,150,110,0.8)');
    m.decay = 0.4;
    addNodes(m.x, m.y, 8, 1);
    hint(false);
    return;
  }
  if (m !== null) {
    sporeBurst(m.x, m.y - 30, 14);
    return;
  }
  if (y > FLOOR + 10) {
    sporeBurst(x, y - 6, 30);
    addNodes(x, y, 7, 1);
    // a first one pops up at once if the season allows
    const kind = chooseKind(false);
    if (seasonal(KINDS[kind].season) > 0.1) spawn(kind, x, y);
  } else {
    // clicked a wall: find the nearest spot
    let best: (typeof WALL_SPOTS)[number] | null = null;
    let bd = 1e9;
    for (const sp of WALL_SPOTS) {
      const dd = Math.hypot(sp[0] - x, sp[1] - y);
      if (dd < bd) {
        bd = dd;
        best = sp;
      }
    }
    sporeBurst(x, y, 20);
    if (best !== null && bd < 120) spawn(chooseKind(true), best[0], best[1], best[2]);
  }
  hint(false);
});

// ---------------------------------------------------------------- HUD
const hud = document.createElement('div');
hud.className = 'hud';
app.append(hud);
hud.innerHTML = `
  <div class="title">The abandoned toy factory</div>
  <div class="dial"><canvas width="120" height="120"></canvas><div class="season"></div></div>
  <div class="controls">
    <button type="button" data-a="pause" title="Pause or play time">⏸</button>
    <button type="button" data-a="speed" title="Speed">1×</button>
    <button type="button" data-a="rain" title="Make it rain">🌧</button>
  </div>
  <div class="seasons">${SEASONS.map((s, i) => `<button type="button" data-s="${i}">${s}</button>`).join('')}</div>
  <div class="count"></div>`;
const tip = document.createElement('div');
tip.className = 'tip';
app.append(tip);
const help = document.createElement('div');
help.className = 'help';
help.textContent = 'Click the floor or walls to scatter spores';
app.append(help);
let hinted = false;
function hint(show: boolean): void {
  if (!show && !hinted) {
    hinted = true;
    help.classList.add('gone');
  }
}
const dial = hud.querySelector('canvas') as HTMLCanvasElement;
const dctx = dial.getContext('2d') as CanvasRenderingContext2D;
const seasonLabel = hud.querySelector('.season') as HTMLElement;
const countLabel = hud.querySelector('.count') as HTMLElement;
hud.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (b === null) return;
  const a = b.dataset['a'];
  if (a === 'pause') {
    paused = !paused;
    b.textContent = paused ? '▶' : '⏸';
  }
  if (a === 'speed') {
    speed = speed === 1 ? 3 : speed === 3 ? 8 : 1;
    b.textContent = `${speed}×`;
  }
  if (a === 'rain') {
    raining = 4;
    for (const m of shrooms) if (m.g < 1) m.g += 0.25;
    for (let i = 0; i < 4 && nodes.length; i++) {
      const n = pick(nodes);
      addNodes(n.x, n.y, 3, 1);
    }
  }
  const sIdx = b.dataset['s'];
  if (sIdx !== undefined) year = Math.floor(year) + Number(sIdx) / 4 + 0.08;
});

function drawDial(): void {
  const c = dctx;
  c.clearRect(0, 0, 120, 120);
  const cols = ['#9ad06a', '#3f9a3a', '#e07a24', '#c8d6e8'];
  for (let i = 0; i < 4; i++) {
    c.fillStyle = cols[i] as string;
    c.beginPath();
    c.moveTo(60, 60);
    c.arc(60, 60, 54, -Math.PI / 2 + (i * Math.PI) / 2, -Math.PI / 2 + ((i + 1) * Math.PI) / 2);
    c.closePath();
    c.fill();
  }
  c.fillStyle = 'rgba(20,14,10,0.85)';
  c.beginPath();
  c.arc(60, 60, 32, 0, TAU);
  c.fill();
  const a = -Math.PI / 2 + (year % 1) * TAU;
  c.strokeStyle = '#fff';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(60, 60);
  c.lineTo(60 + Math.cos(a) * 50, 60 + Math.sin(a) * 50);
  c.stroke();
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(60, 60, 5, 0, TAU);
  c.fill();
}

// ---------------------------------------------------------------- start
// the factory has been empty for a while already
for (let i = 0; i < 6; i++) addNodes(rand(100, 1500), rand(FLOOR + 40, PH - 30), 5, 1);
for (let i = 0; i < 40; i++) {
  const n = pick(nodes);
  spawn(chooseKind(false), n.x + rand(-8, 8), n.y);
}
for (let i = 0; i < 10; i++) {
  const [wx, wy, dir] = pick(WALL_SPOTS);
  spawn(chooseKind(true), wx, wy, dir);
}
spawn('agaric', 1112, 560);
for (const m of shrooms) {
  m.g = rand(0.4, 1);
  m.life = rand(4, 30);
}
const params = new URLSearchParams(location.search);
const want = params.get('season');
if (want !== null) year = SEASONS.findIndex((s) => s.toLowerCase() === want.toLowerCase()) / 4 + 0.12;

let last = performance.now();
let frames = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  update(dt, t);
  ctx.clearRect(-ox / sc, -oy / sc, PW + (2 * ox) / sc, PH + (2 * oy) / sc);
  drawScene(t);
  drawRuins(t);
  drawVines(t);
  drawMycelium();
  const wall = shrooms.filter((m) => m.kind === 'bracket' || m.kind === 'oyster' || m.y < FLOOR);
  const floor = shrooms.filter((m) => !wall.includes(m)).sort((a, b) => a.y - b.y);
  for (const m of wall) drawShroom(m, t, false);
  for (const m of floor) drawShroom(m, t, false);
  for (const m of shrooms) drawShroom(m, t, true);
  drawParticles();
  drawLight(t);
  if (frames++ % 6 === 0) {
    drawDial();
    const si = seasonIndex();
    seasonLabel.textContent = `${SEASONS[si]}, year ${Math.floor(year) + 1}`;
    countLabel.textContent = `${shrooms.filter((m) => m.decay === 0).length} mushrooms`;
    hud.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => b.classList.toggle('on', Number(b.dataset['s']) === si));
  }
  if (hover !== null && shrooms.includes(hover)) {
    tip.style.display = 'block';
    tip.style.left = `${mouse[0] * sc + ox + 14}px`;
    tip.style.top = `${mouse[1] * sc + oy - 30}px`;
    tip.textContent = KINDS[hover.kind].name + (hover.decay > 0 ? ', fading' : hover.g < 1 ? ', growing' : '');
  } else tip.style.display = 'none';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
