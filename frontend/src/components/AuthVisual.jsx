import { useEffect, useRef } from 'react';

/*
  AuthVisual — slow-rotating 3D wireframe network.
  Deterministic node positions on a sphere; three labelled agent nodes,
  one filled with --signal. Plain canvas 2D with hand-written 3D math.
*/

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildNodes(count) {
  const rnd = seeded(1337);
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i + rnd() * 0.4;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    pts.push({ x, y, z });
  }
  return pts;
}

function buildEdges(nodes, maxDist) {
  const edges = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dz = nodes[i].z - nodes[j].z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < maxDist) edges.push([i, j]);
    }
  }
  return edges;
}

export default function AuthVisual() {
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);
  // Guard against StrictMode double-invocation
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    // Don't mount on small screens
    if (window.matchMedia('(max-width: 899px)').matches) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cs = getComputedStyle(document.documentElement);
    const readColor = (name, fallback) => {
      const v = cs.getPropertyValue(name).trim();
      return v || fallback;
    };
    const COLOR_INK = readColor('--ink', '#14161a');
    const COLOR_PAPER = readColor('--paper', '#f2eee5');
    const COLOR_SIGNAL = readColor('--signal', '#e8571f');
    const MONO_FONT = cs.getPropertyValue('--font-mono').trim() || 'monospace';

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const NODES = buildNodes(24);
    const EDGES = buildEdges(NODES, 0.95);
    const LABELS = [
      { index: 3, text: 'CODING', fill: false },
      { index: 11, text: 'DEBUGGING', fill: true },
      { index: 19, text: 'STUDY', fill: false },
    ];
    const LABEL_IDX = new Set(LABELS.map((l) => l.index));

    let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    let width = 0;
    let height = 0;

    function resize() {
      const rect = wrapper.getBoundingClientRect();
      const nextW = Math.max(1, Math.floor(rect.width));
      const nextH = Math.max(1, Math.floor(rect.height));
      if (nextW === width && nextH === height) return;
      width = nextW;
      height = nextH;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
    }

    let targetTiltX = 0;
    let targetTiltY = 0;
    let tiltX = 0;
    let tiltY = 0;

    const onPointerMove = (e) => {
      const rect = wrapper.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = (e.clientX - cx) / (rect.width / 2);
      const ny = (e.clientY - cy) / (rect.height / 2);
      const maxDeg = (10 * Math.PI) / 180;
      targetTiltY = Math.max(-1, Math.min(1, nx)) * maxDeg;
      targetTiltX = Math.max(-1, Math.min(1, ny)) * maxDeg;
    };
    const onPointerLeave = () => {
      targetTiltX = 0;
      targetTiltY = 0;
    };

    let rafId = null;
    let running = true;
    let lastTs = 0;
    let angle = 0;
    let lastDrawW = 0;
    let lastDrawH = 0;

    function rotatePoint(p, ax, ay) {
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

    function hexToRgba(hex, alpha) {
      let h = (hex || '').replace('#', '').trim();
      if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      const r = parseInt(h.substring(0, 2), 16);
      const g = parseInt(h.substring(2, 4), 16);
      const b = parseInt(h.substring(4, 6), 16);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return `rgba(242, 238, 229, ${alpha})`;
      }
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function paintFrame(ts) {
      if (!running) return;
      if (width === 0 || height === 0) {
        // ResizeObserver hasn't measured yet; try again next frame.
        rafId = requestAnimationFrame(paintFrame);
        return;
      }

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
      lastTs = ts;

      // Smooth tilt
      tiltX += (targetTiltX - tiltX) * 0.08;
      tiltY += (targetTiltY - tiltY) * 0.08;

      if (!reducedMotion) {
        angle += dt * ((Math.PI * 2) / 60);
      }

      // Recompute dpr if changed
      const nextDpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      if (nextDpr !== dpr) {
        dpr = nextDpr;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.32;
      const persp = radius;

      const projected = NODES.map((p) => {
        const r = rotatePoint(p, tiltX, angle + tiltY);
        const q = project(r, persp);
        return { x: cx + q.x, y: cy + q.y, z: r.z };
      });

      ctx.lineWidth = 1;
      for (let i = 0; i < EDGES.length; i++) {
        const a = projected[EDGES[i][0]];
        const b = projected[EDGES[i][1]];
        const avgZ = (a.z + b.z) / 2;
        const depth = (avgZ + 1) / 2;
        const opacity = 0.12 + depth * 0.4;
        ctx.strokeStyle = hexToRgba(COLOR_PAPER, opacity);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      ctx.fillStyle = hexToRgba(COLOR_PAPER, 0.55);
      for (let i = 0; i < projected.length; i++) {
        if (LABEL_IDX.has(i)) continue;
        const p = projected[i];
        const depth = (p.z + 1) / 2;
        const r = 1.2 + depth * 1.4;
        ctx.globalAlpha = 0.3 + depth * 0.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.font = `500 11px ${MONO_FONT}`;
      ctx.textBaseline = 'middle';
      for (let k = 0; k < LABELS.length; k++) {
        const lbl = LABELS[k];
        const p = projected[lbl.index];
        if (!p) continue;
        const depth = (p.z + 1) / 2;
        const r = 4 + depth * 2;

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

        const textOpacity = 0.5 + depth * 0.5;
        ctx.fillStyle = lbl.fill
          ? hexToRgba(COLOR_SIGNAL, textOpacity)
          : hexToRgba(COLOR_PAPER, textOpacity);
        ctx.fillText(lbl.text, p.x + r + 6, p.y);
      }

      lastDrawW = width;
      lastDrawH = height;

      // If reduced motion, stop after one frame
      if (reducedMotion) {
        running = false;
        return;
      }

      rafId = requestAnimationFrame(paintFrame);
    }

    // Initial measurement + start loop
    resize();
    rafId = requestAnimationFrame(paintFrame);

    const ro = new ResizeObserver(() => {
      resize();
    });
    ro.observe(wrapper);

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      } else {
        if (!running && !reducedMotion) {
          running = true;
          lastTs = 0;
          rafId = requestAnimationFrame(paintFrame);
        } else if (!rafId && !reducedMotion) {
          running = true;
          rafId = requestAnimationFrame(paintFrame);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    wrapper.addEventListener('pointerleave', onPointerLeave);

    return () => {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      wrapper.removeEventListener('pointerleave', onPointerLeave);
      startedRef.current = false;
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
