import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/api";
import { ModalLotes, ModalTrazabilidad, AvisoVencimientos } from "../components/inventario/LotesInventario";
import { ModalKits } from "../components/inventario/KitsInventario";

const dinero = (n) => `Lps ${Number(n || 0).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fotoSrc = (u) => (!u ? null : /^https?:/.test(u) ? u : `${import.meta.env.VITE_API_URL || ""}${u}`);

/* ─── Colores ─────────────────────────────────────────────────────── */
const C = {
  accent:   "#2196f3",
  success:  "#22c55e",
  warning:  "#f59e0b",
  danger:   "#ef4444",
  muted:    "#6b7280",
  border:   "rgba(0,0,0,0.09)",
  bg:       "#f0f2f5",
  card:     "#ffffff",
};

const CATEGORIAS_DEFAULT = [
  "Medicamento", "Insumo quirúrgico", "Material de curación",
  "Equipo / dispositivo", "Producto cosmético", "Limpieza y asepsia", "Otro",
];

const UNIDADES = ["unidad", "caja", "frasco", "ampolla", "rollo", "litro", "gramo", "paquete"];

/* ─── Badge de stock ──────────────────────────────────────────────── */
function StockBadge({ actual, minimo }) {
  const n = Number(actual);
  const m = Number(minimo);
  const color = n <= 0 ? C.danger : n <= m ? C.warning : C.success;
  const label = n <= 0 ? "Sin stock" : n <= m ? "Stock bajo" : "OK";
  return (
    <span style={{
      background: color + "22", color, border: `1px solid ${color}55`,
      borderRadius: 20, padding: "2px 9px", fontSize: "0.72rem", fontWeight: 600,
      whiteSpace: "nowrap",
    }}>
      {n} <span style={{ opacity: 0.7, fontWeight: 400 }}>({label})</span>
    </span>
  );
}

/* ─── Modal ítem ──────────────────────────────────────────────────── */
function ModalItem({ item, onClose, onSaved }) {
  const isNew = !item?.id;
  const [form, setForm] = useState({
    nombre:        item?.nombre        || "",
    descripcion:   item?.descripcion   || "",
    categoria:     item?.categoria     || "",
    unidad_medida: item?.unidad_medida || "unidad",
    stock_actual:  item?.stock_actual  || 0,
    stock_minimo:  item?.stock_minimo  || 0,
    precio_costo:  item?.precio_costo  || "",
    proveedor:     item?.proveedor     || "",
    codigo:        item?.codigo        || "",
    precio_venta:  item?.precio_venta  ?? "",
    presentacion:  item?.presentacion  || "",
    ubicacion:     item?.ubicacion     || "",
    lote:          "",
    vence:         "",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState("");
  const [foto, setFoto]     = useState(null);       // archivo nuevo
  const fotoUrl = item?.foto_url || null;
  const [quitarFoto, setQuitarFoto] = useState(false);
  const fotoLocal = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => { if (fotoLocal) URL.revokeObjectURL(fotoLocal); }, [fotoLocal]);
  const vistaFoto = fotoLocal || (!quitarFoto ? fotoSrc(fotoUrl) : null);
  const margen = Number(form.precio_costo) > 0 && Number(form.precio_venta) > 0
    ? Math.round(((Number(form.precio_venta) - Number(form.precio_costo)) / Number(form.precio_costo)) * 100) : null;

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const guardar = async () => {
    if (!form.nombre.trim()) { setErr("El nombre es obligatorio"); return; }
    setSaving(true); setErr("");
    try {
      let id = item?.id;
      if (isNew) {
        const r = await api.post("/inventario", form);
        id = r.data.id;
      } else {
        const { lote: _l, vence: _v, ...resto } = form;
        await api.put(`/inventario/${item.id}`, resto);
      }
      if (id && foto) {
        const fd = new FormData();
        fd.append("foto", foto);
        await api.post(`/inventario/${id}/foto`, fd, { headers: { "Content-Type": "multipart/form-data" } })
          .catch((e) => { throw new Error(e.response?.data?.msg || "Se guardó el producto, pero no la foto"); });
      } else if (id && quitarFoto && fotoUrl) {
        await api.delete(`/inventario/${id}/foto`).catch(() => {});
      }
      onSaved();
    } catch (e) {
      setErr(e.response?.data?.msg || e.message || "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const elegirFoto = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setErr("La foto debe ser JPG, PNG o WEBP"); return; }
    if (f.size > 5 * 1024 * 1024) { setErr("La foto no puede pasar de 5 MB"); return; }
    setErr(""); setFoto(f); setQuitarFoto(false);
  };

  return (
    <div className="modal d-block" style={{ background: "rgba(0,0,0,.45)" }}>
      <div className="modal-dialog modal-lg modal-dialog-scrollable">
        <div className="modal-content">
          <div className="modal-header" style={{ background: "#1a2744", color: "#fff" }}>
            <h5 className="modal-title">
              <i className={`bi ${isNew ? "bi-plus-circle" : "bi-pencil"} me-2`} />
              {isNew ? "Nuevo ítem" : "Editar ítem"}
            </h5>
            <button className="btn-close btn-close-white" onClick={onClose} />
          </div>
          <div className="modal-body">
            {err && <div className="alert alert-danger py-2 mb-3">{err}</div>}
            <div className="d-flex gap-3 align-items-center mb-3">
              <div style={{ width: 76, height: 76, borderRadius: 12, background: "#f1f5f9", border: `1px dashed ${C.border}`, overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {vistaFoto ? <img src={vistaFoto} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <i className="bi bi-image" style={{ fontSize: "1.6rem", color: "#94a3b8" }} />}
              </div>
              <div>
                <label className="btn btn-sm btn-outline-primary mb-1">
                  <i className="bi bi-camera me-1" />{vistaFoto ? "Cambiar foto" : "Agregar foto"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={elegirFoto} />
                </label>
                {vistaFoto && (
                  <button type="button" className="btn btn-sm btn-link text-danger ms-1 mb-1" onClick={() => { setFoto(null); setQuitarFoto(true); }}>Quitar</button>
                )}
                <div className="text-muted" style={{ fontSize: "0.75rem" }}>Ayuda a reconocer el producto en el estante.</div>
              </div>
            </div>
            <div className="row g-3">
              <div className="col-12 col-md-8">
                <label className="form-label fw-semibold">Nombre *</label>
                <input className="form-control" value={form.nombre} onChange={set("nombre")} placeholder="Ej. Guantes de látex talla M" />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label fw-semibold">Código / SKU</label>
                <input className="form-control" value={form.codigo} onChange={set("codigo")} placeholder="Ej. GLT-M-001" />
              </div>
              <div className="col-12">
                <label className="form-label fw-semibold">Descripción</label>
                <textarea className="form-control" rows={2} value={form.descripcion} onChange={set("descripcion")} />
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Categoría</label>
                <input className="form-control" list="cats-list" value={form.categoria} onChange={set("categoria")} placeholder="Seleccionar o escribir" />
                <datalist id="cats-list">
                  {CATEGORIAS_DEFAULT.map(c => <option key={c} value={c} />)}
                </datalist>
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Unidad de medida</label>
                <select className="form-select" value={form.unidad_medida} onChange={set("unidad_medida")}>
                  {UNIDADES.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Presentación</label>
                <input className="form-control" value={form.presentacion} onChange={set("presentacion")} placeholder="Ej. Caja x 100" />
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Precio costo</label>
                <input className="form-control" type="number" min="0" step="0.01" value={form.precio_costo} onChange={set("precio_costo")} placeholder="0.00" />
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Precio de venta</label>
                <input className="form-control" type="number" min="0" step="0.01" value={form.precio_venta} onChange={set("precio_venta")} placeholder="0.00" />
                {margen !== null && <div className="form-text" style={{ color: margen >= 0 ? C.success : C.danger }}>Ganancia: {margen}%</div>}
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Stock mínimo</label>
                <input className="form-control" type="number" min="0" step="0.01" value={form.stock_minimo} onChange={set("stock_minimo")} />
                <div className="form-text">Avisamos cuando baje de aquí.</div>
              </div>
              <div className="col-6 col-md-4">
                <label className="form-label fw-semibold">Ubicación</label>
                <input className="form-control" value={form.ubicacion} onChange={set("ubicacion")} placeholder="Ej. Estante 2, gaveta B" />
              </div>
              <div className="col-12 col-md-8">
                <label className="form-label fw-semibold">Proveedor</label>
                <input className="form-control" value={form.proveedor} onChange={set("proveedor")} placeholder="Nombre del proveedor" />
              </div>
              {isNew && (
                <div className="col-12">
                  <div style={{ background: "#f8fafc", border: `1px solid ${C.border}`, borderRadius: 10, padding: 12 }}>
                    <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}><i className="bi bi-box-arrow-in-down me-1" />Lo que tiene ahora</div>
                    <div className="row g-2">
                      <div className="col-4">
                        <label className="form-label small mb-1">Cantidad</label>
                        <input className="form-control" type="number" min="0" step="0.01" value={form.stock_actual} onChange={set("stock_actual")} />
                      </div>
                      <div className="col-4">
                        <label className="form-label small mb-1">Lote <span className="text-muted">(opc.)</span></label>
                        <input className="form-control" value={form.lote} onChange={set("lote")} placeholder="Ej. C1234A" disabled={!(Number(form.stock_actual) > 0)} />
                      </div>
                      <div className="col-4">
                        <label className="form-label small mb-1">Vence</label>
                        <input className="form-control" type="month" value={form.vence} onChange={set("vence")} disabled={!form.lote.trim() || !(Number(form.stock_actual) > 0)} />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary btn-sm" onClick={guardar} disabled={saving}>
              {saving ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-check2 me-1" />}
              Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal movimiento ────────────────────────────────────────────── */
function ModalMovimiento({ item, onClose, onSaved, tipoInicial = "ENTRADA" }) {
  const [tipo,      setTipo]      = useState(tipoInicial);
  const [cantidad,  setCantidad]  = useState("");
  const [motivo,    setMotivo]    = useState("");
  const [referencia,setReferencia]= useState("");
  const [lote,      setLote]      = useState("");
  const [vence,     setVence]     = useState("");
  const [loteId,    setLoteId]    = useState("");
  const [lotes,     setLotes]     = useState([]);
  const [saving,    setSaving]    = useState(false);
  const [err,       setErr]       = useState("");

  const TIPOS = [
    { v: "ENTRADA",  label: "Entrada",  icon: "bi-arrow-down-circle-fill",  color: C.success },
    { v: "SALIDA",   label: "Salida",   icon: "bi-arrow-up-circle-fill",    color: C.danger  },
    { v: "AJUSTE",   label: "Ajuste",   icon: "bi-sliders",                 color: C.warning },
  ];

  // Lotes del producto (para elegir de cuál sale)
  useEffect(() => {
    api.get(`/inventario/${item.id}/lotes`).then((r) => setLotes((r.data.data || []).filter((l) => Number(l.cantidad) > 0))).catch(() => {});
  }, [item.id]);

  const guardar = async () => {
    if (!cantidad || Number(cantidad) <= 0) { setErr("Ingresa una cantidad válida"); return; }
    setSaving(true); setErr("");
    try {
      const r = await api.post(`/inventario/${item.id}/movimiento`, {
        tipo, cantidad: Number(cantidad), motivo, referencia,
        ...(tipo === "ENTRADA" && lote.trim() ? { lote: lote.trim(), vence: vence || null } : {}),
        ...(tipo === "SALIDA" && loteId ? { lote_id: Number(loteId) } : {}),
      });
      if (r.data?.avisos?.length) window.alert(r.data.avisos.join("\n"));
      onSaved();
    } catch (e) {
      setErr(e.response?.data?.msg || "Error al registrar movimiento");
    } finally {
      setSaving(false);
    }
  };

  const sel = TIPOS.find(t => t.v === tipo);

  return (
    <div className="modal d-block" style={{ background: "rgba(0,0,0,.45)" }}>
      <div className="modal-dialog">
        <div className="modal-content">
          <div className="modal-header" style={{ background: "#1a2744", color: "#fff" }}>
            <h5 className="modal-title">
              <i className="bi bi-arrow-left-right me-2" />
              Registrar movimiento — {item.nombre}
            </h5>
            <button className="btn-close btn-close-white" onClick={onClose} />
          </div>
          <div className="modal-body">
            {err && <div className="alert alert-danger py-2 mb-3">{err}</div>}
            <p className="text-muted small mb-3">
              Stock actual: <strong>{item.stock_actual} {item.unidad_medida}</strong>
            </p>
            <div className="d-flex gap-2 mb-3">
              {TIPOS.map(t => (
                <button
                  key={t.v}
                  className="btn btn-sm flex-fill"
                  style={{
                    background: tipo === t.v ? t.color + "22" : "#f8f9fa",
                    border: `2px solid ${tipo === t.v ? t.color : C.border}`,
                    color: tipo === t.v ? t.color : "#555",
                    fontWeight: 600,
                  }}
                  onClick={() => setTipo(t.v)}
                >
                  <i className={`bi ${t.icon} me-1`} />{t.label}
                </button>
              ))}
            </div>
            <div className="mb-3">
              <label className="form-label fw-semibold">
                {tipo === "AJUSTE" ? "Nuevo stock total" : "Cantidad"}
              </label>
              <input
                className="form-control"
                type="number" min="0.01" step="0.01"
                value={cantidad}
                onChange={e => setCantidad(e.target.value)}
                placeholder={tipo === "AJUSTE" ? "Ej. 50" : "Ej. 10"}
                autoFocus
              />
              {tipo === "AJUSTE" && (
                <div className="form-text" style={{ color: sel.color }}>
                  El stock se ajustará al valor indicado, sin importar el stock actual.
                </div>
              )}
            </div>
            {tipo === "ENTRADA" && (
              <div className="row g-2 mb-3">
                <div className="col-7">
                  <label className="form-label fw-semibold">Lote <span className="text-muted fw-normal">(opcional)</span></label>
                  <input className="form-control" value={lote} onChange={e => setLote(e.target.value)} placeholder="Ej. C1234A" />
                </div>
                <div className="col-5">
                  <label className="form-label fw-semibold">Vence</label>
                  <input className="form-control" type="month" value={vence} onChange={e => setVence(e.target.value)} disabled={!lote.trim()} />
                </div>
                <div className="form-text">Con el lote, el sistema avisa antes del vencimiento y sabe a qué pacientes se aplicó.</div>
              </div>
            )}
            {tipo === "SALIDA" && lotes.length > 0 && (
              <div className="mb-3">
                <label className="form-label fw-semibold">¿De qué lote sale?</label>
                <select className="form-select" value={loteId} onChange={e => setLoteId(e.target.value)}>
                  <option value="">Automático (sale primero el que vence antes)</option>
                  {lotes.map(l => <option key={l.id} value={l.id}>{Number(l.dias) < 0 ? "⚠ VENCIDO · " : ""}Lote {l.lote}{l.vence ? ` · vence ${l.vence.slice(0, 7)}` : ""} · quedan {Number(l.cantidad)}</option>)}
                </select>
                {lotes.find(l => String(l.id) === loteId && Number(l.dias) < 0) && (
                  <div className="form-text fw-semibold" style={{ color: C.danger }}>
                    <i className="bi bi-exclamation-octagon me-1" />Ese lote está vencido. Si lo va a desechar, use «Dar de baja por vencimiento» en Lotes.
                  </div>
                )}
              </div>
            )}
            <div className="mb-3">
              <label className="form-label fw-semibold">Motivo</label>
              <input className="form-control" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej. Compra, Uso en procedimiento, Vencimiento..." />
            </div>
            <div>
              <label className="form-label fw-semibold">Referencia (factura, orden, etc.)</label>
              <input className="form-control" value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="Opcional" />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary btn-sm" onClick={guardar} disabled={saving}>
              {saving ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-check2 me-1" />}
              Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal historial ─────────────────────────────────────────────── */
function ModalHistorial({ item, onClose }) {
  const [movs, setMovs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/inventario/${item.id}/movimientos`)
      .then(r => setMovs(r.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [item.id]);

  const colorTipo = { ENTRADA: C.success, SALIDA: C.danger, AJUSTE: C.warning };
  const iconTipo  = { ENTRADA: "bi-arrow-down-circle-fill", SALIDA: "bi-arrow-up-circle-fill", AJUSTE: "bi-sliders" };

  return (
    <div className="modal d-block" style={{ background: "rgba(0,0,0,.45)" }}>
      <div className="modal-dialog modal-lg modal-dialog-scrollable">
        <div className="modal-content">
          <div className="modal-header" style={{ background: "#1a2744", color: "#fff" }}>
            <h5 className="modal-title">
              <i className="bi bi-clock-history me-2" />
              Historial — {item.nombre}
            </h5>
            <button className="btn-close btn-close-white" onClick={onClose} />
          </div>
          <div className="modal-body p-0">
            {loading ? (
              <div className="text-center py-4"><span className="spinner-border text-primary" /></div>
            ) : movs.length === 0 ? (
              <div className="text-center py-4 text-muted">Sin movimientos registrados</div>
            ) : (
              <div className="table-responsive"><table className="table table-sm table-hover mb-0">
                <thead style={{ background: "#f8f9fa" }}>
                  <tr>
                    <th>Fecha</th><th>Tipo</th><th>Cantidad</th>
                    <th>Stock antes → después</th><th>Motivo</th><th>Lote</th><th>Usuario</th>
                  </tr>
                </thead>
                <tbody>
                  {movs.map(m => (
                    <tr key={m.id}>
                      <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>
                        {new Date(m.creado_en).toLocaleString("es")}
                      </td>
                      <td>
                        <span style={{ color: colorTipo[m.tipo], fontWeight: 600, fontSize: "0.8rem" }}>
                          <i className={`bi ${iconTipo[m.tipo]} me-1`} />{m.tipo}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{m.cantidad}</td>
                      <td style={{ fontSize: "0.8rem" }}>{m.stock_antes} → <strong>{m.stock_despues}</strong></td>
                      <td style={{ fontSize: "0.8rem" }}>
                        {m.motivo || "—"}
                        {m.pac_nombres && <div style={{ color: C.accent }}><i className="bi bi-person me-1" />{m.pac_nombres} {m.pac_apellidos}</div>}
                      </td>
                      <td style={{ fontSize: "0.8rem" }}>{m.lote || "—"}</td>
                      <td style={{ fontSize: "0.8rem" }}>{m.usu_nombres} {m.usu_apellidos}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   Página principal
═══════════════════════════════════════════════════════════════════ */
export default function Inventario() {
  const [items,      setItems]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [q,          setQ]          = useState("");
  const [catFilter,  setCatFilter]  = useState("");
  const [bajoStock,  setBajoStock]  = useState(false);
  const [agotados,   setAgotados]   = useState(false);
  const [categorias, setCategorias] = useState([]);
  const [resumen,    setResumen]    = useState(null);
  const [modalKits,  setModalKits]  = useState(false);
  const [movTipo,    setMovTipo]    = useState("ENTRADA");
  const [revAviso,   setRevAviso]   = useState(0);
  const [params, setParams] = useSearchParams();
  const verVencimientos = params.get("vencimientos") === "1";

  const [modalItem,  setModalItem]  = useState(null); // null | {} | item
  const [modalMov,   setModalMov]   = useState(null); // item | null
  const [modalHist,  setModalHist]  = useState(null); // item | null
  const [modalLotes, setModalLotes] = useState(null); // item | null
  const [modalTraza, setModalTraza] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null); // item | null
  const [deleting,   setDeleting]   = useState(false);

  const cargar = useCallback(() => {
    setLoading(true);
    const params = {};
    if (q.trim())      params.q = q.trim();
    if (catFilter)     params.categoria = catFilter;
    if (bajoStock)     params.bajo_stock = "1";
    if (agotados)      params.agotados = "1";
    Promise.all([
      api.get("/inventario", { params }),
      api.get("/inventario/categorias"),
    ])
      .then(([r1, r2]) => {
        setItems(r1.data.data || []);
        setCategorias(r2.data.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    api.get("/inventario/resumen").then((r) => setResumen(r.data.data)).catch(() => {});
  }, [q, catFilter, bajoStock, agotados]);

  useEffect(() => {
    const t = setTimeout(cargar, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [cargar, q]);

  // Desde la campanita: ?item=ID&accion=entrada|lotes abre ese producto; ?vencimientos=1 abre la lista
  useEffect(() => {
    const id = Number(params.get("item"));
    const accion = params.get("accion");
    if (!id) return;
    api.get(`/inventario/${id}`).then((r) => {
      const it = r.data.data;
      if (!it) return;
      if (accion === "entrada") { setMovTipo("ENTRADA"); setModalMov(it); }
      else setModalLotes(it);
    }).catch(() => {});
    setParams((p) => { const n = new URLSearchParams(p); n.delete("item"); n.delete("accion"); return n; }, { replace: true });
  }, [params, setParams]);

  const eliminar = async () => {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      await api.delete(`/inventario/${confirmDel.id}`);
      setConfirmDel(null);
      cargar();
    } catch (e) {
      alert(e.response?.data?.msg || "Error al eliminar");
    } finally {
      setDeleting(false);
    }
  };

  const filtrando = q || catFilter || bajoStock || agotados;
  const venceTxt = (f) => {
    if (!f) return null;
    const d = Math.round((new Date(f.slice(0, 10) + "T12:00:00") - new Date()) / 864e5);
    const color = d < 0 ? C.danger : d <= 30 ? C.warning : C.muted;
    return <span style={{ color, fontSize: "0.75rem", fontWeight: d <= 30 ? 600 : 400 }}><i className="bi bi-calendar-event me-1" />{d < 0 ? "Vencido" : `Vence ${f.slice(0, 7)}`}</span>;
  };
  const Foto = ({ it, size = 38 }) => (
    <div style={{ width: size, height: size, borderRadius: 8, background: "#eef2f7", overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {it.foto_url ? <img src={fotoSrc(it.foto_url)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
        : <i className="bi bi-box-seam" style={{ color: "#94a3b8" }} />}
    </div>
  );

  return (
    <>
      <style>{`
        .inv-root { background: ${C.bg}; min-height: 100vh; margin: -1.5rem; width: calc(100% + 3rem); }
        .inv-header { background: linear-gradient(135deg, #1a2744 0%, #243b72 100%); padding: 20px 24px; color: #fff; }
        .inv-body { padding: 20px 24px; }
        .inv-card { background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,.06); border: 1px solid ${C.border}; }
        .inv-row { border-bottom: 1px solid ${C.border}; transition: background .12s; }
        .inv-row:last-child { border-bottom: none; }
        .inv-row:hover { background: #f8faff; }
        .inv-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
        .inv-kpi { background: #fff; border: 1px solid ${C.border}; border-radius: 12px; padding: 12px 14px; display: flex; gap: 12px; align-items: center; box-shadow: 0 2px 8px rgba(0,0,0,.04); }
        .inv-kpi-btn { cursor: pointer; transition: transform .12s; }
        .inv-kpi-btn:hover { transform: translateY(-1px); }
        .inv-kpi-ico { width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0; }
        .inv-kpi-lbl { font-size: .74rem; color: ${C.muted}; font-weight: 600; }
        .inv-kpi-val { font-size: 1.2rem; font-weight: 800; color: #0f172a; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .inv-kpi-sub { font-size: .72rem; color: ${C.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        @media (min-width: 1600px) { .inv-kpis { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
        @media (max-width: 767px) { .inv-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .inv-kpi { padding: 10px; gap: 8px; } .inv-kpi-ico { width: 32px; height: 32px; font-size: 1rem; } .inv-kpi-val { font-size: 1rem; } }
        @media (max-width: 600px) { .inv-body { padding: 12px; } }
      `}</style>

      <div className="inv-root">
        {/* Header */}
        <div className="inv-header">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <h4 className="mb-0 fw-bold">
                <i className="bi bi-boxes me-2" />
                Inventario
              </h4>
              <p className="mb-0 opacity-75" style={{ fontSize: "0.84rem" }}>
                Control de stock de insumos y materiales
              </p>
            </div>
            <div className="d-flex gap-2 flex-wrap">
            <button className="btn btn-sm btn-outline-light" style={{ fontWeight: 600 }} onClick={() => setModalKits(true)}>
              <i className="bi bi-box2-heart me-1" />Kits
            </button>
            <button className="btn btn-sm btn-outline-light" style={{ fontWeight: 600 }} onClick={() => setModalTraza(true)}>
              <i className="bi bi-search me-1" />¿A quién se aplicó un lote?
            </button>
            <button
              className="btn btn-sm"
              style={{ background: C.accent, color: "#fff", fontWeight: 600 }}
              onClick={() => setModalItem({})}
            >
              <i className="bi bi-plus-lg me-1" />
              Nuevo ítem
            </button>
            </div>
          </div>

        </div>

        <div className="inv-body">
          {resumen && (
            <>
              <div className="inv-kpis mb-3">
                {[
                  { k: "valor", label: "Valor del inventario", value: dinero(resumen.valor_costo), sub: resumen.valor_venta > 0 ? `A precio de venta: ${dinero(resumen.valor_venta)}` : `${resumen.productos} productos`, icon: "bi-cash-stack", color: "#2563eb" },
                  { k: "agotados", label: "Agotados", value: resumen.agotados, sub: "Ver cuáles", icon: "bi-x-octagon", color: C.danger, on: agotados, click: () => { setAgotados((a) => !a); setBajoStock(false); } },
                  { k: "bajo", label: "Stock bajo", value: resumen.bajo, sub: "Por reponer", icon: "bi-exclamation-triangle", color: C.warning, on: bajoStock, click: () => { setBajoStock((b) => !b); setAgotados(false); } },
                  { k: "vence", label: "Vencen en 30 días", value: resumen.por_vencer, sub: resumen.vencidos ? `${resumen.vencidos} lote(s) ya vencidos` : "Lotes con existencia", icon: "bi-calendar-x", color: resumen.vencidos ? C.danger : "#a855f7" },
                  { k: "consumo", label: "Usado este mes", value: dinero(resumen.consumo_mes), sub: `${resumen.productos_usados_mes} productos distintos`, icon: "bi-graph-down-arrow", color: "#0d9488" },
                  { k: "compras", label: "Entradas este mes", value: dinero(resumen.entradas_mes), sub: "Compras y reposición", icon: "bi-cart-check", color: C.success },
                ].map((t) => (
                  <div key={t.k} className={`inv-kpi${t.click ? " inv-kpi-btn" : ""}`} onClick={t.click} role={t.click ? "button" : undefined}
                    style={{ borderColor: t.on ? t.color : undefined, boxShadow: t.on ? `0 0 0 2px ${t.color}33` : undefined }}>
                    <div className="inv-kpi-ico" style={{ background: t.color + "18", color: t.color }}><i className={`bi ${t.icon}`} /></div>
                    <div style={{ minWidth: 0 }}>
                      <div className="inv-kpi-lbl">{t.label}</div>
                      <div className="inv-kpi-val">{t.value}</div>
                      <div className="inv-kpi-sub">{t.sub}</div>
                    </div>
                  </div>
                ))}
              </div>
              {resumen.bajas_vencidos_mes > 0 && (
                <div className="mb-2" style={{ fontSize: "0.78rem", color: C.danger }}>
                  <i className="bi bi-trash3 me-1" />Este mes se dieron de baja por vencimiento productos por {dinero(resumen.bajas_vencidos_mes)}.
                </div>
              )}
              {resumen.sin_costo > 0 && resumen.productos > 0 && (
                <div className="text-muted mb-2" style={{ fontSize: "0.78rem" }}>
                  <i className="bi bi-info-circle me-1" />{resumen.sin_costo} producto(s) no tienen precio de costo y no suman al valor.
                </div>
              )}
              {resumen.mas_usados?.length > 0 && (
                <div className="inv-card mb-3 p-3">
                  <div className="fw-semibold mb-2" style={{ fontSize: "0.88rem" }}><i className="bi bi-bar-chart me-1" />Lo más usado este mes</div>
                  {resumen.mas_usados.map((m) => {
                    const max = resumen.mas_usados[0].cantidad || 1;
                    return (
                      <div key={m.id} className="d-flex align-items-center gap-2 mb-1" style={{ fontSize: "0.82rem" }}>
                        <div style={{ width: "38%", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.nombre}</div>
                        <div style={{ flex: 1, background: "#eef2f7", borderRadius: 6, height: 8 }}>
                          <div style={{ width: `${Math.max(4, (m.cantidad / max) * 100)}%`, background: "#0d9488", height: 8, borderRadius: 6 }} />
                        </div>
                        <div style={{ whiteSpace: "nowrap", color: C.muted }}>{m.cantidad} {m.unidad_medida}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
          <AvisoVencimientos key={`${verVencimientos ? "v" : "n"}${revAviso}`} abiertoInicial={verVencimientos}
            onVer={(itemId) => { api.get(`/inventario/${itemId}`).then((r) => r.data.data && setModalLotes(r.data.data)).catch(() => {}); }} />
          {/* Filtros */}
          <div className="d-flex gap-2 flex-wrap mb-3">
            <input
              className="form-control form-control-sm"
              style={{ maxWidth: 260 }}
              placeholder="Buscar por nombre o código..."
              value={q}
              onChange={e => setQ(e.target.value)}
            />
            <select
              className="form-select form-select-sm"
              style={{ maxWidth: 200 }}
              value={catFilter}
              onChange={e => setCatFilter(e.target.value)}
            >
              <option value="">Todas las categorías</option>
              {categorias.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <button
              className="btn btn-sm"
              style={{
                background: bajoStock ? C.warning + "22" : "#f8f9fa",
                border: `1px solid ${bajoStock ? C.warning : C.border}`,
                color: bajoStock ? C.warning : "#555",
                fontWeight: 600,
              }}
              onClick={() => { setBajoStock(b => !b); setAgotados(false); }}
            >
              <i className="bi bi-exclamation-triangle me-1" />
              Bajo stock
            </button>
            <button
              className="btn btn-sm"
              style={{
                background: agotados ? C.danger + "18" : "#f8f9fa",
                border: `1px solid ${agotados ? C.danger : C.border}`,
                color: agotados ? C.danger : "#555",
                fontWeight: 600,
              }}
              onClick={() => { setAgotados(a => !a); setBajoStock(false); }}
            >
              <i className="bi bi-x-octagon me-1" />
              Agotados
            </button>
          </div>

          {/* Tabla */}
          <div className="inv-card">
            {loading ? (
              <div className="text-center py-5"><span className="spinner-border text-primary" /></div>
            ) : items.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <i className="bi bi-boxes" style={{ fontSize: "2.5rem", opacity: 0.3 }} />
                <p className="mt-2 mb-0">No hay ítems{filtrando ? " con esos filtros" : ""}.</p>
                {!filtrando && (
                  <button className="btn btn-sm btn-primary mt-3" onClick={() => setModalItem({})}>
                    <i className="bi bi-plus-lg me-1" />Agregar primer ítem
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop */}
                <div className="d-none d-md-block">
                  <table className="table table-sm mb-0">
                    <thead style={{ background: "#f8f9fa" }}>
                      <tr>
                        <th>Producto</th>
                        <th>Categoría</th>
                        <th>Stock</th>
                        <th>Ubicación</th>
                        <th>Precio</th>
                        <th style={{ textAlign: "right" }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(it => (
                        <tr key={it.id} className="inv-row">
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Foto it={it} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 500 }}>{it.nombre}</div>
                                <div style={{ fontSize: "0.75rem", color: C.muted }}>
                                  {[it.codigo, it.presentacion].filter(Boolean).join(" · ")}
                                </div>
                                {venceTxt(it.proximo_vence)}
                              </div>
                            </div>
                          </td>
                          <td style={{ fontSize: "0.82rem" }}>{it.categoria || <span className="text-muted">—</span>}</td>
                          <td>
                            <StockBadge actual={it.stock_actual} minimo={it.stock_minimo} />
                            <div style={{ fontSize: "0.72rem", color: C.muted }}>{it.unidad_medida}</div>
                          </td>
                          <td style={{ fontSize: "0.82rem" }}>{it.ubicacion || <span className="text-muted">—</span>}</td>
                          <td style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>
                            {it.precio_costo != null && Number(it.precio_costo) > 0 ? <div>Costo {dinero(it.precio_costo)}</div> : <span className="text-muted">—</span>}
                            {it.precio_venta != null && Number(it.precio_venta) > 0 && <div style={{ color: C.success }}>Venta {dinero(it.precio_venta)}</div>}
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            <button className="btn btn-xs btn-outline-success me-1" title="Entrada/Salida" onClick={() => { setMovTipo("ENTRADA"); setModalMov(it); }}>
                              <i className="bi bi-arrow-left-right" />
                            </button>
                            <button className="btn btn-xs btn-outline-info me-1" title="Lotes y vencimientos" onClick={() => setModalLotes(it)}>
                              <i className="bi bi-upc-scan" />
                            </button>
                            <button className="btn btn-xs btn-outline-secondary me-1" title="Historial" onClick={() => setModalHist(it)}>
                              <i className="bi bi-clock-history" />
                            </button>
                            <button className="btn btn-xs btn-outline-primary me-1" title="Editar" onClick={() => setModalItem(it)}>
                              <i className="bi bi-pencil" />
                            </button>
                            <button className="btn btn-xs btn-outline-danger" title="Eliminar" onClick={() => setConfirmDel(it)}>
                              <i className="bi bi-trash" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile */}
                <div className="d-md-none">
                  {items.map(it => (
                    <div key={it.id} className="inv-row p-3">
                      <div className="d-flex gap-2 align-items-start">
                        <Foto it={it} size={46} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{it.nombre}</div>
                          <div style={{ fontSize: "0.75rem", color: C.muted }}>
                            {[it.codigo, it.presentacion, it.categoria].filter(Boolean).join(" · ")}
                          </div>
                          {it.ubicacion && <div style={{ fontSize: "0.75rem", color: C.muted }}><i className="bi bi-geo-alt me-1" />{it.ubicacion}</div>}
                          {venceTxt(it.proximo_vence)}
                        </div>
                        <StockBadge actual={it.stock_actual} minimo={it.stock_minimo} />
                      </div>
                      <div className="d-flex gap-1 mt-2">
                        <button className="btn btn-xs btn-outline-success flex-fill" onClick={() => { setMovTipo("ENTRADA"); setModalMov(it); }}>
                          <i className="bi bi-arrow-left-right me-1" />Mover
                        </button>
                        <button className="btn btn-xs btn-outline-info flex-fill" onClick={() => setModalLotes(it)}>
                          <i className="bi bi-upc-scan me-1" />Lotes
                        </button>
                        <button className="btn btn-xs btn-outline-secondary flex-fill" onClick={() => setModalHist(it)}>
                          <i className="bi bi-clock-history me-1" />Historial
                        </button>
                        <button className="btn btn-xs btn-outline-primary" onClick={() => setModalItem(it)}>
                          <i className="bi bi-pencil" />
                        </button>
                        <button className="btn btn-xs btn-outline-danger" onClick={() => setConfirmDel(it)}>
                          <i className="bi bi-trash" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Modales */}
      {modalItem !== null && (
        <ModalItem
          item={modalItem?.id ? modalItem : null}
          onClose={() => setModalItem(null)}
          onSaved={() => { setModalItem(null); cargar(); }}
        />
      )}
      {modalMov && (
        <ModalMovimiento
          item={modalMov}
          tipoInicial={movTipo}
          onClose={() => setModalMov(null)}
          onSaved={() => { setModalMov(null); cargar(); }}
        />
      )}
      {modalHist && (
        <ModalHistorial item={modalHist} onClose={() => setModalHist(null)} />
      )}
      {modalLotes && <ModalLotes item={modalLotes} onClose={() => setModalLotes(null)} onCambio={() => { cargar(); setRevAviso((n) => n + 1); }} />}
      {modalTraza && <ModalTrazabilidad onClose={() => setModalTraza(false)} />}
      {modalKits && <ModalKits onClose={() => setModalKits(false)} />}

      {/* Confirmar eliminar */}
      {confirmDel && (
        <div className="modal d-block" style={{ background: "rgba(0,0,0,.45)" }}>
          <div className="modal-dialog modal-sm">
            <div className="modal-content">
              <div className="modal-body text-center py-4">
                <i className="bi bi-exclamation-triangle-fill text-danger" style={{ fontSize: "2rem" }} />
                <p className="mt-2 mb-1 fw-semibold">¿Eliminar «{confirmDel.nombre}»?</p>
                <p className="text-muted small mb-3">Se eliminarán también todos sus movimientos.</p>
                <div className="d-flex gap-2 justify-content-center">
                  <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDel(null)}>Cancelar</button>
                  <button className="btn btn-danger btn-sm" onClick={eliminar} disabled={deleting}>
                    {deleting ? <span className="spinner-border spinner-border-sm" /> : "Eliminar"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
