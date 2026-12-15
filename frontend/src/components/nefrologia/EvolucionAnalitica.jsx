import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { serieDe } from "../../utils/serieAnalitica";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, LabelList } from "recharts";

/**
 * Evolución de los exámenes de la hoja analítica: cómo se comporta cada parámetro
 * entre una fecha y otra (gráfica, cambio contra la visita anterior y resumen).
 */

const COLOR = "#0891b2";
const SUBE = "#dc2626";
const BAJA = "#2563eb";

const fmt = (n) => (n === null || n === undefined ? "—" : Number(n.toFixed(2)).toString());

const pct = (a, b) => (a ? ((b - a) / Math.abs(a)) * 100 : null);

function Cambio({ de, a, chico = false }) {
  if (de === null || a === null || de === undefined || a === undefined) return null;
  const d = a - de;
  const p = pct(de, a);
  if (Math.abs(d) < 1e-9) return <span style={{ color: "#64748b", fontSize: chico ? 11 : 13 }}>= igual</span>;
  const color = d > 0 ? SUBE : BAJA;
  return (
    <span style={{ color, fontWeight: 700, fontSize: chico ? 11 : 13, whiteSpace: "nowrap" }}>
      {d > 0 ? "▲" : "▼"} {d > 0 ? "+" : ""}{fmt(d)}{p !== null ? ` (${p > 0 ? "+" : ""}${Math.round(p)}%)` : ""}
    </span>
  );
}

/** Mini gráfica + cambio contra la visita anterior (va en la fila de la tabla) */
export function Tendencia({ serie, onClick }) {
  if (!serie.length) return <span className="text-muted" style={{ fontSize: 11 }}>—</span>;
  const vals = serie.map((s) => s.valor);
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = 56, H = 18;
  const pts = serie.length > 1
    ? serie.map((s, i) => `${(i / (serie.length - 1)) * W},${max === min ? H / 2 : H - ((s.valor - min) / (max - min)) * H}`).join(" ")
    : null;
  const n = serie.length;
  return (
    <button type="button" onClick={onClick} title="Ver evolución" className="btn btn-sm p-0 border-0 bg-transparent d-flex align-items-center gap-1" style={{ whiteSpace: "nowrap" }}>
      {pts ? (
        <svg width={W} height={H + 2} style={{ overflow: "visible" }}>
          <polyline points={pts} fill="none" stroke={COLOR} strokeWidth="1.6" />
        </svg>
      ) : <i className="bi bi-graph-up" style={{ color: COLOR }} />}
      {n > 1 ? <Cambio de={serie[n - 2].valor} a={serie[n - 1].valor} chico /> : <span style={{ fontSize: 11, color: "#64748b" }}>1 valor</span>}
    </button>
  );
}

