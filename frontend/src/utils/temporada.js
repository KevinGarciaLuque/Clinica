/**
 * Temporada navideña: 1 de diciembre al 7 de enero.
 * Se puede forzar con ?nieve=1 o apagar con ?nieve=0 en la dirección (para revisar cómo se ve).
 */
export function esTemporadaNavidad(fecha = new Date()) {
  try {
    const p = new URLSearchParams(window.location.search).get("nieve");
    if (p === "1") return true;
    if (p === "0") return false;
  } catch { /* sin parámetros */ }
  const m = fecha.getMonth();
  const d = fecha.getDate();
  return m === 11 || (m === 0 && d <= 7);
}
