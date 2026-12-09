/**
 * Efecto de nieve navideño: copos que caen despacio sobre la página (puntos y
 * cristales de nieve con brillo). Solo se muestra en temporada navideña
 * (1 de diciembre al 7 de enero) y no estorba los clics (pointer-events: none).
 * Se puede forzar con ?nieve=1 o apagar con ?nieve=0 en la dirección.
 */
import { useEffect, useRef } from "react";

function esTemporadaNavidad(fecha = new Date()) {
  try {
    const p = new URLSearchParams(window.location.search).get("nieve");
    if (p === "1") return true;
    if (p === "0") return false;
  } catch { /* sin parámetros */ }
  const m = fecha.getMonth();
  const d = fecha.getDate();
  return m === 11 || (m === 0 && d <= 7);
}

/** Dibuja un cristal de nieve (6 brazos con ramitas) en un lienzo aparte, una sola vez. */
function crearCristal(tam) {
  const pad = Math.ceil(tam * 0.35);
  const lado = tam + pad * 2;
  const c = document.createElement("canvas");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = lado * dpr;
  c.height = lado * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  g.translate(lado / 2, lado / 2);
  const r = tam / 2;
  g.strokeStyle = "rgba(235,245,255,0.95)";
  g.lineWidth = Math.max(1, tam / 22);
  g.lineCap = "round";
  g.shadowColor = "rgba(190,225,255,0.9)";
  g.shadowBlur = tam / 4;
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((Math.PI / 3) * i);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    for (const [pos, largo] of [[0.45, 0.28], [0.72, 0.2]]) {
      g.moveTo(0, -r * pos);
      g.lineTo(-r * largo, -r * (pos + largo * 0.75));
      g.moveTo(0, -r * pos);
      g.lineTo(r * largo, -r * (pos + largo * 0.75));
    }
    g.stroke();
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, Math.max(1.2, tam / 14), 0, Math.PI * 2);
  g.fillStyle = "rgba(255,255,255,0.95)";
  g.fill();
  return { img: c, lado };
}

export default function NieveNavidad({ zIndex = 1500 }) {
  const ref = useRef(null);
  const activo = esTemporadaNavidad();

  useEffect(() => {
    if (!activo) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    let w = 0;
    let h = 0;
    let raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const ajustar = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    ajustar();

    const movil = w < 768;
    const al = (a, b) => a + Math.random() * (b - a);
    const cristales = [12, 16, 22, 28, 36].map(crearCristal);
    // Unos pocos copos grandes que caen más lento, para dar profundidad
    const grandes = (movil ? [44, 54, 64] : [52, 66, 82]).map(crearCristal);

    const nuevo = (arriba) => {
      const dado = Math.random();
      const esGrande = dado < (movil ? 0.05 : 0.04);
      const esCristal = esGrande || dado < (movil ? 0.16 : 0.13);
      const lista = esGrande ? grandes : cristales;
      const base = esCristal ? lista[Math.floor(Math.random() * lista.length)] : null;
      return {
        x: al(0, w),
        y: arriba ? al(-120, -20) : al(0, h),
        cristal: base,
        r: esCristal ? 0 : al(1, 2.6),
        alfa: esGrande ? al(0.5, 0.85) : esCristal ? al(0.55, 0.95) : al(0.35, 0.9),
        vy: esGrande ? al(0.2, 0.4) : esCristal ? al(0.25, 0.55) : al(0.3, 0.85),
        fase: al(0, Math.PI * 2),
        amp: al(0.2, 0.7),
        giro: al(0, Math.PI * 2),
        vGiro: al(-0.006, 0.006),
      };
    };
    const cantidad = movil ? 45 : 110;
    const copos = Array.from({ length: cantidad }, () => nuevo(false));

    let t = 0;
    const cuadro = () => {
      t += 1;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < copos.length; i++) {
        const c = copos[i];
        c.y += c.vy;
        c.x += Math.sin(t * 0.01 + c.fase) * c.amp * 0.5;
        c.giro += c.vGiro;
        if (c.y > h + 120 || c.x < -120 || c.x > w + 120) { copos[i] = nuevo(true); continue; }
        ctx.globalAlpha = c.alfa;
        if (c.cristal) {
          const { img, lado } = c.cristal;
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.giro);
          ctx.drawImage(img, -lado / 2, -lado / 2, lado, lado);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    window.addEventListener("resize", ajustar);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", ajustar); };
  }, [activo]);

  if (!activo) return null;
  return (
    <canvas ref={ref} aria-hidden="true"
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex }} />
  );
}
