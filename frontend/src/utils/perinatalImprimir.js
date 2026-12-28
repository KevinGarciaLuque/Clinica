// Impresión de la Historia Clínica Perinatal CLAP/SMR – OPS/OMS (2 páginas, carta)
import {
  SECCIONES, CAMPOS_CONTROL, CAMPOS_PUERPERIO, ATALAH, enAlerta, textoValor, fumEfectiva, fppDe,
  edadGestacional, edadEn, imc, estadoNutricional,
} from "./perinatal";

const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "");

/** Celda «etiqueta: valor», en amarillo si es alerta */
function celda(campo, v) {
  const alerta = enAlerta(campo, v);
  let valor;
  if (campo.t === "sn") {
    valor = `<span class="op${v === "si" ? " on" : ""}${alerta && v === "si" ? " al" : ""}">sí</span><span class="op${v === "no" ? " on" : ""}${alerta && v === "no" ? " al" : ""}">no</span>`;
  } else if (campo.t === "op") {
    valor = campo.op.map((o) => `<span class="op${v === o ? " on" : ""}${v === o && alerta ? " al" : ""}">${esc(o)}</span>`).join("");
  } else {
    valor = `<span class="val${alerta ? " al" : ""}">${esc(textoValor(campo, v)) || "&nbsp;"}</span>`;
  }
  const ancho = campo.t === "area" || (campo.t === "op" && campo.op.length > 4) ? " full" : "";
  return `<div class="c${ancho}"><span class="l">${esc(campo.l)}</span>${valor}</div>`;
}

function bloque(sec, datos, extra = "", agregados = {}) {
  const d = { ...(datos[sec.id] || {}), ...agregados };
  const grupos = sec.grupos.map((g) => `
    <div class="g"><div class="gt">${esc(g.titulo)}</div>
      <div class="cs">${g.campos.map((c) => celda(c, d[c.k])).join("")}</div>
    </div>`).join("");
  return `<section><h2>${esc(sec.titulo.toUpperCase())}</h2>${extra}${grupos}</section>`;
}

function tablaControles(lista, campos, fum, conEg) {
  const filas = lista.map((c, i) => {
    const eg = conEg ? edadGestacional(fum, c.fecha) : null;
    const tds = campos.filter((f) => f.k !== "pa_d").map((f) => {
      if (f.k === "pa_s") {
        const al = enAlerta(f, c.datos?.pa_s) || enAlerta(campos.find((x) => x.k === "pa_d"), c.datos?.pa_d);
        const pa = c.datos?.pa_s || c.datos?.pa_d ? `${c.datos?.pa_s || "–"}/${c.datos?.pa_d || "–"}` : "";
        return `<td class="${al ? "al" : ""}">${esc(pa)}</td>`;
      }
      const v = c.datos?.[f.k];
      return `<td class="${enAlerta(f, v) ? "al" : ""}${f.t === "area" ? " izq" : ""}">${esc(textoValor(f, v))}</td>`;
    }).join("");
    return `<tr><td>${i + 1}</td><td>${fmt(c.fecha)}</td>${conEg ? `<td>${eg ? `${eg.sem}+${eg.dias}` : ""}</td>` : ""}${tds}</tr>`;
  }).join("");
  const vacias = Math.max(0, (conEg ? 7 : 3) - lista.length);
  const nCols = campos.length - 1 + (conEg ? 3 : 2);
  const relleno = Array.from({ length: vacias }, (_, i) => `<tr><td>${lista.length + i + 1}</td>${"<td></td>".repeat(nCols - 1)}</tr>`).join("");
  const cab = campos.filter((f) => f.k !== "pa_d").map((f) => `<th>${f.k === "pa_s" ? "P.A." : esc(f.c || f.l)}</th>`).join("");
  return `<table class="t"><thead><tr><th>#</th><th>Fecha</th>${conEg ? "<th>EG</th>" : ""}${cab}</tr></thead><tbody>${filas}${relleno}</tbody></table>`;
}

