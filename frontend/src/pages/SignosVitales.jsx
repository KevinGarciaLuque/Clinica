import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import api from "../api/api";
import { hoyClinica } from "../utils/zonaClinica";
import { VITALS_FIELDS } from "./ConsultaMedica/helpers";

const CAMPOS = VITALS_FIELDS.filter((f) => !f.readOnly);
const nombreDe = (p) => `${p.nombres || ""} ${p.apellidos || ""}`.trim();

export default function SignosVitales() {
  const [params, setParams] = useSearchParams();
  const pacienteId = params.get("paciente_id");
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState([]);
  const [citas, setCitas] = useState([]);
  const [paciente, setPaciente] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [form, setForm] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    const hoy = hoyClinica();
    api.get("/citas", { params: { desde: hoy, hasta: hoy } })
      .then((r) => setCitas((r.data.data || []).filter((c) => c.estado !== "CANCELADA")))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (busqueda.trim().length < 2) return undefined;
    const t = setTimeout(() => {
      api.get("/pacientes", { params: { q: busqueda.trim() } })
        .then((r) => setResultados((r.data.data || []).slice(0, 8)))
        .catch(() => setResultados([]));
    }, 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  const elegir = (id) => {
    setBusqueda("");
    if (String(id) === pacienteId) return;
    setPaciente(null);
    setHistorial([]);
    setForm({});
    setMsg(null);
    setParams({ paciente_id: String(id) });
  };

  useEffect(() => {
    if (!pacienteId) return undefined;
    let vivo = true;
    Promise.all([api.get(`/pacientes/${pacienteId}`), api.get(`/signos-vitales/paciente/${pacienteId}`)])
      .then(([p, s]) => {
        if (!vivo) return;
        setPaciente(p.data.data);
        setHistorial(s.data.data.historial);
        setForm(s.data.data.hoy?.datos || {});
      })
      .catch((e) => vivo && setMsg({ tipo: "danger", texto: e.response?.data?.msg || "No se pudo cargar el paciente" }));
    return () => { vivo = false; };
  }, [pacienteId]);

  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    setMsg(null);
    try {
      await api.post(`/signos-vitales/paciente/${pacienteId}`, form);
      const r = await api.get(`/signos-vitales/paciente/${pacienteId}`);
      setHistorial(r.data.data.historial);
      setMsg({ tipo: "success", texto: "Signos guardados. El médico los verá al abrir la consulta de hoy." });
    } catch (err) {
      setMsg({ tipo: "danger", texto: err.response?.data?.msg || "No se pudieron guardar" });
    } finally {
      setGuardando(false);
    }
  };

  const listaBusqueda = busqueda.trim().length >= 2;

  return (
    <div>
      <h5 className="fw-bold mb-3"><i className="bi bi-heart-pulse me-2 text-primary" />Signos vitales</h5>
      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <input className="form-control mb-2" placeholder="Buscar paciente por nombre o DNI..."
                value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
              <div className="small text-muted fw-semibold mb-1">{listaBusqueda ? "Resultados" : "Citas de hoy"}</div>
              <div className="list-group" style={{ maxHeight: 320, overflowY: "auto" }}>
                {(listaBusqueda ? resultados : citas).map((x) => {
                  const id = listaBusqueda ? x.id : x.paciente_id;
                  return (
                    <button key={x.id} type="button" onClick={() => elegir(id)}
                      className={`list-group-item list-group-item-action small text-break ${String(id) === pacienteId ? "active" : ""}`}>
                      {listaBusqueda ? nombreDe(x) : `${dayjs(x.inicio).format("h:mm A")} · ${`${x.paciente_nombres || ""} ${x.paciente_apellidos || ""}`}`}
                    </button>
                  );
                })}
              </div>
              {!listaBusqueda && citas.length === 0 && <div className="small text-muted">No hay citas para hoy.</div>}
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          {msg && <div className={`alert alert-${msg.tipo} py-2 small`}>{msg.texto}</div>}
          {!pacienteId && <div className="card border-0 shadow-sm"><div className="card-body text-muted">Elija un paciente para anotar sus signos.</div></div>}
          {paciente && (
            <form className="card border-0 shadow-sm mb-3" onSubmit={guardar}>
              <div className="card-body">
                <h6 className="fw-bold mb-3 text-break">{nombreDe(paciente)}</h6>
                <div className="row g-2">
                  {CAMPOS.map((f) => (
                    <div key={f.key} className="col-6 col-md-3">
                      <label className="form-label small fw-semibold mb-1" htmlFor={`sv-${f.key}`}>
                        {f.label} <span className="text-muted">{f.unit}</span>
                      </label>
                      <input id={`sv-${f.key}`} className="form-control" placeholder={f.placeholder} autoComplete="off" maxLength={15}
                        value={form[f.key] || ""} onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
                <button className="btn btn-primary mt-3" disabled={guardando || !CAMPOS.some((f) => form[f.key])}>
                  {guardando ? "Guardando..." : "Guardar signos de hoy"}
                </button>
              </div>
            </form>
          )}
          {paciente && historial.length > 0 && (
            <div className="card border-0 shadow-sm">
              <div className="card-body">
                <div className="small text-muted fw-semibold mb-2">Registros anteriores</div>
                {historial.map((h) => (
                  <div key={h.fecha} className="small border-bottom py-1 text-break">
                    <strong>{dayjs(h.fecha).format("DD/MM/YYYY")}</strong> {h.hora} ·{" "}
                    {CAMPOS.filter((f) => h.datos[f.key]).map((f) => `${f.label} ${h.datos[f.key]} ${f.unit}`).join(" · ")}
                    {h.por && <span className="text-muted"> — {h.por}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
