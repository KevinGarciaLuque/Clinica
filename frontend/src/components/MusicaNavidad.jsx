/**
 * Música navideña de fondo (Jingle Bells, de dominio público) con botón para silenciar.
 * Se toca con el navegador (Web Audio), sin archivos de audio. Intenta sonar al entrar; si el
 * navegador no lo permite (lo normal en una primera visita), empieza con el primer clic o toque.
 * Mientras suena, el botón emite ondas para que se vea desde dónde silenciarla.
 * Si se silencia, queda recordado en ese navegador. Solo en temporada navideña.
 * Mientras suena, junto al botón aparece una barra para subir o bajar el volumen (también se recuerda).
 * La barra se esconde al tocar en otro lado; vuelve al pasar el ratón o tocar el botón.
 */
import { useEffect, useRef, useState } from "react";
import { esTemporadaNavidad } from "../utils/temporada";

const CLAVE = "musica_navidad_silencio";
const ARCHIVO = "/navidad.mp3";
const CLAVE_VOL = "musica_navidad_volumen";
const VOL_INICIAL = 15;
const leerVolumen = () => {
  try { const v = Number(localStorage.getItem(CLAVE_VOL)); return localStorage.getItem(CLAVE_VOL) != null && v >= 0 && v <= 100 ? v : VOL_INICIAL; } catch { return VOL_INICIAL; }
};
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
  const [volumen, setVolumenEstado] = useState(leerVolumen);
  const volRef = useRef(volumen);
  const [abierta, setAbierta] = useState(true); // barra de volumen a la vista
  const cajaRef = useRef(null);
  useEffect(() => {
    if (!sonando || !abierta) return undefined;
    const fuera = (e) => { if (!cajaRef.current?.contains(e.target)) setAbierta(false); };
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, [sonando, abierta]);
  // Si existe /navidad.mp3 (carpeta frontend/public), se usa esa canción; si no, Jingle Bells
  const [cancion, setCancion] = useState(null);
  const [revisado, setRevisado] = useState(false); // ya se sabe qué canción tocar
  useEffect(() => {
    if (!activo) return;
    fetch(ARCHIVO, { method: "HEAD" })
      .then((r) => { if (r.ok && String(r.headers.get("content-type") || "").startsWith("audio")) setCancion(ARCHIVO); })
      .catch(() => {})
      .finally(() => setRevisado(true));
  }, [activo]);

  // El volumen pasa por un control de ganancia (funciona también en iPhone, donde el
  // volumen del reproductor no se puede cambiar desde la página)
  const asegurarCtx = () => {
    const a = audio.current;
    if (a.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    a.ctx = new AC();
    a.master = a.ctx.createGain();
    a.master.gain.value = volRef.current / 100;
    a.master.connect(a.ctx.destination);
    return true;
  };

  const cambiarVolumen = (v) => {
    const n = Math.max(0, Math.min(100, Number(v) || 0));
    volRef.current = n;
    setVolumenEstado(n);
    try { localStorage.setItem(CLAVE_VOL, String(n)); } catch { /* sin almacenamiento */ }
    const a = audio.current;
    if (a.master && a.ctx) a.master.gain.setTargetAtTime(n / 100, a.ctx.currentTime, 0.05);
    else if (a.mp3) a.mp3.volume = n / 100;
  };

  // Devuelve true si quedó sonando; false si el navegador todavía no lo permite
  const iniciar = async () => {
    const a = audio.current;
    if (cancion) {
      if (!a.mp3) {
        a.mp3 = new Audio(cancion);
        a.mp3.loop = true;
        if (asegurarCtx()) {
          try { a.ctx.createMediaElementSource(a.mp3).connect(a.master); } catch { a.mp3.volume = volRef.current / 100; }
        } else {
          a.mp3.volume = volRef.current / 100;
        }
      }
      // play() y resume() se piden en el mismo toque; después se espera a que ambos respondan
      const permiso = a.ctx?.resume?.()?.catch?.(() => {});
      try { await a.mp3.play(); } catch { setSonando(false); return false; }
      await Promise.race([permiso, new Promise((r) => setTimeout(r, 250))]);
      if (a.ctx && a.ctx.state !== "running") { a.mp3.pause(); return false; }
      setSonando(true);
      return true;
    }
    if (!asegurarCtx()) return false;
    // Sin permiso del navegador, resume() se queda esperando: no se espera más de un momento
    const ctx = a.ctx;
    await Promise.race([ctx.resume?.()?.catch?.(() => {}), new Promise((r) => setTimeout(r, 250))]);
    if (a.ctx !== ctx || ctx.state !== "running") return false;
    if (a.timer) return true;
    a.siguiente = a.ctx.currentTime + 0.1;
    const ciclo = () => {
      // Se programa la siguiente vuelta un poco antes de que termine la actual
      if (a.siguiente - a.ctx.currentTime < 3) a.siguiente += programarVuelta(a.ctx, a.master, a.siguiente);
      a.timer = setTimeout(ciclo, 1000);
    };
    ciclo();
    setSonando(true);
    return true;
  };

  const detener = () => {
    const a = audio.current;
    if (a.mp3) {
      // La canción solo se pausa (se conserva su conexión de volumen)
      a.mp3.pause();
      setSonando(false);
      return;
    }
    clearTimeout(a.timer);
    a.timer = null;
    // Se cierra el contexto para cortar las notas ya programadas
    a.ctx?.close?.().catch(() => {});
    a.ctx = null;
    setSonando(false);
  };

  // Intenta sonar al entrar; si el navegador no deja, lo hace con el primer toque en la página
  useEffect(() => {
    if (!activo || silencio || !revisado) return undefined;
    const eventos = ["click", "pointerup", "touchend", "keydown"];
    const quitar = () => eventos.forEach((ev) => window.removeEventListener(ev, alTocar));
    const probar = () => iniciar().then((ok) => { if (ok) quitar(); });
    function alTocar(e) {
      if (e.target?.closest?.(".musica-nav")) return;
      probar();
    }
    eventos.forEach((ev) => window.addEventListener(ev, alTocar, { passive: true }));
    probar();
    return quitar;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, silencio, revisado]);

  useEffect(() => () => {
    const a = audio.current;
    a.mp3?.pause();
    clearTimeout(a.timer);
    a.ctx?.close?.().catch(() => {});
  }, []);

  if (!activo) return null;

  const alternar = () => {
    if (sonando && !abierta) {
      // Con la barra escondida, el primer toque solo la muestra
      setAbierta(true);
      return;
    }
    setAbierta(true);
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
        .musica-nav { position: fixed; left: 16px; bottom: 20px; z-index: 1600; display: flex; align-items: center; gap: 0;
          border-radius: 999px; background: rgba(255,255,255,.96); box-shadow: 0 8px 22px rgba(15,23,42,.18); }
        .musica-nav-vol { display: flex; align-items: center; gap: 8px; padding: 0 14px 0 10px; color: #991b1b; font-size: 1rem; }
        .musica-nav-vol input { width: 110px; accent-color: #dc2626; cursor: pointer; }
        .musica-nav-vol span { font-size: 12px; font-weight: 700; color: #475569; min-width: 32px; text-align: right; }
        .musica-nav-ondas { position: relative; display: flex; flex-shrink: 0; border-radius: 50%; }
        .musica-nav-ondas > span { position: absolute; inset: 0; border-radius: 50%; border: 3px solid #f87171;
          pointer-events: none; opacity: 0; animation: musicaOnda 2.1s ease-out infinite; }
        .musica-nav-ondas > span:nth-of-type(2) { animation-delay: .7s; }
        .musica-nav-ondas > span:nth-of-type(3) { animation-delay: 1.4s; }
        @keyframes musicaOnda { 0% { transform: scale(1); opacity: .9; } 100% { transform: scale(2.1); opacity: 0; } }
        .musica-nav-btn { position: relative; flex-shrink: 0; width: 48px; height: 48px; border-radius: 50%;
          border: 2px solid rgba(255,255,255,.85); background: linear-gradient(135deg,#dc2626,#991b1b); color: #fff; font-size: 1.25rem;
          display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 8px 22px rgba(153,27,27,.4); }
        .musica-nav-btn.on i { animation: musicaLatido 1.1s ease-in-out infinite; }
        .musica-nav-btn:focus-visible { outline: 3px solid #fde68a; outline-offset: 2px; }
        @keyframes musicaLatido { 0%,100% { transform: scale(1) rotate(0); } 50% { transform: scale(1.12) rotate(-8deg); } }
        @media (prefers-reduced-motion: reduce) { .musica-nav-btn.on i, .musica-nav-ondas > span { animation: none; } }
      `}</style>
      <div className="musica-nav" ref={cajaRef} onPointerEnter={(e) => { if (e.pointerType === "mouse") setAbierta(true); }}>
        <span className="musica-nav-ondas">
          {sonando && <><span /><span /><span /></>}
          <button type="button" className={`musica-nav-btn ${sonando ? "on" : ""}`} onClick={alternar}
            title={!sonando ? "Escuchar música navideña" : abierta ? "Silenciar música navideña" : "Volumen de la música"}
            aria-label={!sonando ? "Escuchar música navideña" : abierta ? "Silenciar música navideña" : "Volumen de la música"}>
            <i className={`bi ${sonando ? "bi-music-note-beamed" : "bi-volume-mute-fill"}`} />
          </button>
        </span>
        {sonando && abierta && (
          <label className="musica-nav-vol" title="Volumen de la música">
            <i className={`bi ${volumen === 0 ? "bi-volume-off-fill" : volumen < 50 ? "bi-volume-down-fill" : "bi-volume-up-fill"}`} />
            <input type="range" min="0" max="100" step="5" value={volumen}
              onChange={(e) => cambiarVolumen(e.target.value)} aria-label="Volumen de la música navideña" />
            <span>{volumen}%</span>
          </label>
        )}
      </div>
    </>
  );
}
