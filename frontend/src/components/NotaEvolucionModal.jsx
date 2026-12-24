/**
 * Nota de evolución (hoja de evolución): fecha del día + cómo evoluciona el paciente,
 * unida a la consulta original. No es una consulta nueva.
 * No se cierra al hacer clic afuera (para no perder lo escrito).
 */
import { useEffect, useState } from "react";
import dayjs from "dayjs";
import api from "../api/api";
import { SIGNOS_NOTA, ahoraLocalInput } from "../utils/hojaEvolucion";
import { hoyClinica } from "../utils/zonaClinica";

export default function NotaEvolucionModal({ pacienteId, historias = [], historiaId = null, nota = null, onClose, onGuardada }) {
  const editando = !!nota;
  const [fecha, setFecha] = useState(nota ? String(nota.fecha).slice(0, 16) : ahoraLocalInput());
  const [hid, setHid] = useState(String(nota ? (nota.historia_id || "") : (historiaId || historias[0]?.id || "")));
  const [evolucion, setEvolucion] = useState(nota?.evolucion || "");
  const [indicaciones, setIndicaciones] = useState(nota?.indicaciones || "");
  const [signos, setSignos] = useState(nota?.signos || {});
  const [verSignos, setVerSignos] = useState(Object.keys(nota?.signos || {}).length > 0);
  const [citaHoy, setCitaHoy] = useState(null);
  const [completarCita, setCompletarCita] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  // ¿Tiene una cita hoy sin atender? (la de seguimiento) → se puede dar por atendida
  useEffect(() => {
    if (editando) return undefined;
    let vivo = true;
    const hoy = hoyClinica();
    api.get("/citas", { params: { paciente_id: pacienteId, desde: hoy, hasta: hoy } })
      .then((r) => {
        const c = (r.data.data || []).find((x) => ["PENDIENTE", "CONFIRMADA", "EN_ESPERA", "EN_ATENCION"].includes(x.estado));
        if (vivo) setCitaHoy(c || null);
      }).catch(() => {});
    return () => { vivo = false; };
  }, [pacienteId, editando]);

  const guardar = async () => {
    if (!evolucion.trim()) { setError("Escriba cómo evoluciona el paciente."); return; }
    setGuardando(true); setError("");
    const body = { fecha, historia_id: hid ? Number(hid) : null, evolucion, indicaciones, signos };
    let r;
    try {
      r = editando
        ? await api.put(`/notas-evolucion/${nota.id}`, body, { timeout: 45000 })
        : await api.post("/notas-evolucion", {
          ...body, paciente_id: Number(pacienteId),
          ...(citaHoy ? { cita_id: citaHoy.id, completar_cita: completarCita } : {}),
        }, { timeout: 45000 });
    } catch (e) {
      setError(motivoError(e));
      return;
    } finally { setGuardando(false); }
    // Fuera del try: un fallo al refrescar la pantalla no significa que no se guardó
    onGuardada?.(r.data.data, editando);
  };

  // Explica por qué no se guardó. Si no hubo una respuesta clara, la nota nueva
  // pudo haber quedado guardada: se pide revisar antes de repetirla.
  const motivoError = (e) => {
    const status = e?.response?.status;
    const msg = e?.response?.data?.msg;
    if (msg && status < 500) return msg;
    const causa = e?.code === "ECONNABORTED"
      ? "El servidor tardó demasiado en responder."
      : !status
      ? "No hubo respuesta del servidor. Revise su conexión a internet."
      : `El servidor tuvo un problema (error ${status}${msg ? `: ${msg}` : ""}).`;
    const aviso = editando
      ? "Lo que escribió sigue aquí; intente guardar de nuevo."
      : "Lo que escribió sigue aquí. Antes de volver a guardar, revise en otra pestaña el historial del paciente: la nota pudo haberse guardado.";
    return `No se pudo confirmar que la nota se guardara. ${causa} ${aviso}`;
  };

  const etiquetaConsulta = (h) => `${dayjs(h.creado_en).format("DD/MM/YYYY")}${h.diagnostico_cie ? ` · ${h.diagnostico_cie}` : ""}${h.diagnostico_desc ? ` ${h.diagnostico_desc}` : ""}`;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 1080, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div className="bg-white shadow" role="dialog" aria-modal="true" aria-label="Nota de evolución"
        style={{ width: "100%", maxWidth: 640, maxHeight: "94vh", display: "flex", flexDirection: "column", borderRadius: 16, overflow: "hidden" }}>
        <div style={{ background: "linear-gradient(135deg, #0d9488, #0f766e)", color: "#fff", padding: "14px 18px" }} className="d-flex align-items-center gap-2">
          <i className="bi bi-journal-medical" style={{ fontSize: 20 }} />
          <div className="flex-grow-1">
            <div className="fw-bold">{editando ? "Editar nota de evolución" : "Nota de evolución"}</div>
            <div style={{ fontSize: 12, opacity: .85 }}>Seguimiento del paciente · no cuenta como consulta nueva</div>
          </div>
          <button type="button" className="btn-close btn-close-white" aria-label="Cerrar" onClick={onClose} />
        </div>

        <div style={{ padding: 18, overflowY: "auto" }}>
          <div className="row g-2 mb-3">
            <div className="col-12 col-sm-5">
              <label className="form-label small fw-semibold mb-1" htmlFor="ne-fecha">Fecha y hora</label>
              <input id="ne-fecha" type="datetime-local" className="form-control" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div className="col-12 col-sm-7">
              <label className="form-label small fw-semibold mb-1" htmlFor="ne-consulta">Seguimiento de la consulta</label>
              <select id="ne-consulta" className="form-select" value={hid} onChange={(e) => setHid(e.target.value)}>
                <option value="">— Sin consulta (nota suelta) —</option>
                {historias.map((h) => <option key={h.id} value={h.id}>{etiquetaConsulta(h)}</option>)}
              </select>
            </div>
          </div>

          <label className="form-label small fw-semibold mb-1" htmlFor="ne-evol">¿Cómo evoluciona el paciente? *</label>
          <textarea id="ne-evol" className="form-control mb-3" rows={7} value={evolucion} autoFocus
            placeholder="Ej.: Paciente refiere mejoría del dolor, tolera bien el medicamento. Afebril. Herida sin signos de infección…"
            onChange={(e) => setEvolucion(e.target.value)} />

          <label className="form-label small fw-semibold mb-1" htmlFor="ne-ind">Indicaciones / cambios en el tratamiento <span className="text-muted fw-normal">(opcional)</span></label>
          <textarea id="ne-ind" className="form-control mb-3" rows={3} value={indicaciones}
            placeholder="Ej.: Continuar igual tratamiento. Control en 1 semana."
            onChange={(e) => setIndicaciones(e.target.value)} />

          {!verSignos ? (
            <button type="button" className="btn btn-sm btn-outline-secondary mb-2" onClick={() => setVerSignos(true)}>
              <i className="bi bi-heart-pulse me-1" />Agregar signos vitales
            </button>
          ) : (
            <div className="mb-2">
              <div className="small fw-semibold mb-1">Signos vitales <span className="text-muted fw-normal">(opcional)</span></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 8 }}>
                {SIGNOS_NOTA.map((f) => (
                  <div key={f.key}>
                    <label className="form-label mb-0" style={{ fontSize: 11 }} htmlFor={`ne-${f.key}`}>{f.label} <span className="text-muted">{f.unit}</span></label>
                    <input id={`ne-${f.key}`} className="form-control form-control-sm" placeholder={f.ph} value={signos[f.key] || ""}
                      onChange={(e) => setSignos((s) => ({ ...s, [f.key]: e.target.value }))} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {citaHoy && (
            <div className="form-check mt-3 p-2 ps-5 rounded" style={{ background: "#f0fdfa", border: "1px solid #99f6e4" }}>
              <input className="form-check-input" type="checkbox" id="ne-cita" checked={completarCita} onChange={(e) => setCompletarCita(e.target.checked)} />
              <label className="form-check-label small" htmlFor="ne-cita">
                Dar por atendida la cita de hoy ({dayjs(citaHoy.inicio).format("h:mm A")})
              </label>
            </div>
          )}
          {error && <div className="alert alert-danger py-2 small mt-3 mb-0">{error}</div>}
        </div>

        <div className="d-flex justify-content-end gap-2" style={{ padding: "12px 18px", borderTop: "1px solid #e2e8f0" }}>
          <button type="button" className="btn btn-light" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-success" style={{ background: "#0d9488", borderColor: "#0d9488" }} disabled={guardando} onClick={guardar}>
            <i className="bi bi-check2 me-1" />{guardando ? "Guardando…" : "Guardar nota"}
          </button>
        </div>
      </div>
    </div>
  );
}
