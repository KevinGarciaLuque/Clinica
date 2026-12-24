/**
 * Numeración de los recibos internos (R-000001…): interruptor «Correlativo del sistema»
 * y el siguiente número. Se usa en Facturación y en Configuración de la clínica.
 */
export default function NumeracionRecibos({ valores, onChange, pequeno = false }) {
  const activo = valores.recibo_correlativo_sistema === "1";
  const lbl = pequeno ? "form-label small fw-semibold" : "form-label";
  return (
    <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: "12px 14px", marginTop: 16 }}>
      <div className={pequeno ? "fw-bold small mb-2" : "fw-bold mb-2"}>
        <i className="bi bi-123 me-2" style={{ color: "#166ae8" }} />Numeración de recibos
      </div>
      <div className="form-check form-switch">
        <input className="form-check-input" type="checkbox" role="switch" id="switchCorrelativoRecibos"
          checked={activo}
          onChange={(e) => onChange("recibo_correlativo_sistema", e.target.checked ? "1" : "0")} />
        <label className="form-check-label small" htmlFor="switchCorrelativoRecibos">
          Usar el <strong>correlativo del sistema</strong> (R-000001, R-000002, R-000003…)
        </label>
      </div>
      {activo && (
        <div className="row g-2 mt-1">
          <div className="col-sm-6">
            <label className={lbl}>Siguiente número de recibo</label>
            <div className="input-group input-group-sm">
              <span className="input-group-text">R-</span>
              <input className="form-control" type="number" min="1" step="1" placeholder="Automático"
                value={valores.recibo_siguiente || ""}
                onChange={(e) => onChange("recibo_siguiente", e.target.value.replace(/\D/g, ""))} />
            </div>
          </div>
          <div className="col-12">
            <div className="form-text">
              Cada recibo nuevo toma este número y el sistema lo aumenta solo. Si lo deja vacío, sigue
              después de la cantidad de recibos ya emitidos. Nunca repite un número que ya exista.
              Los recibos ya emitidos conservan su número.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
