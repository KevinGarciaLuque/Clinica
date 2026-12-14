/**
 * Música navideña de fondo (Jingle Bells, de dominio público) con botón para silenciar.
 * Se toca con el navegador (Web Audio), sin archivos de audio. Los navegadores no permiten
 * sonido hasta que la persona toca la página, así que empieza con el primer clic o toque.
 * Si se silencia, queda recordado en ese navegador. Solo en temporada navideña.
 */
import { useEffect, useRef, useState } from "react";
import { esTemporadaNavidad } from "../utils/temporada";

const CLAVE = "musica_navidad_silencio";
const ARCHIVO = "/navidad.mp3";
const leerSilencio = () => { try { return localStorage.getItem(CLAVE) === "1"; } catch { return false; } };
const guardarSilencio = (v) => { try { localStorage.setItem(CLAVE, v ? "1" : "0"); } catch { /* sin almacenamiento */ } };

// Frecuencia de una nota (C4 = do central)
const NOTAS = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
const hz = (n) => 440 * 2 ** ((NOTAS[n[0]] + (Number(n.slice(-1)) - 4) * 12) / 12);

// Jingle Bells (estribillo dos veces) — [nota, tiempos]
const A = [["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5]];
const MELODIA = [
  ...A, ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
  ...A, ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
];
// Bajo: una nota por compás (4 tiempos)
const BAJO = ["C3", "C3", "C3", "C3", "F3", "C3", "D3", "G3", "C3", "C3", "C3", "C3", "F3", "C3", "G3", "C3"];
const TIEMPO = 60 / 128; // segundos por tiempo
const PAUSA = 4; // tiempos de silencio entre vueltas

function campana(ctx, destino, t, f, dur, vol) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.35, dur * 1.6));
  g.connect(destino);
  for (const [mult, tipo, v] of [[1, "sine", 1], [2, "sine", 0.35], [3.01, "triangle", 0.12]]) {
    const o = ctx.createOscillator();
    const gv = ctx.createGain();
    o.type = tipo;
    o.frequency.value = f * mult;
    gv.gain.value = v;
    o.connect(gv).connect(g);
    o.start(t);
    o.stop(t + Math.max(0.4, dur * 1.7));
  }
}

function bajo(ctx, destino, t, f, dur, vol) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.95);
  g.connect(destino);
  const o = ctx.createOscillator();
  o.type = "triangle";
  o.frequency.value = f;
  o.connect(g);
  o.start(t);
  o.stop(t + dur);
}

/** Programa una vuelta completa de la canción; devuelve cuánto dura (segundos). */
function programarVuelta(ctx, destino, inicio) {
  let t = inicio;
  for (const [n, b] of MELODIA) {
    campana(ctx, destino, t, hz(n), b * TIEMPO, 0.22);
    t += b * TIEMPO;
  }
  BAJO.forEach((n, i) => bajo(ctx, destino, inicio + i * 4 * TIEMPO, hz(n), 4 * TIEMPO, 0.12));
  return (t - inicio) + PAUSA * TIEMPO;
}

export default function MusicaNavidad() {
  const activo = esTemporadaNavidad();
  const [silencio, setSilencio] = useState(leerSilencio);
  const [sonando, setSonando] = useState(false);
  const audio = useRef({ ctx: null, master: null, timer: null, siguiente: 0, mp3: null });
  // Si existe /navidad.mp3 (carpeta frontend/public), se usa esa canción; si no, Jingle Bells
  const [cancion, setCancion] = useState(null);
  useEffect(() => {
    if (!activo) return;
    fetch(ARCHIVO, { method: "HEAD" })
      .then((r) => { if (r.ok && String(r.headers.get("content-type") || "").startsWith("audio")) setCancion(ARCHIVO); })
      .catch(() => {});
  }, [activo]);

  const iniciar = () => {
    const a = audio.current;
    if (cancion) {
      if (!a.mp3) {
        a.mp3 = new Audio(cancion);
        a.mp3.loop = true;
        a.mp3.volume = 0.35;
      }
      a.mp3.play().then(() => setSonando(true)).catch(() => setSonando(false));
      return;
    }
    if (!a.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      a.ctx = new AC();
      a.master = a.ctx.createGain();
      a.master.gain.value = 0.35;
      a.master.connect(a.ctx.destination);
    }
    a.ctx.resume?.();
    if (a.timer) return;
    a.siguiente = a.ctx.currentTime + 0.1;
    const ciclo = () => {
      // Se programa la siguiente vuelta un poco antes de que termine la actual
      if (a.siguiente - a.ctx.currentTime < 3) a.siguiente += programarVuelta(a.ctx, a.master, a.siguiente);
      a.timer = setTimeout(ciclo, 1000);
    };
    ciclo();
    setSonando(true);
  };

  const detener = () => {
    const a = audio.current;
    a.mp3?.pause();
    clearTimeout(a.timer);
    a.timer = null;
    // Se cierra el contexto para cortar las notas ya programadas
    a.ctx?.close?.().catch(() => {});
    a.ctx = null;
    setSonando(false);
  };

  // Empieza con el primer toque en la página (los navegadores no permiten sonido antes)
  useEffect(() => {
    if (!activo || silencio) return undefined;
    const alTocar = (e) => {
      if (e.target?.closest?.(".musica-nav-btn")) return;
      quitar();
      iniciar();
    };
    const eventos = ["pointerdown", "keydown", "touchstart"];
    const quitar = () => eventos.forEach((ev) => window.removeEventListener(ev, alTocar));
    eventos.forEach((ev) => window.addEventListener(ev, alTocar, { passive: true }));
    return quitar;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, silencio, cancion]);

  useEffect(() => () => detener(), []);

  if (!activo) return null;

  const alternar = () => {
    if (sonando) {
      detener();
      setSilencio(true);
      guardarSilencio(true);
    } else {
      setSilencio(false);
      guardarSilencio(false);
      iniciar();
    }
  };

  return (
    <>
      <style>{`
        .musica-nav-btn { position: fixed; left: 16px; bottom: 20px; z-index: 1600; width: 48px; height: 48px; border-radius: 50%;
          border: 2px solid rgba(255,255,255,.85); background: linear-gradient(135deg,#dc2626,#991b1b); color: #fff; font-size: 1.25rem;
          display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 8px 22px rgba(153,27,27,.4); }
        .musica-nav-btn.on i { animation: musicaLatido 1.1s ease-in-out infinite; }
        .musica-nav-btn:focus-visible { outline: 3px solid #fde68a; outline-offset: 2px; }
        @keyframes musicaLatido { 0%,100% { transform: scale(1) rotate(0); } 50% { transform: scale(1.12) rotate(-8deg); } }
        @media (prefers-reduced-motion: reduce) { .musica-nav-btn.on i { animation: none; } }
      `}</style>
      <button type="button" className={`musica-nav-btn ${sonando ? "on" : ""}`} onClick={alternar}
        title={sonando ? "Silenciar música navideña" : "Escuchar música navideña"}
        aria-label={sonando ? "Silenciar música navideña" : "Escuchar música navideña"}>
        <i className={`bi ${sonando ? "bi-music-note-beamed" : "bi-volume-mute-fill"}`} />
      </button>
    </>
  );
}
