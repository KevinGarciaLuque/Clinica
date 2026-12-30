// Datos clínicos del odontograma ilustrado.
// Todo lo nuevo se guarda como campos ADICIONALES dentro de cada diente, así lo que ya
// estaba guardado ({ v, p, m, d, o, ausente, nota }) sigue funcionando igual.
//   estado:    'presente' | 'ausente' | 'por_extraer' | 'sin_erupcionar' | 'incluido'
//   raiz:      'sana' | 'endodoncia' | 'lesion_periapical' | 'resto_radicular' | 'implante' | 'reabsorcion'
//   icdas:     { o: 3, v: 2, ... }  código ICDAS (0–6) de cada superficie con caries
//   movilidad: 0–3 · recesion / bolsa: milímetros · sangrado: true/false
//   dx:        [{ c: 'K02.1', d: 'Caries de la dentina' }]
import { CONDITIONS, esTemporal } from "./constantes_odontologia";

export const SUPERFICIES = ["v", "p", "m", "d", "o"];

export const SUPERFICIE_CORTA = { v: "Vestibular", p: "Palatino / Lingual", m: "Mesial", d: "Distal", o: "Oclusal / Incisal" };

// Condiciones que afectan a toda la pieza: al marcarlas se aplican a las 5 superficies
export const CONDICIONES_PIEZA = ["corona", "extraccion", "implante", "puente", "endodoncia"];

export const ESTADOS = [
  { id: "presente",       label: "Presente",       icon: "bi-check-circle",   color: "#16a34a" },
  { id: "ausente",        label: "Ausente",        icon: "bi-dash-circle",    color: "#64748b" },
  { id: "por_extraer",    label: "Por extraer",    icon: "bi-x-circle",       color: "#dc2626" },
  { id: "sin_erupcionar", label: "Sin erupcionar", icon: "bi-arrow-down-circle", color: "#0284c7" },
  { id: "incluido",       label: "Incluido",       icon: "bi-box-arrow-in-down", color: "#7c3aed" },
];

export const RAICES = [
  { id: "sana",              label: "Sana",                     color: "#16a34a" },
  { id: "endodoncia",        label: "Endodoncia",               color: "#ea580c" },
  { id: "lesion_periapical", label: "Lesión periapical",        color: "#b91c1c" },
  { id: "resto_radicular",   label: "Resto radicular",          color: "#92400e" },
  { id: "reabsorcion",       label: "Reabsorción",              color: "#7c3aed" },
  { id: "implante",          label: "Implante",                 color: "#475569" },
];

export const ICDAS = [
  { c: 0, d: "Sano" },
  { c: 1, d: "Primer cambio visual en esmalte (visto en seco)" },
  { c: 2, d: "Cambio visual definido en esmalte" },
  { c: 3, d: "Ruptura localizada del esmalte" },
  { c: 4, d: "Sombra oscura subyacente de dentina" },
  { c: 5, d: "Cavidad evidente con dentina visible" },
  { c: 6, d: "Cavidad extensa con dentina visible" },
];

const POS_PERM = ["", "Incisivo central", "Incisivo lateral", "Canino", "Primer premolar", "Segundo premolar", "Primer molar", "Segundo molar", "Tercer molar"];
const POS_TEMP = ["", "Incisivo central", "Incisivo lateral", "Canino", "Primer molar", "Segundo molar"];
const CUADRANTE = { 1: "superior derecho", 2: "superior izquierdo", 3: "inferior izquierdo", 4: "inferior derecho" };

export function nombreDiente(num) {
  const n = Number(num);
  const q = Math.floor(n / 10), p = n % 10;
  const temporal = q >= 5;
  const pos = (temporal ? POS_TEMP : POS_PERM)[p] || "Pieza";
  return `${pos} ${CUADRANTE[temporal ? q - 4 : q] || ""}${temporal ? " (temporal)" : ""}`.trim();
}

export const esSuperior = (num) => [1, 2, 5, 6].includes(Math.floor(Number(num) / 10));
// Lado derecho del paciente = izquierda de la pantalla (cuadrantes 1, 4, 5, 8)
export const ladoDerecho = (num) => [1, 4, 5, 8].includes(Math.floor(Number(num) / 10));

export function estadoDe(t) {
  if (!t) return "presente";
  if (t.ausente) return "ausente";
  return t.estado && t.estado !== "ausente" ? t.estado : "presente";
}

export function tieneCond(t, cond) {
  return !!t && SUPERFICIES.some((s) => t[s] === cond);
}

export function raizDe(t) {
  if (!t) return "sana";
  if (t.raiz) return t.raiz;
  if (tieneCond(t, "implante")) return "implante";
  if (tieneCond(t, "endodoncia")) return "endodoncia";
  return "sana";
}

// ¿El diente tiene algo registrado?
export function tieneHallazgos(t) {
  if (!t) return false;
  return estadoDe(t) !== "presente" || SUPERFICIES.some((s) => t[s] && t[s] !== "sano") ||
    (t.raiz && t.raiz !== "sana") || Number(t.movilidad) > 0 || Number(t.recesion) > 0 ||
    Number(t.bolsa) > 3 || !!t.sangrado || (Array.isArray(t.dx) && t.dx.length > 0) || !!(t.nota || "").trim();
}

// Texto breve de las superficies afectadas: «Caries ICDAS 3 (O, M) · Obturación (V)»
export function resumenSuperficies(t) {
  if (!t) return "";
  const grupos = {};
  for (const s of SUPERFICIES) {
    const c = t[s];
    if (!c || c === "sano") continue;
    const k = c === "caries" && t.icdas?.[s] != null ? `caries|${t.icdas[s]}` : c;
    (grupos[k] = grupos[k] || []).push(s.toUpperCase());
  }
  return Object.entries(grupos).map(([k, sup]) => {
    const [c, icdas] = k.split("|");
    return `${CONDITIONS[c]?.label || c}${icdas != null ? ` ICDAS ${icdas}` : ""} (${sup.join(", ")})`;
  }).join(" · ");
}

// Índices CPO-D (permanentes) y ceo-d (temporales)
export function indicesCaries(value = {}) {
  const r = { C: 0, P: 0, O: 0, c: 0, e: 0, o: 0 };
  for (const [num, t] of Object.entries(value || {})) {
    if (!t) continue;
    const temp = esTemporal(num);
    const est = estadoDe(t);
    const caries = tieneCond(t, "caries");
    const obt = tieneCond(t, "obturacion") || tieneCond(t, "corona");
    if (temp) {
      if (est === "por_extraer" || tieneCond(t, "extraccion")) r.e++;
      else if (caries) r.c++;
      else if (obt) r.o++;
    } else {
      if (est === "ausente" || est === "por_extraer" || tieneCond(t, "extraccion")) r.P++;
      else if (caries) r.C++;
      else if (obt) r.O++;
    }
  }
  return { ...r, cpod: r.C + r.P + r.O, ceod: r.c + r.e + r.o };
}
