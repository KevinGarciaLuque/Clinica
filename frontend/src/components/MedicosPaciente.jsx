/**
 * MedicosPaciente — «Cada médico sus pacientes».
 * Muestra el médico responsable del paciente y con quién está compartido, y permite
 * compartirlo o pasarlo a otro médico. Solo aparece en clínicas con el modo activo.
 */
import { useCallback, useEffect, useState } from "react";
import api from "../api/api";
import { nombreMedico } from "../utils/medico";
import { useAuth } from "../auth/AuthContext";

const nombre = (m) => (m ? nombreMedico(m) || `${m.nombres || ""} ${m.apellidos || ""}`.trim() : "");

export default function MedicosPaciente({ pacienteId }) {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [modal, setModal] = useState(null); // "compartir" | "pasar"
  const [medicoSel, setMedicoSel] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const cargar = useCallback(() => {
    api.get(`/pacientes/${pacienteId}/acceso`)
      .then((r) => setD(r.data?.data || null))
      .catch(() => setD(null));
  }, [pacienteId]);
  useEffect(() => { cargar(); }, [cargar]);

  if (!d?.modo_privado) return null;

  const idsCompartidos = new Set((d.compartidos || []).map((m) => m.id));
  const opciones = (d.medicos || []).filter((m) =>
    modal === "pasar" ? m.id !== d.responsable?.id : m.id !== d.responsable?.id && !idsCompartidos.has(m.id));

  const abrir = (tipo) => { setModal(tipo); setMedicoSel(""); setError(""); };

  const guardar = async () => {
    if (!medicoSel) { setError("Elige un médico"); return; }
    setGuardando(true); setError("");
    try {
      const r = modal === "pasar"
        ? await api.put(`/pacientes/${pacienteId}/responsable`, { medico_id: Number(medicoSel) })
        : await api.post(`/pacientes/${pacienteId}/compartir`, { medico_id: Number(medicoSel) });
      setD((prev) => ({ ...prev, ...r.data.data }));
      setModal(null);
    } catch (e) {
      setError(e?.response?.data?.msg || "No se pudo guardar");
    } finally { setGuardando(false); }
  };

  const quitar = async (m) => {
    if (!window.confirm(`¿Dejar de compartir este paciente con ${nombre(m)}?`)) return;
    try {
      const r = await api.delete(`/pacientes/${pacienteId}/compartir/${m.id}`);
      setD((prev) => ({ ...prev, ...r.data.data }));
    } catch (e) { alert(e?.response?.data?.msg || "No se pudo quitar"); }
  };

  const chip = { display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, fontSize: 12.5, fontWeight: 600 };

  return (
    <div className="card shadow-sm mb-3" style={{ borderLeft: "4px solid #10b981" }}>
      <div className="card-body py-3">
        <div className="d-flex flex-wrap align-items-center gap-2 justify-content-between">
          <div className="d-flex flex-wrap align-items-center gap-2" style={{ minWidth: 0 }}>
            <i className="bi bi-person-lock text-success" style={{ fontSize: 18 }} />
            <span className="fw-semibold small text-muted">Médico responsable:</span>
            <span style={{ ...chip, background: "rgba(16,185,129,.12)", color: "#047857" }}>
              <i className="bi bi-person-badge" />{d.responsable ? nombre(d.responsable) : "Sin asignar"}
              {d.responsable?.id === user?.id && <span className="ms-1 opacity-75">(usted)</span>}
            </span>
            {(d.compartidos || []).length > 0 && (
              <>
                <span className="fw-semibold small text-muted ms-1">Compartido con:</span>
                {d.compartidos.map((m) => (
                  <span key={m.id} style={{ ...chip, background: "rgba(59,130,246,.1)", color: "#1d4ed8" }}>
                    {nombre(m)}
                    <button type="button" className="btn btn-link p-0 text-reset" title="Dejar de compartir"
                      aria-label={`Dejar de compartir con ${nombre(m)}`} onClick={() => quitar(m)} style={{ lineHeight: 1 }}>
                      <i className="bi bi-x-circle" />
                    </button>
                  </span>
                ))}
              </>
            )}
          </div>
          <div className="d-flex gap-2 flex-wrap">
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => abrir("compartir")}>
              <i className="bi bi-share me-1" />Compartir
            </button>
            <button type="button" className="btn btn-sm btn-outline-success" onClick={() => abrir("pasar")}>
              <i className="bi bi-arrow-left-right me-1" />Pasar a otro médico
            </button>
          </div>
        </div>
      </div>

      {modal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.5)", zIndex: 1080, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div className="bg-white rounded-4 shadow" style={{ width: "100%", maxWidth: 440, padding: 20 }}>
            <div className="d-flex align-items-center justify-content-between mb-2">
              <h6 className="mb-0 fw-bold">
                {modal === "pasar" ? <><i className="bi bi-arrow-left-right me-2 text-success" />Pasar a otro médico</>
                  : <><i className="bi bi-share me-2 text-primary" />Compartir con otro médico</>}
              </h6>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={() => setModal(null)} />
            </div>
            <p className="small text-muted mb-3">
              {modal === "pasar"
                ? "El médico que elija será el nuevo responsable del paciente y podrá ver todo su expediente. Le llegará un aviso."
                : "El médico que elija también podrá ver el expediente completo de este paciente. Le llegará un aviso."}
            </p>
            <select className="form-select mb-2" value={medicoSel} onChange={(e) => setMedicoSel(e.target.value)} aria-label="Médico">
              <option value="">— Elegir médico —</option>
              {opciones.map((m) => <option key={m.id} value={m.id}>{nombre(m)}</option>)}
            </select>
            {opciones.length === 0 && <div className="small text-muted mb-2">No hay otros médicos disponibles.</div>}
            {error && <div className="alert alert-danger py-2 small mb-2">{error}</div>}
            <div className="d-flex justify-content-end gap-2 mt-3">
              <button type="button" className="btn btn-light" onClick={() => setModal(null)}>Cancelar</button>
              <button type="button" className={`btn ${modal === "pasar" ? "btn-success" : "btn-primary"}`} disabled={guardando} onClick={guardar}>
                {guardando ? "Guardando…" : modal === "pasar" ? "Pasar paciente" : "Compartir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
