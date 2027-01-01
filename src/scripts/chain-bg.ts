type Node = {
  ox: number;
  oy: number;
  x: number;
  y: number;
  phase: number;
  drift: number;
  radius: number;
};

type Edge = { a: number; b: number };

const FRAME_MS = 1000 / 20;
const LINE = "rgba(58, 50, 42, 0.22)";
const NODE = "rgba(58, 50, 42, 0.38)";
const MAX_NODES = 180;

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
  let width = 0;
  let height = 0;
  let pageHeight = 0;
  let frame = 0;
  let last = 0;
  let resizeTimer = 0;
  let scrollQueued = false;

  const pageSize = () =>
    Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight);

  const draw = (time: number) => {
    const t = time / 1000;
    const scroll = window.scrollY;
    const top = scroll - 48;
    const bottom = scroll + height + 48;
    context.clearRect(0, 0, width, height);

    for (const node of nodes) {
      if (reduce) {
        node.x = node.ox;
        node.y = node.oy;
      } else {
        node.x = node.ox + Math.sin(t * 0.16 + node.phase) * node.drift;
        node.y = node.oy + Math.cos(t * 0.12 + node.phase * 1.35) * node.drift;
      }
    }

    context.lineWidth = 0.6;
    context.strokeStyle = LINE;
    context.beginPath();
    for (const edge of edges) {
      const a = nodes[edge.a];
      const b = nodes[edge.b];
      if ((a.y < top && b.y < top) || (a.y > bottom && b.y > bottom)) continue;
      context.moveTo(a.x, a.y - scroll);
      context.lineTo(b.x, b.y - scroll);
    }
    context.stroke();

    context.lineWidth = 0.7;
    context.strokeStyle = NODE;
    for (const node of nodes) {
      if (node.y < top || node.y > bottom) continue;
      context.beginPath();
      context.arc(node.x, node.y - scroll, node.radius, 0, Math.PI * 2);
      context.stroke();
    }
  };

  const seed = () => {
    pageHeight = pageSize();
    const random = mulberry32(Math.round(width * 13 + pageHeight * 7));
    const spacingX = width < 720 ? 118 : 148;
    const spacingY = width < 720 ? 132 : 156;
    const cols = Math.max(3, Math.round(width / spacingX));
    const rows = Math.max(4, Math.round(pageHeight / spacingY));
    const count = Math.min(MAX_NODES, cols * rows);
    nodes = [];

    for (let index = 0; index < count; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cellW = width / cols;
      const cellH = pageHeight / Math.ceil(count / cols);
      nodes.push({
        ox: cellW * (col + 0.18 + random() * 0.64),
        oy: cellH * (row + 0.16 + random() * 0.68),
        x: 0,
        y: 0,
        phase: random() * Math.PI * 2,
        drift: 5 + random() * 6,
        radius: random() > 0.84 ? 1.7 : 1.25,
      });
    }

    const limit = width < 720 ? 168 : 196;
    const limitSq = limit * limit;
    const seen = new Set<string>();
    edges = [];

    nodes.forEach((node, index) => {
      const nearest = nodes
        .map((other, otherIndex) => {
          const dx = node.ox - other.ox;
          const dy = node.oy - other.oy;
          return { otherIndex, dist: dx * dx + dy * dy };
        })
        .filter((item) => item.otherIndex !== index && item.dist < limitSq)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 3);

      for (const item of nearest) {
        const a = Math.min(index, item.otherIndex);
        const b = Math.max(index, item.otherIndex);
        const key = `${a}-${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ a, b });
      }
    });
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    draw(performance.now());
  };

  const loop = (now: number) => {
    frame = window.requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    last = now;
    draw(now);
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
  window.addEventListener(
    "scroll",
    () => {
      if (scrollQueued) return;
      scrollQueued = true;
      window.requestAnimationFrame(() => {
        scrollQueued = false;
        const nextHeight = pageSize();
        if (Math.abs(nextHeight - pageHeight) > 80) resize();
        else draw(performance.now());
      });
    },
    { passive: true },
  );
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
