import { useState } from "react";
import { createPortal } from "react-dom";
import api from "../api/api";

/**
 * Botón «Portal» del perfil del paciente: crea un enlace personal de un solo uso
 * (vence en 7 días) para que el paciente entre a su portal, y lo envía por WhatsApp
 * desde el teléfono de la clínica. Al entrar, el paciente puede crear su PIN.
 */
const waNumero = (tel) => {
  const d = String(tel || "").replace(/\D/g, "");
  if (!d) return "";
  return d.length === 8 ? `504${d}` : d; // números de Honduras sin código de país
};

export default function InvitarPortal({ pacienteId, estiloBoton }) {
  const [abierto, setAbierto] = useState(false);
  const [info, setInfo] = useState(null);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState(false);

  const abrir = async () => {
    setAbierto(true); setInfo(null); setError(""); setCreando(true);
    try {
      const r = await api.post(`/portal/invitar/${pacienteId}`);
      setInfo(r.data.data);
    } catch (e) {
      setError(e.response?.data?.msg || "No se pudo crear la invitación.");
    } finally { setCreando(false); }
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(info.url); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }
    catch { window.prompt("Copie el enlace:", info.url); }
  };
  const numero = waNumero(info?.telefono);
  const wa = info ? `https://wa.me/${numero}?text=${encodeURIComponent(info.whatsapp_texto)}` : "";

  return (
    <>
      <button className="btn btn-sm" style={estiloBoton} onClick={abrir} title="Enviar al paciente su acceso a la aplicación por WhatsApp">
        <i className="bi bi-phone me-1" />Aplicación
      </button>
      {abierto && createPortal(
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 1085, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}
          onClick={() => setAbierto(false)}>
          <div style={{ background: "#fff", borderRadius: 16, maxWidth: 440, width: "100%", padding: 22, boxShadow: "0 20px 50px rgba(0,0,0,.25)" }}
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Invitar a la aplicación del paciente">
            <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
              <div>
                <h5 className="fw-bold mb-1" style={{ color: "#0f172a" }}><i className="bi bi-phone me-2" style={{ color: "#10b981" }} />Aplicación del paciente</h5>
                <div style={{ fontSize: 13, color: "#64748b" }}>
                  El paciente verá sus citas, recetas y exámenes pendientes desde su teléfono.
                </div>
              </div>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={() => setAbierto(false)} />
            </div>

            {creando && <div className="text-center text-muted py-4"><span className="spinner-border spinner-border-sm me-2" />Creando enlace…</div>}
            {error && <div className="alert alert-danger py-2 mt-2" style={{ fontSize: 14 }}>{error}</div>}

            {info && (
              <>
                <div className="d-flex gap-2 mt-3">
                  <input readOnly className="form-control form-control-sm" value={info.url} onFocus={(e) => e.target.select()} aria-label="Enlace de la aplicación" />
                  <button className="btn btn-sm btn-outline-secondary flex-shrink-0" onClick={copiar}>
                    <i className={`bi ${copiado ? "bi-check2" : "bi-clipboard"} me-1`} />{copiado ? "Copiado" : "Copiar"}
                  </button>
                </div>
                <a href={wa} target="_blank" rel="noreferrer" className="btn w-100 mt-3 fw-semibold"
                  style={{ background: "#25d366", color: "#fff", borderRadius: 10, padding: 10 }}>
                  <i className="bi bi-whatsapp me-2" />{numero ? "Enviar por WhatsApp" : "Abrir WhatsApp (elegir contacto)"}
                </a>
                {!numero && <div className="text-muted mt-2" style={{ fontSize: 12 }}>El paciente no tiene teléfono registrado: elija el contacto en WhatsApp.</div>}
                <div className="mt-3 p-2 rounded-3" style={{ background: "#f8fafc", fontSize: 12, color: "#64748b" }}>
                  <i className="bi bi-info-circle me-1" />
                  El enlace es personal, funciona una sola vez y vence en {info.dias} días.
                  {info.tiene_dni
                    ? " Al entrar, el paciente puede crear un PIN para volver cuando quiera con su número de identidad."
                    : " Este paciente no tiene número de identidad registrado: agréguelo para que pueda crear su PIN y entrar sin enlace."}
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
