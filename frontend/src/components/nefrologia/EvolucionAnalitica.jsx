import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { seriesDe, estadoDe, textoRango } from "../../utils/serieAnalitica";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, LabelList, ReferenceArea, ReferenceLine } from "recharts";

/**
 * Evolución de los exámenes de la hoja analítica: cómo se comporta cada parámetro
 * entre una fecha y otra (gráfica con el rango normal, cambio contra la visita anterior y resumen).
 * Los exámenes dobles (Na/K, BUN/Cr…) se separan en una serie por parte.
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

export function EtiquetaEstado({ estado, chico = false }) {
  if (!estado) return null;
  const alto = estado === "alto";
  return (
    <span style={{
      background: alto ? "#fee2e2" : "#dbeafe", color: alto ? "#b91c1c" : "#1d4ed8",
      borderRadius: 999, padding: chico ? "0 6px" : "1px 8px", fontSize: chico ? 10 : 11.5, fontWeight: 700, whiteSpace: "nowrap",
    }}>
      {alto ? "↑ Alto" : "↓ Bajo"}
    </span>
  );
}

function Mini({ serie }) {
  const vals = serie.map((s) => s.valor);
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = 48, H = 16;
  if (serie.length < 2) return <i className="bi bi-graph-up" style={{ color: COLOR, fontSize: 12 }} />;
  const pts = serie.map((s, i) => `${(i / (serie.length - 1)) * W},${max === min ? H / 2 : H - ((s.valor - min) / (max - min)) * H}`).join(" ");
  return (
    <svg width={W} height={H + 2} style={{ overflow: "visible", flexShrink: 0 }}>
      <polyline points={pts} fill="none" stroke={COLOR} strokeWidth="1.6" />
    </svg>
  );
}

/** Mini gráfica + cambio contra la visita anterior (va en la fila de la tabla); una línea por parte */
export function Tendencia({ param, columnas, onClick }) {
  const series = seriesDe(param, columnas).filter((s) => s.serie.length);
  if (!series.length) return <span className="text-muted" style={{ fontSize: 11 }}>—</span>;
  return (
    <button type="button" onClick={onClick} title="Ver evolución" className="btn btn-sm p-0 border-0 bg-transparent d-flex flex-column gap-1 align-items-start mx-auto">
      {series.map((s) => {
        const n = s.serie.length;
        return (
          <span key={s.key} className="d-flex align-items-center gap-1" style={{ whiteSpace: "nowrap" }}>
            {series.length > 1 && <span style={{ fontSize: 10, color: "#64748b", minWidth: 18, textAlign: "left" }}>{s.nombre}</span>}
            <Mini serie={s.serie} />
            {n > 1 ? <Cambio de={s.serie[n - 2].valor} a={s.serie[n - 1].valor} chico /> : <span style={{ fontSize: 11, color: "#64748b" }}>1 valor</span>}
          </span>
        );
      })}
    </button>
  );
}