export function ModalEvolucion({ parametros, columnas, inicialId = null, onClose }) {
  const conDatos = useMemo(
    () => parametros.map((p) => ({ ...p, serie: serieDe(p, columnas) })).filter((p) => p.serie.length > 0),
    [parametros, columnas]);
  const [selId, setSelId] = useState(inicialId);
  const sel = conDatos.find((p) => p.id === selId) || null;

  // Resumen: parámetros con 2 o más valores, ordenados por cuánto cambiaron
  const resumen = useMemo(() => conDatos
    .filter((p) => p.serie.length > 1)
    .map((p) => {
      const a = p.serie[0], b = p.serie[p.serie.length - 1];
      return { ...p, primero: a, ultimo: b, cambio: pct(a.valor, b.valor) };
    })
    .sort((x, y) => Math.abs(y.cambio ?? 0) - Math.abs(x.cambio ?? 0)), [conDatos]);

  const datos = sel ? sel.serie.map((s) => ({ ...s, f: dayjs(s.fecha).format("DD/MM/YY") })) : [];
  const ini = datos[0], fin = datos[datos.length - 1];
  const meses = ini && fin ? Math.max(dayjs(fin.fecha).diff(dayjs(ini.fecha), "month"), 0) : 0;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10600, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, overflowY: "auto" }}>
      <div style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 760, maxHeight: "92vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 60px rgba(0,0,0,.3)", overflow: "hidden" }}>
        <div className="d-flex align-items-center justify-content-between" style={{ padding: "12px 16px", borderBottom: "1px solid #a5f3fc" }}>
          <h6 className="mb-0" style={{ color: "#0e7490", fontWeight: 700 }}>
            <i className="bi bi-graph-up-arrow me-2" />Evolución de los exámenes
          </h6>
          <button className="btn-close" onClick={onClose} />
        </div>
        <div style={{ padding: 16, overflowY: "auto" }}>
          {!conDatos.length ? (
            <div className="text-center text-muted py-4">Todavía no hay valores anotados en la hoja.</div>
          ) : (
            <>
              <label className="form-label small fw-semibold mb-1">Examen</label>
              <select className="form-select form-select-sm mb-3" value={selId ?? ""} onChange={(e) => setSelId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Resumen de todos los exámenes</option>
                {conDatos.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.unidad ? ` (${p.unidad})` : ""} · {p.serie.length} valor{p.serie.length === 1 ? "" : "es"}</option>)}
              </select>

              {!sel ? (
                resumen.length === 0 ? (
                  <div className="text-muted small">Hace falta al menos dos fechas con valor para ver cómo cambia un examen.</div>
                ) : (
                  <>
                    <div className="text-muted mb-2" style={{ fontSize: 12 }}>Del primer al último valor anotado. Primero los que más cambiaron. Toque uno para ver su gráfica.</div>
                    {resumen.map((p) => (
                      <button key={p.id} type="button" onClick={() => setSelId(p.id)}
                        className="w-100 text-start d-flex align-items-center gap-2 flex-wrap py-2 px-2 border-0 bg-transparent"
                        style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <span style={{ flex: "1 1 150px", fontWeight: 600, color: "#1e293b" }}>{p.nombre}{p.unidad ? <span className="text-muted fw-normal"> ({p.unidad})</span> : ""}</span>
                        <span style={{ fontSize: 13, color: "#475569", whiteSpace: "nowrap" }}>
                          {fmt(p.primero.valor)} <span className="text-muted" style={{ fontSize: 11 }}>{dayjs(p.primero.fecha).format("MM/YY")}</span>
                          {" → "}
                          <strong>{fmt(p.ultimo.valor)}</strong> <span className="text-muted" style={{ fontSize: 11 }}>{dayjs(p.ultimo.fecha).format("MM/YY")}</span>
                        </span>
                        <Cambio de={p.primero.valor} a={p.ultimo.valor} />
                      </button>
                    ))}
                  </>
                )
              ) : (
                <>
                  {datos.length > 1 && (
                    <div className="mb-2" style={{ background: "#ecfeff", border: "1px solid #a5f3fc", borderRadius: 10, padding: "8px 12px", fontSize: 13.5 }}>
                      <strong>{sel.nombre}</strong>: de {fmt(ini.valor)} ({ini.f}) a <strong>{fmt(fin.valor)}</strong> ({fin.f})
                      {meses > 0 ? ` en ${meses} mes${meses === 1 ? "" : "es"}` : ""} · <Cambio de={ini.valor} a={fin.valor} />
                    </div>
                  )}
                  <div style={{ width: "100%", height: 260 }}>
                    <ResponsiveContainer>
                      <LineChart data={datos} margin={{ top: 22, right: 18, left: -8, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="f" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
                        <Tooltip formatter={(v) => [`${v}${sel.unidad ? ` ${sel.unidad}` : ""}`, sel.nombre]} />
                        <Line type="monotone" dataKey="valor" stroke={COLOR} strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false}>
                          <LabelList dataKey="valor" position="top" style={{ fontSize: 11, fill: "#0e7490", fontWeight: 700 }} />
                        </Line>
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <table className="table table-sm mt-2 mb-0" style={{ fontSize: 13 }}>
                    <thead><tr><th>Fecha</th><th>Valor</th><th>Cambio contra la anterior</th></tr></thead>
                    <tbody>
                      {datos.map((d, i) => (
                        <tr key={d.fecha + i}>
                          <td>{dayjs(d.fecha).format("DD/MM/YYYY")}</td>
                          <td style={{ fontWeight: 600 }}>{fmt(d.valor)}{sel.unidad ? ` ${sel.unidad}` : ""}</td>
                          <td>{i === 0 ? <span className="text-muted">—</span> : <Cambio de={datos[i - 1].valor} a={d.valor} />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button className="btn btn-sm btn-link px-0 mt-2" onClick={() => setSelId(null)}>← Ver resumen de todos</button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
