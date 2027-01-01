type Node = {
  ox: number;
  oy: number;
  x: number;
  y: number;
  phase: number;
  drift: number;
  radius: number;
  side: 0 | 1;
};

type Edge = { a: number; b: number };
type Gutter = { left: number; right: number };

const FRAME_MS = 1000 / 30;
const VIEW_PAD = 96;
const LINE = "rgba(58, 50, 42, 0.62)";
const NODE = "rgba(58, 50, 42, 0.84)";
const GAP = 16;
const MIN_GUTTER = 28;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function startChainBackground(): void {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-chain-bg]");
  const context = canvas?.getContext("2d", { alpha: true });
  if (!canvas || !context) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let nodes: Node[] = [];
  let edges: Edge[] = [];
  let gutters: Gutter[] = [];
  let width = 0;
  let pageHeight = 0;
  let chainBottom = 0;
  let frame = 0;
  let last = 0;
  let resizeTimer = 0;
  const field = canvas.parentElement;

  const pageSize = () =>
    Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight);

  const contentBounds = () => {
    const blocks = document.querySelectorAll<HTMLElement>(
      ".hero, .page-head, .read, .graph-stage",
    );
    let left = width;
    let right = 0;
    blocks.forEach((block) => {
      const rect = block.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) return;
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
    });
    if (right - left < 80) {
      left = width * 0.22;
      right = width * 0.78;
    }
    return { left, right };
  };

  const measureGutters = () => {
    const bounds = contentBounds();
    const next: Gutter[] = [];
    const leftRight = bounds.left - GAP;
    const rightLeft = bounds.right + GAP;
    if (leftRight >= MIN_GUTTER) next.push({ left: 8, right: leftRight });
    if (width - rightLeft >= MIN_GUTTER) next.push({ left: rightLeft, right: width - 8 });
    gutters = next;

    const footer = document.querySelector<HTMLElement>(".colophon");
    if (!footer) {
      chainBottom = pageHeight;
      return;
    }
    const rect = footer.getBoundingClientRect();
    chainBottom = Math.max(0, Math.min(pageHeight, rect.top + window.scrollY - 18));
  };

  const placeNodes = (time: number) => {
    const t = time / 1000;
    for (const node of nodes) {
      const gutter = gutters[node.side];
      if (!gutter) continue;
      if (reduce) {
        node.x = node.ox;
        node.y = node.oy;
      } else {
        node.x = node.ox + Math.sin(t * 0.34 + node.phase) * node.drift;
        node.y = node.oy + Math.cos(t * 0.28 + node.phase * 1.35) * node.drift;
      }
      node.x = Math.min(gutter.right - 3, Math.max(gutter.left + 3, node.x));
      node.y = Math.min(chainBottom - 3, Math.max(3, node.y));
    }
  };

  const paint = (time: number, full: boolean) => {
    placeNodes(time);

    const scroll = window.scrollY;
    const y0 = full ? 0 : Math.max(0, Math.floor(scroll - VIEW_PAD));
    const clearBottom = full ? pageHeight : Math.min(pageHeight, Math.ceil(scroll + window.innerHeight + VIEW_PAD));
    const y1 = Math.min(chainBottom, clearBottom);
    const band = Math.max(0, y1 - y0);
    context.clearRect(0, y0, width, Math.max(0, clearBottom - y0));

    context.save();
    context.beginPath();
    for (const gutter of gutters) {
      context.rect(gutter.left, y0, Math.max(0, gutter.right - gutter.left), band);
    }
    context.clip();

    context.lineWidth = 0.45;
    context.strokeStyle = LINE;
    context.beginPath();
    for (const edge of edges) {
      const a = nodes[edge.a];
      const b = nodes[edge.b];
      if (Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) continue;
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
    }
    context.stroke();

    context.lineWidth = 0.55;
    context.strokeStyle = NODE;
    for (const node of nodes) {
      if (node.y < y0 - 4 || node.y > y1 + 4) continue;
      context.beginPath();
      context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  };

  const draw = (time: number) => paint(time, true);

  const seedGutter = (
    gutter: Gutter,
    side: 0 | 1,
    random: () => number,
    pageH: number,
  ) => {
    const span = gutter.right - gutter.left;
    const cols = span >= 118 ? 3 : span >= 46 ? 2 : 1;
    const rows = Math.max(8, Math.round(Math.max(pageH, 1) / 64));
    const start = nodes.length;
    const seen = new Set<string>();

    const link = (from: number, to: number) => {
      if (from === to) return;
      const a = Math.min(from, to);
      const b = Math.max(from, to);
      const key = `${a}-${b}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({ a, b });
    };

    const at = (row: number, col: number) => start + row * cols + col;

    for (let row = 0; row < rows; row += 1) {
      const stagger = cols > 1 && row % 2 === 1 ? 0.5 : 0;
      for (let col = 0; col < cols; col += 1) {
        const cellW = span / cols;
        const cellH = pageH / rows;
        const x = gutter.left + cellW * (col + stagger + 0.18 + random() * 0.5);
        nodes.push({
          ox: Math.min(gutter.right - 4, Math.max(gutter.left + 4, x)),
          oy: cellH * (row + 0.16 + random() * 0.68),
          x: 0,
          y: 0,
          phase: random() * Math.PI * 2,
          drift: 3.5 + random() * 4,
          radius: random() > 0.82 ? 1.15 : 0.85,
          side,
        });
      }
    }

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = at(row, col);
        if (col + 1 < cols) link(index, at(row, col + 1));
        if (row + 1 < rows) link(index, at(row + 1, col));
        if (row + 1 < rows && col + 1 < cols) link(index, at(row + 1, col + 1));
        if (row + 1 < rows && col > 0) link(index, at(row + 1, col - 1));
        if (row + 2 < rows && random() > 0.62) {
          const skipCol = Math.min(cols - 1, Math.max(0, col + (random() > 0.5 ? 1 : -1)));
          link(index, at(row + 2, skipCol));
        }
      }
    }
  };

  const seed = () => {
    measureGutters();
    const random = mulberry32(Math.round(width * 13 + pageHeight * 7));
    nodes = [];
    edges = [];
    gutters.forEach((gutter, index) => seedGutter(gutter, index === 0 ? 0 : 1, random, chainBottom));
  };

  const resize = () => {
    width = window.innerWidth;
    pageHeight = pageSize();
    const raw = Math.min(window.devicePixelRatio || 1, 2);
    const pixels = width * pageHeight * raw * raw;
    const dpr = pixels > 7_500_000 ? Math.min(raw, 1.25) : raw;
    if (field) field.style.height = `${pageHeight}px`;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(pageHeight * dpr);
    canvas.style.height = `${pageHeight}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    draw(performance.now());
  };

  const loop = (now: number) => {
    frame = window.requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    last = now;
    paint(now, false);
  };

  const start = () => {
    if (reduce || document.hidden || frame) return;
    last = 0;
    frame = window.requestAnimationFrame(loop);
  };

  const stop = () => {
    window.cancelAnimationFrame(frame);
    frame = 0;
  };

  const scheduleResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 160);
  };

  resize();
  window.addEventListener("resize", scheduleResize);
  const heightObserver = new ResizeObserver(() => {
    if (Math.abs(pageSize() - pageHeight) > 40) scheduleResize();
  });
  heightObserver.observe(document.body);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else {
      draw(performance.now());
      start();
    }
  });

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => scheduleResize()).catch(() => undefined);
  }

  if (!reduce) start();
}
