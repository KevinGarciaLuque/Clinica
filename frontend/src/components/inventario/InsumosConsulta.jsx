import { useCallback, useEffect, useState } from "react";
import api from "../../api/api";

/**
 * Pestaña «Insumos» de la consulta: anota lo que se usó con el paciente y lo
 * descuenta del inventario (sale primero el lote que vence antes).
 */
export default function InsumosConsulta({ historiaId, citaId, pacienteId, firmada, onAutoSave }) {
  const [usados, setUsados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [productos, setProductos] = useState([]);
  const [kits, setKits] = useState([]);
  const [modo, setModo] = useState("producto");
  const [itemId, setItemId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [kitId, setKitId] = useState("");
  const [lotes, setLotes] = useState([]);
  const [loteId, setLoteId] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState(null); // {t, m}
  const [avisos, setAvisos] = useState([]);

  const cargar = useCallback(() => {
    if (!historiaId && !citaId) { setUsados([]); setCargando(false); return; }
    api.get("/inventario/consumos", { params: { historia_id: historiaId || undefined, cita_id: citaId || undefined, paciente_id: pacienteId } })
      .then((r) => setUsados(r.data.data || []))
      .catch(() => {})
      .finally(() => setCargando(false));
  }, [historiaId, citaId, pacienteId]);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    api.get("/inventario").then((r) => setProductos(r.data.data || [])).catch(() => {});
    api.get("/inventario/kits").then((r) => setKits(r.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    let vivo = true;
    if (!itemId) { setLotes([]); setLoteId(""); return undefined; }
    api.get(`/inventario/${itemId}/lotes`)
      .then((r) => { if (vivo) { setLotes((r.data.data || []).filter((l) => Number(l.cantidad) > 0)); setLoteId(""); } })
      .catch(() => { if (vivo) setLotes([]); });
    return () => { vivo = false; };
  }, [itemId]);

  const prod = productos.find((p) => String(p.id) === itemId);
  const kit = kits.find((k) => String(k.id) === kitId);

  const anotar = async () => {
    if (modo === "producto" && (!itemId || !(Number(cantidad) > 0))) { setMsg({ t: "warning", m: "Elija el producto y la cantidad" }); return; }
    if (modo === "kit" && !kitId) { setMsg({ t: "warning", m: "Elija un kit" }); return; }
    setGuardando(true); setMsg(null); setAvisos([]);
    try {
      let hid = historiaId;
      if (!hid && !citaId && onAutoSave) {
        hid = await onAutoSave();
        if (!hid) { setMsg({ t: "danger", m: "No se pudo guardar la consulta. Intente de nuevo." }); return; }
      }
      const r = await api.post("/inventario/consumos", {
        paciente_id: pacienteId, historia_id: hid || null, cita_id: citaId || null,
        ...(modo === "kit" ? { kit_id: Number(kitId) } : { item_id: Number(itemId), cantidad: Number(cantidad), lote_id: loteId ? Number(loteId) : null }),
      });
      setUsados(r.data.data || []);
      setAvisos(r.data.avisos || []);
      setItemId(""); setCantidad("1"); setKitId("");
      api.get("/inventario").then((x) => setProductos(x.data.data || [])).catch(() => {});
    } catch (e) {
      setMsg({ t: "danger", m: e.response?.data?.msg || "No se pudo anotar" });
    } finally {
      setGuardando(false);
    }
  };

  const quitar = async (c) => {
    if (!window.confirm(`¿Quitar «${c.nombre}»? Se devuelve al inventario.`)) return;
    try {
      const r = await api.delete(`/inventario/consumos/${c.id}`);
      setUsados(r.data.data || []);
      api.get("/inventario").then((x) => setProductos(x.data.data || [])).catch(() => {});
    } catch (e) {
      setMsg({ t: "danger", m: e.response?.data?.msg || "No se pudo quitar" });
    }
  };

  const total = usados.reduce((s, c) => s + (Number(c.precio_venta) || 0) * c.cantidad, 0);

  return (
    <div>
      <div className="d-flex align-items-center gap-2 mb-2">
        <i className="bi bi-box-seam" style={{ color: "#0d9488", fontSize: "1.2rem" }} />
        <div>
          <div style={{ fontWeight: 700 }}>Insumos usados en esta consulta</div>
          <div className="text-muted" style={{ fontSize: "0.8rem" }}>Se descuentan del inventario. Sale primero el lote que vence antes.</div>
        </div>
      </div>

      {msg && <div className={`alert alert-${msg.t} py-2 small`}>{msg.m}</div>}
      {avisos.map((a, i) => <div key={i} className="alert alert-warning py-2 small mb-2"><i className="bi bi-exclamation-triangle me-1" />{a}</div>)}

      {!firmada && (
        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12 }} className="mb-3">
          {kits.length > 0 && (
            <div className="btn-group btn-group-sm mb-2" role="group">
              <button type="button" className={`btn ${modo === "producto" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setModo("producto")}>Producto</button>
              <button type="button" className={`btn ${modo === "kit" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setModo("kit")}>Kit</button>
            </div>
          )}
          {modo === "producto" ? (
            <div className="row g-2 align-items-end">
              <div className="col-12 col-md-6">
                <label className="form-label small fw-semibold mb-1">Producto</label>
                <select className="form-select form-select-sm" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                  <option value="">{productos.length ? "Elegir…" : "No hay productos en Inventario"}</option>
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre} — quedan {Number(p.stock_actual)} {p.unidad_medida}</option>
                  ))}
                </select>
              </div>
              <div className="col-4 col-md-2">
                <label className="form-label small fw-semibold mb-1">Cantidad</label>
                <input className="form-control form-control-sm" type="number" min="0.01" step="0.01" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
              </div>
              <div className="col-8 col-md-4">
                <label className="form-label small fw-semibold mb-1">Lote</label>
                <select className="form-select form-select-sm" value={loteId} onChange={(e) => setLoteId(e.target.value)} disabled={!lotes.length}>
                  <option value="">{lotes.length ? "Automático (vence primero)" : "—"}</option>
                  {lotes.map((l) => <option key={l.id} value={l.id}>{Number(l.dias) < 0 ? "⚠ VENCIDO · " : ""}{l.lote}{l.vence ? ` · ${l.vence.slice(0, 7)}` : ""} · {Number(l.cantidad)}</option>)}
                </select>
              </div>
              {lotes.find((l) => String(l.id) === loteId && Number(l.dias) < 0) && (
                <div className="col-12 small fw-semibold" style={{ color: "#b91c1c" }}>
                  <i className="bi bi-exclamation-octagon me-1" />Ese lote está vencido. No debería aplicarse a un paciente.
                </div>
              )}
              {prod && Number(cantidad) > Number(prod.stock_actual) && (
                <div className="col-12 small" style={{ color: "#b45309" }}>
                  <i className="bi bi-exclamation-triangle me-1" />En inventario solo hay {Number(prod.stock_actual)}. Se anotará igual y quedará en negativo.
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="form-label small fw-semibold mb-1">Kit</label>
              <select className="form-select form-select-sm" value={kitId} onChange={(e) => setKitId(e.target.value)}>
                <option value="">Elegir…</option>
                {kits.map((k) => <option key={k.id} value={k.id}>{k.nombre}</option>)}
              </select>
              {kit && <div className="small text-muted mt-1">{kit.items.map((x) => `${x.cantidad} ${x.unidad_medida} ${x.nombre}`).join(" · ")}</div>}
            </div>
          )}
          <button className="btn btn-sm btn-success mt-2" onClick={anotar} disabled={guardando}>
            {guardando ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-plus-lg me-1" />}Anotar lo usado
          </button>
        </div>
      )}

      {cargando ? (
        <div className="text-center py-3"><span className="spinner-border spinner-border-sm" /></div>
      ) : usados.length === 0 ? (
        <div className="text-center text-muted py-3" style={{ fontSize: "0.88rem" }}>Todavía no se ha anotado nada.</div>
      ) : (
        <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, overflow: "hidden" }}>
          {usados.map((c) => (
            <div key={c.id} className="d-flex align-items-center gap-2 px-3 py-2" style={{ borderBottom: "1px solid #f1f5f9", fontSize: "0.86rem" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{c.cantidad} {c.unidad_medida} · {c.nombre}</div>
                <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                  {[c.kit && `Kit ${c.kit}`, c.lote ? `Lote ${c.lote}${c.vence ? ` (vence ${c.vence.slice(0, 7)})` : ""}` : "Sin lote", [c.usu_nombres, c.usu_apellidos].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
                </div>
              </div>
              {!firmada && (
                <button className="btn btn-sm btn-outline-danger" onClick={() => quitar(c)} aria-label="Quitar"><i className="bi bi-x-lg" /></button>
              )}
            </div>
          ))}
          {total > 0 && (
            <div className="px-3 py-2 text-end" style={{ background: "#f8fafc", fontSize: "0.85rem" }}>
              Valor a precio de venta: <strong>Lps {total.toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