export function ModalEvolucion({ parametros, columnas, inicialId = null, onClose }) {
  const conDatos = useMemo(
    () => parametros.flatMap((p) => seriesDe(p, columnas)).filter((s) => s.serie.length > 0),
    [parametros, columnas]);
  const [selKey, setSelKey] = useState(inicialId ? (conDatos.find((s) => s.key.startsWith(`${inicialId}:`))?.key ?? null) : null);
  const sel = conDatos.find((s) => s.key === selKey) || null;

  // Resumen: primero los que hoy están fuera de rango, luego los que más cambiaron
  const resumen = useMemo(() => conDatos
    .map((s) => {
      const a = s.serie[0], b = s.serie[s.serie.length - 1];
      return { ...s, primero: a, ultimo: b, cambio: s.serie.length > 1 ? pct(a.valor, b.valor) : null, estado: estadoDe(b.valor, s.rango) };
    })
    .sort((x, y) => (Number(!!y.estado) - Number(!!x.estado)) || (Math.abs(y.cambio ?? 0) - Math.abs(x.cambio ?? 0))), [conDatos]);
  const fuera = resumen.filter((s) => s.estado).length;

  const datos = sel ? sel.serie.map((s) => ({ ...s, f: dayjs(s.fecha).format("DD/MM/YY") })) : [];
  const ini = datos[0], fin = datos[datos.length - 1];
  const meses = ini && fin ? Math.max(dayjs(fin.fecha).diff(dayjs(ini.fecha), "month"), 0) : 0;
  const r = sel?.rango;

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
              <select className="form-select form-select-sm mb-3" value={selKey ?? ""} onChange={(e) => setSelKey(e.target.value || null)}>
                <option value="">Resumen de todos los exámenes</option>
                {conDatos.map((s) => <option key={s.key} value={s.key}>{s.nombre}{s.unidad ? ` (${s.unidad})` : ""} · {s.serie.length} valor{s.serie.length === 1 ? "" : "es"}</option>)}
              </select>

              {!sel ? (
                <>
                  {fuera > 0 && (
                    <div className="mb-2" style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", borderRadius: 10, padding: "6px 10px", fontSize: 13 }}>
                      <i className="bi bi-exclamation-triangle me-1" />{fuera} {fuera === 1 ? "examen" : "exámenes"} con el último valor fuera del rango normal.
                    </div>
                  )}
                  <div className="text-muted mb-2" style={{ fontSize: 12 }}>Del primer al último valor anotado. Toque uno para ver su gráfica.</div>
                  {resumen.map((s) => (
                    <button key={s.key} type="button" onClick={() => setSelKey(s.key)}
                      className="w-100 text-start d-flex align-items-center gap-2 flex-wrap py-2 px-2 border-0 bg-transparent"
                      style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <span style={{ flex: "1 1 150px", fontWeight: 600, color: "#1e293b" }}>
                        {s.nombre}{s.unidad ? <span className="text-muted fw-normal"> ({s.unidad})</span> : ""}
                        {s.rango && <span className="text-muted fw-normal" style={{ fontSize: 11 }}> · normal {textoRango(s.rango)}</span>}
                      </span>
                      <span style={{ fontSize: 13, color: "#475569", whiteSpace: "nowrap" }}>
                        {s.serie.length > 1 && <>{fmt(s.primero.valor)} <span className="text-muted" style={{ fontSize: 11 }}>{dayjs(s.primero.fecha).format("MM/YY")}</span>{" → "}</>}
                        <strong>{fmt(s.ultimo.valor)}</strong> <span className="text-muted" style={{ fontSize: 11 }}>{dayjs(s.ultimo.fecha).format("MM/YY")}</span>
                      </span>
                      <EtiquetaEstado estado={s.estado} />
                      {s.serie.length > 1 && <Cambio de={s.primero.valor} a={s.ultimo.valor} />}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <div className="mb-2" style={{ background: "#ecfeff", border: "1px solid #a5f3fc", borderRadius: 10, padding: "8px 12px", fontSize: 13.5 }}>
                    <strong>{sel.nombre}</strong>
                    {datos.length > 1
                      ? <>: de {fmt(ini.valor)} ({ini.f}) a <strong>{fmt(fin.valor)}</strong> ({fin.f}){meses > 0 ? ` en ${meses} mes${meses === 1 ? "" : "es"}` : ""} · <Cambio de={ini.valor} a={fin.valor} /></>
                      : <>: {fmt(fin.valor)} ({fin.f})</>}
                    {" "}<EtiquetaEstado estado={estadoDe(fin.valor, r)} />
                    <div className="text-muted" style={{ fontSize: 12 }}>
                      {r ? <>Rango normal: <strong>{textoRango(r)}</strong>{sel.unidad ? ` ${sel.unidad}` : ""} (franja verde)</> : "Sin rango normal. Se puede poner en «Editar parámetros»."}
                    </div>
                  </div>
                  <div style={{ width: "100%", height: 260 }}>
                    <ResponsiveContainer>
                      <LineChart data={datos} margin={{ top: 22, right: 18, left: -8, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="f" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
                        {r && r.min !== null && r.max !== null && <ReferenceArea y1={r.min} y2={r.max} fill="#22c55e" fillOpacity={0.12} ifOverflow="extendDomain" />}
                        {r && r.max !== null && <ReferenceLine y={r.max} stroke="#16a34a" strokeDasharray="4 3" ifOverflow="extendDomain" />}
                        {r && r.min !== null && <ReferenceLine y={r.min} stroke="#16a34a" strokeDasharray="4 3" ifOverflow="extendDomain" />}
                        <Tooltip formatter={(v) => [`${v}${sel.unidad ? ` ${sel.unidad}` : ""}`, sel.nombre]} />
                        <Line type="monotone" dataKey="valor" stroke={COLOR} strokeWidth={2.5} isAnimationActive={false}
                          dot={(props) => {
                            const e = estadoDe(props.payload.valor, r);
                            return <circle key={props.index} cx={props.cx} cy={props.cy} r={4.5} fill={e === "alto" ? SUBE : e === "bajo" ? BAJA : "#fff"} stroke={e ? "#fff" : COLOR} strokeWidth={2} />;
                          }}>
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
                          <td style={{ fontWeight: 600 }}>{fmt(d.valor)}{sel.unidad ? ` ${sel.unidad}` : ""} <EtiquetaEstado estado={estadoDe(d.valor, r)} chico /></td>
                          <td>{i === 0 ? <span className="text-muted">—</span> : <Cambio de={datos[i - 1].valor} a={d.valor} />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button className="btn btn-sm btn-link px-0 mt-2" onClick={() => setSelKey(null)}>← Ver resumen de todos</button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
