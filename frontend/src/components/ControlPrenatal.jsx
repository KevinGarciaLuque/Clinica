// 🤰 Control prenatal — Historia Clínica Perinatal CLAP/SMR – OPS/OMS.
// Pestaña del perfil (solo pacientes mujeres, módulo «control_prenatal»). Cada embarazo guarda
// los bloques de la hoja, los controles prenatales y del puerperio. Imprime las 2 páginas.
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/api";
import { useAuth } from "../auth/AuthContext";
import { ahoraLocalInput } from "../utils/hojaEvolucion";
import {
  SECCIONES, CAMPOS_CONTROL, CAMPOS_PUERPERIO, enAlerta, fumEfectiva, fppDe, edadGestacional, trimestre,
  imc, estadoNutricional, alertasEmbarazo, edadEn,
} from "../utils/perinatal";
import { imprimirHistoriaPerinatal, graficaImc } from "../utils/perinatalImprimir";

const ROSA = "#db2777";
const AMARILLO = "#fef08a";
const fmt = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "—");
const motivo = (e) => e?.response?.data?.msg || "No se pudo guardar. Intente de nuevo.";

const sec = (id) => { const { titulo, icono } = SECCIONES.find((x) => x.id === id); return { id, titulo, icono }; };
// Pasos de la hoja, en el orden en que se llenan durante el embarazo
const GRUPOS_PASOS = [
  { titulo: "Embarazo", icono: "bi-heart-pulse", pasos: [
    sec("identificacion"), sec("antecedentes"), sec("gestacion"),
    { id: "controles", titulo: "Controles", icono: "bi-clipboard2-pulse" },
    { id: "nutricion", titulo: "Nutrición", icono: "bi-graph-up" },
  ] },
  { titulo: "Parto y después", icono: "bi-hospital", pasos: [
    { ...sec("parto"), titulo: "Parto / Aborto" }, sec("recien_nacido"),
    { id: "puerperio", titulo: "Puerperio", icono: "bi-thermometer-half" }, sec("egreso"),
  ] },
];

const CSS_PASOS = `
.cp-nav { display: flex; gap: 14px; overflow-x: auto; padding: 12px 14px; background: #fdf2f8; border-bottom: 1px solid #fbcfe8; scroll-snap-type: x proximity; }
.cp-nav::-webkit-scrollbar { height: 6px; } .cp-nav::-webkit-scrollbar-thumb { background: #f9a8d4; border-radius: 3px; }
.cp-grupo { flex: 0 0 auto; } .cp-grupo-t { font-size: 10.5px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: #9d174d; margin: 0 0 6px 2px; }
.cp-pasos { display: flex; gap: 6px; }
.cp-paso { position: relative; display: flex; align-items: center; gap: 8px; min-width: 132px; padding: 7px 10px; border-radius: 10px; border: 1px solid #f5d0e6; background: #fff; text-align: left; cursor: pointer; scroll-snap-align: start; transition: all .15s; }
.cp-paso:hover { border-color: #f472b6; box-shadow: 0 2px 8px rgba(219,39,119,.12); }
.cp-paso.on { background: #db2777; border-color: #db2777; box-shadow: 0 4px 12px rgba(219,39,119,.3); }
.cp-ic { width: 30px; height: 30px; flex: 0 0 30px; border-radius: 50%; display: grid; place-items: center; background: #fce7f3; color: #db2777; font-size: 14px; }
.cp-paso.lleno .cp-ic { background: #dcfce7; color: #16a34a; } .cp-paso.on .cp-ic { background: rgba(255,255,255,.22); color: #fff; }
.cp-tit { font-size: 12.5px; font-weight: 600; color: #1f2937; line-height: 1.15; white-space: nowrap; }
.cp-sub { font-size: 10.5px; color: #6b7280; white-space: nowrap; } .cp-paso.on .cp-tit, .cp-paso.on .cp-sub { color: #fff; }
.cp-barra { height: 3px; border-radius: 2px; background: #f3f4f6; margin-top: 3px; overflow: hidden; } .cp-barra > i { display: block; height: 100%; background: #16a34a; }
.cp-paso.on .cp-barra { background: rgba(255,255,255,.3); } .cp-paso.on .cp-barra > i { background: #fff; }
.cp-al { position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: #facc15; color: #713f12; font-size: 10.5px; font-weight: 700; display: grid; place-items: center; border: 2px solid #fff; }
.cp-resumen { min-width: 112px; align-self: flex-end; }
.cp-sep { width: 1px; background: #fbcfe8; align-self: stretch; flex: 0 0 1px; }
.cp-pasos { padding-top: 6px; } .cp-resumen { margin-top: 6px; }
@media (min-width: 992px) {
  .cp-nav { flex-wrap: wrap; overflow: visible; row-gap: 10px; }
  .cp-sep { display: none; }
  .cp-pasos { flex-wrap: wrap; }
}
`;

