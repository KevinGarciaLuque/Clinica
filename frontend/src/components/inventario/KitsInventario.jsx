import { useEffect, useState } from "react";
import api from "../../api/api";

/**
 * Kits por procedimiento: varios productos que se descuentan juntos
 * (ej. «Sutura simple» = guantes + gasas + hilo + lidocaína).
 */

function EditorKit({ kit, productos, onCancelar, onGuardado }) {
  const [nombre, setNombre] = useState(kit?.nombre || "");
  const [descripcion, setDescripcion] = useState(kit?.descripcion || "");
  const [lineas, setLineas] = useState(kit?.items?.map((x) => ({ item_id: String(x.item_id), cantidad: String(x.cantidad) })) || [{ item_id: "", cantidad: "1" }]);
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");

  const cambiar = (i, k, v) => setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  const guardar = async () => {
    const items = lineas.filter((l) => l.item_id && Number(l.cantidad) > 0).map((l) => ({ item_id: Number(l.item_id), cantidad: Number(l.cantidad) }));
    if (!nombre.trim()) { setErr("Ponga un nombre al kit"); return; }
    if (!items.length) { setErr("Agregue al menos un producto"); return; }
    setGuardando(true); setErr("");
    try {
      if (kit?.id) await api.put(`/inventario/kits/${kit.id}`, { nombre, descripcion, items });
      else await api.post("/inventario/kits", { nombre, descripcion, items });
      onGuardado();
    } catch (e) {
      setErr(e.response?.data?.msg || "No se pudo guardar el kit");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div>
      {err && <div className="alert alert-danger py-2">{err}</div>}
      <div className="row g-2 mb-2">
        <div className="col-12 col-md-5">
          <label className="form-label fw-semibold small mb-1">Nombre del kit *</label>
          <input className="form-control" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Sutura simple" autoFocus />
        </div>
        <div className="col-12 col-md-7">
          <label className="form-label fw-semibold small mb-1">Para qué se usa</label>
          <input className="form-control" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Opcional" />
        </div>
      </div>
      <label className="form-label fw-semibold small mb-1">Productos del kit</label>
      {lineas.map((l, i) => {
        const p = productos.find((x) => String(x.id) === l.item_id);
        return (
          <div key={i} className="d-flex gap-2 mb-2 align-items-center">
            <select className="form-select form-select-sm" style={{ flex: "1 1 auto", minWidth: 0 }} value={l.item_id} onChange={(e) => cambiar(i, "item_id", e.target.value)}>
              <option value="">Elegir producto…</option>
              {productos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
            <input className="form-control form-control-sm" type="number" min="0.01" step="0.01" style={{ width: 80, flexShrink: 0 }}
              value={l.cantidad} onChange={(e) => cambiar(i, "cantidad", e.target.value)} aria-label="Cantidad" />
            <span className="text-muted small d-none d-sm-inline" style={{ width: 64, flexShrink: 0 }}>{p?.unidad_medida || ""}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" style={{ flexShrink: 0 }} onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))} disabled={lineas.length === 1} aria-label="Quitar">
              <i className="bi bi-x-lg" />
            </button>
          </div>
        );
      })}
      <button type="button" className="btn btn-sm btn-link p-0" onClick={() => setLineas((ls) => [...ls, { item_id: "", cantidad: "1" }])}>
        <i className="bi bi-plus-circle me-1" />Agregar producto
      </button>
      <div className="d-flex justify-content-end gap-2 mt-3">
        <button className="btn btn-sm btn-secondary" onClick={onCancelar}>Cancelar</button>
        <button className="btn btn-sm btn-primary" onClick={guardar} disabled={guardando}>
          {guardando ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-check2 me-1" />}Guardar kit
        </button>
      </div>
    </div>
  );
}

export function ModalKits({ onClose }) {
  const [kits, setKits] = useState(null);
  const [productos, setProductos] = useState([]);
  const [editando, setEditando] = useState(null); // null | {} | kit
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    let vivo = true;
    api.get("/inventario/kits").then((r) => { if (vivo) setKits(r.data.data || []); }).catch(() => { if (vivo) setKits([]); });
    return () => { vivo = false; };
  }, [recarga]);

  useEffect(() => {
    api.get("/inventario").then((r) => setProductos(r.data.data || [])).catch(() => {});
  }, []);

  const quitar = async (k) => {
    if (!window.confirm(`¿Quitar el kit «${k.nombre}»? Los productos no se borran.`)) return;
    await api.delete(`/inventario/kits/${k.id}`).catch(() => {});
    setRecarga((n) => n + 1);
  };

  return (
    <div className="modal d-block" style={{ background: "rgba(0,0,0,.45)" }} onClick={onClose}>
      <div className="modal-dialog modal-lg modal-dialog-scrollable" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content">
          <div className="modal-header" style={{ background: "#1a2744", color: "#fff" }}>
            <h5 className="modal-title" style={{ fontSize: "1rem" }}><i className="bi bi-box2-heart me-2" />Kits por procedimiento</h5>
            <button className="btn-close btn-close-white" onClick={onClose} />
          </div>
          <div className="modal-body">
            {editando ? (
              <EditorKit kit={editando.id ? editando : null} productos={productos}
                onCancelar={() => setEditando(null)} onGuardado={() => { setEditando(null); setRecarga((n) => n + 1); }} />
            ) : (
              <>
                <p className="text-muted small mb-3">
                  Un kit agrupa los productos que se usan juntos en un procedimiento. En la consulta, la pestaña
                  <strong> Insumos</strong> los descuenta todos con un clic.
                </p>
                {kits === null ? <div className="text-center py-3"><span className="spinner-border spinner-border-sm" /></div>
                  : kits.length === 0 ? <div className="text-center text-muted py-3">Todavía no hay kits.</div>
                  : kits.map((k) => (
                    <div key={k.id} className="d-flex align-items-start gap-2 py-2" style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700 }}>{k.nombre}</div>
                        {k.descripcion && <div className="text-muted small">{k.descripcion}</div>}
                        <div className="small" style={{ color: "#475569" }}>
                          {k.items.map((x) => `${x.cantidad} ${x.unidad_medida} ${x.nombre}`).join(" · ")}
                        </div>
                      </div>
                      <button className="btn btn-sm btn-outline-primary" onClick={() => setEditando(k)} aria-label="Editar"><i className="bi bi-pencil" /></button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => quitar(k)} aria-label="Quitar"><i className="bi bi-trash" /></button>
                    </div>
                  ))}
                <button className="btn btn-sm btn-primary mt-3" onClick={() => setEditando({})} disabled={!productos.length}>
                  <i className="bi bi-plus-lg me-1" />Nuevo kit
                </button>
                {!productos.length && <div className="text-muted small mt-1">Primero agregue productos al inventario.</div>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