/** Gráfica IMC / semanas (Atalah) como SVG */
export function graficaImc(puntos) {
  const W = 640, H = 360, x0 = 40, y0 = 14, w = W - 60, h = H - 44;
  const X = (s) => x0 + ((s - 10) / 30) * w;
  const Y = (v) => y0 + ((40 - v) / 25) * h;
  let g = "";
  for (let s = 10; s <= 40; s++) g += `<line x1="${X(s)}" y1="${y0}" x2="${X(s)}" y2="${y0 + h}" stroke="${s % 5 ? "#e5e7eb" : "#94a3b8"}" stroke-width="${s % 5 ? 0.5 : 1}"/>`;
  for (let v = 15; v <= 40; v++) g += `<line x1="${x0}" y1="${Y(v)}" x2="${x0 + w}" y2="${Y(v)}" stroke="${v % 5 ? "#e5e7eb" : "#94a3b8"}" stroke-width="${v % 5 ? 0.5 : 1}"/>`;
  for (let s = 10; s <= 40; s += 5) g += `<text x="${X(s)}" y="${y0 + h + 14}" font-size="10" text-anchor="middle">${s}</text>`;
  for (let v = 15; v <= 40; v += 5) g += `<text x="${x0 - 6}" y="${Y(v) + 3}" font-size="10" text-anchor="end">${v}</text>`;
  const linea = (j, color) => `<polyline fill="none" stroke="${color}" stroke-width="1.6" points="${ATALAH.map((r) => `${X(r[0])},${Y(r[j])}`).join(" ")}"/>`;
  g += linea(1, "#dc2626") + linea(2, "#0f766e") + linea(3, "#dc2626");
  g += `<text x="${X(26)}" y="${Y(35.5)}" font-size="20" fill="#64748b">O</text><text x="${X(26)}" y="${Y(30.2)}" font-size="20" fill="#64748b">S</text>`;
  g += `<text x="${X(26)}" y="${Y(25.2)}" font-size="20" fill="#64748b">N</text><text x="${X(26)}" y="${Y(18.5)}" font-size="20" fill="#64748b">E</text>`;
  const pts = puntos.filter((p) => p.sem >= 10 && p.sem <= 40 && p.imc >= 15 && p.imc <= 40);
  if (pts.length > 1) g += `<polyline fill="none" stroke="#7c3aed" stroke-width="1.8" points="${pts.map((p) => `${X(p.sem)},${Y(p.imc)}`).join(" ")}"/>`;
  g += pts.map((p) => `<circle cx="${X(p.sem)}" cy="${Y(p.imc)}" r="4" fill="#7c3aed"/>`).join("");
  g += `<text x="${x0 + w / 2}" y="${H - 2}" font-size="11" text-anchor="middle" font-weight="bold">Semanas de gestación</text>`;
  g += `<text x="10" y="${y0 + h / 2}" font-size="11" font-weight="bold" transform="rotate(-90 10 ${y0 + h / 2})" text-anchor="middle">IMC</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:640px">${g}</svg>`;
}

