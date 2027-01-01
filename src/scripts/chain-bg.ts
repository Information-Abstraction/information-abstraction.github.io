type Node = {
  ox: number;
  oy: number;
  x: number;
  y: number;
  phase: number;
  drift: number;
  radius: number;
  side: 0 | 1 | 2;
};

type Edge = { a: number; b: number; wa: number; wb: number };
type Gutter = { left: number; right: number };
type Hole = { left: number; top: number; right: number; bottom: number };

const FRAME_MS = 1000 / 30;
const LINE = "rgba(58, 50, 42, 0.62)";
const NODE = "rgba(58, 50, 42, 0.84)";
const GAP = 16;
const MIN_GUTTER = 28;
const BAND_GAP = 22;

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

function fillTaper(
  context: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  wa: number,
  wb: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  if (length < 0.4) return;
  const nx = (-dy / length) * 0.5;
  const ny = (dx / length) * 0.5;
  context.moveTo(ax + nx * wa, ay + ny * wa);
  context.lineTo(bx + nx * wb, by + ny * wb);
  context.lineTo(bx - nx * wb, by - ny * wb);
  context.lineTo(ax - nx * wa, ay - ny * wa);
  context.closePath();
}

export function startChainBackground(): void {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-chain-bg]");
  const context = canvas?.getContext("2d", { alpha: true });
  if (!canvas || !context) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let nodes: Node[] = [];
  let edges: Edge[] = [];
  let gutters: Gutter[] = [];
  let holes: Hole[] = [];
  let width = 0;
  let viewHeight = 0;
  let pageHeight = 0;
  let bandTop = 0;
  let dpr = 1;
  let frame = 0;
  let last = 0;
  let resizeTimer = 0;

  const pageSize = () =>
    Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight);

  const contentBounds = () => {
    const blocks = document.querySelectorAll<HTMLElement>(
      ".hero, .page-head, .read, .graph-stage",
    );
    let left = width;
    let right = 0;
    let bottom = 0;
    blocks.forEach((block) => {
      const rect = block.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) return;
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom + window.scrollY);
    });
    if (right - left < 80) {
      left = width * 0.22;
      right = width * 0.78;
    }
    return { left, right, bottom };
  };

  const measureGutters = () => {
    const bounds = contentBounds();
    const next: Gutter[] = [];
    const leftRight = bounds.left - GAP;
    const rightLeft = bounds.right + GAP;
    if (leftRight >= MIN_GUTTER) next.push({ left: 0, right: leftRight });
    if (width - rightLeft >= MIN_GUTTER) next.push({ left: rightLeft, right: width });
    gutters = next;
    bandTop = Math.min(pageHeight, Math.max(0, bounds.bottom + BAND_GAP));

    const footerText = document.querySelector<HTMLElement>(".colophon-row");
    if (footerText) {
      const footerRect = footerText.getBoundingClientRect();
      bandTop = Math.min(
        pageHeight,
        Math.max(bandTop, footerRect.bottom + window.scrollY + BAND_GAP),
      );
    }

    holes = [];
    document.querySelectorAll<HTMLElement>(".colophon-chain, .colophon-rule, .colophon-row").forEach((block) => {
      const rect = block.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return;
      holes.push({
        left: rect.left - 10,
        top: rect.top + window.scrollY - 8,
        right: rect.right + 10,
        bottom: rect.bottom + window.scrollY + 8,
      });
    });
  };

  const placeNodes = (time: number) => {
    const t = time / 1000;
    for (const node of nodes) {
      if (reduce) {
        node.x = node.ox;
        node.y = node.oy;
      } else {
        node.x = node.ox + Math.sin(t * 0.34 + node.phase) * node.drift;
        node.y = node.oy + Math.cos(t * 0.28 + node.phase * 1.35) * node.drift;
      }
      if (node.side === 0) {
        const gutter = gutters[0]?.left < width / 2 ? gutters[0] : gutters.find((item) => item.left < width / 2);
        if (gutter) node.x = Math.min(gutter.right - 3, node.x);
      } else if (node.side === 1) {
        const gutter = gutters.find((item) => item.left >= width / 2);
        if (gutter) node.x = Math.max(gutter.left + 3, node.x);
      } else {
        node.x = Math.min(width + 24, Math.max(-24, node.x));
        node.y = Math.min(pageHeight - 3, Math.max(bandTop + 3, node.y));
      }
      if (node.side !== 2) node.y = Math.min(pageHeight - 3, Math.max(3, node.y));
    }
  };

  const paint = (time: number) => {
    placeNodes(time);

    const scroll = window.scrollY;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, viewHeight);

    context.save();
    context.beginPath();
    const split = bandTop - scroll;
    const gutterBottom = Math.min(viewHeight, Math.max(0, split));
    if (gutterBottom > 0) {
      for (const gutter of gutters) {
        context.rect(gutter.left, 0, Math.max(0, gutter.right - gutter.left), gutterBottom);
      }
    }
    const fullTop = Math.max(0, split);
    if (fullTop < viewHeight) {
      context.rect(0, fullTop, width, viewHeight - fullTop);
    }
    context.clip();

    context.fillStyle = LINE;
    context.beginPath();
    for (const edge of edges) {
      const a = nodes[edge.a];
      const b = nodes[edge.b];
      const ay = a.y - scroll;
      const by = b.y - scroll;
      if (Math.max(ay, by) < -8 || Math.min(ay, by) > viewHeight + 8) continue;
      fillTaper(context, a.x, ay, b.x, by, edge.wa, edge.wb);
    }
    context.fill();

    context.lineWidth = 0.55;
    context.strokeStyle = NODE;
    for (const node of nodes) {
      const y = node.y - scroll;
      if (y < -4 || y > viewHeight + 4) continue;
      context.beginPath();
      context.arc(node.x, y, node.radius, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();

    for (const hole of holes) {
      const top = hole.top - scroll;
      const bottom = hole.bottom - scroll;
      if (bottom < 0 || top > viewHeight) continue;
      context.clearRect(hole.left, top, hole.right - hole.left, bottom - top);
    }
  };

  const seedBand = (
    left: number,
    right: number,
    top: number,
    bottom: number,
    side: 0 | 1 | 2,
    random: () => number,
  ) => {
    const span = Math.max(12, right - left);
    const tall = Math.max(12, bottom - top);
    const count = Math.max(10, Math.round((span * tall) / 1520));
    const start = nodes.length;
    const seen = new Set<string>();
    const degree: number[] = [];

    const link = (from: number, to: number, thickAt: number) => {
      if (from === to) return;
      const a = Math.min(from, to);
      const b = Math.max(from, to);
      const key = `${a}-${b}`;
      if (seen.has(key)) return;
      seen.add(key);
      const thin = 0.18 + random() * 0.08;
      const thick = 0.82 + random() * 0.26;
      const thickIsA = thickAt === a || (thickAt !== b && random() > 0.5);
      edges.push({
        a,
        b,
        wa: thickIsA ? thick : thin,
        wb: thickIsA ? thin : thick,
      });
      degree[from - start] += 1;
      degree[to - start] += 1;
    };

    const placed: { x: number; y: number }[] = [];
    const minGap = span > 110 ? 15 : 12;
    let guard = 0;
    while (placed.length < count && guard < count * 22) {
      guard += 1;
      const x = left + random() * span;
      const y = top + 6 + random() * Math.max(8, tall - 12);
      const crowded = placed.some((point) => {
        const dx = point.x - x;
        const dy = point.y - y;
        return dx * dx + dy * dy < minGap * minGap;
      });
      if (crowded && random() > 0.22) continue;
      placed.push({ x, y });
      nodes.push({
        ox: x,
        oy: y,
        x: 0,
        y: 0,
        phase: random() * Math.PI * 2,
        drift: 2.4 + random() * 5.2,
        radius: random() > 0.78 ? 1.2 : 0.72 + random() * 0.28,
        side,
      });
      degree.push(0);
    }

    if (side !== 2) {
      const spill = Math.max(36, Math.min(92, span * 0.62));
      const spills = Math.max(3, Math.round(placed.length * 0.1));
      for (let i = 0; i < spills; i += 1) {
        const x = side === 0 ? -6 - random() * spill * 0.85 : width + 6 + random() * spill * 0.85;
        const y = top + 8 + random() * Math.max(8, tall - 16);
        nodes.push({
          ox: x,
          oy: y,
          x: 0,
          y: 0,
          phase: random() * Math.PI * 2,
          drift: 2.2 + random() * 4,
          radius: 0.7 + random() * 0.4,
          side,
        });
        degree.push(0);
      }
    }

    const localCount = nodes.length - start;
    const indexOf = (local: number) => start + local;
    const dist = (i: number, j: number) => {
      const a = nodes[indexOf(i)];
      const b = nodes[indexOf(j)];
      return Math.hypot(a.ox - b.ox, a.oy - b.oy);
    };

    const hubCount = Math.max(2, Math.round(localCount * 0.08));
    const hubs: number[] = [];
    let hubGuard = 0;
    while (hubs.length < hubCount && hubGuard < hubCount * 20) {
      hubGuard += 1;
      const candidate = Math.floor(random() * localCount);
      if (hubs.includes(candidate)) continue;
      if (hubs.some((hub) => dist(hub, candidate) < 54) && random() > 0.3) continue;
      hubs.push(candidate);
    }

    for (const hub of hubs) {
      const reach = 36 + random() * 118;
      const nearby: number[] = [];
      for (let i = 0; i < localCount; i += 1) {
        if (i === hub) continue;
        const d = dist(hub, i);
        if (d > 10 && d < reach) nearby.push(i);
      }
      nearby.sort((a, b) => dist(hub, a) - dist(hub, b));
      const want = 3 + Math.floor(random() * 5);
      const pool = nearby.slice(0, Math.min(nearby.length, want + 4));
      for (let n = pool.length - 1; n > 0; n -= 1) {
        const swap = Math.floor(random() * (n + 1));
        [pool[n], pool[swap]] = [pool[swap], pool[n]];
      }
      for (const other of pool.slice(0, want)) {
        link(indexOf(hub), indexOf(other), indexOf(hub));
      }
    }

    for (let i = 0; i < localCount; i += 1) {
      if (random() > 0.46) continue;
      const reach = 22 + random() * 64;
      let best = -1;
      let bestDist = reach;
      let second = -1;
      let secondDist = reach;
      for (let j = 0; j < localCount; j += 1) {
        if (i === j) continue;
        const d = dist(i, j);
        if (d < 9 || d >= reach) continue;
        if (d < bestDist) {
          second = best;
          secondDist = bestDist;
          best = j;
          bestDist = d;
        } else if (d < secondDist) {
          second = j;
          secondDist = d;
        }
      }
      if (best >= 0) link(indexOf(i), indexOf(best), random() > 0.5 ? indexOf(i) : indexOf(best));
      if (second >= 0 && random() > 0.62) {
        link(indexOf(i), indexOf(second), random() > 0.5 ? indexOf(i) : indexOf(second));
      }
    }

    const wander = Math.max(2, Math.round(localCount * 0.05));
    for (let n = 0; n < wander; n += 1) {
      const from = Math.floor(random() * localCount);
      const reach = 70 + random() * 120;
      const far: number[] = [];
      for (let j = 0; j < localCount; j += 1) {
        if (j === from) continue;
        const d = dist(from, j);
        if (d > 58 && d < reach) far.push(j);
      }
      if (!far.length) continue;
      const to = far[Math.floor(random() * far.length)];
      link(indexOf(from), indexOf(to), random() > 0.5 ? indexOf(from) : indexOf(to));
    }
  };

  const seed = () => {
    measureGutters();
    const random = mulberry32(Math.round(width * 13 + pageHeight * 7));
    nodes = [];
    edges = [];
    gutters.forEach((gutter) => {
      const side: 0 | 1 = gutter.left < width / 2 ? 0 : 1;
      const span = gutter.right - gutter.left;
      const spill = Math.max(36, Math.min(92, span * 0.62));
      const fieldLeft = side === 0 ? gutter.left - spill : gutter.left + 4;
      const fieldRight = side === 1 ? gutter.right + spill : gutter.right - 4;
      seedBand(fieldLeft, fieldRight, 0, pageHeight, side, random);
    });
    if (pageHeight - bandTop > 28) {
      seedBand(-18, width + 18, bandTop, pageHeight, 2, random);
    }
  };

  const resize = () => {
    width = window.innerWidth;
    viewHeight = window.innerHeight;
    pageHeight = pageSize();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(viewHeight * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${viewHeight}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    paint(performance.now());
  };

  const loop = (now: number) => {
    frame = window.requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    last = now;
    paint(now);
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
      measureGutters();
      paint(performance.now());
    },
    { passive: true },
  );
  const heightObserver = new ResizeObserver(() => {
    if (Math.abs(pageSize() - pageHeight) > 40) scheduleResize();
  });
  heightObserver.observe(document.body);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else {
      paint(performance.now());
      start();
    }
  });

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => scheduleResize()).catch(() => undefined);
  }

  if (!reduce) start();
}
