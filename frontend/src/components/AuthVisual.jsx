import { useEffect, useRef } from 'react';

/*
  AuthVisual — slow-rotating 3D wireframe network.
  Deterministic node positions on a sphere; three labelled agent nodes,
  one filled with --signal. Plain canvas 2D with hand-written 3D math.
*/

// Deterministic pseudo-random
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Build ~24 points distributed on a sphere (Fibonacci-like, deterministic)
function buildNodes(count) {
  const rnd = seeded(1337);
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = golden * i + rnd() * 0.4;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    pts.push({ x, y, z });
  }
  return pts;
}

// Connect nodes to nearby nodes (dedupe pairs)
function buildEdges(nodes, maxDist) {
  const edges = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dz = nodes[i].z - nodes[j].z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < maxDist) edges.push([i, j, d]);
    }
  }
  return edges;
}

export default function AuthVisual() {
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isCoarse = window.matchMedia('(max-width: 899px)').matches;
    if (isCoarse) return; // don't mount animation on small screens

    // Read CSS variables at runtime
    const cs = getComputedStyle(document.documentElement);
    const readColor = (name, fallback) => {
      const v = cs.getPropertyValue(name).trim();
      return v || fallback;
    };
    const COLOR_INK = readColor('--ink', '#14161a');
    const COLOR_PAPER = readColor('--paper', '#f2eee5');
    const COLOR_SIGNAL = readColor('--signal', '#e8571f');

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const NODE_COUNT = 24;
    const NODES = buildNodes(NODE_COUNT);
    const EDGES = buildEdges(NODES, 0.95);

    // Three labelled nodes: pick indices spread across the sphere
    const LABELS = [
      { index: 3, text: 'CODING', fill: false },
      { index: 11, text: 'DEBUGGING', fill: true },
      { index: 19, text: 'STUDY', fill: false },
    ];

    let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    let width = 0;
    let height = 0;

    function resize() {
      const rect = wrapper.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
    }

    // Mouse tilt (smoothed)
    let targetTiltX = 0;
    let targetTiltY = 0;
    let tiltX = 0;
    let tiltY = 0;
    const onPointerMove = (e) => {
      const rect = wrapper.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = (e.clientX - cx) / (rect.width / 2);
      const ny = (e.clientY - cy) / (rect.height / 2);
      targetTiltY = Math.max(-1, Math.min(1, nx)) * (10 * Math.PI / 180);
      targetTiltX = Math.max(-1, Math.min(1, ny)) * (10 * Math.PI / 180);
    };
    const onPointerLeave = () => {
      targetTiltX = 0;
      targetTiltY = 0;
    };

    let rafId = null;
    let running = true;
    let lastTs = 0;
    let angle = 0;

    function rotatePoint(p, ax, ay) {
      // rotate around Y then X
      const cy = Math.cos(ay), sy = Math.sin(ay);
      const cx = Math.cos(ax), sx = Math.sin(ax);
      let x = p.x * cy - p.z * sy;
      let z = p.x * sy + p.z * cy;
      let y = p.y * cx - z * sx;
      z = p.y * sx + z * cx;
      return { x, y, z };
    }

    function project(p, persp) {
      const d = 2.6;
      const zz = p.z + d;
      const k = persp / Math.max(0.0001, zz);
      return { x: p.x * k, y: p.y * k, z: p.z };
    }

    function draw(ts) {
      if (!running) return;
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
      lastTs = ts;

      // smoothing tilt
      tiltX += (targetTiltX - tiltX) * 0.08;
      tiltY += (targetTiltY - tiltY) * 0.08;

      if (!mql.matches) {
        angle += dt * (Math.PI * 2 / 60); // full turn in 60s
      }

      // Canvas clear
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.32;
      const persp = radius;

      // Build transformed nodes
      const projected = NODES.map((p) => {
        const r = rotatePoint(p, tiltX, angle + tiltY);
        const q = project(r, persp);
        return { x: cx + q.x, y: cy + q.y, z: r.z };
      });

      // Draw edges
      ctx.lineWidth = 1;
      for (const [a, b] of EDGES) {
        const pa = projected[a];
        const pb = projected[b];
        const avgZ = (pa.z + pb.z) / 2; // -1..1
        const depth = (avgZ + 1) / 2;   // 0..1
        const opacity = 0.12 + depth * 0.4;
        ctx.strokeStyle = hexToRgba(COLOR_PAPER, opacity);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // Draw plain nodes
      const labelIdx = new Set(LABELS.map((l) => l.index));
      ctx.fillStyle = hexToRgba(COLOR_PAPER, 0.55);
      for (let i = 0; i < projected.length; i++) {
        if (labelIdx.has(i)) continue;
        const p = projected[i];
        const depth = (p.z + 1) / 2;
        const r = 1.2 + depth * 1.4;
        ctx.globalAlpha = 0.3 + depth * 0.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw labelled agent nodes
      ctx.font = `500 11px ${getMonoFont()}`;
      ctx.textBaseline = 'middle';
      for (const lbl of LABELS) {
        const p = projected[lbl.index];
        if (!p) continue;
        const depth = (p.z + 1) / 2;
        const r = 4 + depth * 2;

        // halo / outline
        if (lbl.fill) {
          ctx.fillStyle = COLOR_SIGNAL;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(COLOR_PAPER, 0.6);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = hexToRgba(COLOR_INK, 1);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(COLOR_PAPER, 0.75);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Label
        const text = lbl.text;
        const tx = p.x + r + 6;
        const ty = p.y;
        const labelOpacity = 0.5 + depth * 0.5;
        ctx.fillStyle = lbl.fill
          ? hexToRgba(COLOR_SIGNAL, labelOpacity)
          : hexToRgba(COLOR_PAPER, labelOpacity);
        ctx.fillText(text, tx, ty);
      }

      rafId = requestAnimationFrame(draw);
    }

    function hexToRgba(hex, alpha) {
      let h = hex.replace('#', '').trim();
      if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      const r = parseInt(h.substring(0, 2), 16);
      const g = parseInt(h.substring(2, 4), 16);
      const b = parseInt(h.substring(4, 6), 16);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return `rgba(242,238,229,${alpha})`;
      }
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function getMonoFont() {
      return cs.getPropertyValue('--font-mono').trim() || 'JetBrains Mono, monospace';
    }

    // Initial sizing
    resize();

    // Observers
    const ro = new ResizeObserver(() => {
      const prevW = width;
      const prevH = height;
      resize();
      if (prevW === 0 || prevH === 0) {
        // first measurable frame — start loop
      }
    });
    ro.observe(wrapper);

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!rafId) {
        running = true;
        lastTs = 0;
        rafId = requestAnimationFrame(draw);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    wrapper.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);

    // Static frame if reduced motion
    if (mql.matches) {
      draw(0);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      wrapper.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div className="auth-visual" aria-hidden="true" ref={wrapperRef}>
      <canvas ref={canvasRef} className="auth-visual-canvas" />
      <div className="auth-visual-caption">
        <div className="auth-visual-caption-title">Route tasks to specialised agents.</div>
        <div className="auth-visual-caption-sub">Coding · Debugging · Study</div>
      </div>
    </div>
  );
}
