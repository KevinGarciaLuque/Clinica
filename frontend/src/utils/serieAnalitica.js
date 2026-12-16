/** Número de un valor de laboratorio escrito a mano ("0,9", "1.2 mg/dL", "<0.5"…); null si no tiene */
export const numeroDe = (v) => {
  if (v === null || v === undefined) return null;
  const m = String(v).replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** Casillas donde la "/" es parte de un índice y no separa dos datos */
const CON_INDICE = {
  "cau/ca/cr": ["CaU", "Ca/Cr"],
  "au/au/cr": ["AU", "AU/Cr"],
  "índice pr/cr": ["Índice Pr/Cr"],
};

/** Nombres de las partes de un examen doble ("Na/K" → ["Na","K"]); uno solo → [nombre] */
export const partesDe = (param) => {
  const fijo = CON_INDICE[String(param?.nombre || "").trim().toLowerCase().replace(/\s*\/\s*/g, "/")];
  if (fijo) return fijo;
  const ps = String(param?.nombre || "").split("/").map((x) => x.trim()).filter(Boolean);
  return ps.length > 1 ? ps : [String(param?.nombre || "").trim()];
};

/** Números de un valor según las partes del examen ("138/4.2" → [138, 4.2]) */
export const valoresDe = (valor, n) => {
  if (n <= 1) return [numeroDe(valor)];
  const ps = String(valor ?? "").split("/");
  return Array.from({ length: n }, (_, i) => numeroDe(ps[i]));
};

const n2 = (t) => Number(String(t).replace(",", "."));

/** Un rango escrito a mano: "0.3-0.7", "0,3 a 0,7", "<1", "hasta 1", ">60", "desde 60" → { min, max } */
export const rangoParte = (txt) => {
  const t = String(txt || "").trim().toLowerCase();
  if (!t) return null;
  let m = t.match(/(-?\d+(?:[.,]\d+)?)\s*(?:-|–|—|a|al)\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) { const a = n2(m[1]), b = n2(m[2]); return { min: Math.min(a, b), max: Math.max(a, b) }; }
  m = t.match(/^(?:<|≤|<=|hasta|menor a|menor de)\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) return { min: null, max: n2(m[1]) };
  m = t.match(/^(?:>|≥|>=|desde|mayor a|mayor de)\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) return { min: n2(m[1]), max: null };
  return null;
};

/** Rangos de un examen por parte ("135-145 / 3.5-5" → dos rangos) */
export const rangosDe = (param) => {
  const n = partesDe(param).length;
  const txt = String(param?.rango || "");
  if (!txt.trim()) return Array(n).fill(null);
  const ps = n > 1 ? txt.split("/") : [txt];
  return Array.from({ length: n }, (_, i) => rangoParte(ps[i]));
};

/** "alto" | "bajo" | null */
export const estadoDe = (v, r) => {
  if (v === null || v === undefined || !r) return null;
  if (r.max !== null && r.max !== undefined && v > r.max) return "alto";
  if (r.min !== null && r.min !== undefined && v < r.min) return "bajo";
  return null;
};

export const textoRango = (r) => (!r ? "" : r.min !== null && r.max !== null ? `${r.min}–${r.max}` : r.max !== null ? `≤ ${r.max}` : `≥ ${r.min}`);

/** Una serie por cada parte del examen: { key, nombre, rango, serie: [{ fecha, valor }] } */
export function seriesDe(param, columnas) {
  const nombres = partesDe(param);
  const rangos = rangosDe(param);
  return nombres.map((nombre, i) => ({
    key: `${param.id}:${i}`,
    nombre: nombres.length > 1 ? nombre : param.nombre,
    origen: nombres.length > 1 ? param.nombre : "",
    categoria: param.categoria || "Otros",
    unidad: nombres.length > 1 ? "" : (param.unidad || ""),
    rango: rangos[i],
    serie: columnas
      .map((c) => ({ fecha: c.fecha?.split("T")[0], valor: valoresDe((c.valores || {})[param.id], nombres.length)[i] }))
      .filter((x) => x.valor !== null && x.valor !== undefined),
  }));
}

/** Estado de una celda de la hoja: "alto" si alguna parte está alta, "bajo" si alguna está baja */
export function estadoCelda(param, valor) {
  const n = partesDe(param).length;
  const vs = valoresDe(valor, n);
  const rs = rangosDe(param);
  const es = vs.map((v, i) => estadoDe(v, rs[i]));
  return es.includes("alto") ? "alto" : es.includes("bajo") ? "bajo" : null;
}

/** Texto para la celda: "Alto (normal 0.3–0.7)" o, en los dobles, "Na bajo · K alto" */
export function detalleCelda(param, valor) {
  const nombres = partesDe(param);
  const vs = valoresDe(valor, nombres.length);
  const rs = rangosDe(param);
  const partes = vs.map((v, i) => ({ e: estadoDe(v, rs[i]), r: rs[i], n: nombres[i] })).filter((x) => x.e);
  if (!partes.length) return undefined;
  if (nombres.length === 1) return `${partes[0].e === "alto" ? "Alto" : "Bajo"} (normal ${textoRango(partes[0].r)})`;
  return partes.map((x) => `${x.n} ${x.e} (normal ${textoRango(x.r)})`).join(" · ");
}