/** Un campo de la hoja */
function Campo({ c, v, onChange }) {
  const alerta = enAlerta(c, v);
  const fondo = alerta ? { background: AMARILLO, borderColor: "#ca8a04" } : undefined;
  if (c.t === "sn") {
    return (
      <div className="btn-group btn-group-sm" role="group">
        {[["si", "Sí"], ["no", "No"]].map(([val, txt]) => (
          <button key={val} type="button"
            className={`btn ${v === val ? (alerta ? "btn-warning" : "btn-primary") : "btn-outline-secondary"}`}
            onClick={() => onChange(v === val ? "" : val)}>{txt}</button>
        ))}
      </div>
    );
  }
  if (c.t === "op") {
    if (c.op.length <= 4) {
      return (
        <div className="d-flex flex-wrap gap-1">
          {c.op.map((o) => (
            <button key={o} type="button"
              className={`btn btn-sm ${v === o ? (alerta ? "btn-warning" : "btn-primary") : "btn-outline-secondary"}`}
              onClick={() => onChange(v === o ? "" : o)}>{o}</button>
          ))}
        </div>
      );
    }
    return (
      <select className="form-select form-select-sm" style={fondo} value={v || ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {c.op.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (c.t === "area") {
    return <textarea className="form-control form-control-sm" rows={2} style={fondo} value={v || ""} onChange={(e) => onChange(e.target.value)} />;
  }
  const tipo = c.t === "num" ? "number" : c.t === "fecha" ? "date" : c.t === "hora" ? "time" : "text";
  return (
    <input type={tipo} className="form-control form-control-sm" style={fondo} value={v ?? ""} step={c.t === "num" ? "any" : undefined}
      inputMode={c.t === "num" ? "decimal" : undefined} onChange={(e) => onChange(e.target.value)} />
  );
}

function Grupos({ grupos, valores, onChange, extra }) {
  return grupos.map((g) => (
    <div key={g.titulo} className="mb-3">
      <div className="fw-semibold small text-uppercase mb-2" style={{ color: ROSA, letterSpacing: 0.5 }}>{g.titulo}</div>
      <div className="row g-2">
        {g.campos.map((c) => (
          <div key={c.k} className={c.t === "area" ? "col-12" : (c.t === "op" && c.op.length <= 4 && c.op.length > 2) || c.op?.length > 4 ? "col-12 col-md-6" : "col-6 col-md-4 col-xl-3"}>
            <label className="form-label small mb-1 text-muted d-block">{c.l}</label>
            {c.superior ? extra?.[c.k] : <Campo c={c} v={valores?.[c.k]} onChange={(val) => onChange(c.k, val)} />}
          </div>
        ))}
      </div>
    </div>
  ));
}

/** Formulario de un control (prenatal o puerperio) */
function FormControl({ campos, inicial, fum, talla, onGuardar, onCancelar, guardando, tipo }) {
  const [fecha, setFecha] = useState(inicial?.fecha || ahoraLocalInput().slice(0, 10));
  const [d, setD] = useState(inicial?.datos || {});
  const eg = tipo === "PRENATAL" ? edadGestacional(fum, fecha) : null;
  const vImc = tipo === "PRENATAL" ? imc(d.peso, talla) : null;
  const est = eg && vImc ? estadoNutricional(vImc, eg.sem + eg.dias / 7) : null;
  return (
    <div className="card border-0 shadow-sm mb-3" style={{ borderLeft: `4px solid ${ROSA}` }}>
      <div className="card-body">
        <div className="d-flex flex-wrap gap-3 align-items-end mb-3">
          <div>
            <label className="form-label small mb-1 text-muted d-block">Fecha</label>
            <input type="date" className="form-control form-control-sm" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </div>
          {tipo === "PRENATAL" && (
            <div className="small">
              <div className="text-muted">Edad gestacional</div>
              <b>{eg ? eg.texto : fum ? "Fuera de rango" : "Falta la FUM"}</b>
            </div>
          )}
          {vImc && (
            <div className="small">
              <div className="text-muted">IMC</div>
              <b>{vImc}</b>{est && <span className="badge ms-1" style={{ background: est.color }}>{est.texto}</span>}
            </div>
          )}
        </div>
        <div className="row g-2">
          {campos.map((c) => (
            <div key={c.k} className={c.t === "area" ? "col-12" : "col-6 col-md-4 col-xl-3"}>
              <label className="form-label small mb-1 text-muted d-block">{c.l}</label>
              <Campo c={c} v={d[c.k]} onChange={(val) => setD((x) => ({ ...x, [c.k]: val }))} />
            </div>
          ))}
        </div>
        <div className="d-flex gap-2 justify-content-end mt-3">
          <button type="button" className="btn btn-sm btn-light" onClick={onCancelar} disabled={guardando}>Cancelar</button>
          <button type="button" className="btn btn-sm text-white" style={{ background: ROSA }} disabled={guardando}
            onClick={() => onGuardar({ fecha, datos: d })}>
            {guardando ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-check2 me-1" />}Guardar control
          </button>
        </div>
      </div>
    </div>
  );
}

/** Tabla de controles con edición */
function Controles({ emb, tipo, campos, fum, talla, recargar, puedeBorrar, prellenado }) {
  // Desde la consulta: si todavía no hay control de hoy, el formulario se abre ya lleno
  const hoyIso = ahoraLocalInput().slice(0, 10);
  const hayHoy = (emb.controles || []).some((c) => c.tipo === tipo && c.fecha === hoyIso);
  const [editando, setEditando] = useState(prellenado && !hayHoy ? "nuevo" : null); // null | "nuevo" | control
  const [guardando, setGuardando] = useState(false);
  const lista = (emb.controles || []).filter((c) => c.tipo === tipo);
  const guardar = async ({ fecha, datos }) => {
    setGuardando(true);
    try {
      if (editando === "nuevo") await api.post(`/perinatal/${emb.id}/controles`, { tipo, fecha, datos });
      else await api.put(`/perinatal/controles/${editando.id}`, { fecha, datos });
      setEditando(null);
      await recargar();
    } catch (e) { alert(motivo(e)); } finally { setGuardando(false); }
  };
  const borrar = async (c) => {
    if (!window.confirm(`¿Eliminar el control del ${fmt(c.fecha)}?`)) return;
    try { await api.delete(`/perinatal/controles/${c.id}`); await recargar(); } catch (e) { alert(motivo(e)); }
  };
  const visibles = campos.filter((f) => f.k !== "pa_d" && f.t !== "area");
  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
        <div className="small text-muted">{lista.length} control(es) registrados</div>
        {!editando && (
          <button type="button" className="btn btn-sm text-white" style={{ background: ROSA }} onClick={() => setEditando("nuevo")}>
            <i className="bi bi-plus-lg me-1" />Nuevo control
          </button>
        )}
      </div>
      {editando && (
        <FormControl key={editando === "nuevo" ? "nuevo" : editando.id} campos={campos} tipo={tipo} fum={fum} talla={talla}
          inicial={editando === "nuevo" ? (prellenado ? { datos: prellenado } : null) : editando} guardando={guardando}
          onGuardar={guardar} onCancelar={() => setEditando(null)} />
      )}
      {lista.length === 0 && !editando ? (
        <div className="text-center text-muted py-4 small">Todavía no hay controles registrados.</div>
      ) : lista.length > 0 && (
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle small mb-0">
            <thead className="table-light">
              <tr>
                <th>#</th><th>Fecha</th>{tipo === "PRENATAL" && <th>EG</th>}
                {visibles.map((f) => <th key={f.k} className="text-nowrap">{f.k === "pa_s" ? "P.A." : f.c || f.l}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {lista.map((c, i) => {
                const eg = tipo === "PRENATAL" ? edadGestacional(fum, c.fecha) : null;
                const notas = campos.find((f) => f.t === "area");
                return (
                  <tr key={c.id}>
                    <td>{i + 1}</td>
                    <td className="text-nowrap">{fmt(c.fecha)}</td>
                    {tipo === "PRENATAL" && <td className="text-nowrap">{eg ? `${eg.sem}+${eg.dias}` : "—"}</td>}
                    {visibles.map((f) => {
                      if (f.k === "pa_s") {
                        const fd = campos.find((x) => x.k === "pa_d");
                        const al = enAlerta(f, c.datos?.pa_s) || enAlerta(fd, c.datos?.pa_d);
                        return <td key={f.k} style={al ? { background: AMARILLO } : undefined} className="text-nowrap">
                          {c.datos?.pa_s || c.datos?.pa_d ? `${c.datos?.pa_s || "–"}/${c.datos?.pa_d || "–"}` : ""}</td>;
                      }
                      const v = c.datos?.[f.k];
                      return <td key={f.k} style={enAlerta(f, v) ? { background: AMARILLO } : undefined}>
                        {f.t === "sn" ? (v === "si" ? "Sí" : v === "no" ? "No" : "") : f.t === "fecha" ? (v ? fmt(v) : "") : v}</td>;
                    })}
                    <td className="text-end text-nowrap">
                      {notas && c.datos?.[notas.k] && <i className="bi bi-chat-left-text text-muted me-2" title={c.datos[notas.k]} />}
                      <button type="button" className="btn btn-sm btn-link p-0 me-2" title="Editar" onClick={() => setEditando(c)}><i className="bi bi-pencil" /></button>
                      {puedeBorrar(c.creado_por) && (
                        <button type="button" className="btn btn-sm btn-link text-danger p-0" title="Eliminar" onClick={() => borrar(c)}><i className="bi bi-trash" /></button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Nutricion({ emb, fum, talla, onGuardarObs, guardando }) {
  const prenatales = (emb.controles || []).filter((c) => c.tipo === "PRENATAL" && Number(c.datos?.peso) > 0);
  const puntos = prenatales.map((c) => {
    const eg = edadGestacional(fum, c.fecha);
    const sem = eg ? eg.sem + eg.dias / 7 : null;
    const v = imc(c.datos.peso, talla);
    return { id: c.id, fecha: c.fecha, peso: Number(c.datos.peso), sem, eg, imc: v, est: v && sem != null ? estadoNutricional(v, sem) : null };
  });
  const [obs, setObs] = useState(() => (emb.datos?.nutricion_obs?.length ? emb.datos.nutricion_obs : [{ fecha: "", texto: "" }]));
  const svg = useMemo(() => graficaImc(puntos.filter((p) => p.sem != null && p.imc != null)), [puntos]);
  return (
    <div>
      {!talla && <div className="alert alert-warning small py-2">Anote la <b>talla</b> en «Gestación actual» para calcular el IMC.</div>}
      {!fum && <div className="alert alert-warning small py-2">Anote la <b>FUM</b> (o la ecografía) para ubicar los controles por semana.</div>}
      <div className="table-responsive mb-3">
        <table className="table table-sm small align-middle mb-0">
          <thead className="table-light"><tr><th>Control</th><th>Fecha</th><th>EG</th><th>Peso (kg)</th><th>IMC</th><th>Estado</th><th>Ganancia por mes</th></tr></thead>
          <tbody>
            {puntos.length === 0 && <tr><td colSpan={7} className="text-center text-muted py-3">Registre el peso en los controles prenatales.</td></tr>}
            {puntos.map((p, i) => {
              const ant = puntos[i - 1];
              const dias = ant ? (Date.parse(p.fecha) - Date.parse(ant.fecha)) / 86400000 : 0;
              return (
                <tr key={p.id}>
                  <td>{i + 1}</td><td>{fmt(p.fecha)}</td><td>{p.eg ? `${p.eg.sem}+${p.eg.dias}` : "—"}</td><td>{p.peso}</td>
                  <td>{p.imc ?? "—"}</td>
                  <td>{p.est ? <span className="badge" style={{ background: p.est.color }}>{p.est.texto}</span> : "—"}</td>
                  <td>{ant && dias > 0 ? `${((p.peso - ant.peso) / dias * 30).toFixed(1)} kg` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row g-3">
        <div className="col-lg-8">
          <div className="small fw-semibold mb-1">IMC según semanas de gestación (Atalah)</div>
          <div className="border rounded p-2 bg-white" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
        <div className="col-lg-4 small">
          <div className="border rounded p-2 mb-2"><b>Talla:</b> {talla ? `${(Number(talla) / 100).toFixed(2)} m` : "—"}</div>
          <div className="border rounded p-2">
            <div><span className="badge" style={{ background: "#dc2626" }}>O</span> Obesidad</div>
            <div><span className="badge" style={{ background: "#d97706" }}>S</span> Sobrepeso</div>
            <div><span className="badge" style={{ background: "#16a34a" }}>N</span> Normal</div>
            <div><span className="badge" style={{ background: "#dc2626" }}>E</span> Enflaquecida</div>
          </div>
        </div>
      </div>
      <div className="mt-3">
        <div className="fw-semibold small text-uppercase mb-2" style={{ color: ROSA }}>Observaciones</div>
        {obs.map((o, i) => (
          <div key={i} className="d-flex gap-2 mb-2">
            <input type="date" className="form-control form-control-sm" style={{ maxWidth: 150 }} value={o.fecha || ""}
              onChange={(e) => setObs((l) => l.map((x, j) => (j === i ? { ...x, fecha: e.target.value } : x)))} />
            <input className="form-control form-control-sm" value={o.texto || ""} placeholder="Observación"
              onChange={(e) => setObs((l) => l.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
            <button type="button" className="btn btn-sm btn-light" title="Quitar" onClick={() => setObs((l) => l.filter((_, j) => j !== i))}><i className="bi bi-x" /></button>
          </div>
        ))}
        <div className="d-flex gap-2 justify-content-between">
          <button type="button" className="btn btn-sm btn-light" onClick={() => setObs((l) => [...l, { fecha: ahoraLocalInput().slice(0, 10), texto: "" }])}>
            <i className="bi bi-plus" /> Agregar observación
          </button>
          <button type="button" className="btn btn-sm text-white" style={{ background: ROSA }} disabled={guardando}
            onClick={() => onGuardarObs(obs.filter((o) => o.texto || o.fecha))}>
            <i className="bi bi-check2 me-1" />Guardar observaciones
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * @param paciente   paciente (con sexo y fecha de nacimiento)
 * @param prellenado (desde la consulta) datos para el control de hoy: peso, P.A., profesional, historia_id
 */
export default function ControlPrenatal({ paciente, prellenado = null }) {
  const { user } = useAuth();
  const hoy = ahoraLocalInput().slice(0, 10);
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  const [selId, setSelId] = useState(null);
  const [pest, setPest] = useState(prellenado ? "controles" : "resumen");
  const [borrador, setBorrador] = useState({}); // datos de la sección en edición
  const [fumEdit, setFumEdit] = useState("");
  const [sucio, setSucio] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [nuevaFum, setNuevaFum] = useState("");
  const [creando, setCreando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`/perinatal/paciente/${paciente.id}`);
      setLista(data.data || []);
      setError("");
      return data.data || [];
    } catch (e) {
      setError(e?.response?.data?.msg || "No se pudo cargar el control prenatal.");
      setLista([]);
      return [];
    }
  }, [paciente.id]);

  useEffect(() => { cargar(); }, [cargar]);

  const emb = useMemo(() => (lista || []).find((e) => e.id === selId) || (lista || [])[0] || null, [lista, selId]);
  const seccion = SECCIONES.find((s) => s.id === pest);

  // Al cambiar de embarazo o de pestaña, cargar el borrador de esa sección
  useEffect(() => {
    if (!emb) return;
    setBorrador({ ...(emb.datos?.[pest] || {}) });
    setFumEdit(emb.fum || "");
    setSucio(false);
  }, [emb, pest]);

  const puedeBorrar = (creadoPor) => user?.tipo === "ADMIN" || user?.tipo === "SUPER_ADMIN" || Number(creadoPor) === Number(user?.id);

  const cambiarPest = (p) => {
    if (sucio && !window.confirm("Hay cambios sin guardar en esta sección. ¿Salir sin guardar?")) return;
    setPest(p);
  };

  const guardarSeccion = async () => {
    if (!emb) return;
    setGuardando(true);
    try {
      const body = { datos: { ...(emb.datos || {}), [pest]: borrador } };
      if (pest === "gestacion") body.fum = fumEdit || null;
      const { data } = await api.put(`/perinatal/${emb.id}`, body);
      setLista((l) => l.map((e) => (e.id === emb.id ? data.data : e)));
      setSucio(false);
    } catch (e) { alert(motivo(e)); } finally { setGuardando(false); }
  };

  const guardarObs = async (obs) => {
    setGuardando(true);
    try {
      const { data } = await api.put(`/perinatal/${emb.id}`, { datos: { ...(emb.datos || {}), nutricion_obs: obs } });
      setLista((l) => l.map((e) => (e.id === emb.id ? data.data : e)));
    } catch (e) { alert(motivo(e)); } finally { setGuardando(false); }
  };

  const crear = async () => {
    setCreando(true);
    try {
      const { data } = await api.post("/perinatal", { paciente_id: paciente.id, fum: nuevaFum || null });
      const l = await cargar();
      setSelId(data.data?.id || l[0]?.id);
      setNuevaFum("");
      setPest(prellenado ? "controles" : nuevaFum ? "antecedentes" : "gestacion");
    } catch (e) { alert(motivo(e)); } finally { setCreando(false); }
  };

  const cambiarEstado = async () => {
    const cerrar = emb.estado === "ACTIVO";
    if (cerrar && !window.confirm("¿Cerrar este embarazo? Podrá reabrirlo después.")) return;
    try {
      const { data } = await api.put(`/perinatal/${emb.id}`, { estado: cerrar ? "CERRADO" : "ACTIVO" });
      setLista((l) => l.map((e) => (e.id === emb.id ? data.data : e)));
    } catch (e) { alert(motivo(e)); }
  };

  const eliminar = async () => {
    if (!window.confirm("¿Eliminar este embarazo con todos sus controles? Esta acción no se puede deshacer.")) return;
    try { await api.delete(`/perinatal/${emb.id}`); setSelId(null); await cargar(); } catch (e) { alert(motivo(e)); }
  };

  const imprimir = () => {
    if (sucio && !window.confirm("Hay cambios sin guardar; la hoja se imprimirá con lo último guardado. ¿Continuar?")) return;
    if (!imprimirHistoriaPerinatal({ paciente, embarazo: emb, clinicaNombre: user?.clinica_nombre, hoy })) {
      alert("Permita las ventanas emergentes para imprimir.");
    }
  };

  if (lista === null) {
    return <div className="card shadow-sm"><div className="card-body text-center py-5 text-muted"><span className="spinner-border spinner-border-sm me-2" />Cargando…</div></div>;
  }

  const fum = emb ? fumEfectiva({ ...emb, fum: pest === "gestacion" ? fumEdit : emb.fum, datos: pest === "gestacion" ? { ...emb.datos, gestacion: borrador } : emb.datos }) : null;
  const fpp = fppDe(fum);
  const egHoy = emb?.estado === "ACTIVO" ? edadGestacional(fum, hoy) : null;
  const talla = pest === "gestacion" ? borrador.talla : emb?.datos?.gestacion?.talla;
  const alertas = emb ? alertasEmbarazo(emb, paciente, hoy) : [];
  const prenatales = (emb?.controles || []).filter((c) => c.tipo === "PRENATAL");
  const ultimo = prenatales[prenatales.length - 1];
  const edad = edadEn(paciente.fecha_nacimiento, fum || hoy);
  const diasFalta = fpp ? Math.round((Date.parse(fpp) - Date.parse(hoy)) / 86400000) : null;

  // Avance de cada paso: datos llenos de la sección o cantidad de controles
  const infoPaso = (id) => {
    const s = SECCIONES.find((x) => x.id === id);
    if (s) {
      const total = s.grupos.reduce((a, g) => a + g.campos.length, 0);
      const n = Object.entries(emb?.datos?.[id] || {}).filter(([, v]) => v !== "" && v != null).length + (id === "gestacion" && emb?.fum ? 1 : 0);
      return { texto: n ? `${Math.min(n, total)} de ${total} datos` : "Sin llenar", pct: Math.round((Math.min(n, total) / total) * 100), lleno: n > 0 };
    }
    const lista = (emb?.controles || []).filter((c) => c.tipo === (id === "puerperio" ? "PUERPERIO" : "PRENATAL"));
    if (id === "nutricion") {
      const n = lista.filter((c) => Number(c.datos?.peso) > 0).length;
      return { texto: n ? `${n} peso(s) en la gráfica` : "Sin pesos", lleno: n > 0 };
    }
    return { texto: lista.length ? `${lista.length} control(es)` : "Ninguno", lleno: lista.length > 0 };
  };

  const nuevoEmbarazo = (
    <div className="d-flex flex-wrap gap-2 align-items-end">
      <div>
        <label className="form-label small mb-1 text-muted d-block">FUM (fecha de última menstruación)</label>
        <input type="date" className="form-control form-control-sm" value={nuevaFum} max={hoy} onChange={(e) => setNuevaFum(e.target.value)} />
      </div>
      <button type="button" className="btn btn-sm text-white" style={{ background: ROSA }} onClick={crear} disabled={creando}>
        {creando ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-plus-lg me-1" />}Registrar embarazo
      </button>
      {nuevaFum && <div className="small text-muted">FPP: <b>{fmt(fppDe(nuevaFum))}</b> · {edadGestacional(nuevaFum, hoy)?.texto || ""}</div>}
    </div>
  );

  if (!emb) {
    return (
      <div className="card shadow-sm">
        <div className="card-body py-5 text-center">
          <i className="bi bi-heart-pulse" style={{ fontSize: 44, color: ROSA }} />
          <h5 className="mt-2">Control prenatal</h5>
          <p className="text-muted small mb-3">Historia Clínica Perinatal CLAP/SMR – OPS/OMS. Registre el embarazo para empezar los controles.</p>
          {error && <div className="alert alert-danger small">{error}</div>}
          <div className="d-flex justify-content-center">{nuevoEmbarazo}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="card shadow-sm">
      <div className="card-header bg-white">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h5 className="mb-0">
            <i className="bi bi-heart-pulse me-2" style={{ color: ROSA }} />Control prenatal
            <span className={`badge ms-2 ${emb.estado === "ACTIVO" ? "bg-success" : "bg-secondary"}`} style={{ fontSize: "0.7rem" }}>
              {emb.estado === "ACTIVO" ? "En curso" : "Cerrado"}
            </span>
          </h5>
          <div className="d-flex flex-wrap gap-2">
            {lista.length > 1 && (
              <select className="form-select form-select-sm" style={{ width: "auto" }} value={emb.id}
                onChange={(e) => { if (!sucio || window.confirm("Hay cambios sin guardar. ¿Cambiar de embarazo?")) setSelId(Number(e.target.value)); }}>
                {lista.map((e) => <option key={e.id} value={e.id}>Embarazo FUM {fmt(e.fum)} {e.estado === "ACTIVO" ? "(en curso)" : ""}</option>)}
              </select>
            )}
            <button type="button" className="btn btn-sm text-white" style={{ background: ROSA }} onClick={imprimir}>
              <i className="bi bi-printer me-1" />Imprimir historia perinatal
            </button>
            <div className="dropdown">
              <button type="button" className="btn btn-sm btn-light dropdown-toggle" data-bs-toggle="dropdown"><i className="bi bi-three-dots" /></button>
              <ul className="dropdown-menu dropdown-menu-end">
                <li><button type="button" className="dropdown-item" onClick={cambiarEstado}>
                  <i className={`bi ${emb.estado === "ACTIVO" ? "bi-lock" : "bi-unlock"} me-2`} />{emb.estado === "ACTIVO" ? "Cerrar embarazo" : "Reabrir embarazo"}</button></li>
                <li><button type="button" className="dropdown-item" onClick={() => cambiarPest("nuevo")}>
                  <i className="bi bi-plus-lg me-2" />Registrar otro embarazo</button></li>
                {puedeBorrar(emb.creado_por) && (
                  <li><button type="button" className="dropdown-item text-danger" onClick={eliminar}><i className="bi bi-trash me-2" />Eliminar embarazo</button></li>
                )}
              </ul>
            </div>
          </div>
        </div>
        {/* Datos clave */}
        <div className="row g-2 mt-2 small">
          {[
            ["FUM", fmt(fum)],
            ["FPP", fmt(fpp)],
            ["Edad gestacional", egHoy ? `${egHoy.texto} · ${trimestre(egHoy.sem)}.er trim.` : emb.estado === "ACTIVO" ? "—" : "Cerrado"],
            ["Faltan", emb.estado === "ACTIVO" && diasFalta != null ? (diasFalta >= 0 ? `${diasFalta} días` : `${-diasFalta} días pasada la FPP`) : "—"],
            ["Edad", edad != null ? `${edad} años` : "—", edad != null && (edad < 20 || edad > 35)],
            ["Controles", `${prenatales.length}${ultimo?.datos?.proxima_cita ? ` · próx. ${fmt(ultimo.datos.proxima_cita)}` : ""}`],
          ].map(([l, v, al]) => (
            <div key={l} className="col-6 col-md-4 col-xl-2">
              <div className="rounded px-2 py-1 h-100" style={{ background: al ? AMARILLO : "#fdf2f8" }}>
                <div className="text-muted" style={{ fontSize: 11 }}>{l}</div>
                <div className="fw-semibold">{v}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pasos de la hoja */}
      <style>{CSS_PASOS}</style>
      <nav className="cp-nav" aria-label="Secciones de la historia perinatal">
        <button type="button" className={`cp-paso cp-resumen ${pest === "resumen" ? "on" : ""}`} onClick={() => cambiarPest("resumen")}>
          <span className="cp-ic"><i className="bi bi-speedometer2" /></span>
          <span><span className="cp-tit d-block">Resumen</span><span className="cp-sub">{alertas.length ? `${alertas.length} alerta(s)` : "Sin alertas"}</span></span>
          {alertas.length > 0 && <span className="cp-al">{alertas.length}</span>}
        </button>
        {GRUPOS_PASOS.map((g, gi) => (
          <div key={g.titulo} className="d-flex gap-3">
            <span className="cp-sep" />
            <div className="cp-grupo">
              <div className="cp-grupo-t"><i className={`bi ${g.icono} me-1`} />{g.titulo}</div>
              <div className="cp-pasos">
                {g.pasos.map((p, i) => {
                  const info = infoPaso(p.id);
                  const nAl = alertas.filter((a) => a.seccion === p.id).length;
                  return (
                    <button key={p.id} type="button" title={p.titulo}
                      className={`cp-paso ${pest === p.id ? "on" : ""} ${info.lleno ? "lleno" : ""}`} onClick={() => cambiarPest(p.id)}>
                      <span className="cp-ic">{info.lleno && pest !== p.id ? <i className="bi bi-check-lg" /> : <i className={`bi ${p.icono}`} />}</span>
                      <span style={{ minWidth: 0 }}>
                        <span className="cp-tit d-block">{gi * 5 + i + 1}. {p.titulo}</span>
                        <span className="cp-sub d-block">{info.texto}</span>
                        {info.pct != null && <span className="cp-barra d-block"><i style={{ width: `${info.pct}%` }} /></span>}
                      </span>
                      {nAl > 0 && <span className="cp-al" title={`${nAl} alerta(s)`}>{nAl}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </nav>

      <div className="card-body">
        {pest === "nuevo" && (
          <div className="py-3">
            <div className="fw-semibold mb-2">Registrar otro embarazo</div>
            {nuevoEmbarazo}
          </div>
        )}

        {pest === "resumen" && (
          <div className="row g-3">
            <div className="col-lg-7">
              <div className="fw-semibold small text-uppercase mb-2" style={{ color: ROSA }}>
                <i className="bi bi-exclamation-triangle me-1" />Alertas ({alertas.length})
              </div>
              {alertas.length === 0 ? (
                <div className="text-muted small border rounded p-3">Sin alertas registradas.</div>
              ) : (
                <ul className="list-group small">
                  {alertas.map((a, i) => (
                    <li key={i} className="list-group-item d-flex justify-content-between align-items-center" style={{ background: "#fefce8" }}>
                      <span><i className="bi bi-circle-fill me-2" style={{ color: "#eab308", fontSize: 8 }} />{a.texto}</span>
                      <button type="button" className="btn btn-sm btn-link p-0" onClick={() => cambiarPest(a.seccion)}>Ver</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="col-lg-5">
              <div className="fw-semibold small text-uppercase mb-2" style={{ color: ROSA }}><i className="bi bi-list-check me-1" />Avance de la hoja</div>
              <ul className="list-group small">
                {SECCIONES.map((s) => {
                  const n = Object.values(emb.datos?.[s.id] || {}).filter((v) => v !== "" && v != null).length;
                  const total = s.grupos.reduce((a, g) => a + g.campos.length, 0);
                  return (
                    <li key={s.id} className="list-group-item d-flex justify-content-between align-items-center">
                      <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => cambiarPest(s.id)}>
                        <i className={`bi ${s.icono} me-1`} />{s.titulo}
                      </button>
                      <span className={`badge ${n ? "bg-success" : "bg-light text-muted"}`}>{n}/{total}</span>
                    </li>
                  );
                })}
                <li className="list-group-item d-flex justify-content-between">
                  <span><i className="bi bi-clipboard2-pulse me-1" />Controles prenatales</span><span className="badge bg-primary">{prenatales.length}</span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {seccion && (
          <div>
            {pest === "identificacion" && (
              <div className="small text-muted mb-3">
                Nombre, identidad, fecha de nacimiento, dirección y teléfono se toman del perfil de la paciente.
              </div>
            )}
            <Grupos grupos={seccion.grupos} valores={borrador}
              onChange={(k, v) => { setBorrador((b) => ({ ...b, [k]: v })); setSucio(true); }}
              extra={{
                fum: (
                  <div>
                    <input type="date" className="form-control form-control-sm" value={fumEdit || ""} max={hoy}
                      onChange={(e) => { setFumEdit(e.target.value); setSucio(true); }} />
                    {fumEdit && <div className="small text-muted mt-1">FPP: <b>{fmt(fppDe(fumEdit))}</b></div>}
                  </div>
                ),
              }} />
            {pest === "gestacion" && talla && borrador.peso_anterior && (
              <div className="small mb-3">IMC pregestacional: <b>{imc(borrador.peso_anterior, talla) ?? "—"}</b></div>
            )}
            <div className="d-flex justify-content-end gap-2 position-sticky bottom-0 bg-white py-2 border-top">
              {sucio && <span className="small text-warning align-self-center"><i className="bi bi-dot" />Cambios sin guardar</span>}
              <button type="button" className="btn btn-sm text-white" style={{ background: ROSA }} onClick={guardarSeccion} disabled={guardando || !sucio}>
                {guardando ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-check2 me-1" />}Guardar {seccion.titulo.toLowerCase()}
              </button>
            </div>
          </div>
        )}

        {pest === "controles" && (
          <Controles key={emb.id} emb={emb} tipo="PRENATAL" campos={CAMPOS_CONTROL} fum={fum} talla={talla} recargar={cargar} puedeBorrar={puedeBorrar} prellenado={prellenado} />
        )}
        {pest === "puerperio" && (
          <Controles emb={emb} tipo="PUERPERIO" campos={CAMPOS_PUERPERIO} fum={fum} talla={talla} recargar={cargar} puedeBorrar={puedeBorrar} />
        )}
        {pest === "nutricion" && (
          <Nutricion key={emb.id} emb={emb} fum={fum} talla={talla} onGuardarObs={guardarObs} guardando={guardando} />
        )}
      </div>
    </div>
  );
}
