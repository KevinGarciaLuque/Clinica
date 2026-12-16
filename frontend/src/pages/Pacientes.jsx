import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import "dayjs/locale/es";
import api from "../api/api";
import { nombreMedico } from "../utils/medico";
import { CAMPOS_NOMBRE, capitalizarNombre } from "../utils/nombres";
import { useAuth } from "../auth/AuthContext";
import { esLimitado } from "../utils/accesoLimitado";
import AnimatedFeedbackModal from "../components/AnimatedFeedbackModal";
import ModalConsultaSinCita from "../components/ModalConsultaSinCita";
import { useFuncionClinica, rutaConsulta } from "../utils/funcionClinica";
import CompartirLink from "../components/CompartirLink";
import { origenPublico } from "../utils/origenPublico";
import { fechaLocal } from "../utils/fechaNacimiento";

dayjs.locale("es");

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:5000");
const TIPOS_CONSULTA_BASE = ["PRIMERA_VEZ", "CONTROL", "EMERGENCIA", "TELECONSULTA"];
const TIPOS_CONSULTA_ESTETICA = [
  "Consulta dermatológica primera vez",
  "Consulta dermatológica control",
  "Consulta estética",
  "Consulta pediátrica dermatológica",
  "Consulta de urgencia dermatológica",
  "Consulta online",
  "Revisión postprocedimiento",
  "Retiro de puntos",
  "Curación postquirúrgica",
  "Evaluación prel\u00e1ser",
  "Evaluación postl\u00e1ser",
];

function getTiposConsulta(tipoClave) {
  return (tipoClave === "estetica" || tipoClave === "dermatologia")
    ? TIPOS_CONSULTA_ESTETICA
    : TIPOS_CONSULTA_BASE;
}

const fotoUrl = (foto) => {
  if (!foto) return null;
  if (foto.startsWith("http")) return foto;
  return `${API_BASE}/uploads/${foto.replace(/^\/?uploads\//, "")}`;
};

// ── Departamentos y municipios de Honduras ────────────
const HONDURAS_DATA = {
  "Atlántida":         ["Arizona","El Porvenir","Esparta","Jutiapa","La Ceiba","La Masica","San Francisco","Tela"],
  "Choluteca":         ["Apacilagua","Choluteca","Concepción de María","Duyure","El Corpus","El Triunfo","Marcovia","Morolica","Namasigüe","Orocuina","Pespire","San Antonio de Flores","San Isidro","San José","San Marcos de Colón","Santa Ana de Yusguare"],
  "Colón":             ["Balfate","Bonito Oriental","Iriona","Limón","Sabá","Santa Rosa de Aguán","Sonaguera","Tocoa","Trujillo"],
  "Comayagua":         ["Ajuterique","Comayagua","El Rosario","Esquías","Humuya","La Libertad","La Trinidad","Lamaní","Las Lajas","Lejamaní","Minas de Oro","Ojos de Agua","San Jerónimo","San José de Comayagua","San José del Potrero","San Luis","San Sebastián","Siguatepeque","Taulabé","Villa de San Antonio"],
  "Copán":             ["Cabañas","Concepción","Copán Ruinas","Corquín","Cucuyagua","Dolores","Dulce Nombre","El Paraíso","Florida","La Jigua","La Unión","Nueva Arcadia","San Agustín","San Antonio","San Jerónimo","San José","San Juan de Opoa","San Nicolás","San Pedro","Santa Rita","Santa Rosa de Copán","Trinidad de Copán","Veracruz"],
  "Cortés":            ["Choloma","La Lima","Omoa","Pimienta","Potrerillos","Puerto Cortés","San Antonio de Cortés","San Francisco de Yojoa","San Manuel","San Pedro Sula","Santa Cruz de Yojoa","Villanueva"],
  "El Paraíso":        ["Alauca","Danlí","El Paraíso","Güinope","Jacaleapa","Liure","Morocelí","Oropolí","Potrerillos","San Antonio de Flores","San Lucas","San Matías","Soledad","Teupasenti","Texiguat","Trojes","Vado Ancho","Yauyupe","Yuscarán"],
  "Francisco Morazán": ["Alubarén","Cedros","Curarén","El Porvenir","Guaimaca","La Libertad","La Venta","Lepaterique","Maraita","Marale","Nueva Armenia","Ojojona","Reitoca","Sabanagrande","San Antonio de Oriente","San Buenaventura","San Ignacio","San Juan de Flores","San Miguelito","Santa Ana","Santa Lucía","Talanga","Tatumbla","Tegucigalpa","Valle de Ángeles","Vallecillo","Villa de San Francisco"],
  "Gracias a Dios":    ["Ahuas","Brus Laguna","Juan Francisco Bulnes","Puerto Lempira","Villeda Morales","Wampusirpe"],
  "Intibucá":          ["Camasca","Colomoncagua","Concepción","Dolores","Intibucá","Jesús de Otoro","La Esperanza","Magdalena","Masaguara","San Antonio","San Francisco de Opalaca","San Isidro","San Juan","San Marcos de Sierra","San Miguel Guancapla","Santa Lucía","Yamaranguila"],
  "Islas de la Bahía": ["Guanaja","José Santos Guardiola","Roatán","Utila"],
  "La Paz":            ["Aguanqueterique","Cabañas","Cane","Chinacla","Guajiquiro","La Paz","Lauterique","Marcala","Mercedes de Oriente","Opatoro","San Antonio del Norte","San Juan","San Pedro de Tutule","Santa Ana","Santa Elena","Santa María","Santiago de Puringla","Yarula"],
  "Lempira":           ["Belén","Candelaria","Cololaca","Erandique","Gracias","Gualcince","Guarita","La Campa","La Iguala","La Unión","La Virtud","Las Flores","Lepaera","Mapulaca","Piraera","San Andrés","San Francisco","San Juan de Guarita","San Manuel Colohete","San Marcos de Caiquín","San Rafael","San Sebastián","Santa Cruz","Talgua","Tambla","Tomalá","Valladolid","Virginia"],
  "Ocotepeque":        ["Belén Gualcho","Concepción","Dolores Merendón","Fraternidad","La Encarnación","La Labor","Lucerna","Mercedes","Ocotepeque","San Fernando","San Francisco del Valle","San Jorge","San Marcos","Santa Fe","Sensenti","Sinuapa"],
  "Olancho":           ["Campamento","Catacamas","Concordia","Dulce Nombre de Culmí","El Rosario","Esquipulas del Norte","Gualaco","Guarizama","Guata","Jano","Juticalpa","La Unión","Mangulile","Manto","Patuca","Salama","San Esteban","San Francisco de Becerra","San Francisco de La Paz","Santa María del Real","Silca","Yocón"],
  "Santa Bárbara":     ["Arada","Atima","Azagualpa","Ceguaca","Chinda","Concepción del Norte","Concepción del Sur","El Níspero","Gualala","Ilama","Las Vegas","Macuelizo","Naranjito","Nuevo Celilac","Petoa","Protección","Quimistán","San Francisco de Ojuera","San José de Colinas","San Luis","San Marcos","San Nicolás","San Pedro Zacapa","San Vicente Centenario","Santa Bárbara","Santa Rita","Trinidad"],
  "Valle":             ["Alianza","Amapala","Aramecina","Caridad","Goascorán","Langue","Nacaome","San Francisco de Coray","San Lorenzo"],
  "Yoro":              ["Arenal","El Negrito","El Progreso","Jocón","Morazán","Olanchito","Santa Rita","Sulaco","Victoria","Yorito","Yoro"],
};

