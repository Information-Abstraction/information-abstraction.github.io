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
const LINE = "rgba(157, 44, 36, 0.06)";
const NODE = "rgba(157, 44, 36, 0.13)";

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
  let frame = 0;
  let last = 0;
  let resizeTimer = 0;

  const draw = (time: number) => {
    const t = time / 1000;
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

    context.lineWidth = 1;
    context.strokeStyle = LINE;
    context.beginPath();
    for (const edge of edges) {
      const a = nodes[edge.a];
      const b = nodes[edge.b];
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
    }
    context.stroke();

    context.strokeStyle = NODE;
    for (const node of nodes) {
      context.beginPath();
      context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      context.stroke();
    }
  };

  const seed = () => {
    const random = mulberry32(Math.round(width * 13 + height * 7));
    const count = width < 720 ? 10 : 16;
    const cols = width < 720 ? 3 : 4;
    const rows = Math.ceil(count / cols);
    nodes = [];

    for (let index = 0; index < count; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cellW = width / cols;
      const cellH = height / rows;
      nodes.push({
        ox: cellW * (col + 0.22 + random() * 0.56),
        oy: cellH * (row + 0.2 + random() * 0.6),
        x: 0,
        y: 0,
        phase: random() * Math.PI * 2,
        drift: 7 + random() * 8,
        radius: random() > 0.82 ? 3.2 : 2.2,
      });
    }

    const limit = width < 720 ? 210 : 280;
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
        .slice(0, 2);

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
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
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

  resize();
  if (reduce) return;

  start();
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 160);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });
}
