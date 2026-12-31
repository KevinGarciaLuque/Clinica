/**
 * Portal del paciente — /portal
 * Sin sesión: entrar con identidad (DNI) + PIN, o pedir el enlace por correo.
 * Con sesión: inicio (próxima cita, exámenes pendientes, última receta), citas (confirmar/cancelar), recetas, estudios, nutrición (si tiene plan),
 * estética (si tiene procedimientos, presupuestos o consentimientos) y datos personales.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { portalApi, leerSesion, cerrarSesion, guardarSesion, fechaHora } from "./portalApi";
import MiNutricion from "./MiNutricion";
import PortalEstetica from "./PortalEstetica";
import { mensajeError } from "../../utils/mensajeError";

const AgendarModal = lazy(() => import("../AgendarModal"));
const API_PUB = (import.meta.env.VITE_API_URL || "http://localhost:5000") + "/api/public";

// Agendar sin salir de la aplicación: abre el calendario de la clínica aquí mismo
function AgendarEnApp({ slug, onClose }) {
  const [servicios, setServicios] = useState(null);
  useEffect(() => {
    axios.get(`${API_PUB}/clinica/${slug}/servicios`)
      .then((r) => setServicios(r.data?.data || []))
      .catch(() => setServicios([]));
  }, [slug]);
  if (!servicios) return null;
  return (
    <Suspense fallback={null}>
      <AgendarModal slug={slug} color="#0E1F3C" servicios={servicios} onClose={onClose} />
    </Suspense>
  );
}

// Colores de Medic-KG (azul de marca y azul marino del sistema)
const C = { verde: "#2D6BE8", marino: "#0E1F3C", oscuro: "#0f172a", gris: "#64748b", borde: "#e2e8f0" };

const ESTADOS = {
  PENDIENTE:            { label: "Por confirmar",        color: "#f59e0b" },
  PENDIENTE_APROBACION: { label: "Solicitud en revisión", color: "#f59e0b" },
  CONFIRMADA:           { label: "Confirmada",           color: "#10b981" },
  EN_ESPERA:            { label: "En sala de espera",    color: "#3b82f6" },
  EN_ATENCION:          { label: "En atención",          color: "#3b82f6" },
  COMPLETADA:           { label: "Atendida",             color: "#64748b" },
  CANCELADA:            { label: "Cancelada",            color: "#ef4444" },
  NO_ASISTIO:           { label: "No asistió",           color: "#94a3b8" },
  SOLICITADO:           { label: "Pendiente",            color: "#f59e0b" },
  EN_PROCESO:           { label: "En proceso",           color: "#3b82f6" },
  COMPLETADO:           { label: "Completado",           color: "#10b981" },
  CANCELADO:            { label: "Cancelado",            color: "#94a3b8" },
};

const CSS = `
  .pp-wrap { min-height: 100vh; background: linear-gradient(180deg,#e8f0fe 0,#f8fafc 280px); }
  .pp-main { max-width: 760px; margin: 0 auto; padding: 20px 16px 48px; }
  .pp-card { background: #fff; border: 1px solid ${C.borde}; border-radius: 14px; padding: 16px; margin-bottom: 12px; }
  .pp-tabs { display: flex; gap: 6px; overflow-x: auto; margin: 18px 0 14px; padding-bottom: 2px; }
  .pp-tab { flex: 0 0 auto; border: 1px solid ${C.borde}; background: #fff; color: ${C.gris}; font-weight: 600; font-size: 14px;
    border-radius: 999px; padding: 8px 14px; cursor: pointer; }
  .pp-tab.on { background: ${C.verde}; border-color: ${C.verde}; color: #fff; }
  .pp-chip { display: inline-block; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; }
  .pp-btn { display: inline-flex; align-items: center; gap: 6px; background: ${C.verde}; color: #fff; border: none;
    border-radius: 10px; padding: 9px 16px; font-weight: 600; font-size: 14px; text-decoration: none; }
  .pp-btn:hover { color: #fff; filter: brightness(.95); }
  .pp-btn.sec { background: #fff; color: ${C.oscuro}; border: 1px solid ${C.borde}; }
  .pp-vacio { text-align: center; color: ${C.gris}; padding: 28px 12px; font-size: 14px; }
  .pp-head { background: linear-gradient(135deg,#0E1F3C,#16336b 55%,#2D6BE8); color: #fff; border-radius: 18px; padding: 18px;
    box-shadow: 0 10px 30px -12px rgba(14,31,60,.55); }
  .pp-avatar { width: 46px; height: 46px; border-radius: 14px; background: rgba(255,255,255,.22); display: flex; align-items: center;
    justify-content: center; font-weight: 800; font-size: 18px; flex: 0 0 auto; overflow: hidden; }
  .pp-avatar img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
  .pp-salir { background: rgba(255,255,255,.18); color: #fff; border: 1px solid rgba(255,255,255,.35); border-radius: 10px;
    padding: 6px 12px; font-size: 13px; font-weight: 600; }
  .pp-salir:hover { background: rgba(255,255,255,.28); }
  .pp-sec { font-size: 13px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: ${C.gris}; margin: 18px 0 8px; }
  .pp-prox { display: flex; gap: 14px; align-items: center; }
  .pp-cal { flex: 0 0 auto; width: 64px; border-radius: 14px; overflow: hidden; text-align: center; border: 1px solid ${C.borde}; background: #fff; }
  .pp-cal .m { background: ${C.verde}; color: #fff; font-size: 12px; font-weight: 800; text-transform: uppercase; padding: 3px 0; }
  .pp-cal .d { font-size: 26px; font-weight: 800; color: ${C.oscuro}; line-height: 1.1; padding: 4px 0 0; }
  .pp-cal .w { font-size: 11px; color: ${C.gris}; padding-bottom: 5px; text-transform: capitalize; }
  .pp-aviso { background: #fffbeb; border: 1px solid #fde68a; border-radius: 14px; padding: 14px; margin-bottom: 12px; }
  .pp-aviso.azul { background: #eff6ff; border-color: #bfdbfe; }
  .pp-accesos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .pp-acceso { background: #fff; border: 1px solid ${C.borde}; border-radius: 14px; padding: 14px 8px; text-align: center; cursor: pointer;
    font-weight: 700; font-size: 13px; color: ${C.oscuro}; }
  .pp-acceso i { display: block; font-size: 22px; color: ${C.verde}; margin-bottom: 4px; }
  .pp-acceso .n { display: inline-block; min-width: 20px; margin-left: 4px; background: #fef3c7; color: #b45309; border-radius: 999px; font-size: 11px; padding: 1px 6px; }
  .pp-pin { letter-spacing: .5em; text-align: center; font-size: 20px; font-weight: 700; }
  .pp-pin::placeholder { letter-spacing: normal; font-size: 13px; font-weight: 400; color: #94a3b8; }
  .pp-pin-campo { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; }
  .pp-pin-campo:focus { background: #fff; border-color: ${C.verde}; box-shadow: 0 0 0 3px rgba(45,107,232,.15); }
  .pp-modo { display: flex; background: #f1f5f9; border-radius: 12px; padding: 4px; margin-bottom: 18px; }
  .pp-modo button { flex: 1; border: none; background: transparent; border-radius: 9px; padding: 8px; font-weight: 600; font-size: 14px; color: ${C.gris}; }
  .pp-modo button.on { background: #fff; color: ${C.oscuro}; box-shadow: 0 1px 3px rgba(15,23,42,.12); }
  @media (max-width: 420px) { .pp-acceso { font-size: 12px; padding: 12px 4px; } }
`;

function Chip({ estado }) {
  const e = ESTADOS[estado] || { label: estado, color: C.gris };
  return <span className="pp-chip" style={{ background: `${e.color}1a`, color: e.color }}>{e.label}</span>;
}

// ─── Entrada: identidad + PIN, o enlace por correo ───────────────────────────
function Acceso({ onEntrar }) {
  const [modo, setModo] = useState("dni"); // dni | correo
  const [dni, setDni] = useState("");
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState("form"); // form | enviando | enviado
  const [error, setError] = useState("");

  const entrarDni = async (e) => {
    e.preventDefault();
    setError(""); setEstado("enviando");
    try {
      const r = await portalApi.entrarDni(dni, pin);
      guardarSesion(r.data.token);
      onEntrar(r.data.token);
    } catch (err) {
      setError(mensajeError(err, "No se pudo entrar. Intenta de nuevo."));
      setEstado("form");
    }
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError(""); setEstado("enviando");
    try {
      await portalApi.pedirAcceso(email);
      setEstado("enviado");
    } catch (err) {
      setError(mensajeError(err, "No se pudo enviar el enlace. Intenta de nuevo."));
      setEstado("form");
    }
  };

  const cambiarModo = (m) => { setModo(m); setError(""); setEstado("form"); };
  const input = { borderRadius: 10, padding: "10px 12px" };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: "radial-gradient(circle at 20% 10%,#2D6BE8 0,#16336b 35%,#0E1F3C 75%)", padding: "2rem 1rem" }}>
      <style>{CSS}</style>
      <div className="card border-0 shadow-sm rounded-4 p-4 p-md-5" style={{ maxWidth: 440, width: "100%" }}>
        <div className="text-center mb-3">
          <img src="/logo.png" alt="Medic-KG" style={{ height: 56, width: 56, objectFit: "contain", borderRadius: 14 }} />
          <div className="fw-bold mt-2" style={{ fontSize: 13, letterSpacing: ".04em", color: C.marino }}>Medic-<span style={{ color: C.verde }}>KG</span></div>
          <h4 className="fw-bold mt-2 mb-1" style={{ color: C.oscuro }}>Aplicación del paciente</h4>
          <p className="text-muted mb-0" style={{ fontSize: "0.92rem" }}>Tus citas, recetas y exámenes en un solo lugar.</p>
        </div>

        <div className="pp-modo" role="tablist">
          <button type="button" className={modo === "dni" ? "on" : ""} onClick={() => cambiarModo("dni")}><i className="bi bi-person-vcard me-1" />Con mi identidad</button>
          <button type="button" className={modo === "correo" ? "on" : ""} onClick={() => cambiarModo("correo")}><i className="bi bi-envelope me-1" />Con mi correo</button>
        </div>

        {modo === "dni" ? (
          <form onSubmit={entrarDni}>
            <label className="form-label fw-semibold" style={{ fontSize: "0.88rem" }}>Número de identidad</label>
            <input required className="form-control mb-3" placeholder="0801-1990-12345" inputMode="numeric" autoComplete="username"
              value={dni} onChange={(e) => setDni(e.target.value)} style={input} />
            <label className="form-label fw-semibold" style={{ fontSize: "0.88rem" }}>PIN (6 números)</label>
            <input required className="form-control mb-3 pp-pin" type="password" inputMode="numeric" autoComplete="current-password"
              maxLength={6} placeholder="••••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} style={input} />
            {error && <div className="alert alert-danger py-2" style={{ fontSize: "0.85rem" }}>{error}</div>}
            <button type="submit" className="btn w-100 fw-semibold" disabled={estado === "enviando" || pin.length !== 6}
              style={{ background: C.verde, color: "#fff", borderRadius: 10, padding: 11 }}>
              {estado === "enviando" ? <span className="spinner-border spinner-border-sm" /> : "Entrar"}
            </button>
            <div className="pp-aviso azul mt-3 mb-0" style={{ fontSize: "0.82rem", color: "#1e3a8a" }}>
              <i className="bi bi-info-circle me-1" /><strong>¿Primera vez o no tienes PIN?</strong> Pide a tu clínica que te envíe tu
              enlace de la aplicación por WhatsApp. Al entrar podrás crear tu PIN. También puedes entrar con tu correo.
            </div>
          </form>
        ) : estado === "enviado" ? (
          <div className="text-center">
            <i className="bi bi-envelope-check" style={{ fontSize: 40, color: C.verde }} />
            <p className="mt-2 mb-1 fw-semibold">Revisa tu correo</p>
            <p className="text-muted" style={{ fontSize: "0.88rem" }}>
              Si <strong>{email}</strong> está registrado en una clínica, te llegará un enlace para entrar.
              Vence en 15 minutos. Revisa también la carpeta de spam.
            </p>
            <button className="btn btn-link btn-sm" onClick={() => setEstado("form")}>Usar otro correo</button>
          </div>
        ) : (
          <form onSubmit={enviar}>
            <label className="form-label fw-semibold" style={{ fontSize: "0.88rem" }}>Correo que diste en tu clínica</label>
            <input type="email" required className="form-control mb-3" placeholder="tucorreo@ejemplo.com" autoComplete="email"
              value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
            {error && <div className="alert alert-danger py-2" style={{ fontSize: "0.85rem" }}>{error}</div>}
            <button type="submit" className="btn w-100 fw-semibold" disabled={estado === "enviando"}
              style={{ background: C.verde, color: "#fff", borderRadius: 10, padding: 11 }}>
              {estado === "enviando" ? <span className="spinner-border spinner-border-sm" /> : "Enviarme el enlace"}
            </button>
            <p className="text-muted text-center mt-3 mb-0" style={{ fontSize: "0.8rem" }}>
              Sin contraseñas: te enviamos un enlace seguro cada vez que quieras entrar.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

// ─── PIN: crear o cambiar ────────────────────────────────────────────────────
function FormPin({ perfil, onListo, compacto }) {
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState(null);
  const guardar = async (e) => {
    e.preventDefault();
    if (pin !== pin2) { setMsg({ error: true, t: "Los dos PIN no coinciden." }); return; }
    setGuardando(true); setMsg(null);
    try {
      const r = await portalApi.post("/pin", { paciente_id: perfil.id, pin });
      setMsg({ t: r.data.msg }); setPin(""); setPin2("");
      onListo?.();
    } catch (err) {
      setMsg({ error: true, t: mensajeError(err, "No se pudo guardar el PIN.") });
    } finally { setGuardando(false); }
  };
  const solo = (v) => v.replace(/\D/g, "").slice(0, 6);
  return (
    <form onSubmit={guardar}>
      <div className="row g-2">
        <div className={compacto ? "col-6" : "col-12 col-sm-6"}>
          <input className="form-control pp-pin pp-pin-campo" type="password" inputMode="numeric" autoComplete="new-password" placeholder="Ingresa un PIN" aria-label="Nuevo PIN"
            value={pin} onChange={(e) => setPin(solo(e.target.value))} />
        </div>
        <div className={compacto ? "col-6" : "col-12 col-sm-6"}>
          <input className="form-control pp-pin pp-pin-campo" type="password" inputMode="numeric" autoComplete="new-password" placeholder="Repite el PIN" aria-label="Repetir PIN"
            value={pin2} onChange={(e) => setPin2(solo(e.target.value))} />
        </div>
      </div>
      {msg && <div className={`mt-2 ${msg.error ? "text-danger" : "text-success"}`} style={{ fontSize: 13 }}>{msg.t}</div>}
      <button type="submit" className="pp-btn mt-2" disabled={guardando || pin.length !== 6 || pin2.length !== 6}>
        {guardando ? <span className="spinner-border spinner-border-sm" /> : <><i className="bi bi-shield-lock" />Guardar PIN</>}
      </button>
    </form>
  );
}

// ─── Secciones ───────────────────────────────────────────────────────────────
function Cita({ c }) {
  const { fecha, hora } = fechaHora(c.inicio);
  return (
    <div className="pp-card">
      <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
        <div>
          <div className="fw-bold" style={{ color: C.oscuro }}>{fecha} · {hora}</div>
          <div style={{ fontSize: 14, color: C.gris }}>{c.medico} · {c.clinica}</div>
          {c.motivo && <div style={{ fontSize: 13, color: C.gris, marginTop: 2 }}>{c.motivo}</div>}
        </div>
        <Chip estado={c.estado} />
      </div>
      {c.enlace && (
        <div className="mt-2">
          <Link to={`/mi-cita/${c.enlace}`} className="pp-btn" style={{ padding: "7px 14px", fontSize: 13 }}>
            {c.estado === "PENDIENTE" ? <><i className="bi bi-check2-circle" />Confirmar o cancelar</> : <><i className="bi bi-calendar2-x" />Cancelar cita</>}
          </Link>
        </div>
      )}
    </div>
  );
}

function Citas({ perfiles, onAgendar }) {
  const [data, setData] = useState(null);
  const [verAnteriores, setVerAnteriores] = useState(false);
  useEffect(() => { portalApi.get("/citas").then((r) => setData(r.data.data)).catch(() => setData({ error: true })); }, []);
  if (!data) return <div className="pp-vacio"><span className="spinner-border spinner-border-sm" /></div>;
  if (data.error) return <div className="pp-vacio">No se pudieron cargar tus citas.</div>;

  const clinicas = perfiles.filter((p, i, a) => p.clinica_slug && a.findIndex((x) => x.clinica_slug === p.clinica_slug) === i);
  return (
    <>
      {clinicas.map((p) => (
        <button key={p.clinica_slug} type="button" onClick={() => onAgendar(p.clinica_slug)} className="pp-btn mb-3 me-2">
          <i className="bi bi-calendar-plus" />Agendar en {clinicas.length > 1 ? p.clinica : "mi clínica"}
        </button>
      ))}
      <h6 className="fw-bold mt-1" style={{ color: C.oscuro }}>Próximas</h6>
      {data.proximas.length ? data.proximas.map((c) => <Cita key={c.id} c={c} />)
        : <div className="pp-card pp-vacio">No tienes citas próximas.</div>}
      {data.anteriores.length > 0 && (
        <>
          <button className="btn btn-link px-0 fw-semibold" style={{ color: C.gris, textDecoration: "none" }} onClick={() => setVerAnteriores((v) => !v)}>
            <i className={`bi bi-chevron-${verAnteriores ? "up" : "down"} me-1`} />Citas anteriores ({data.anteriores.length})
          </button>
          {verAnteriores && data.anteriores.map((c) => <Cita key={c.id} c={c} />)}
        </>
      )}
    </>
  );
}

function Recetas() {
  const [data, setData] = useState(null);
  useEffect(() => { portalApi.get("/recetas").then((r) => setData(r.data.data)).catch(() => setData("error")); }, []);
  if (!data) return <div className="pp-vacio"><span className="spinner-border spinner-border-sm" /></div>;
  if (data === "error") return <div className="pp-vacio">No se pudieron cargar tus recetas.</div>;
  if (!data.length) return <div className="pp-card pp-vacio">Aún no tienes recetas.</div>;
  return data.map((r) => (
    <div key={r.id} className="pp-card">
      <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
        <div>
          <div className="fw-bold" style={{ color: C.oscuro }}>{fechaHora(r.fecha).fecha}</div>
          <div style={{ fontSize: 14, color: C.gris }}>{r.medico} · {r.clinica}</div>
        </div>
        {r.codigo_qr && (
          <Link to={`/rx/${r.codigo_qr}`} className="pp-btn sec" style={{ padding: "6px 12px", fontSize: 13 }}>
            <i className="bi bi-qr-code" />Ver receta
          </Link>
        )}
      </div>
      {r.items?.length > 0 && (
        <ul className="mb-0 mt-2 ps-3" style={{ fontSize: 14 }}>
          {r.items.map((i, k) => (
            <li key={k}>
              <strong>{i.medicamento}</strong>
              {[i.dosis, i.duracion].filter(Boolean).length ? ` — ${[i.dosis, i.duracion].filter(Boolean).join(", ")}` : ""}
              {i.instrucciones && <div style={{ color: C.gris, fontSize: 13 }}>{i.instrucciones}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  ));
}

function Estudios() {
  const [data, setData] = useState(null);
  useEffect(() => { portalApi.get("/estudios").then((r) => setData(r.data.data)).catch(() => setData("error")); }, []);
  if (!data) return <div className="pp-vacio"><span className="spinner-border spinner-border-sm" /></div>;
  if (data === "error") return <div className="pp-vacio">No se pudieron cargar tus estudios.</div>;
  if (!data.length) return <div className="pp-card pp-vacio">No tienes estudios solicitados.</div>;
  return (
    <>
      <p style={{ fontSize: 13, color: C.gris }}>Los pendientes son exámenes que debes hacerte; lleva los resultados a tu cita. Tu médico te los explicará en la consulta.</p>
      {data.map((e) => (
        <div key={e.id} className="pp-card">
          <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
            <div>
              <div className="fw-bold" style={{ color: C.oscuro, whiteSpace: "pre-line" }}>
                {e.descripcion || e.tipo}
                {e.urgente ? <span className="pp-chip ms-2" style={{ background: "#fee2e2", color: "#dc2626" }}>Urgente</span> : null}
              </div>
              <div style={{ fontSize: 14, color: C.gris }}>{fechaHora(e.fecha).fecha} · {e.medico} · {e.clinica}</div>
            </div>
            <Chip estado={e.estado} />
          </div>
        </div>
      ))}
    </>
  );
}

function partesFecha(txt) {
  const [f] = String(txt || "").split(" ");
  const [y, m, d] = f.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return {
    mes: dt.toLocaleDateString("es-HN", { month: "short" }).replace(".", ""),
    dia: d,
    semana: dt.toLocaleDateString("es-HN", { weekday: "long" }),
  };
}

function diasHasta(txt) {
  const [f] = String(txt || "").split(" ");
  const [y, m, d] = f.split("-").map(Number);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - hoy) / 86400000);
}

// "- Hemograma\n- Glucosa" → ["Hemograma", "Glucosa"]
const lineasExamen = (e) => String(e.descripcion || e.tipo || "").split(/\n+/).map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);

function Inicio({ yo, irA, onPinListo, onAgendar }) {
  const [pinOk, setPinOk] = useState(false);
  const [citas, setCitas] = useState(null);
  const [estudios, setEstudios] = useState(null);
  const [recetas, setRecetas] = useState(null);
  const [avisos, setAvisos] = useState([]);
  useEffect(() => {
    portalApi.get("/avisos").then((r) => setAvisos(r.data.data || [])).catch(() => {});
    portalApi.get("/citas").then((r) => setCitas(r.data.data)).catch(() => setCitas({ proximas: [], anteriores: [] }));
    portalApi.get("/estudios").then((r) => setEstudios(r.data.data)).catch(() => setEstudios([]));
    portalApi.get("/recetas").then((r) => setRecetas(r.data.data)).catch(() => setRecetas([]));
  }, []);
  if (!citas || !estudios || !recetas) return <div className="pp-vacio"><span className="spinner-border spinner-border-sm" /></div>;

  const prox = citas.proximas[0];
  const pendientes = estudios.filter((e) => ["SOLICITADO", "EN_PROCESO"].includes(e.estado));
  const nPend = pendientes.reduce((n, e) => n + lineasExamen(e).length, 0);
  const ultima = recetas[0];
  const perfilSinPin = yo.perfiles.find((p) => p.tiene_dni && !p.tiene_pin);
  const slugs = [...new Set(yo.perfiles.map((p) => p.clinica_slug).filter(Boolean))];

  const cerrarAviso = (id) => {
    setAvisos((a) => a.filter((x) => x.cita_id !== id));
    portalApi.post(`/avisos/${id}/visto`).catch(() => {});
  };

  return (
    <>
      {avisos.map((a) => {
        const ok = a.estado !== "CANCELADA";
        const { fecha, hora } = fechaHora(a.inicio);
        return (
          <div key={a.cita_id} className="pp-aviso d-flex gap-2 align-items-start"
            style={ok ? { background: "#ecfdf5", borderColor: "#a7f3d0", color: "#065f46" } : { background: "#fef2f2", borderColor: "#fecaca", color: "#991b1b" }}>
            <i className={`bi ${ok ? "bi-check-circle-fill" : "bi-x-circle-fill"}`} style={{ fontSize: 22, lineHeight: 1 }} />
            <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
              <div className="fw-bold">{ok ? "¡Tu cita fue confirmada!" : "Tu cita no pudo agendarse"}</div>
              <div>{fecha} · {hora} · {a.medico}</div>
              {!ok && <div style={{ fontSize: 13 }}>La clínica no pudo atenderte en ese horario. Puedes elegir otro.</div>}
            </div>
            <button type="button" className="btn-close" aria-label="Cerrar aviso" onClick={() => cerrarAviso(a.cita_id)} />
          </div>
        );
      })}

      {perfilSinPin && (
        <div className="pp-aviso azul">
          <div className="fw-bold mb-1" style={{ color: "#1e3a8a" }}><i className="bi bi-shield-lock me-1" />Crea tu PIN para volver más fácil</div>
          <div style={{ fontSize: 13, color: "#1e40af", marginBottom: 8 }}>
            Con tu número de identidad y un PIN de 6 números podrás entrar cuando quieras, sin pedir enlaces.
          </div>
          <FormPin perfil={perfilSinPin} onListo={() => { setPinOk(true); onPinListo(); }} compacto />
        </div>
      )}
      {pinOk && !perfilSinPin && (
        <div className="pp-aviso" style={{ background: "#ecfdf5", borderColor: "#a7f3d0", color: "#065f46", fontSize: 14 }}>
          <i className="bi bi-check-circle-fill me-1" />¡PIN guardado! La próxima vez entra con tu número de identidad y tu PIN.
        </div>
      )}

      <div className="pp-sec">Tu próxima cita</div>
      {prox ? (() => {
        const f = partesFecha(prox.inicio); const n = diasHasta(prox.inicio);
        return (
          <div className="pp-card">
            <div className="pp-prox">
              <div className="pp-cal"><div className="m">{f.mes}</div><div className="d">{f.dia}</div><div className="w">{f.semana}</div></div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="fw-bold" style={{ color: C.oscuro, fontSize: 17 }}>
                  {fechaHora(prox.inicio).hora}
                  <span className="pp-chip ms-2" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
                    {n <= 0 ? "Hoy" : n === 1 ? "Mañana" : `En ${n} días`}
                  </span>
                </div>
                <div style={{ fontSize: 14, color: C.gris }}>{prox.medico}</div>
                <div style={{ fontSize: 13, color: C.gris }}>{prox.clinica}{prox.motivo ? ` · ${prox.motivo}` : ""}</div>
                <div className="mt-1"><Chip estado={prox.estado} /></div>
              </div>
            </div>
            {prox.enlace && (
              <Link to={`/mi-cita/${prox.enlace}`} className="pp-btn mt-3 w-100 justify-content-center">
                {prox.estado === "PENDIENTE" ? <><i className="bi bi-check2-circle" />Confirmar o cancelar</> : <><i className="bi bi-calendar2-x" />Cancelar cita</>}
              </Link>
            )}
          </div>
        );
      })() : (
        <div className="pp-card d-flex align-items-center justify-content-between gap-2 flex-wrap">
          <span style={{ color: C.gris, fontSize: 14 }}>No tienes citas próximas.</span>
          {slugs.length === 1
            ? <button type="button" className="pp-btn" onClick={() => onAgendar(slugs[0])}><i className="bi bi-calendar-plus" />Agendar</button>
            : <button className="pp-btn" onClick={() => irA("citas")}><i className="bi bi-calendar-plus" />Agendar</button>}
        </div>
      )}

      {pendientes.length > 0 && (
        <div className="pp-aviso">
          <div className="fw-bold mb-1" style={{ color: "#92400e" }}>
            <i className="bi bi-exclamation-triangle me-1" />Tienes {nPend} {nPend === 1 ? "examen pendiente" : "exámenes pendientes"}
          </div>
          <div style={{ fontSize: 13, color: "#92400e", marginBottom: 6 }}>
            {prox ? "Hazlos antes de tu próxima cita y lleva los resultados." : "Hazlos y lleva los resultados a tu próxima cita."}
          </div>
          <ul className="mb-0 ps-3" style={{ fontSize: 14, color: C.oscuro }}>
            {pendientes.slice(0, 5).flatMap((e) => lineasExamen(e).map((l, k) => (
              <li key={`${e.id}-${k}`}>
                {l}
                {e.urgente ? <span className="pp-chip ms-2" style={{ background: "#fee2e2", color: "#dc2626" }}>Urgente</span> : null}
              </li>
            )))}
          </ul>
          {pendientes.length > 5 && <button className="btn btn-link btn-sm px-0" onClick={() => irA("estudios")}>Ver todos</button>}
        </div>
      )}

      {ultima && (
        <>
          <div className="pp-sec">Tu última receta</div>
          <div className="pp-card">
            <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
              <div>
                <div className="fw-bold" style={{ color: C.oscuro }}>{fechaHora(ultima.fecha).fecha}</div>
                <div style={{ fontSize: 13, color: C.gris }}>{ultima.medico}</div>
              </div>
              {ultima.codigo_qr && (
                <Link to={`/rx/${ultima.codigo_qr}`} className="pp-btn sec" style={{ padding: "6px 12px", fontSize: 13 }}><i className="bi bi-qr-code" />Ver receta</Link>
              )}
            </div>
            {ultima.items?.length > 0 && (
              <div className="mt-2" style={{ fontSize: 14 }}>
                {ultima.items.slice(0, 3).map((i, k) => (
                  <div key={k}><i className="bi bi-capsule me-1" style={{ color: C.verde }} /><strong>{i.medicamento}</strong>{i.dosis ? ` — ${i.dosis}` : ""}</div>
                ))}
                {ultima.items.length > 3 && <div style={{ color: C.gris, fontSize: 13 }}>y {ultima.items.length - 3} más…</div>}
              </div>
            )}
          </div>
        </>
      )}

      <div className="pp-sec">Accesos rápidos</div>
      <div className="pp-accesos">
        <div className="pp-acceso" role="button" onClick={() => irA("citas")}><i className="bi bi-calendar-event" />Citas</div>
        <div className="pp-acceso" role="button" onClick={() => irA("recetas")}><i className="bi bi-capsule" />Recetas</div>
        <div className="pp-acceso" role="button" onClick={() => irA("estudios")}>
          <i className="bi bi-clipboard2-pulse" />Exámenes{nPend > 0 && <span className="n">{nPend}</span>}
        </div>
      </div>
    </>
  );
}

function MisDatos({ yo, onPinListo }) {
  return (
    <>
      {yo.perfiles.map((p) => (
        <div key={p.id} className="pp-card" style={{ fontSize: 14 }}>
          <div className="fw-bold mb-2" style={{ color: C.oscuro }}><i className="bi bi-hospital me-2" style={{ color: C.verde }} />{p.clinica}</div>
          <div><span style={{ color: C.gris }}>Nombre:</span> {p.nombres} {p.apellidos}</div>
          {p.dni && <div><span style={{ color: C.gris }}>Identidad:</span> {p.dni}</div>}
          {p.fecha_nacimiento && <div><span style={{ color: C.gris }}>Nacimiento:</span> {fechaHora(p.fecha_nacimiento).fecha}</div>}
          {p.telefono && <div><span style={{ color: C.gris }}>Teléfono:</span> {p.telefono}</div>}
          {(p.email || yo.email) && <div><span style={{ color: C.gris }}>Correo:</span> {p.email || yo.email}</div>}
          {p.tiene_dni && (
            <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${C.borde}` }}>
              <div className="fw-semibold mb-1"><i className="bi bi-shield-lock me-1" style={{ color: C.verde }} />{p.tiene_pin ? "Cambiar mi PIN" : "Crear mi PIN"}</div>
              <div style={{ fontSize: 13, color: C.gris, marginBottom: 8 }}>Para entrar con tu número de identidad y un PIN de 6 números.</div>
              <FormPin perfil={p} onListo={onPinListo} />
            </div>
          )}
          {p.clinica_telefono && (
            <div className="mt-2" style={{ fontSize: 13, color: C.gris }}>
              ¿Algún dato está mal? Llama a la clínica: <a href={`tel:${p.clinica_telefono}`}>{p.clinica_telefono}</a>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

const TABS = [
  { id: "inicio", label: "Inicio", icon: "bi-house-heart" },
  { id: "citas", label: "Citas", icon: "bi-calendar-event" },
  { id: "recetas", label: "Recetas", icon: "bi-capsule" },
  { id: "estudios", label: "Estudios", icon: "bi-clipboard2-pulse" },
  { id: "datos", label: "Mis datos", icon: "bi-person" },
];

function Panel({ onSalir }) {
  const [yo, setYo] = useState(null);
  const [tab, setTab] = useState("inicio");
  const [agendarSlug, setAgendarSlug] = useState(null);
  const [recarga, setRecarga] = useState(0); // al cerrar el calendario se vuelven a cargar las citas
  const [nutricion, setNutricion] = useState(null); // solo si tiene consultas de nutrición

  const cargarYo = useCallback(() => {
    portalApi.get("/yo").then((r) => setYo(r.data.data)).catch(() => onSalir());
  }, [onSalir]);
  useEffect(() => { cargarYo(); }, [cargarYo]);
  const cargarNutricion = useCallback(() => {
    portalApi.get("/nutricion").then((r) => setNutricion(r.data.data?.perfiles?.length ? r.data.data : null)).catch(() => {});
  }, []);
  useEffect(() => { cargarNutricion(); }, [cargarNutricion]);
  const [estetica, setEstetica] = useState(null); // solo si tiene datos de estética
  useEffect(() => {
    portalApi.get("/estetica").then((r) => setEstetica(r.data.data?.perfiles?.length ? r.data.data : null)).catch(() => {});
  }, []);
  const tabs = [
    ...TABS.slice(0, 4),
    ...(estetica ? [{ id: "estetica", label: "Mi estética", icon: "bi-stars" }] : []),
    ...(nutricion ? [{ id: "nutricion", label: "Mi nutrición", icon: "bi-apple" }] : []),
    TABS[4],
  ];

  if (!yo) return <div className="pp-wrap"><style>{CSS}</style><div className="pp-vacio pt-5"><span className="spinner-border spinner-border-sm me-2" />Cargando…</div></div>;
  const p0 = yo.perfiles[0];

  return (
    <div className="pp-wrap">
      <style>{CSS}</style>
      <div className="pp-main">
        <div className="pp-head d-flex align-items-center justify-content-between gap-2">
          <div className="d-flex align-items-center gap-3" style={{ minWidth: 0 }}>
            <div className="pp-avatar">
              {p0.logo_url && yo.perfiles.length === 1
                ? <img src={p0.logo_url} alt="" />
                : <span>{(p0.nombres || "?").charAt(0).toUpperCase()}{(p0.apellidos || "").charAt(0).toUpperCase()}</span>}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="fw-bold text-truncate" style={{ fontSize: 19 }}>Hola, {p0.nombres.split(" ")[0]} 👋</div>
              <div className="text-truncate" style={{ fontSize: 13, opacity: 0.9 }}>{[...new Set(yo.perfiles.map((p) => p.clinica))].join(" · ")}</div>
            </div>
          </div>
          <button className="pp-salir flex-shrink-0" onClick={onSalir}><i className="bi bi-box-arrow-right me-1" />Salir</button>
        </div>

        <div className="pp-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`pp-tab ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)}>
              <i className={`bi ${t.icon} me-1`} />{t.label}
            </button>
          ))}
        </div>

        {tab === "inicio" && <Inicio key={`i${recarga}`} yo={yo} irA={setTab} onPinListo={cargarYo} onAgendar={setAgendarSlug} />}
        {tab === "citas" && <Citas key={`c${recarga}`} perfiles={yo.perfiles} onAgendar={setAgendarSlug} />}
        {agendarSlug && <AgendarEnApp slug={agendarSlug} onClose={() => { setAgendarSlug(null); setRecarga((n) => n + 1); }} />}
        {tab === "recetas" && <Recetas />}
        {tab === "estudios" && <Estudios />}
        {tab === "nutricion" && nutricion && <MiNutricion data={nutricion} onRecargar={cargarNutricion} />}
        {tab === "estetica" && estetica && <PortalEstetica data={estetica} />}
        {tab === "datos" && <MisDatos yo={yo} onPinListo={cargarYo} />}

        <div className="text-center mt-4" style={{ fontSize: 12, color: C.gris }}>
          <img src="/logo.png" alt="" style={{ height: 18, width: 18, objectFit: "contain", verticalAlign: "-4px", marginRight: 6 }} />
          Aplicación del paciente · <strong style={{ color: C.marino }}>Medic-<span style={{ color: C.verde }}>KG</span></strong>
        </div>
      </div>
    </div>
  );
}

export default function PortalPaciente() {
  const [sesion, setSesion] = useState(() => leerSesion());
  const salir = useCallback(() => { cerrarSesion(); setSesion(null); }, []);
  return sesion ? <Panel onSalir={salir} /> : <Acceso onEntrar={setSesion} />;
}
