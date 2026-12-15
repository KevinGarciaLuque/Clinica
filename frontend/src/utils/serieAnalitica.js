/** Número de un valor de laboratorio escrito a mano ("0,9", "1.2 mg/dL", "<0.5"…); null si no tiene */
export const numeroDe = (v) => {
  if (v === null || v === undefined) return null;
  const m = String(v).replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** Valores numéricos de un parámetro de la hoja analítica, en orden de fecha */
export function serieDe(param, columnas) {
  return columnas
    .map((c) => ({ fecha: c.fecha?.split("T")[0], valor: numeroDe((c.valores || {})[param.id]), texto: (c.valores || {})[param.id] }))
    .filter((x) => x.valor !== null);
}
