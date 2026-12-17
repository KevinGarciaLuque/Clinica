// Hoja de evolución: utilidades (fecha local de la clínica e impresión)
import dayjs from "dayjs";
import { ahoraCorregido, zonaActual } from "./zonaClinica";
import { nombreMedico } from "./medico";

export const SIGNOS_NOTA = [
  { key: "pa", label: "P.A.", unit: "mmHg", ph: "120/80" },
  { key: "fc", label: "F.C.", unit: "bpm", ph: "72" },
  { key: "fr", label: "F.R.", unit: "rpm", ph: "16" },
  { key: "temp", label: "Temp.", unit: "°C", ph: "36.5" },
  { key: "spo2", label: "SpO₂", unit: "%", ph: "98" },
  { key: "peso", label: "Peso", unit: "kg", ph: "70" },
  { key: "talla", label: "Talla", unit: "cm", ph: "170" },
];

/** "YYYY-MM-DDTHH:mm" de ahora en la hora de la clínica (para <input type="datetime-local">) */
export function ahoraLocalInput() {
  const d = ahoraCorregido();
  const z = zonaActual();
  if (z) {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
        timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      }).formatToParts(d).map((x) => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
    } catch { /* zona no válida */ }
  }
  return dayjs(d).format("YYYY-MM-DDTHH:mm");
}

export const textoSignos = (s) => SIGNOS_NOTA.filter((f) => s?.[f.key]).map((f) => `${f.label} ${s[f.key]} ${f.unit}`);

const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Abre la hoja de evolución lista para imprimir */
export function imprimirHojaEvolucion({ paciente, consulta, notas }) {
  const ordenadas = [...notas].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const filas = ordenadas.map((n) => {
    const sig = textoSignos(n.signos);
    return `<tr>
      <td class="f"><b>${dayjs(n.fecha).format("DD/MM/YYYY")}</b><br>${dayjs(n.fecha).format("h:mm A")}</td>
      <td>
        ${sig.length ? `<div class="sig">${esc(sig.join(" · "))}</div>` : ""}
        <div class="txt">${esc(n.evolucion)}</div>
        ${n.indicaciones ? `<div class="ind"><b>Indicaciones:</b> ${esc(n.indicaciones)}</div>` : ""}
        <div class="med">${esc(nombreMedico(n))}${n.med_colegiatura ? ` · Col. ${esc(n.med_colegiatura)}` : ""}</div>
      </td>
    </tr>`;
  }).join("");
  const nom = paciente ? `${paciente.nombres || ""} ${paciente.apellidos || ""}`.trim() : "";
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Hoja de evolución — ${esc(nom)}</title>
<style>
  * { box-sizing: border-box; } body { font-family: Arial, sans-serif; font-size: 13px; color: #111; padding: 24px 32px; margin: 0; }
  h1 { font-size: 18px; color: #166ae8; margin: 0 0 4px; } .sub { color: #555; font-size: 12px; margin-bottom: 14px; }
  .pac { background: #f4f6fb; border-radius: 6px; padding: 10px 14px; margin-bottom: 14px; font-size: 12px; }
  .pac b { font-size: 14px; } table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; color: #166ae8; border-bottom: 2px solid #166ae8; padding: 6px; }
  td { border-bottom: 1px solid #dde3f5; padding: 10px 6px; vertical-align: top; } td.f { width: 110px; white-space: nowrap; }
  .txt { white-space: pre-wrap; line-height: 1.5; } .sig { color: #334155; font-size: 12px; margin-bottom: 4px; }
  .ind { margin-top: 6px; white-space: pre-wrap; } .med { margin-top: 6px; color: #555; font-size: 11px; font-style: italic; }
  @media print { body { padding: 12px 20px; } tr { page-break-inside: avoid; } }
</style></head><body>
  <h1>Hoja de evolución</h1>
  <div class="sub">${consulta ? `Seguimiento de la consulta del ${dayjs(consulta.creado_en).format("DD/MM/YYYY")}${consulta.diagnostico_cie ? ` · ${esc(consulta.diagnostico_cie)} ${esc(consulta.diagnostico_desc || "")}` : ""}` : "Notas de evolución del paciente"}</div>
  <div class="pac"><b>${esc(nom)}</b>${paciente?.dni ? ` · DNI ${esc(paciente.dni)}` : ""}${paciente?.fecha_nacimiento ? ` · Nac. ${dayjs(String(paciente.fecha_nacimiento).slice(0, 10)).format("DD/MM/YYYY")}` : ""}</div>
  <table><thead><tr><th>Fecha</th><th>Evolución</th></tr></thead><tbody>${filas}</tbody></table>
  <script>window.onload = () => setTimeout(() => window.print(), 300);</script>
</body></html>`;
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open(); w.document.write(html); w.document.close();
  return true;
}