const C = {
  bg: "#f8f9fa", surface: "#ffffff", card: "#ffffff",
  border: "rgba(0,0,0,0.1)", accent: "#166ae8",
  accentD: "#1f6bbd", text: "#1a1a1a", muted: "#6c757d", inputBg: "#ffffff",
};

const inputSt = {
  background: C.inputBg, border: `1px solid ${C.border}`, borderRadius: 8,
  color: C.text, padding: "8px 12px", width: "100%", fontSize: 14, outline: "none",
};

const FORM_VACIO = {
  sin_dni: false,
  nombres: "", apellidos: "", dni: "",
  fecha_nacimiento: "", sexo: "",
  telefono: "", email: "",
  direccion: "", departamento: "", ciudad: "", pais: "Honduras",
  grupo_sanguineo: "",
  estado_civil: "", ocupacion: "", escolaridad: "",
  religion: "", nacionalidad: "Hondureña",
  foto_perfil: null,
};

let perfilPacientePreloadPromise = null;
const preloadPerfilPaciente = () => {
  if (!perfilPacientePreloadPromise) {
    perfilPacientePreloadPromise = import("./PerfilPaciente");
  }
  return perfilPacientePreloadPromise;
};

export default function Pacientes() {
  const { user, modulos }  = useAuth();
  const limitado = esLimitado(user);
  const tieneCrecimiento = !limitado && modulos.some(m => m.clave === "curva_crecimiento");
  const navigate = useNavigate();
  const funcionClinica = useFuncionClinica();
  const [searchParams] = useSearchParams();
  const [q,      setQ]      = useState("");
  const [lista,  setLista]  = useState([]);
  const [msg,    setMsg]    = useState({ tipo: "", texto: "" });
  const [duplicados, setDuplicados] = useState(null); // coincidencias devueltas por el backend
  const [sinClinica, setSinClinica] = useState(false);
  const [page,   setPage]   = useState(1);
  const [totalPac, setTotalPac] = useState(0);
  const [pagesPac, setPagesPac] = useState(1);
  const [form,   setForm]   = useState(FORM_VACIO);
  const [showForm, setShowForm] = useState(searchParams.get("nuevo") === "true");
  const [editandoId, setEditandoId] = useState(null);
  const [fotoFile, setFotoFile] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [modalFoto, setModalFoto] = useState(null);
  const [hoveredRow, setHoveredRow] = useState(null);
  const [showConsultaModal, setShowConsultaModal] = useState(false);
  const [consultaPaciente, setConsultaPaciente] = useState(null);
  const [checkingCita, setCheckingCita] = useState(false);
  const [showWebcam, setShowWebcam] = useState(false);
  const [webcamFacing, setWebcamFacing] = useState("user");
  const [feedbackModal, setFeedbackModal] = useState({
    open: false, type: "info", title: "", message: "", showCancel: false,
  });
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const showFeedback = (cfg) => {
    setFeedbackModal({
      open: true,
      type: cfg.type || "info",
      title: cfg.title || "Mensaje",
      message: cfg.message || "",
      confirmText: cfg.confirmText || "Aceptar",
      cancelText: cfg.cancelText || "Cancelar",
      showCancel: !!cfg.showCancel,
      onConfirm: cfg.onConfirm,
      onCancel: cfg.onCancel,
    });
  };

  // Sincronizar con cambios de URL (ej: click en "Registrar" del sidebar)
  useEffect(() => {
    if (searchParams.get("nuevo") === "true") {
      setShowForm(true);
      setEditandoId(null);
      setForm(FORM_VACIO);
    } else {
      setShowForm(false);
    }
  }, [searchParams]);

  const cargar = async (targetPage = page) => {
    setMsg({ tipo: "", texto: "" });
    try {
      const res = await api.get("/pacientes", { params: { q, page: targetPage } });
      setLista(res.data.data || []);
      setTotalPac(res.data.total ?? (res.data.data || []).length);
      setPagesPac(res.data.pages ?? 1);
      setPage(res.data.page ?? targetPage);
      setSinClinica(false);
    } catch (err) {
      if (err?.response?.status === 400) {
        // SUPER_ADMIN sin clínica seleccionada: esta pantalla es de una
        // clínica puntual, no tiene sentido listar pacientes de todas.
        setSinClinica(true);
        setLista([]);
      } else {
        setMsg({ tipo: "danger", texto: err?.response?.data?.msg || "No se pudo cargar la lista de pacientes" });
      }
    }
  };

  const buscar = () => cargar(1);

  useEffect(() => { cargar(1); }, []);  // eslint-disable-line

  useEffect(() => {
    if (!lista.length) return;
    if (typeof window === "undefined") return;
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => {
        preloadPerfilPaciente();
      }, { timeout: 1500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => preloadPerfilPaciente(), 600);
    return () => clearTimeout(t);
  }, [lista.length]);

  const guardarPaciente = async (e, forzar = false) => {
    e?.preventDefault?.();
    setMsg({ tipo: "", texto: "" });
    setDuplicados(null);
    try {
      let pacienteId = editandoId;
      
      if (editandoId) {
        // Editar
        await api.put(`/pacientes/${editandoId}`, form);
        setMsg({ tipo: "success", texto: "Paciente actualizado correctamente" });
      } else {
        // Crear
        const res = await api.post("/pacientes", forzar ? { ...form, confirmar_duplicado: true } : form);
        pacienteId = res.data.id;
        setMsg({ tipo: "success", texto: "Paciente creado correctamente" });
      }
      
      // Subir foto si hay una seleccionada
      if (fotoFile && pacienteId) {
        const formData = new FormData();
        formData.append("foto", fotoFile);
        await api.post(`/pacientes/${pacienteId}/foto`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      
      setForm(FORM_VACIO);
      setFotoFile(null);
      setFotoPreview(null);
      setEditandoId(null);
      setShowForm(false);
      await cargar();
    } catch (err) {
      if (err?.response?.status === 409 && err.response.data?.duplicado) {
        setDuplicados(err.response.data.coincidencias || []);
        return;
      }
      setMsg({ tipo: "danger", texto: err?.response?.data?.msg || "Error al guardar paciente" });
    }
  };
  
  const abrirEditar = async (p) => {
    // El listado de pacientes no trae todas las columnas (sexo, dirección,
    // grupo sanguíneo, etc.) — se pide el expediente completo para no
    // sobrescribir esos datos con vacíos al guardar.
    let full = p;
    try {
      const r = await api.get(`/pacientes/${p.id}`);
      full = r.data.data || p;
    } catch { /* si falla, se sigue con los datos parciales de la lista */ }

    setForm({
      nombres: full.nombres || "",
      apellidos: full.apellidos || "",
      dni: full.dni || "",
      fecha_nacimiento: full.fecha_nacimiento ? full.fecha_nacimiento.split("T")[0] : "",
      sexo: full.sexo || "",
      telefono: full.telefono || "",
      email: full.email || "",
      direccion: full.direccion || "",
      departamento: full.departamento || "",
      ciudad: full.ciudad || "",
      pais: full.pais || "Honduras",
      grupo_sanguineo: full.grupo_sanguineo || "",
      estado_civil: full.estado_civil || "",
      ocupacion: full.ocupacion || "",
      escolaridad: full.escolaridad || "",
      religion: full.religion || "",
      nacionalidad: full.nacionalidad || "Hondureña",
    });
    setEditandoId(full.id);
    setFotoFile(null);
    if (full.foto_perfil) {
      setFotoPreview(fotoUrl(full.foto_perfil));
    } else {
      setFotoPreview(null);
    }
    setShowForm(true);
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };

  // ── Consulta: verificar si el paciente tiene cita hoy ─────────────────────
  const tienePsicologia  = modulos.some(m => m.clave === "consulta_psicologica");
  const tieneOdontologia = modulos.some(m => m.clave === "consulta_odontologica");
  const tieneConsultaMedica = modulos.some(m => m.clave === "consulta");
  const soloPsicologia  = tienePsicologia  && !tieneConsultaMedica;
  const soloOdontologia = tieneOdontologia && !tieneConsultaMedica;

  const handleConsultaClick = async (e, paciente) => {
    e.stopPropagation();
    e.preventDefault();
    if (soloOdontologia) {
      // Si el paciente tiene cita hoy, la consulta se abre ligada a ella: al iniciar pasa a
      // EN ATENCIÓN y al firmar se completa. Sin cita (paciente de paso) se abre igual que antes.
      setCheckingCita(true);
      try {
        const hoy = dayjs().format("YYYY-MM-DD");
        const r = await api.get("/citas", { params: { desde: hoy, hasta: hoy, paciente_id: paciente.id } });
        const citaHoy = (r.data.data || []).find(c => !["CANCELADA", "NO_ASISTIO", "COMPLETADA"].includes(c.estado));
        navigate(`/odontologia/consulta?paciente_id=${paciente.id}${citaHoy ? `&cita_id=${citaHoy.id}` : ""}`);
      } catch {
        navigate(`/odontologia/consulta?paciente_id=${paciente.id}`);
      } finally {
        setCheckingCita(false);
      }
      return;
    }
    setCheckingCita(true);
    try {
      const hoy = dayjs().format("YYYY-MM-DD");
      const res = await api.get("/citas", {
        params: { desde: hoy, hasta: hoy, paciente_id: paciente.id }
      });
      const citasHoy = (res.data.data || []).filter(
        c => !["CANCELADA", "NO_ASISTIO", "COMPLETADA"].includes(c.estado)
      );
      if (citasHoy.length > 0) {
        if (soloPsicologia) {
          navigate(`/psicologia/consulta?paciente_id=${paciente.id}&sesion_id=nueva`);
        } else {
          navigate(rutaConsulta(funcionClinica, paciente.id, citasHoy[0].id));
        }
      } else {
        setConsultaPaciente(paciente);
        setShowConsultaModal(true);
      }
    } catch {
      setConsultaPaciente(paciente);
      setShowConsultaModal(true);
    } finally {
      setCheckingCita(false);
    }
  };
  
  const handleFotoChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setFotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setFotoPreview(reader.result);
      reader.readAsDataURL(file);
    }
  };
  
  const eliminarFotoPreview = () => {
    setFotoFile(null);
    setFotoPreview(null);
  };

  const cambioForm = (e) => {
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: CAMPOS_NOMBRE.has(name) ? capitalizarNombre(value) : value }));
  };

  // ── Webcam ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!showWebcam) return;
    let active = true;
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: webcamFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
    }).then(stream => {
      if (!active) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    }).catch(() => {
      if (active) {
        showFeedback({
          type: "error",
          title: "Cámara no disponible",
          message: "No se pudo acceder a la cámara. Verifica los permisos del navegador.",
        });
        setShowWebcam(false);
      }
    });
    return () => {
      active = false;
      if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    };
  }, [showWebcam, webcamFacing]);

  const cerrarWebcam = () => {
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    setShowWebcam(false);
  };

  const capturarFoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (webcamFacing === "user") { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    canvas.toBlob(blob => {
      if (!blob) return;
      setFotoFile(new File([blob], "foto-camara.jpg", { type: "image/jpeg" }));
      setFotoPreview(dataUrl);
      cerrarWebcam();
    }, "image/jpeg", 0.92);
  };

  if (sinClinica) {
    return (
      <div style={{ background: "#f0f2f5", minHeight: "100vh", margin: "-1.5rem", width: "calc(100% + 3rem)", padding: "2rem" }}>
        <div style={{
          maxWidth: 520, margin: "10vh auto 0", background: "#fff", borderRadius: 16,
          padding: "36px 32px", textAlign: "center", boxShadow: "0 8px 30px rgba(0,0,0,.08)",
        }}>
          <i className="bi bi-hospital" style={{ fontSize: 40, color: "#94a3b8" }} />
          <h5 className="fw-bold mt-3 mb-2">Sin clínica seleccionada</h5>
          <p className="text-muted mb-0">
            Esta pantalla muestra el listado de pacientes de una clínica específica.
            Como Super Admin no tienes una clínica asociada, así que aquí no hay nada que mostrar —
            los datos clínicos de los pacientes pertenecen a cada clínica.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: "#f0f2f5", minHeight: "100vh", margin: "-1.5rem", width: "calc(100% + 3rem)" }}>
      {/* Header plano */}
      <div style={{
        background: "linear-gradient(135deg, #1a2744 0%, #243b72 100%)",
        padding: "16px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        boxShadow: "0 2px 12px rgba(0,0,0,.18)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.2)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <i className="bi bi-people-fill" style={{ fontSize: "1rem", color: "#7dd3fc" }} />
          </div>
          <div>
            <div style={{ color: "#fff", fontWeight: 700, fontSize: "1.05rem" }}>Pacientes</div>
            <div style={{ color: "rgba(255,255,255,.5)", fontSize: "0.73rem" }}>
              Gestión de pacientes — {totalPac || lista.length} registros
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <CompartirLink
            texto="Link de registro"
            icon="bi-person-plus-fill"
            url={`${origenPublico()}/registro?clinica_id=${user?.clinica_id || ""}&modo=nuevo`}
            mensaje="Regístrate como paciente nuevo y crea tu ficha médica en línea:"
          />
          {!limitado && ["ADMIN", "MEDICO", "PSICOLOGO", "RECEPCIONISTA"].includes(user?.tipo) && (
            <Link
              to="/pacientes/importar"
              title="Agregar muchos pacientes a la vez desde un Excel"
              style={{
                background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.22)",
                borderRadius: 8, padding: "6px 14px", color: "#e2e8f0", fontWeight: 500, fontSize: "0.8rem",
                display: "flex", alignItems: "center", gap: 6, textDecoration: "none",
              }}
            >
              <i className="bi bi-file-earmark-arrow-up" /> Importar Excel
            </Link>
          )}
          <button
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setEditandoId(null);
                setForm(FORM_VACIO);
                setFotoFile(null);
                setFotoPreview(null);
              } else {
                setShowForm(true);
                setEditandoId(null);
                setForm(FORM_VACIO);
                setFotoFile(null);
                setFotoPreview(null);
              }
            }}
            style={{
              background: showForm ? "rgba(239,68,68,.85)" : "rgba(255,255,255,.1)",
              border: `1px solid ${showForm ? "rgba(239,68,68,.5)" : "rgba(255,255,255,.22)"}`,
              borderRadius: 8, padding: "6px 14px",
              color: "#e2e8f0", fontWeight: 500, fontSize: "0.8rem", cursor: "pointer",
              display: "flex", alignItems: "center", gap: 6,
            }}
          >
            <i className={`bi ${showForm ? "bi-x-lg" : "bi-person-plus-fill"}`} />
            {showForm ? "Cancelar" : "Nuevo paciente"}
          </button>
        </div>
      </div>

      {/* Mensaje inline */}
      {msg.texto && (
        <div style={{
          margin: "16px 24px 0",
          padding: "10px 16px", borderRadius: 8, fontSize: "0.87rem",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: msg.tipo === "success" ? "#dcfce7" : "#fee2e2",
          color: msg.tipo === "success" ? "#166534" : "#991b1b",
          border: `1px solid ${msg.tipo === "success" ? "#bbf7d0" : "#fecaca"}`,
        }}>
          <span>
            <i className={`bi ${msg.tipo === "success" ? "bi-check-circle-fill" : "bi-x-circle-fill"} me-2`}></i>
            {msg.texto}
          </span>
          <button onClick={() => setMsg({ tipo: "", texto: "" })}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.1rem", color: "inherit", padding: "0 4px" }}>×</button>
        </div>
      )}

      {/* Formulario nuevo / editar paciente — modal portal compacto */}
      {showForm && createPortal(
        <div
          style={{ position: "fixed", inset: 0, zIndex: 99999, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <div
            style={{
              background: "#fff", borderRadius: 16, width: "100%", maxWidth: 720,
              maxHeight: "92vh", display: "flex", flexDirection: "column",
              boxShadow: "0 24px 64px rgba(0,0,0,0.28)", overflow: "hidden",
            }}>
            {/* Header del modal */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid #e5e7eb", background: "#f8fafc", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <i className={`bi ${editandoId ? "bi-pencil-square" : "bi-person-plus-fill"}`} style={{ color: "#2563eb", fontSize: 17 }} />
                <span style={{ fontWeight: 700, fontSize: "1rem", color: "#111827" }}>
                  {editandoId ? "Editar paciente" : "Nuevo paciente"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditandoId(null); setForm(FORM_VACIO); setFotoFile(null); setFotoPreview(null); }}
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "#6b7280", fontSize: 20, lineHeight: 1, padding: 4, borderRadius: 6 }}>
                ✕
              </button>
            </div>
            {/* Body scrollable */}
            <div style={{ overflowY: "auto", padding: "20px" }}>
            <div>
          <form onSubmit={guardarPaciente}>
            {/* Helper para etiquetas de sección */}
            {/* ── Identificación ── */}
            <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
              <i className="bi bi-person-badge" style={{ color: "#2563eb" }} /> Identificación
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>
                  Nombres <span style={{ color: "#dc3545" }}>*</span>
                </label>
                <input style={inputSt} name="nombres" value={form.nombres} onChange={cambioForm} required />
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>
                  Apellidos <span style={{ color: "#dc3545" }}>*</span>
                </label>
                <input style={inputSt} name="apellidos" value={form.apellidos} onChange={cambioForm} required />
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>
                  DNI {!editandoId && !form.sin_dni && <span style={{ color: "#dc2626" }}>*</span>}
                </label>
                <input
                  style={{ ...inputSt, ...(form.sin_dni ? { background: "#f1f5f9", cursor: "not-allowed" } : {}) }}
                  name="dni" value={form.dni} onChange={cambioForm}
                  required={!editandoId && !form.sin_dni}
                  disabled={!!form.sin_dni}
                  placeholder={form.sin_dni ? "Sin DNI" : ""}
                />
                {!editandoId && (
                  <label style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 6, fontSize: 12.5, color: C.muted, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={!!form.sin_dni}
                      onChange={(e) => setForm(f => ({ ...f, sin_dni: e.target.checked, dni: e.target.checked ? "" : f.dni }))}
                    />
                    Omitir DNI (no lo tiene o no lo desea registrar)
                  </label>
                )}
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Fecha de nacimiento</label>
                <input style={inputSt} type="date" name="fecha_nacimiento" value={form.fecha_nacimiento} onChange={cambioForm} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>
                  Edad <span style={{ fontSize: 10, fontWeight: 400, textTransform: "none", color: "#9ca3af" }}>(auto)</span>
                </label>
                <div style={{ ...inputSt, background: "#f8fafc", color: form.fecha_nacimiento ? C.text : C.muted, display: "flex", alignItems: "center", gap: 6, userSelect: "none" }}>
                  {form.fecha_nacimiento ? (() => {
                    const hoy  = dayjs();
                    const nac  = dayjs(form.fecha_nacimiento);
                    const años = hoy.diff(nac, "year");
                    const meses = hoy.diff(nac.add(años, "year"), "month");
                    if (años < 0) return "—";
                    if (años === 0) return `${meses} mes${meses !== 1 ? "es" : ""}`;
                    if (años < 2)  return `${años} año, ${meses} mes${meses !== 1 ? "es" : ""}`;
                    return `${años} años`;
                  })() : "—"}
                  <i className="bi bi-cake2" style={{ marginLeft: "auto", color: "#c084fc", fontSize: 14 }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Sexo</label>
                <select style={inputSt} name="sexo" value={form.sexo} onChange={cambioForm}>
                  <option value="">—</option>
                  <option value="M">Masculino</option>
                  <option value="F">Femenino</option>
                  <option value="O">Otro</option>
                </select>
              </div>
            </div>

            {/* ── Datos personales ── */}
            <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
              <i className="bi bi-person-lines-fill" style={{ color: "#2563eb" }} /> Datos personales
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Grupo sanguíneo</label>
                <select style={inputSt} name="grupo_sanguineo" value={form.grupo_sanguineo} onChange={cambioForm}>
                  <option value="">—</option>
                  {["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(g => <option key={g}>{g}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Estado Civil</label>
                <select style={inputSt} name="estado_civil" value={form.estado_civil} onChange={cambioForm}>
                  <option value="">—</option>
                  {["Soltero(a)","Casado(a)","Unión Libre","Divorciado(a)","Viudo(a)"].map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Escolaridad</label>
                <select style={inputSt} name="escolaridad" value={form.escolaridad} onChange={cambioForm}>
                  <option value="">—</option>
                  {["Ninguna","Primaria","Secundaria","Preparatoria","Técnico","Universidad","Posgrado"].map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Ocupación</label>
                <select style={inputSt} name="ocupacion" value={form.ocupacion} onChange={cambioForm}>
                  <option value="">—</option>
                  {["Médico(a)","Enfermero(a)","Maestro(a)","Ingeniero(a)","Abogado(a)","Contador(a)","Agricultor(a)","Comerciante","Ama de casa","Estudiante","Policía / Militar","Conductor","Obrero(a)","Técnico(a)","Desempleado(a)","Jubilado(a)","Otro"].map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Religión</label>
                <select style={inputSt} name="religion" value={form.religion} onChange={cambioForm}>
                  <option value="">—</option>
                  {["Católica","Evangélica / Protestante","Testigo de Jehová","Adventista","Mormón","Musulmana","Judía","Sin religión","Otra"].map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Nacionalidad</label>
                <input style={inputSt} name="nacionalidad" value={form.nacionalidad} onChange={cambioForm} />
              </div>
            </div>

            {/* ── Contacto ── */}
            <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
              <i className="bi bi-telephone" style={{ color: "#2563eb" }} /> Contacto
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Teléfono</label>
                <input style={inputSt} name="telefono" value={form.telefono} onChange={cambioForm} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Email</label>
                <input style={inputSt} type="email" name="email" value={form.email} onChange={cambioForm} />
              </div>
            </div>

            {/* ── Ubicación ── */}
            <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
              <i className="bi bi-geo-alt" style={{ color: "#2563eb" }} /> Ubicación
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>País</label>
                <input style={inputSt} name="pais" value={form.pais} onChange={cambioForm} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Departamento</label>
                <select style={inputSt} name="departamento" value={form.departamento}
                  onChange={(e) => setForm(f => ({ ...f, departamento: e.target.value, ciudad: "" }))}>
                  <option value="">—</option>
                  {Object.keys(HONDURAS_DATA).sort().map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Municipio / Ciudad</label>
                {form.departamento ? (
                  <select style={inputSt} name="ciudad" value={form.ciudad} onChange={cambioForm}>
                    <option value="">—</option>
                    {(HONDURAS_DATA[form.departamento] || []).map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                ) : (
                  <input style={inputSt} name="ciudad" value={form.ciudad} onChange={cambioForm} placeholder="Ingrese ciudad" />
                )}
              </div>
              <div style={{ gridColumn: "span 3" }}>
                <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em", display: "block", marginBottom: 6 }}>Dirección</label>
                <input style={inputSt} name="direccion" value={form.direccion} onChange={cambioForm} />
              </div>
            </div>

            {/* ── Foto de perfil ── */}
            <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
              <i className="bi bi-camera" style={{ color: "#2563eb" }} /> Foto de perfil
            </div>
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "#9ca3af" }}>
              Puedes tomar una foto con la webcam, desde el celular o subir un archivo desde la computadora.
            </p>
            <div style={{ marginBottom: 20, display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
              {/* Vista previa */}
              {fotoPreview ? (
                <div style={{ position: "relative", flexShrink: 0 }}>
                  <img src={fotoPreview} alt="Preview" style={{ width: 96, height: 96, borderRadius: 14, objectFit: "cover", border: "2px solid #d1d5db", display: "block" }} />
                  <button type="button" onClick={eliminarFotoPreview}
                    style={{ position: "absolute", top: -7, right: -7, background: "#dc3545", border: "none", borderRadius: "50%", width: 24, height: 24, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>
                    <i className="bi bi-x" />
                  </button>
                </div>
              ) : (
                <div style={{ width: 96, height: 96, borderRadius: 14, background: "#f8fafc", border: "2px dashed #d1d5db", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, flexShrink: 0 }}>
                  <i className="bi bi-person-bounding-box" style={{ fontSize: 30, color: "#c0c8d4" }} />
                  <span style={{ fontSize: 10, color: "#9ca3af", fontWeight: 600 }}>Sin foto</span>
                </div>
              )}
              {/* Opciones */}
              <div style={{ display: "flex", flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#f8fafc", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#374151", userSelect: "none", whiteSpace: "nowrap" }}>
                  <i className="bi bi-upload" style={{ color: "#2563eb", fontSize: 14 }} />
                  Subir archivo
                  <input type="file" accept="image/*" onChange={handleFotoChange} style={{ display: "none" }} />
                </label>
                <button type="button" onClick={() => setShowWebcam(true)}
                  style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#f8fafc", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#374151", whiteSpace: "nowrap" }}>
                  <i className="bi bi-webcam" style={{ color: "#2563eb", fontSize: 14 }} />
                  Webcam
                </button>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#f8fafc", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#374151", userSelect: "none", whiteSpace: "nowrap" }}>
                  <i className="bi bi-phone" style={{ color: "#2563eb", fontSize: 14 }} />
                  Cámara celular
                  <input type="file" accept="image/*" capture="environment" onChange={handleFotoChange} style={{ display: "none" }} />
                </label>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20, gap: 10 }}>
              <button type="button" onClick={() => {
                setShowForm(false);
                setEditandoId(null);
                setForm(FORM_VACIO);
                setFotoFile(null);
                setFotoPreview(null);
              }}
                style={{ background: "transparent", border: "1px solid #d1d5db", borderRadius: 8,
                  padding: "8px 20px", color: "#374151", cursor: "pointer", fontWeight: 600, fontSize: "0.87rem" }}>
                Cancelar
              </button>
              <button type="submit"
                style={{
                  background: "#2563eb", border: "none", borderRadius: 8, padding: "8px 22px",
                  color: "#fff", fontWeight: 600, fontSize: "0.87rem", cursor: "pointer",
                  display: "flex", alignItems: "center", gap: 8,
                }}>
                <i className="bi bi-floppy" /> {editandoId ? "Actualizar" : "Guardar"} paciente
              </button>
            </div>
            </form>
            </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Búsqueda + tabla */}
      {true && <div style={{ padding: "20px 24px" }}>
      <div style={{
        background: "#fff", borderRadius: 12, overflow: "hidden",
        boxShadow: "0 2px 8px rgba(0,0,0,.06)",
      }}>
        <div style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 20, alignItems: "center" }}>
            <div style={{ position: "relative", flex: 1, display: "flex", alignItems: "center" }}>
              <i className="bi bi-search" style={{
                position: "absolute", left: 12,
                color: "#9ca3af", fontSize: 15, pointerEvents: "none",
              }} />
              <input
                style={{ ...inputSt, paddingLeft: 38, width: "100%", border: "1px solid #e5e7eb" }}
                placeholder="Buscar paciente por nombre, DNI, teléfono o email..."
                value={q}
                onChange={e => setQ(e.target.value)}
                onKeyDown={e => e.key === "Enter" && buscar()}
              />
            </div>
            <button onClick={buscar}
              style={{
                background: "#2563eb", border: "none", borderRadius: 8,
                padding: "8px 20px", color: "#fff", cursor: "pointer",
                display: "flex", alignItems: "center", gap: 7,
                fontWeight: 600, fontSize: "0.87rem",
              }}
            >
              <i className="bi bi-search" /> Buscar
            </button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f8fafc" }}>
                  {["Paciente", "DNI", "Teléfono", "Email", "Estado", "Acciones"].map(h => (
                    <th key={h} style={{
                      padding: "10px 16px", fontSize: "0.73rem", fontWeight: 700,
                      color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em",
                      borderBottom: "2px solid #e5e7eb", textAlign: "left", whiteSpace: "nowrap",
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map(p => (
                  <tr 
                    key={p.id} 
                    onClick={() => navigate(`/pacientes/${p.id}/perfil`)}
                    onMouseEnter={() => {
                      setHoveredRow(p.id);
                      preloadPerfilPaciente();
                    }}
                    onMouseLeave={() => setHoveredRow(null)}
                    style={{ 
                      borderBottom: `1px solid ${C.border}`,
                      cursor: "pointer",
                      background: hoveredRow === p.id ? "rgba(13,110,253,0.03)" : "transparent",
                      transition: "background 0.2s ease",
                    }}>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (p.foto_perfil) {
                              setModalFoto(fotoUrl(p.foto_perfil));
                            } else {
                              preloadPerfilPaciente();
                              navigate(`/pacientes/${p.id}/perfil`);
                            }
                          }}
                          onMouseEnter={(e) => {
                            if (p.foto_perfil) {
                              e.target.style.transform = "scale(1.1)";
                              e.target.style.boxShadow = "0 4px 12px rgba(13,110,253,0.3)";
                            } else {
                              e.target.style.background = "rgba(13,110,253,0.2)";
                            }
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.transform = "scale(1)";
                            e.target.style.boxShadow = "none";
                            if (!p.foto_perfil) {
                              e.target.style.background = "rgba(13,110,253,0.1)";
                            }
                          }}
                          style={{
                          width: 38, height: 38, borderRadius: "50%",
                          background: p.foto_perfil ? "transparent" : "rgba(13,110,253,0.1)",
                          backgroundImage: p.foto_perfil ? `url(${fotoUrl(p.foto_perfil)})` : "none",
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          color: C.accent, fontWeight: 700, fontSize: 13,
                          cursor: "pointer",
                          border: p.foto_perfil ? `2px solid ${C.border}` : "none",
                          transition: "all 0.2s ease",
                        }}>
                          {!p.foto_perfil && `${p.nombres?.[0]}${p.apellidos?.[0]}`}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14, color: C.text }}>
                            {p.nombres} {p.apellidos}
                          </div>
                          {p.fecha_nacimiento && (
                            <div style={{ fontSize: 12, color: C.muted }}>
                              {fechaLocal(p.fecha_nacimiento).toLocaleDateString("es-PE")}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: 13, color: C.muted }}>
                      {p.dni || "—"}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: 13, color: C.muted }}>
                      {p.telefono || "—"}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: 13, color: C.muted }}>
                      {p.email || "—"}
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      {p.activo ? (
                        <span style={{
                          background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)",
                          borderRadius: 6, padding: "4px 10px", fontSize: 11, fontWeight: 600,
                          color: "#10b981", textTransform: "uppercase",
                        }}>Activo</span>
                      ) : (
                        <span style={{
                          background: "rgba(0,0,0,0.05)", border: `1px solid ${C.border}`,
                          borderRadius: 6, padding: "4px 10px", fontSize: 11, fontWeight: 600,
                          color: C.muted, textTransform: "uppercase",
                        }}>Inactivo</span>
                      )}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button onClick={(e) => { e.stopPropagation(); abrirEditar(p); }}
                          style={{
                            background: "rgba(255,193,7,0.1)", border: "none", borderRadius: 6,
                            padding: "6px 12px", color: "#ffc107", fontSize: 12, fontWeight: 600,
                            cursor: "pointer", display: "flex", alignItems: "center", gap: 4,
                          }}>
                          <i className="bi bi-pencil-square" /> Editar
                        </button>
                        <Link 
                          to={`/pacientes/${p.id}/perfil`}
                          onClick={(e) => { e.stopPropagation(); preloadPerfilPaciente(); }}
                          onMouseEnter={preloadPerfilPaciente}
                          style={{
                            background: "rgba(13,110,253,0.1)", border: "none", borderRadius: 6,
                            padding: "6px 12px", color: C.accent, fontSize: 12, fontWeight: 600,
                            textDecoration: "none", display: "flex", alignItems: "center", gap: 4,
                          }}>
                          <i className="bi bi-file-earmark-medical" /> Expediente
                        </Link>
                        {limitado ? (
                          <Link
                            to={`/signos-vitales?paciente_id=${p.id}`}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              background: "rgba(16,185,129,0.1)", borderRadius: 6, padding: "6px 12px", color: "#10b981",
                              fontSize: 12, fontWeight: 600, textDecoration: "none", display: "flex", alignItems: "center", gap: 4,
                            }}>
                            <i className="bi bi-heart-pulse" /> Signos
                          </Link>
                        ) : (<>
                        <Link 
                          to={`/historia/${p.id}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            background: "rgba(16,185,129,0.1)", border: "none", borderRadius: 6,
                            padding: "6px 12px", color: "#10b981", fontSize: 12, fontWeight: 600,
                            textDecoration: "none", display: "flex", alignItems: "center", gap: 4,
                          }}>
                          <i className="bi bi-journal-medical" /> HCE
                        </Link>
                        <button 
                          onClick={(e) => handleConsultaClick(e, p)}
                          disabled={checkingCita}
                          style={{
                            background: "rgba(103,58,183,0.1)", border: "none", borderRadius: 6,
                            padding: "6px 12px", color: "#673ab7", fontSize: 12, fontWeight: 600,
                            cursor: checkingCita ? "wait" : "pointer",
                            display: "flex", alignItems: "center", gap: 4,
                          }}>
                          <i className={`bi ${checkingCita ? "bi-hourglass-split" : "bi-plus-circle"}`} /> Consulta
                        </button>
                        </>)}
                        {tieneCrecimiento && (
                          <Link
                            to={`/pacientes/${p.id}/perfil?tab=crecimiento`}
                            onClick={(e) => { e.stopPropagation(); preloadPerfilPaciente(); }}
                            onMouseEnter={preloadPerfilPaciente}
                            style={{
                              background: "rgba(14,165,233,0.1)", border: "none", borderRadius: 6,
                              padding: "6px 12px", color: "#0ea5e9", fontSize: 12, fontWeight: 600,
                              textDecoration: "none", display: "flex", alignItems: "center", gap: 4,
                            }}>
                            <i className="bi bi-graph-up-arrow" /> Crecimiento
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {lista.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ padding: "60px 20px", textAlign: "center" }}>
                      <div style={{
                        width: 68, height: 68, borderRadius: 18, margin: "0 auto 16px",
                        background: "rgba(13,110,253,0.07)", border: "1px solid rgba(13,110,253,0.15)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        <i className="bi bi-people" style={{ fontSize: 28, color: C.accent }} />
                      </div>
                      <p style={{ color: C.muted, fontSize: 14, margin: 0 }}>
                        Sin resultados. Usa el buscador o crea un nuevo paciente.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {pagesPac > 1 && (
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              flexWrap: "wrap", gap: 10, marginTop: 16, paddingTop: 16, borderTop: "1px solid #f1f5f9",
            }}>
              <span style={{ fontSize: "0.82rem", color: "#6b7280" }}>
                {totalPac} paciente{totalPac !== 1 ? "s" : ""} — página {page} de {pagesPac}
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={() => cargar(page - 1)}
                  disabled={page <= 1}
                  style={{
                    padding: "6px 14px", borderRadius: 7, border: "1px solid #e5e7eb",
                    background: page <= 1 ? "#f9fafb" : "#fff", color: page <= 1 ? "#cbd5e1" : "#374151",
                    cursor: page <= 1 ? "default" : "pointer", fontSize: "0.82rem", fontWeight: 600,
                  }}
                >
                  <i className="bi bi-chevron-left" /> Anterior
                </button>
                <button
                  onClick={() => cargar(page + 1)}
                  disabled={page >= pagesPac}
                  style={{
                    padding: "6px 14px", borderRadius: 7, border: "1px solid #e5e7eb",
                    background: page >= pagesPac ? "#f9fafb" : "#fff", color: page >= pagesPac ? "#cbd5e1" : "#374151",
                    cursor: page >= pagesPac ? "default" : "pointer", fontSize: "0.82rem", fontWeight: 600,
                  }}
                >
                  Siguiente <i className="bi bi-chevron-right" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      </div>}

      {/* Modal consulta sin cita agendada */}
      {showConsultaModal && consultaPaciente && createPortal(
        <ModalConsultaSinCita
          paciente={consultaPaciente}
          psicologia={soloPsicologia}
          onClose={() => { setShowConsultaModal(false); setConsultaPaciente(null); }}
          onCreated={(citaId) => {
            setShowConsultaModal(false);
            if (soloPsicologia) {
              navigate(`/psicologia/consulta?paciente_id=${consultaPaciente.id}&sesion_id=nueva`);
            } else if (soloOdontologia) {
              navigate(`/odontologia/consulta?paciente_id=${consultaPaciente.id}${citaId ? `&cita_id=${citaId}` : ''}`);
            } else {
              navigate(rutaConsulta(funcionClinica, consultaPaciente.id, citaId));
            }
            setConsultaPaciente(null);
          }}
        />,
        document.body
      )}

      {/* Modal Webcam */}
      {showWebcam && createPortal(
        <div style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,0.88)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 16, overflow: "hidden", width: "100%", maxWidth: 540, boxShadow: "0 24px 64px rgba(0,0,0,0.55)" }}>
            {/* Header */}
            <div style={{ background: "linear-gradient(135deg, #1a2744 0%, #243b72 100%)", padding: "13px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#fff", fontWeight: 700, fontSize: "0.92rem" }}>
                <i className="bi bi-webcam-fill" style={{ color: "#7dd3fc" }} /> Tomar foto
              </div>
              <button type="button" onClick={cerrarWebcam} style={{ background: "rgba(255,255,255,.15)", border: "none", borderRadius: 6, width: 30, height: 30, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
                <i className="bi bi-x" />
              </button>
            </div>
            {/* Video feed */}
            <div style={{ background: "#000", position: "relative", aspectRatio: "4/3", overflow: "hidden" }}>
              <video ref={videoRef} autoPlay playsInline muted
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block",
                  transform: webcamFacing === "user" ? "scaleX(-1)" : "none" }} />
            </div>
            {/* Controls */}
            <div style={{ padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, borderTop: "1px solid #e5e7eb" }}>
              <button type="button"
                onClick={() => setWebcamFacing(f => f === "user" ? "environment" : "user")}
                style={{ display: "flex", alignItems: "center", gap: 6, background: "#f1f5f9", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#374151" }}>
                <i className="bi bi-arrow-repeat" /> Girar cámara
              </button>
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" onClick={cerrarWebcam}
                  style={{ background: "#f1f5f9", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#374151" }}>
                  Cancelar
                </button>
                <button type="button" onClick={capturarFoto}
                  style={{ background: "#2563eb", border: "none", borderRadius: 8, padding: "8px 22px", cursor: "pointer", fontSize: 13, fontWeight: 700, color: "#fff", display: "flex", alignItems: "center", gap: 7 }}>
                  <i className="bi bi-camera-fill" /> Capturar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal para ver foto ampliada */}
      {modalFoto && createPortal(
        <div
          onClick={() => setModalFoto(null)}
          style={{
            position: "fixed", inset: 0, zIndex: 9999,
            background: "rgba(0,0,0,0.85)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 20, cursor: "pointer",
          }}>
          <div style={{
            maxWidth: "90%", maxHeight: "90%",
            position: "relative",
          }}>
            <button
              onClick={(e) => { e.stopPropagation(); setModalFoto(null); }}
              style={{
                position: "absolute", top: -16, right: -16,
                background: "#fff", border: "none", borderRadius: "50%",
                width: 40, height: 40, cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 4px 16px rgba(0,0,0,0.3)",
                fontSize: 18,
              }}>
              <i className="bi bi-x" />
            </button>
            <img
              src={modalFoto}
              alt="Foto del paciente"
              style={{
                maxWidth: "100%", maxHeight: "85vh",
                borderRadius: 12, boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
              }}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>,
        document.body
      )}

      <AnimatedFeedbackModal
        open={feedbackModal.open}
        type={feedbackModal.type}
        title={feedbackModal.title}
        message={feedbackModal.message}
        confirmText={feedbackModal.confirmText}
        cancelText={feedbackModal.cancelText}
        showCancel={feedbackModal.showCancel}
        onConfirm={feedbackModal.onConfirm || (() => setFeedbackModal((m) => ({ ...m, open: false })))}
        onCancel={feedbackModal.onCancel || (() => setFeedbackModal((m) => ({ ...m, open: false })))}
      />

      {duplicados && createPortal(
        <div
          onClick={() => setDuplicados(null)}
          style={{ position: "fixed", inset: 0, zIndex: 2100, background: "rgba(2,6,15,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div
            role="dialog" aria-modal="true" aria-label="Posible paciente duplicado"
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 16, width: "min(520px, 100%)", padding: 24, boxShadow: "0 24px 60px rgba(0,0,0,.4)" }}
          >
            <h5 style={{ fontWeight: 800, color: "#92400e", marginBottom: 6 }}>
              <i className="bi bi-exclamation-triangle-fill me-2" />Posible paciente duplicado
            </h5>
            <p style={{ color: "#475569", fontSize: 14, marginBottom: 14 }}>
              Ya hay pacientes registrados con datos muy parecidos. Revisa antes de crear uno nuevo:
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 18 }}>
              {duplicados.map((d) => (
                <div key={d.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 12px" }}>
                  <div>
                    <div style={{ fontWeight: 700, color: "#0f172a" }}>{d.nombres} {d.apellidos}</div>
                    <div style={{ fontSize: 12.5, color: "#64748b" }}>
                      {d.motivo}{d.dni ? ` · DNI ${d.dni}` : ""}{d.telefono ? ` · Tel. ${d.telefono}` : ""}
                    </div>
                  </div>
                  <Link className="btn btn-sm btn-outline-primary" to={`/pacientes/${d.id}/perfil`} onClick={() => setDuplicados(null)}>
                    Ver expediente
                  </Link>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setDuplicados(null)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-warning" onClick={() => guardarPaciente(null, true)}>
                Es otra persona, crear de todos modos
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// ModalConsultaSinCita se importa de ../components/ModalConsultaSinCita
// eslint-disable-next-line no-unused-vars
function _ModalConsultaSinCitaLegacy({ paciente, onClose, onCreated, psicologia = false }) {
  const [modo, setModo] = useState(null);
  const [medicos, setMedicos] = useState([]);
  const [medicoId, setMedicoId] = useState("");
  const [fechaSel, setFechaSel] = useState(dayjs().format("YYYY-MM-DD"));
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [slots, setSlots] = useState([]);
  const [slotSel, setSlotSel] = useState("");
  const [tipo, setTipo] = useState("PRIMERA_VEZ");
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [tipoClinica, setTipoClinica] = useState("");
  const [tiposCita, setTiposCita] = useState([]);
  const tiposConsulta = tiposCita.length > 0 ? tiposCita.map(t => t.nombre) : getTiposConsulta(tipoClinica);

  useEffect(() => {
    api.get("/usuarios/medicos")
      .then(r => setMedicos(r.data.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api.get("/clinicas")
      .then(r => {
        const lista = r.data.data || [];
        const clinica = Array.isArray(lista) ? lista[0] : null;
        setTipoClinica(clinica?.tipo_clave || "");
      })
      .catch(() => {});

    api.get("/catalogos-tipos-cita")
      .then(r => setTiposCita(r.data.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!tiposConsulta.includes(tipo)) {
      setTipo(tiposConsulta[0] || "PRIMERA_VEZ");
    }
  }, [tiposConsulta, tipo]);

  useEffect(() => {
    if (!medicoId || !fechaSel) { setSlots([]); return; }
    api.get("/citas/slots", { params: { medico_id: medicoId, fecha: fechaSel } })
      .then(r => setSlots(r.data.data || []))
      .catch(() => setSlots([]));
  }, [medicoId, fechaSel]);

  const selSlot = (s) => {
    const inicio = dayjs(s.inicio);
    const fin = dayjs(s.fin);
    setSlotSel(s.inicio);
    setHoraInicio(inicio.format("HH:mm"));
    setHoraFin(fin.format("HH:mm"));
  };

  const agendarAhora = async () => {
    // Psicología: no requiere cita médica, ir directo al módulo
    if (psicologia) { onCreated(null); return; }
    if (!medicoId) { setErr("Selecciona un médico"); return; }
    setSaving(true); setErr("");
    try {
      const inicio = dayjs().format("YYYY-MM-DD HH:mm:ss");
      const fin = dayjs().add(30, "minute").format("YYYY-MM-DD HH:mm:ss");
      const res = await api.post("/citas", {
        paciente_id: paciente.id, medico_id: medicoId,
        inicio, fin, tipo_consulta: tipo, motivo: motivo || null, canal: "RECEPCION",
      });
      await api.patch(`/citas/${res.data.id}/estado`, { estado: "EN_ATENCION" });
      onCreated(res.data.id);
    } catch (ex) {
      setErr(ex.response?.data?.msg || "Error al crear la cita");
    } finally {
      setSaving(false);
    }
  };

  const agendarSeleccionado = async () => {
    if (!medicoId) { setErr(`Selecciona un${psicologia ? " psicólogo/a" : " médico"}`); return; }
    if (!horaInicio || !horaFin) { setErr("Ingresa hora de inicio y fin"); return; }
    const inicio = dayjs(`${fechaSel} ${horaInicio}`);
    const fin = dayjs(`${fechaSel} ${horaFin}`);
    if (fin.isBefore(inicio) || fin.isSame(inicio)) {
      setErr("La hora de fin debe ser posterior a la hora de inicio"); return;
    }
    setSaving(true); setErr("");
    try {
      const res = await api.post("/citas", {
        paciente_id: paciente.id, medico_id: medicoId,
        inicio: inicio.format("YYYY-MM-DD HH:mm:ss"),
        fin: fin.format("YYYY-MM-DD HH:mm:ss"),
        tipo_consulta: tipo, motivo: motivo || null, canal: "RECEPCION",
      });
      onCreated(res.data.id);
    } catch (ex) {
      setErr(ex.response?.data?.msg || "Error al crear la cita");
    } finally {
      setSaving(false);
    }
  };

  const headerColor = psicologia ? "#673ab7" : "#0d6efd";

  return (
    <div className="modal show d-block" style={{ background: "rgba(0,0,0,.5)", zIndex: 9998 }}>
      <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: modo === "seleccionar" ? 600 : 500 }}>
        <div className="modal-content">
          <div className="modal-header" style={{ background: headerColor, color: "#fff" }}>
            <h5 className="modal-title">
              <i className={`bi ${psicologia ? "bi-activity" : "bi-clipboard2-pulse"} me-2`}></i>
              {psicologia ? "Nueva Sesión Psicológica" : "Nueva Consulta"}
            </h5>
            <button className="btn-close btn-close-white" onClick={onClose} />
          </div>
          <div className="modal-body">
            <div className="alert alert-warning py-2 mb-3">
              <i className="bi bi-exclamation-triangle me-2"></i>
              <strong>{paciente.nombres} {paciente.apellidos}</strong> no tiene {psicologia ? "sesión" : "consulta"} agendada para hoy.
            </div>

            {err && <div className="alert alert-danger py-2 mb-3">{err}</div>}

            {/* Pregunta inicial */}
            {!modo && (
              <div className="text-center py-2">
                <p className="mb-3">¿Desea {psicologia ? "iniciar una sesión" : "agendar una consulta"}?</p>
                <div className="d-flex justify-content-center gap-3">
                  <button className="btn btn-success px-4" onClick={() => psicologia ? agendarAhora() : setModo("ahora")}>
                    <i className="bi bi-clock-fill me-2"></i>Ahora
                  </button>
                  <button className="btn btn-primary px-4" onClick={() => setModo("seleccionar")}>
                    <i className="bi bi-calendar-event me-2"></i>Programar
                  </button>
                </div>
              </div>
            )}

            {/* Modo AHORA (solo consulta médica): pedir médico */}
            {modo === "ahora" && !psicologia && (
              <div>
                <p className="text-muted small mb-2">
                  Se creará una cita para <strong>ahora ({dayjs().format("h:mm A")})</strong> con duración de 30 minutos.
                </p>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Médico</label>
                  <select className="form-select" value={medicoId} onChange={e => setMedicoId(e.target.value)}>
                    <option value="">— Selecciona —</option>
                    {medicos.map(m => (
                      <option key={m.id} value={m.id}>{nombreMedico(m, { conEspecialidad: true })}</option>
                    ))}
                  </select>
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label fw-semibold">Tipo</label>
                    <select className="form-select form-select-sm" value={tipo} onChange={e => setTipo(e.target.value)}>
                      {tiposConsulta.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold">Motivo</label>
                    <input className="form-control form-control-sm" value={motivo}
                      onChange={e => setMotivo(e.target.value)} placeholder="Opcional" />
                  </div>
                </div>
              </div>
            )}

            {/* Modo PROGRAMAR: form completo (médico o psicólogo) */}
            {modo === "seleccionar" && (
              <div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">{psicologia ? "Psicólogo/a" : "Médico"}</label>
                  <select className="form-select" value={medicoId} onChange={e => setMedicoId(e.target.value)}>
                    <option value="">— Selecciona —</option>
                    {medicos.map(m => (
                      <option key={m.id} value={m.id}>{nombreMedico(m, { conEspecialidad: true, titulo: !psicologia })}</option>
                    ))}
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Fecha</label>
                  <input type="date" className="form-control" value={fechaSel}
                    onChange={e => setFechaSel(e.target.value)} />
                </div>
                {slots.length > 0 && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Horarios disponibles</label>
                    <div className="d-flex flex-wrap gap-1">
                      {slots.map(s => (
                        <button key={s.inicio} type="button"
                          className={`btn btn-sm ${slotSel === s.inicio ? "btn-primary" : "btn-outline-primary"}`}
                          onClick={() => selSlot(s)}>
                          {dayjs(s.inicio).format("h:mm A")}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {medicoId && fechaSel && slots.length === 0 && (
                  <small className="text-muted d-block mb-2">Sin horarios disponibles. Ingresa hora manualmente.</small>
                )}
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label fw-semibold">Hora inicio</label>
                    <input type="time" className="form-control" value={horaInicio}
                      onChange={e => setHoraInicio(e.target.value)} />
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold">Hora fin</label>
                    <input type="time" className="form-control" value={horaFin}
                      onChange={e => setHoraFin(e.target.value)} />
                  </div>
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label fw-semibold">Tipo</label>
                    <select className="form-select form-select-sm" value={tipo} onChange={e => setTipo(e.target.value)}>
                      {tiposConsulta.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold">Motivo</label>
                    <input className="form-control form-control-sm" value={motivo}
                      onChange={e => setMotivo(e.target.value)} placeholder="Opcional" />
                  </div>
                </div>
              </div>
            )}
          </div>
          {modo && (
            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={() => { setModo(null); setErr(""); }}>
                <i className="bi bi-arrow-left me-1"></i>Volver
              </button>
              <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className={`btn ${modo === "ahora" ? "btn-success" : "btn-primary"}`}
                disabled={saving}
                onClick={modo === "ahora" ? agendarAhora : agendarSeleccionado}>
                {saving ? "Creando…" : modo === "ahora" ? "Agendar y Consultar" : "Agendar Cita"}
              </button>
            </div>
          )}
          {!modo && (
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
