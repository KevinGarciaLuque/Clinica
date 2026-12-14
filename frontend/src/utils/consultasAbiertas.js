// Consultas abiertas en este equipo (la barra de abajo) y borradores de formularios sin guardar.
const EVENTO = "consultas-abiertas";
const VIGENCIA_LISTA = 24 * 3600 * 1000;
const VIGENCIA_BORRADOR = 2 * 24 * 3600 * 1000;
const COLORES = ["#2563eb", "#16a34a", "#d97706", "#db2777", "#7c3aed", "#0d9488", "#dc2626", "#4f46e5"];

export const colorPaciente = (id) => COLORES[(Number(id) || 0) % COLORES.length];

const clave = (uid) => `consultas_abiertas:${uid}`;

export function leerConsultas(uid) {
  try {
    const lista = JSON.parse(localStorage.getItem(clave(uid)) || "[]");
    return lista.filter((c) => Date.now() - c.t < VIGENCIA_LISTA);
  } catch { return []; }
}

function escribir(uid, lista) {
  try { localStorage.setItem(clave(uid), JSON.stringify(lista)); } catch { /* almacenamiento lleno */ }
  window.dispatchEvent(new Event(EVENTO));
}

/** Agrega o actualiza una consulta sin cambiarla de lugar en la barra */
export function anotarConsulta(uid, datos) {
  const lista = leerConsultas(uid);
  const i = lista.findIndex((c) => c.k === datos.k);
  const item = { ...(i >= 0 ? lista[i] : {}), ...datos, t: Date.now() };
  if (i >= 0) lista[i] = item; else lista.push(item);
  escribir(uid, lista);
}

export function quitarConsulta(uid, k) {
  escribir(uid, leerConsultas(uid).filter((c) => c.k !== k));
}

export function suscribirConsultas(fn) {
  window.addEventListener(EVENTO, fn);
  window.addEventListener("storage", fn);
  return () => { window.removeEventListener(EVENTO, fn); window.removeEventListener("storage", fn); };
}

export function rutaConsulta(c) {
  const q = new URLSearchParams({ paciente_id: c.pacId });
  if (c.citaId) q.set("cita_id", c.citaId);
  else if (c.hid) q.set("historia_id", c.hid);
  return `/consulta-medica?${q}`;
}

// ── Formularios a medio llenar (receta, estudios): se quedan en este equipo ──
export function leerBorrador(k) {
  if (!k) return null;
  try {
    const d = JSON.parse(localStorage.getItem(k) || "null");
    return d && Date.now() - d.t < VIGENCIA_BORRADOR ? d : null;
  } catch { return null; }
}

export function guardarBorrador(k, datos) {
  if (!k) return;
  try {
    if (datos) localStorage.setItem(k, JSON.stringify({ ...datos, t: Date.now() }));
    else localStorage.removeItem(k);
  } catch { /* almacenamiento lleno */ }
}