export function imprimirHistoriaPerinatal({ paciente, embarazo, clinicaNombre, hoy }) {
  const datos = embarazo.datos || {};
  const fum = fumEfectiva(embarazo);
  const fpp = fppDe(fum);
  const edad = edadEn(paciente?.fecha_nacimiento, fum || hoy);
  const nom = `${paciente?.nombres || ""} ${paciente?.apellidos || ""}`.trim();
  const talla = datos.gestacion?.talla;
  const prenatales = (embarazo.controles || []).filter((c) => c.tipo === "PRENATAL");
  const puerperio = (embarazo.controles || []).filter((c) => c.tipo === "PUERPERIO");
  const sec = (id) => SECCIONES.find((s) => s.id === id);

  const ident = `
    <div class="cs">
      <div class="c full"><span class="l">Nombre</span><span class="val">${esc(nom)}</span></div>
      <div class="c"><span class="l">Identidad</span><span class="val">${esc(paciente?.dni || "")}</span></div>
      <div class="c"><span class="l">Fecha de nacimiento</span><span class="val">${fmt(paciente?.fecha_nacimiento)}</span></div>
      <div class="c"><span class="l">Edad (años)</span><span class="val${edad != null && (edad < 20 || edad > 35) ? " al" : ""}">${edad ?? ""}</span></div>
      <div class="c"><span class="l">Teléfono</span><span class="val">${esc(paciente?.telefono || "")}</span></div>
      <div class="c full"><span class="l">Dirección</span><span class="val">${esc([paciente?.direccion, paciente?.ciudad, paciente?.departamento].filter(Boolean).join(", "))}</span></div>
    </div>`;
  const resumenGest = `
    <div class="res">
      <span>FUM: <b>${fmt(fum) || "—"}</b></span><span>FPP: <b>${fmt(fpp) || "—"}</b></span>
      ${embarazo.estado === "ACTIVO" && fum && hoy ? `<span>EG hoy: <b>${edadGestacional(fum, hoy)?.texto || "—"}</b></span>` : ""}
      ${talla && datos.gestacion?.peso_anterior ? `<span>IMC pregestacional: <b>${imc(datos.gestacion.peso_anterior, talla) ?? "—"}</b></span>` : ""}
    </div>`;

  // Página 2: estado nutricional (hasta 10 controles con peso)
  const conPeso = prenatales.filter((c) => Number(c.datos?.peso) > 0).slice(0, 10);
  const puntos = conPeso.map((c) => {
    const eg = edadGestacional(fum, c.fecha);
    return { fecha: c.fecha, peso: Number(c.datos.peso), sem: eg ? eg.sem + eg.dias / 7 : null, imc: imc(c.datos.peso, talla) };
  });
  const colsNut = Array.from({ length: 10 }, (_, i) => puntos[i]);
  const ganancia = (i) => {
    if (i === 0 || !colsNut[i] || !colsNut[i - 1]) return "";
    const dias = (Date.parse(colsNut[i].fecha) - Date.parse(colsNut[i - 1].fecha)) / 86400000;
    if (dias <= 0) return "";
    return `${((colsNut[i].peso - colsNut[i - 1].peso) / dias * 30).toFixed(1)} kg`;
  };
  const tablaNut = `
    <table class="t nut"><thead><tr><th>CONTROLES</th>${colsNut.map((_, i) => `<th>Control ${i + 1}</th>`).join("")}</tr></thead><tbody>
      <tr><th>Fecha</th>${colsNut.map((p) => `<td>${p ? fmt(p.fecha) : ""}</td>`).join("")}</tr>
      <tr><th>Peso</th>${colsNut.map((p) => `<td>${p ? p.peso : ""}</td>`).join("")}</tr>
      <tr><th>IMC</th>${colsNut.map((p) => {
        const est = p && p.sem != null ? estadoNutricional(p.imc, p.sem) : null;
        return `<td class="${est && est.clave !== "N" ? "al" : ""}">${p?.imc ?? ""}${est ? ` ${est.clave}` : ""}</td>`;
      }).join("")}</tr>
      <tr><th>Ganancia de peso por mes</th>${colsNut.map((_, i) => `<td>${ganancia(i)}</td>`).join("")}</tr>
    </tbody></table>`;
  const obs = (datos.nutricion_obs || []).filter((o) => o.texto || o.fecha);
  const filasObs = [...obs, ...Array.from({ length: Math.max(0, 8 - obs.length) }, () => ({}))]
    .map((o) => `<tr><td style="width:90px">${fmt(o.fecha)}</td><td class="izq">${esc(o.texto || "")}</td></tr>`).join("");

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Historia clínica perinatal — ${esc(nom)}</title>
<style>
  @page { size: letter; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, sans-serif; font-size: 9.5px; color: #111; margin: 0; padding: 12px; }
  .cab { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #111; padding-bottom: 4px; margin-bottom: 6px; }
  .cab h1 { font-size: 15px; margin: 0; letter-spacing: .5px; } .cab .cl { font-size: 10px; text-align: right; color: #333; }
  section { border: 1px solid #111; margin-bottom: 5px; page-break-inside: avoid; }
  h2 { background: #111; color: #fff; font-size: 10.5px; margin: 0; padding: 2px 6px; letter-spacing: .5px; }
  .g { padding: 3px 6px; border-top: 1px solid #d1d5db; } .g:first-of-type { border-top: 0; }
  .gt { font-weight: bold; font-size: 9px; text-transform: uppercase; color: #333; margin-bottom: 2px; }
  .cs { display: flex; flex-wrap: wrap; gap: 2px 10px; padding: 2px 6px; } .g .cs { padding: 0; }
  .c { display: inline-flex; align-items: center; gap: 3px; min-width: 150px; } .c.full { flex-basis: 100%; }
  .l { color: #374151; } .val { border-bottom: 1px solid #9ca3af; min-width: 50px; padding: 0 3px; font-weight: bold; }
  .op { border: 1px solid #9ca3af; border-radius: 8px; padding: 0 4px; color: #9ca3af; font-size: 8.5px; }
  .op.on { color: #111; border-color: #111; font-weight: bold; }
  .al { background: #fde047 !important; } .op.al { border-color: #a16207; }
  .res { display: flex; flex-wrap: wrap; gap: 14px; padding: 3px 6px; background: #f3f4f6; border-bottom: 1px solid #d1d5db; font-size: 10px; }
  .t { width: 100%; border-collapse: collapse; } .t th, .t td { border: 1px solid #9ca3af; padding: 2px 3px; text-align: center; font-size: 8.5px; }
  .t th { background: #f3f4f6; } .t td.izq { text-align: left; }
  .nut th:first-child { text-align: left; width: 110px; }
  .leyenda { font-size: 9px; color: #333; display: flex; gap: 14px; margin: 4px 0; }
  .pag2 { page-break-before: always; } .pag2 h1 { text-align: center; font-size: 15px; margin: 4px 0 8px; }
  .graf { display: flex; gap: 14px; align-items: flex-start; } .graf .box { border: 1.5px solid #111; border-radius: 10px; padding: 6px 10px; font-size: 10px; margin-bottom: 8px; }
  .cita { font-size: 8.5px; font-weight: bold; margin: 2px 0 8px; } .alerta-ley { font-size: 8.5px; margin-top: 2px; }
  .firma { margin-top: 16px; display: flex; justify-content: space-around; font-size: 9px; } .firma div { border-top: 1px solid #111; width: 200px; text-align: center; padding-top: 2px; }
  @media screen { body { max-width: 900px; margin: 0 auto; } }
</style></head><body>
  <div class="cab"><h1>HISTORIA CLÍNICA PERINATAL - CLAP/SMR - OPS/OMS</h1><div class="cl">${esc(clinicaNombre || "")}<br>Impreso ${fmt(hoy)}</div></div>
  <div class="alerta-ley"><span class="al" style="padding:0 6px">&nbsp;</span> El color amarillo significa ALERTA</div>
  <section><h2>IDENTIFICACIÓN</h2>${ident}${bloque(sec("identificacion"), datos).replace(/^<section><h2>[^<]*<\/h2>/, "").replace(/<\/section>$/, "")}</section>
  ${bloque(sec("antecedentes"), datos)}
  ${bloque(sec("gestacion"), datos, resumenGest, { fum: embarazo.fum || "" })}
  <section><h2>CONTROLES PRENATALES</h2>${tablaControles(prenatales, CAMPOS_CONTROL, fum, true)}</section>
  ${bloque(sec("parto"), datos)}
  ${bloque(sec("recien_nacido"), datos)}
  <section><h2>PUERPERIO</h2>${tablaControles(puerperio, CAMPOS_PUERPERIO, fum, false)}</section>
  ${bloque(sec("egreso"), datos)}
  <div class="firma"><div>Firma y sello del profesional</div></div>

  <div class="pag2">
    <h1>Estado nutricional de la gestante</h1>
    ${tablaNut}
    <div class="cita" style="margin-top:10px">Clasificación del estado nutricional de la embarazada según índice de masa corporal y edad gestacional</div>
    <div class="graf">
      <div style="flex:1">${graficaImc(puntos.filter((p) => p.sem != null && p.imc != null))}</div>
      <div>
        <div class="box"><b>Fórmula para el cálculo del IMC</b><br>Peso / talla²</div>
        <div class="box"><b>Talla de la gestante (en metros)</b><br>${talla ? (Number(talla) / 100).toFixed(2) : "______"}</div>
        <div class="box">O = Obesidad<br>S = Sobrepeso<br>N = Normal<br>E = Enflaquecida</div>
      </div>
    </div>
    <div class="cita">Atalah E. Propuesta de un nuevo estándar de evaluación nutricional en embarazadas. Rev Med Chile 1997; 125(2):1429-36.</div>
    <table class="t"><thead><tr><th>Fecha</th><th class="izq">Observaciones</th></tr></thead><tbody>${filasObs}</tbody></table>
  </div>
  <script>window.onload = () => setTimeout(() => window.print(), 400);</script>
</body></html>`;
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open(); w.document.write(html); w.document.close();
  return true;
}
