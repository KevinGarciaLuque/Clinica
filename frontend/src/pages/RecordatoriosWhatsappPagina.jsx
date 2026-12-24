import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import api from "../api/api";
import { useAuth } from "../auth/AuthContext";
import { Respuesta } from "../components/RecordatoriosWhatsapp";
import { horaCorta, useRecordatoriosWhatsapp } from "../utils/recordatoriosWhatsapp";

/**
 * Recordatorios por WhatsApp — panel de trabajo (opción del menú).
 * Tira de 7 días, resumen del día, lista de pacientes y estadísticas de los últimos 30 días.
 */

const VERDE = "#128c7e";
const VERDE_OSC = "#075e54";
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const partes = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };

const tarjeta = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, boxShadow: "0 1px 2px rgba(15,23,42,.04)" };

function Kpi({ icono, color, titulo, valor, detalle, progreso }) {
  return (
    <div className="h-100 p-3" style={tarjeta}>
      <div className="d-flex align-items-center gap-2 mb-1">
        <span style={{ width: 30, height: 30, borderRadius: 9, background: `${color}18`, color, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <i className={`bi ${icono}`} />
        </span>
        <span className="text-muted fw-semibold" style={{ fontSize: ".74rem", textTransform: "uppercase", letterSpacing: ".3px" }}>{titulo}</span>
      </div>
      <div className="fw-bold" style={{ fontSize: "1.55rem", lineHeight: 1.1, color: "#0f172a" }}>{valor}</div>
      {detalle && <div className="text-muted" style={{ fontSize: ".74rem" }}>{detalle}</div>}
      {progreso != null && (
        <div className="mt-2" style={{ height: 5, background: "#eef2f7", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: `${Math.min(100, progreso)}%`, height: "100%", background: color, transition: "width .4s" }} />
        </div>
      )}
    </div>
  );
}

function Anillo({ pct }) {
  const v = pct ?? 0;
  return (
    <div style={{ width: 104, height: 104, borderRadius: "50%", background: `conic-gradient(${VERDE} ${v * 3.6}deg, #e6efed 0deg)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <div style={{ width: 80, height: 80, borderRadius: "50%", background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div className="fw-bold" style={{ fontSize: "1.35rem", color: VERDE_OSC, lineHeight: 1 }}>{pct == null ? "—" : `${pct}%`}</div>
        <div className="text-muted" style={{ fontSize: ".62rem" }}>confirmación</div>
      </div>
    </div>
  );
}

function BarraAsistencia({ etiqueta, datos, color }) {
  return (
    <div className="mb-2">
      <div className="d-flex justify-content-between" style={{ fontSize: ".78rem" }}>
        <span className="fw-semibold">{etiqueta}</span>
        <span className="text-muted">{datos.pct == null ? "Sin datos" : `${datos.pct}% asistió · ${datos.total} citas`}</span>
      </div>
      <div style={{ height: 8, background: "#eef2f7", borderRadius: 5, overflow: "hidden", marginTop: 3 }}>
        <div style={{ width: `${datos.pct ?? 0}%`, height: "100%", background: color, transition: "width .4s" }} />
      </div>
    </div>
  );
}

export default function RecordatoriosWhatsappPagina() {
  const { modulos, user } = useAuth();
  const activo = user?.tipo === "SUPER_ADMIN" || modulos?.some((m) => m.clave === "whatsapp_recordatorios");
  if (modulos && modulos.length > 0 && !activo) return <Navigate to="/citas" replace />;
  return <Panel />;
}

function Panel() {
  const {
    hoy, fecha, cambiarFecha, datos, error, abierto, setAbierto, hayFiltro, soloMias, elegir,
    lista, pendientes, resumen, enviar, copiado, copiar, todas,
  } = useRecordatoriosWhatsapp();

  // Estadísticas (semana, últimos 30 días)
  const [stats, setStats] = useState(null);
  const cargarStats = useCallback(() => {
    api.get("/recordatorios-whatsapp/resumen", { params: { mias: soloMias ? 1 : 0 } })
      .then((r) => setStats(r.data))
      .catch(() => {});
  }, [soloMias]);
  useEffect(() => { cargarStats(); }, [cargarStats]);
  useEffect(() => {
    window.addEventListener("wa-recordatorios-cambio", cargarStats);
    return () => window.removeEventListener("wa-recordatorios-cambio", cargarStats);
  }, [cargarStats]);

  const cancelaron = lista.filter((c) => c.respuesta === "CANCELADA").length;
  const sinRespuesta = lista.filter((c) => c.enviado_en && !c.respuesta).length;
  const pctEnviados = resumen.total ? Math.round((resumen.enviados / resumen.total) * 100) : 0;
  const d = partes(fecha);
  const titulo = fecha === hoy ? "Hoy" : `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
  const proximoConCitas = stats?.semana?.find((s) => s.fecha > fecha && s.citas > 0);
  const p = stats?.periodo;
  const maxSerie = Math.max(1, ...(stats?.serie || []).map((s) => s.enviados));

  return (
    <div className="p-2 p-md-3" style={{ maxWidth: 1500, margin: "0 auto" }} data-panel-wa>
      {/* Encabezado */}
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <div className="d-flex align-items-center gap-3 flex-grow-1" style={{ minWidth: 0 }}>
        <span style={{ flexShrink: 0, width: 46, height: 46, borderRadius: 14, background: `linear-gradient(135deg, ${VERDE_OSC}, ${VERDE})`, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 22, boxShadow: "0 6px 16px -6px rgba(18,140,126,.6)" }}>
          <i className="bi bi-whatsapp" />
        </span>
        <div style={{ minWidth: 0 }}>
          <h4 className="fw-bold mb-0" style={{ color: "#0f172a" }}>Recordatorios por WhatsApp</h4>
          <div className="text-muted" style={{ fontSize: ".84rem" }}>Toque «Enviar»: WhatsApp se abre con el mensaje listo y el enlace para confirmar o cancelar.</div>
        </div>
        </div>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          {hayFiltro && (
            <div className="btn-group btn-group-sm" role="group" aria-label="Qué citas ver">
              {[[true, "Mis citas"], [false, "Todas"]].map(([v, l]) => (
                <button key={l} type="button" aria-pressed={soloMias === v} onClick={() => elegir(v)}
                  className={`btn ${soloMias === v ? "btn-success" : "btn-outline-success"}`}>{l}</button>
              ))}
            </div>
          )}
          <input type="date" className="form-control form-control-sm" style={{ width: 150 }} value={fecha} onChange={(e) => cambiarFecha(e.target.value)} aria-label="Elegir fecha" />
        </div>
      </div>

      {/* Próximos 7 días */}
      <div className="d-flex gap-2 mb-3 pb-1" style={{ overflowX: "auto" }}>
        {(stats?.semana || Array.from({ length: 7 }, () => null)).map((s, i) => {
          if (!s) return <div key={i} style={{ ...tarjeta, minWidth: 110, height: 86, flex: "1 0 110px", opacity: .5 }} />;
          const dd = partes(s.fecha);
          const sel = s.fecha === fecha;
          return (
            <button key={s.fecha} type="button" onClick={() => cambiarFecha(s.fecha)}
              style={{
                flex: "1 0 110px", minWidth: 110, textAlign: "left", padding: "10px 12px", borderRadius: 14, cursor: "pointer",
                border: sel ? `2px solid ${VERDE}` : "1px solid #e2e8f0", background: sel ? "#e8f6f3" : "#fff",
                boxShadow: sel ? "0 6px 16px -8px rgba(18,140,126,.5)" : "none", transition: "all .15s",
              }}>
              <div className="d-flex justify-content-between align-items-start">
                <div>
                  <div className="fw-semibold" style={{ fontSize: ".72rem", color: sel ? VERDE_OSC : "#64748b", textTransform: "uppercase" }}>
                    {i === 0 ? "Hoy" : i === 1 ? "Mañana" : DIAS[dd.getDay()]}
                  </div>
                  <div className="fw-bold" style={{ fontSize: "1.25rem", color: "#0f172a", lineHeight: 1.1 }}>{dd.getDate()} <span style={{ fontSize: ".75rem", color: "#94a3b8", fontWeight: 600 }}>{MESES[dd.getMonth()]}</span></div>
                </div>
                {s.pendientes > 0 && (
                  <span title="Por enviar" style={{ minWidth: 20, height: 20, borderRadius: 10, background: "#25d366", color: "#fff", fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "0 6px" }}>{s.pendientes}</span>
                )}
              </div>
              <div className="text-muted mt-1" style={{ fontSize: ".72rem" }}>
                {s.citas ? `${s.citas} ${s.citas === 1 ? "cita" : "citas"} · ${s.enviados} enviados` : "Sin citas"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Resumen del día */}
      <div className="row g-2 g-md-3 mb-3">
        <div className="col-6 col-md-4 col-xl"><Kpi icono="bi-calendar-check" color="#2563eb" titulo="Citas" valor={resumen.total} detalle={titulo} /></div>
        <div className="col-6 col-md-4 col-xl"><Kpi icono="bi-send-check" color={VERDE} titulo="Enviados" valor={`${resumen.enviados}/${resumen.total}`} detalle={`${pctEnviados}% del día`} progreso={pctEnviados} /></div>
        <div className="col-6 col-md-4 col-xl"><Kpi icono="bi-check-circle" color="#16a34a" titulo="Confirmaron" valor={resumen.confirmaron} detalle={resumen.total ? `${Math.round((resumen.confirmaron / resumen.total) * 100)}% de las citas` : "—"} /></div>
        <div className="col-6 col-md-4 col-xl"><Kpi icono="bi-x-circle" color="#dc2626" titulo="Cancelaron" valor={cancelaron} detalle="Horario liberado" /></div>
        <div className="col-12 col-md-4 col-xl"><Kpi icono="bi-hourglass-split" color="#d97706" titulo="Sin respuesta" valor={sinRespuesta} detalle={`${pendientes.length} por enviar`} /></div>
      </div>

      <div className="row g-3">
        {/* Lista de pacientes */}
        <div className="col-lg-8">
          <div style={tarjeta}>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2" style={{ borderBottom: "1px solid #eef2f7" }}>
              <div className="fw-bold" style={{ color: "#0f172a" }}>
                Pacientes · {titulo}
                <span className="text-muted fw-normal ms-2" style={{ fontSize: ".8rem" }}>{lista.length} {lista.length === 1 ? "cita" : "citas"}</span>
              </div>
              {pendientes.length > 0 && (
                <button className="btn btn-success btn-sm fw-semibold" onClick={() => enviar(pendientes[0])}>
                  <i className="bi bi-send-fill me-1" />Enviar al siguiente ({pendientes.length})
                </button>
              )}
            </div>

            {error && <div className="alert alert-warning m-3 py-2 small">{error}</div>}
            {!datos ? (
              <div className="text-center py-5"><span className="spinner-border text-success" /></div>
            ) : lista.length === 0 ? (
              <div className="text-center py-5 px-3">
                <div style={{ width: 64, height: 64, borderRadius: 20, background: "#f1f5f9", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                  <i className="bi bi-calendar2-x" style={{ fontSize: 28, color: "#94a3b8" }} />
                </div>
                <div className="fw-semibold" style={{ color: "#334155" }}>
                  {soloMias && todas.length > 0 ? "Usted no tiene citas pendientes este día" : "No hay citas pendientes este día"}
                </div>
                <div className="text-muted small mb-3">Los recordatorios se envían a las citas pendientes o confirmadas.</div>
                {proximoConCitas && (
                  <button className="btn btn-outline-success btn-sm" onClick={() => cambiarFecha(proximoConCitas.fecha)}>
                    Ver el {DIAS[partes(proximoConCitas.fecha).getDay()].toLowerCase()} {partes(proximoConCitas.fecha).getDate()} ({proximoConCitas.citas} {proximoConCitas.citas === 1 ? "cita" : "citas"}) <i className="bi bi-arrow-right ms-1" />
                  </button>
                )}
              </div>
            ) : (
              <div>
                {lista.map((c, i) => (
                  <div key={c.cita_id} className="px-3 py-2" style={{ borderTop: i ? "1px solid #f1f5f9" : "none" }}>
                    <div className="d-flex flex-wrap align-items-center gap-2 gap-md-3">
                      <div className="text-center" style={{ minWidth: 70, background: "#f8fafc", borderRadius: 10, padding: "6px 4px" }}>
                        <div className="fw-bold" style={{ fontSize: ".88rem", color: "#0f172a" }}>{c.hora}</div>
                        {c.es_video && <div style={{ fontSize: ".66rem", color: "#7c3aed" }}><i className="bi bi-camera-video me-1" />Video</div>}
                      </div>
                      <div className="flex-grow-1" style={{ minWidth: 160 }}>
                        <Link to={`/pacientes/${c.paciente_id}/perfil`} className="fw-semibold text-decoration-none text-break">{c.paciente}</Link>
                        <div className="text-muted" style={{ fontSize: ".75rem" }}>
                          {c.medico}{c.telefono ? <> · <i className="bi bi-telephone" /> {c.telefono}</> : ""}
                        </div>
                        <div className="d-flex flex-wrap gap-1 mt-1 align-items-center">
                          <Respuesta c={c} />
                          {c.examenes?.length > 0 && (
                            <span className="badge rounded-pill" style={{ background: "#fef3c7", color: "#92400e", fontSize: ".7rem" }} title={c.examenes.join("\n")}>
                              <i className="bi bi-clipboard2-pulse me-1" />{c.examenes.length === 1 ? "1 examen pendiente" : `${c.examenes.length} exámenes pendientes`}
                            </span>
                          )}
                          {c.enviado_en && (
                            <span className="text-muted" style={{ fontSize: ".72rem" }}>
                              <i className="bi bi-check2-all me-1 text-success" />Enviado {horaCorta(c.enviado_en)}{c.veces > 1 ? ` (${c.veces} veces)` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="d-flex gap-1 ms-auto">
                        <button type="button" className="btn btn-sm btn-light" title="Ver mensaje" onClick={() => setAbierto(abierto === c.cita_id ? null : c.cita_id)}>
                          <i className={`bi ${abierto === c.cita_id ? "bi-chevron-up" : "bi-chat-text"}`} />
                        </button>
                        {c.whatsapp ? (
                          <button type="button" className={`btn btn-sm fw-semibold ${c.enviado_en ? "btn-outline-success" : "btn-success"}`} onClick={() => enviar(c)}>
                            <i className="bi bi-whatsapp me-1" />{c.enviado_en ? "Reenviar" : "Enviar"}
                          </button>
                        ) : (
                          <span className="badge text-bg-light border align-self-center" title="El paciente no tiene teléfono registrado">Sin teléfono</span>
                        )}
                      </div>
                    </div>
                    {abierto === c.cita_id && (
                      <div className="mt-2 ms-md-5 p-2 px-3" style={{ background: "#dcf8c6", borderRadius: "12px 12px 12px 2px", fontSize: ".8rem", whiteSpace: "pre-wrap", wordBreak: "break-word", maxWidth: 560 }}>
                        {c.mensaje}
                        <div className="text-end mt-1">
                          <button type="button" className="btn btn-link btn-sm p-0" onClick={() => copiar(c)}><i className={`bi ${copiado === c.cita_id ? "bi-check2" : "bi-clipboard"} me-1`} />{copiado === c.cita_id ? "Copiado" : "Copiar"}</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {resumen.sinTelefono > 0 && (
              <div className="text-muted px-3 py-2" style={{ fontSize: ".75rem", borderTop: "1px solid #f1f5f9" }}>
                <i className="bi bi-info-circle me-1" />{resumen.sinTelefono} {resumen.sinTelefono === 1 ? "paciente no tiene" : "pacientes no tienen"} teléfono: agréguelo en su ficha para poder enviarle el recordatorio.
              </div>
            )}
          </div>
        </div>

        {/* Estadísticas */}
        <div className="col-lg-4 d-flex flex-column gap-3">
          <div className="p-3" style={tarjeta}>
            <div className="fw-bold mb-2" style={{ color: "#0f172a" }}><i className="bi bi-graph-up-arrow me-2" style={{ color: VERDE }} />Últimos 30 días</div>
            <div className="d-flex align-items-center gap-3">
              <Anillo pct={p?.tasa_confirmacion} />
              <div className="flex-grow-1" style={{ fontSize: ".82rem" }}>
                {[
                  ["Recordatorios enviados", p?.enviados, "#0f172a"],
                  ["Confirmaron", p?.confirmaron, "#16a34a"],
                  ["Cancelaron", p?.cancelaron, "#dc2626"],
                  ["Sin respuesta", p?.sin_respuesta, "#d97706"],
                ].map(([l, v, col]) => (
                  <div key={l} className="d-flex justify-content-between py-1" style={{ borderBottom: "1px dashed #eef2f7" }}>
                    <span className="text-muted">{l}</span><span className="fw-bold" style={{ color: col }}>{v ?? "—"}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-3" style={tarjeta}>
            <div className="fw-bold mb-2" style={{ color: "#0f172a" }}><i className="bi bi-person-check me-2" style={{ color: "#2563eb" }} />Asistencia a las citas</div>
            {p ? (
              <>
                <BarraAsistencia etiqueta="Con recordatorio" datos={p.con_recordatorio} color={VERDE} />
                <BarraAsistencia etiqueta="Sin recordatorio" datos={p.sin_recordatorio} color="#94a3b8" />
                {p.con_recordatorio.pct != null && p.sin_recordatorio.pct != null && p.con_recordatorio.pct > p.sin_recordatorio.pct && (
                  <div className="mt-2 p-2 rounded-3" style={{ background: "#e8f6f3", color: VERDE_OSC, fontSize: ".78rem" }}>
                    <i className="bi bi-stars me-1" />Con recordatorio asistieron <strong>{p.con_recordatorio.pct - p.sin_recordatorio.pct} puntos más</strong>.
                  </div>
                )}
                <div className="text-muted mt-2" style={{ fontSize: ".7rem" }}>Citas atendidas o marcadas «No asistió» de los últimos 30 días.</div>
              </>
            ) : <div className="text-muted small">Cargando…</div>}
          </div>

          <div className="p-3" style={tarjeta}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <div className="fw-bold" style={{ color: "#0f172a" }}><i className="bi bi-bar-chart me-2" style={{ color: VERDE }} />Últimos 14 días</div>
              <div className="d-flex gap-2" style={{ fontSize: ".68rem" }}>
                <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: "#b7e4dc", marginRight: 3 }} />Enviados</span>
                <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: VERDE, marginRight: 3 }} />Confirmaron</span>
              </div>
            </div>
            <div className="d-flex align-items-end gap-1" style={{ height: 90 }}>
              {(stats?.serie || []).map((s) => (
                <div key={s.fecha} className="flex-grow-1 d-flex flex-column justify-content-end" style={{ height: "100%", position: "relative" }}
                  title={`${partes(s.fecha).getDate()} ${MESES[partes(s.fecha).getMonth()]}: ${s.enviados} enviados, ${s.confirmaron} confirmaron`}>
                  <div style={{ height: `${(s.enviados / maxSerie) * 100}%`, minHeight: s.enviados ? 3 : 0, background: "#b7e4dc", borderRadius: "4px 4px 0 0", position: "relative" }}>
                    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: s.enviados ? `${(s.confirmaron / s.enviados) * 100}%` : 0, background: VERDE, borderRadius: s.confirmaron === s.enviados ? "4px 4px 0 0" : 0 }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="d-flex justify-content-between text-muted mt-1" style={{ fontSize: ".65rem" }}>
              {stats?.serie?.length ? <><span>{partes(stats.serie[0].fecha).getDate()} {MESES[partes(stats.serie[0].fecha).getMonth()]}</span><span>Hoy</span></> : null}
            </div>
          </div>

          <div className="p-3" style={{ ...tarjeta, background: "#f8fafc" }}>
            <div className="fw-semibold mb-1" style={{ fontSize: ".82rem" }}><i className="bi bi-lightbulb me-1 text-warning" />Consejo</div>
            <div className="text-muted" style={{ fontSize: ".78rem" }}>
              Envíe los recordatorios el día anterior. Cuando el paciente confirma o cancela desde el enlace, la cita se actualiza sola
              y si cancela, ese horario queda libre para otro paciente.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
