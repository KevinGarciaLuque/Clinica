/**
 * FASE 4 — Consulta SOAP (Historia Clínica Electrónica)
 * URL: /consulta-medica?paciente_id=&cita_id=&historia_id=
 */
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import { useSearchParams, useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import api from "../../api/api";
import { useAuth } from "../../auth/AuthContext";
import { anotarConsulta, quitarConsulta, colorPaciente } from "../../utils/consultasAbiertas";
import { calcIMC, calcSC, parseDerma } from "./helpers";
import { hoyClinica } from "../../utils/zonaClinica";
import { edadDetallada } from "../../utils/edadDetallada";
import PacienteResumenCard from "./PacienteResumenCard";
import AntesDeEntrar from "./AntesDeEntrar";
import { abrirVideollamada } from "../../utils/videollamada";
import ModalHistoriaFirmada from "./ModalHistoriaFirmada";
import ModalCobroConsulta from "./ModalCobroConsulta";
import ModalConfirmarEdicionFirmada from "./ModalConfirmarEdicionFirmada";
import ModalCambiosGuardados from "./ModalCambiosGuardados";
import ModalSinFirma from "./ModalSinFirma";
import ModalConsultaSinCita from "./ModalConsultaSinCita";
import SoapTab from "./SoapTab";
import PrescripcionTab from "./PrescripcionTab";
import EstudiosTab from "./EstudiosTab";
import AntecedentesClinico from "../../components/AntecedentesClinico";
import DermaTab from "./DermaTab";
import DocumentosTab from "./DocumentosTab";
import InsumosConsulta from "../../components/inventario/InsumosConsulta";
import EcocardiogramaTab, { PrintEco } from "./EcocardiogramaTab";
import NutricionTab from "./NutricionTab";
import ControlPrenatal from "../../components/ControlPrenatal";
import { nombreMedico } from "../../utils/medico";
import { descargarBlob, compartirEnTelefono, imprimirHtml, errorDeBlob } from "../../utils/descargarPdf";
import EsteticaTab from "./EsteticaTab";
import EscalasPaliativosTab from "./EscalasPaliativosTab";
import { ESCALA_POR_ID, calcular, paraGuardar, lineaEscalas } from "../../utils/paliativosEscalas";
import TarjetaDiabetes from "../../components/TarjetaDiabetes";
// Módulos de diabetes como pestañas de la consulta (se cargan solo si se abren)
const ConsultaEndocrinologia = lazy(() => import("../endocrinologia/ConsultaEndocrinologia"));
const ConsultaEducacion = lazy(() => import("../educacion/ConsultaEducacion"));
const HojaAnaliticaNefrologia = lazy(() => import("../nefrologia/HojaAnaliticaNefrologia"));
const ConsultaOdontologia = lazy(() => import("../odontologia/ConsultaOdontologia"));

// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Pestañas propias de la especialidad de la clínica (según sus módulos), en orden de prioridad.
 * La primera es la que se abre al entrar a la consulta y va antes del SOAP; si la clínica no
 * tiene ninguna (medicina general, pediatría…), la consulta abre en el SOAP como siempre.
 */
function tabsEspecialidad(modulos) {
  const tiene = (f) => modulos.some(f);
  return [
    tiene(m => m.clave === "escalas_paliativos") && { id: "escalas", icon: "bi-activity", label: "Escalas" },
    tiene(m => m.clave === "control_seguimiento_dm1") && { id: "diabetes", icon: "bi-droplet-half", label: "Diabetes" },
    tiene(m => m.clave === "educacion_diabetes") && { id: "educacion_dm", icon: "bi-mortarboard-fill", label: "Educación" },
    tiene(m => m.ruta?.startsWith("/estetica/")) && { id: "estetica", icon: "bi-stars", label: "Estética" },
    tiene(m => m.ruta?.startsWith("/estetica/")) && { id: "derma", icon: "bi-bandaid-fill", label: "Dermatología" },
    tiene(m => m.clave === "cardiologia_ecocardiograma") && { id: "cardio_eco", icon: "bi-heart-pulse-fill", label: "Ecocardiograma" },
    tiene(m => m.clave === "nutricion_consulta") && { id: "nutricion", icon: "bi-apple", label: "Nutrición" },
    tiene(m => m.clave === "consulta_odontologica") && { id: "odontologia", icon: "bi-emoji-smile-fill", label: "Odontología" },
  ].filter(Boolean);
}

export default function Consulta() {
  const [params]   = useSearchParams();
  const navigate   = useNavigate();
  const { modulos, user } = useAuth();
  const pacId      = params.get("paciente_id");
  const citaId     = params.get("cita_id");
  // Si la cita es videoconsulta se muestra el botón para abrir la videollamada
  const [esVideo, setEsVideo] = useState(false);
  useEffect(() => {
    if (!citaId) return undefined;
    let vivo = true;
    api.get(`/videoconsultas/${citaId}`).then((r) => { if (vivo) setEsVideo(!!r.data?.es_video); }).catch(() => {});
    return () => { vivo = false; };
  }, [citaId]);
  const historiaId = params.get("historia_id");
  const editMode   = params.get("editar") === "1";

  // ?estetica=valoracion|procedimiento|seguimiento (desde el perfil: «Nueva atención estética»)
  const visitaEstetica = ["valoracion", "procedimiento", "seguimiento"].includes(params.get("estetica")) ? params.get("estetica") : null;
  const [tab,       setTab]       = useState(visitaEstetica ? "estetica" : (tabsEspecialidad(modulos)[0]?.id || "soap"));
  const [historia,  setHistoria]  = useState(null);   // loaded historia object
  const [hid,       setHid]       = useState(historiaId || null); // historia id (created or loaded)
  const [paciente,  setPaciente]  = useState(null);
  const [firmada,   setFirmada]   = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [alertMsg,  setAlertMsg]  = useState(null);   // { type, msg }
  const [showSignedModal, setShowSignedModal] = useState(false);
  const [showFacturaPrompt, setShowFacturaPrompt] = useState(false);
  const [showSavedChangesModal, setShowSavedChangesModal] = useState(false);
  const [showConfirmSignedEditSave, setShowConfirmSignedEditSave] = useState(false);
  const [showConsultaModal,  setShowConsultaModal]  = useState(false);
  const [consultaPaciente,   setConsultaPaciente]   = useState(null);
  const [resumenPac, setResumenPac] = useState(null); // nuevo vs. subsecuente

  // SOAP fields
  const [soap, setSoap] = useState({
    subjetivo: "", objetivo: {}, examen_fisico: "", plan: "",
    diagnostico_cie: "", diagnostico_desc: "",
    diagnosticos_secundarios: [],
  });
  const [vitals, setVitals] = useState({});
  const [registrarCurva, setRegistrarCurva] = useState(false);
  const [usarFirmaDigital, setUsarFirmaDigital] = useState(false);
  const [showModalSinFirma, setShowModalSinFirma] = useState(false);

  // Campos específicos dermatología
  const [datosDerma, setDatosDerma] = useState({});
  // Hoja de ecocardiograma (cardiología)
  const [datosEco, setDatosEco] = useState({});
  const [showEcoPrint, setShowEcoPrint] = useState(false);
  // Hoja de nutrición (módulo Nutrición): se guarda aparte, junto con la consulta
  const esNutricion = modulos.some(m => m.clave === "nutricion_consulta");
  const [datosNutri, setDatosNutriBase] = useState({ evaluacion: {}, medidas: {}, pliegues: {}, requerimiento: {}, plan: {} });
  const [nutriExiste, setNutriExiste] = useState(false);
  const [nutriTocada, setNutriTocada] = useState(false);
  const [nutriAnterior, setNutriAnterior] = useState(null);
  const [generandoPdfNutri, setGenerandoPdfNutri] = useState(false);
  // «escrita»: la persona escribió algo; los cálculos automáticos no bastan para guardar solo
  const [nutriEscrita, setNutriEscrita] = useState(false);
  const setDatosNutri = useCallback((v) => { setNutriTocada(true); setNutriEscrita(true); setDatosNutriBase(v); }, []);
  const setCalculoNutri = useCallback((v) => { setNutriTocada(true); setDatosNutriBase(v); }, []);
  const nutriRecuperada = useRef(false); // hay cambios recuperados: la carga del servidor no los pisa
  // Pestaña Estética (clínicas con módulos de estética): se guarda aparte, junto con la consulta
  const esEstetica = modulos.some(m => m.ruta?.startsWith("/estetica/"));
  const [datosEst, setDatosEstBase] = useState({});
  const [estTocada, setEstTocada] = useState(false);
  const setDatosEst = useCallback((v) => { setEstTocada(true); setDatosEstBase(v); }, []);
  // Pestaña Escalas (clínicas de cuidados paliativos): se guarda aparte, junto con la consulta
  const esPaliativos = modulos.some(m => m.clave === "escalas_paliativos");
  const [datosPal, setDatosPalBase] = useState({});   // { <escala>: { respuestas, notas } }
  const [histPal, setHistPal] = useState([]);         // aplicaciones anteriores del paciente (mapa de calor)
  const palTocada = useRef(false);
  const palGuardadas = useRef(new Set());
  const setDatosPal = useCallback((fn) => { palTocada.current = true; setDatosPalBase(fn); }, []);
  const soloLectura = firmada && !editMode;

  // Guardado: el id vigente, la consulta creada en esta pantalla y la cola para no crearla dos veces
  const hidRef = useRef(hid);
  hidRef.current = hid || hidRef.current;
  const creadaAqui = useRef(null);
  const colaGuardado = useRef(Promise.resolve());
  const enCola = useCallback((fn) => {
    const p = colaGuardado.current.then(fn);
    colaGuardado.current = p.catch(() => {});
    return p;
  }, []);
  // Al entrar desde la cita, primero se busca si ya tiene un borrador guardado
  const [buscandoBorrador, setBuscandoBorrador] = useState(!!(citaId && pacId && !historiaId));
  useEffect(() => {
    if (!citaId || !pacId || historiaId) return undefined;
    let vivo = true;
    api.get("/historias", { params: { paciente_id: pacId, cita_id: citaId } })
      .then((r) => {
        const b = (r.data.data || []).find((h) => h.estado === "BORRADOR");
        if (vivo && b && !hidRef.current) setHid(b.id);
      })
      .catch(() => {})
      .finally(() => { if (vivo) setBuscandoBorrador(false); });
    return () => { vivo = false; };
  }, [citaId, pacId, historiaId]);

  // Las pestañas con formularios propios (receta, estudios, antecedentes, documentos) se
  // quedan montadas aunque se cambie de pestaña, para no perder lo que se estaba editando.
  const [visitadas, setVisitadas] = useState(() => new Set());
  useEffect(() => { setVisitadas((v) => (v.has(tab) ? v : new Set(v).add(tab))); }, [tab]);
  const visitada = (id) => tab === id || visitadas.has(id);
  const ocultoSi = (id) => (tab === id ? undefined : { display: "none" });

  // ── carga inicial ────────────────────────────────────────────────────────────
  useEffect(() => {
    // cargar historia existente
    if (hid && creadaAqui.current !== hid) {
      api.get(`/historias/${hid}`)
        .then(r => {
          const h = r.data.data;
          setHistoria(h);
          setFirmada(h.estado === "FIRMADA");
          setPaciente((p) => ({
            ...(p && String(p.id) === String(h.paciente_id) ? p : {}),
            id: h.paciente_id, nombres: h.pac_nombres, apellidos: h.pac_apellidos, fecha_nacimiento: h.fecha_nacimiento,
          }));
          const obj = typeof h.objetivo === "string" ? JSON.parse(h.objetivo || "{}") : (h.objetivo || {});
          setVitals(obj);
          const secDx = typeof h.diagnosticos_secundarios === "string"
            ? JSON.parse(h.diagnosticos_secundarios || "[]")
            : (h.diagnosticos_secundarios || []);
          setSoap(s => ({
            ...s,
            subjetivo: h.subjetivo || "",
            objetivo:  obj,
            examen_fisico: h.examen_fisico || "",
            plan:       h.plan || "",
            diagnostico_cie:  h.diagnostico_cie || "",
            diagnostico_desc: h.diagnostico_desc || "",
            diagnosticos_secundarios: secDx,
          }));
          // recuperar descripción CIE-10 solo si no viene guardada
          if (h.diagnostico_cie && !h.diagnostico_desc) {
            api.get("/historias/cie10/buscar", { params: { q: h.diagnostico_cie } })
              .then(r => {
                const found = r.data.data?.find(x => x.codigo === h.diagnostico_cie);
                if (found) setSoap(s => ({ ...s, diagnostico_desc: found.descripcion }));
              }).catch(() => {});
          }
          // cargar datos dermatológicos
          setDatosDerma(parseDerma(h.datos_derma));
          // cargar hoja de ecocardiograma
          setDatosEco(parseDerma(h.datos_cardio_eco));
        })
        .catch(() => setAlertMsg({ type: "danger", msg: "No se pudo cargar la historia" }));
    }

  }, [hid]);

  useEffect(() => {
    if (!pacId) return;
    api.get(`/pacientes/${pacId}`)
      .then(r => { if (r.data.data) setPaciente((p) => ({ ...p, ...r.data.data })); })
      .catch(() => {});
  }, [pacId]);

  // ── imc y sc automáticos ─────────────────────────────────────────────────────
  useEffect(() => {
    setVitals(v => ({ ...v, imc: calcIMC(v.peso, v.talla), sc: calcSC(v.peso, v.talla) }));
  }, [vitals.peso, vitals.talla]);

  // ── abrir impresión del eco directamente (?print_eco=1) ──────────────────────
  const ecoPrintAbierto = useRef(false);
  useEffect(() => {
    if (params.get("print_eco") === "1" && !ecoPrintAbierto.current && Object.keys(datosEco).length) {
      ecoPrintAbierto.current = true;
      setTab("cardio_eco");
      setShowEcoPrint(true);
    }
  }, [params, datosEco]);

  // ── resumen nuevo / subsecuente ──────────────────────────────────────────────
  useEffect(() => {
    const pid = paciente?.id || pacId;
    if (!pid) return;
    api.get(`/historias/paciente/${pid}/resumen`, { params: hid ? { exclude_id: hid } : {} })
      .then(r => setResumenPac(r.data.data))
      .catch(() => {});
  }, [paciente?.id, pacId, hid]);

  // ── nutrición: hoja de esta consulta, o lo de la consulta anterior para continuar ──
  useEffect(() => {
    const pid = paciente?.id || pacId;
    if (!esNutricion || !pid || (hid && creadaAqui.current === hid)) return;
    let vivo = true;
    (async () => {
      let actual = null;
      if (hid) actual = (await api.get(`/nutricion/historia/${hid}`).catch(() => null))?.data?.data || null;
      const ant = (await api.get(`/nutricion/paciente/${pid}/anterior`, { params: hid ? { excluir: hid } : {} }).catch(() => null))?.data?.data || null;
      if (!vivo) return;
      if (nutriRecuperada.current) { setNutriExiste(!!actual); setNutriAnterior(ant); return; }
      if (actual) {
        setDatosNutriBase({ evaluacion: actual.evaluacion, medidas: actual.medidas, pliegues: actual.pliegues, requerimiento: actual.requerimiento, plan: actual.plan });
        setNutriExiste(true);
        setNutriAnterior(ant);
      } else {
        // Consulta de seguimiento: se copian la evaluación, el plan y la meta de la última vez
        const copiado = ant?.evaluacion?.fecha || ant?.plan?.fecha || null;
        setDatosNutriBase((d) => ({
          ...d,
          evaluacion: ant?.evaluacion?.datos || d.evaluacion,
          plan: ant?.plan?.plan || d.plan,
          requerimiento: ant?.plan?.requerimiento || d.requerimiento,
          medidas: { ...d.medidas, ...(ant?.ultima?.medidas?.peso_meta ? { peso_meta: ant.ultima.medidas.peso_meta } : {}) },
        }));
        setNutriAnterior(ant ? { ...ant, copiado } : null);
      }
    })();
    return () => { vivo = false; };
  }, [esNutricion, hid, paciente?.id, pacId]);

  // ── estética: registro de esta consulta ──────────────────────────────────────
  useEffect(() => {
    if (!esEstetica || !hid || creadaAqui.current === hid) return;
    api.get(`/estetica-datos/historia/${hid}`).then((r) => {
      const reg = r.data.data;
      if (reg) setDatosEstBase({ tipo_visita: reg.tipo, [reg.tipo]: reg.datos, _creado_en: reg.datos?.creado_en || reg.creado_en });
    }).catch(() => {});
  }, [esEstetica, hid]);

  // ── paliativos: escalas de esta consulta y del resto de la historia del paciente ──
  const cargarHistPal = useCallback(async (pid) => {
    const r = await api.get(`/paliativos/paciente/${pid}/evolucion`).catch(() => null);
    if (r) setHistPal(r.data.data || []);
  }, []);
  useEffect(() => {
    const pid = paciente?.id || pacId;
    if (!esPaliativos || !pid) return;
    cargarHistPal(pid);
  }, [esPaliativos, paciente?.id, pacId, cargarHistPal]);
  useEffect(() => {
    if (!esPaliativos || !hid || creadaAqui.current === hid) return;
    api.get(`/paliativos/historia/${hid}`).then((r) => {
      if (palTocada.current) return; // no pisar lo que la doctora ya está llenando
      const lista = r.data.data || [];
      palGuardadas.current = new Set(lista.map((x) => x.escala));
      setDatosPalBase(Object.fromEntries(lista.map((x) => [x.escala, { respuestas: x.respuestas || {}, notas: x.notas || "" }])));
    }).catch(() => {});
  }, [esPaliativos, hid]);

  const guardarPaliativos = useCallback(async (historiaId) => {
    if (!esPaliativos || !historiaId || !palTocada.current) return;
    const escalas = {};
    for (const [id, d] of Object.entries(datosPal)) {
      const esc = ESCALA_POR_ID[id];
      if (!esc || calcular(esc, d.respuestas).vacio) continue;
      escalas[id] = { ...paraGuardar(esc, d.respuestas), notas: d.notas || null };
    }
    for (const id of palGuardadas.current) if (!escalas[id]) escalas[id] = null; // las que se limpiaron
    if (!Object.keys(escalas).length) { palTocada.current = false; return; }
    try {
      await api.put(`/paliativos/historia/${historiaId}`, { escalas });
      palGuardadas.current = new Set(Object.keys(escalas).filter((k) => escalas[k]));
      palTocada.current = false;
      cargarHistPal(paciente?.id || pacId);
    } catch {
      setAlertMsg({ type: "warning", msg: "La consulta se guardó, pero no se pudieron guardar las escalas. Intente de nuevo." });
      return false;
    }
  }, [esPaliativos, datosPal, cargarHistPal, paciente?.id, pacId]);

  const guardarEstetica = useCallback(async (historiaId) => {
    const tipoVisita = datosEst.tipo_visita;
    if (!esEstetica || !historiaId || !tipoVisita || !estTocada) return;
    const creado = datosEst._creado_en || new Date().toISOString();
    try {
      const r = await api.put(`/estetica-datos/historia/${historiaId}`, {
        tipo: tipoVisita,
        datos: { ...(datosEst[tipoVisita] || {}), pac_id: String(paciente?.id || pacId), creado_en: creado },
      });
      // El servidor programa el mantenimiento: se guarda su número para no repetirlo
      const guardado = r.data?.data?.datos || {};
      setDatosEstBase((d) => ({
        ...d, _creado_en: creado,
        [tipoVisita]: { ...(d[tipoVisita] || {}), mantenimiento_control_id: guardado.mantenimiento_control_id, mantenimiento_fecha: guardado.mantenimiento_fecha },
      }));
      setEstTocada(false);
      if (r.data?.avisos?.length) setAlertMsg({ type: "warning", msg: r.data.avisos.join(" ") });
    } catch {
      setAlertMsg({ type: "warning", msg: "La consulta se guardó, pero no se pudo guardar la parte de Estética. Intente de nuevo." });
    }
  }, [esEstetica, estTocada, datosEst, paciente?.id, pacId]);

  const guardarNutricion = useCallback(async (historiaId) => {
    if (!esNutricion || !historiaId) return;
    if (!nutriExiste && !nutriTocada && !vitals.peso && !vitals.talla) return; // consulta sin datos de nutrición
    const cintura = parseFloat(datosNutri.medidas?.cintura), cadera = parseFloat(datosNutri.medidas?.cadera);
    try {
      await api.put(`/nutricion/historia/${historiaId}`, {
        ...datosNutri,
        medidas: {
          ...datosNutri.medidas,
          peso: vitals.peso || null, talla: vitals.talla || null, imc: vitals.imc || null,
          icc: cintura && cadera ? Math.round((cintura / cadera) * 1000) / 1000 : null,
        },
      });
      setNutriExiste(true);
    } catch {
      setAlertMsg({ type: "warning", msg: "La consulta se guardó, pero no se pudo guardar la hoja de nutrición. Intente de nuevo." });
      return false;
    }
  }, [esNutricion, nutriExiste, nutriTocada, datosNutri, vitals]);

  // ── curva de crecimiento ─────────────────────────────────────────────────────
  // Con el switch activo, el peso/talla/PC de la consulta se guarda como medición.
  // Se registra una sola vez por consulta (si se vuelve a guardar con los mismos
  // valores no se duplica).
  const curvaRegistrada = useRef("");
  const registrarEnCurva = useCallback(async () => {
    if (!registrarCurva) return;
    const pid  = paciente?.id || pacId;
    const fnac = paciente?.fecha_nacimiento ? String(paciente.fecha_nacimiento).slice(0, 10) : null;
    if (!pid || !fnac || !(vitals.peso || vitals.talla)) return;
    const hoy = dayjs(hoyClinica());
    const edadMeses = hoy.diff(dayjs(fnac), "month");
    if (edadMeses < 0 || edadMeses >= 19 * 12) return;
    const clave = `${pid}|${vitals.peso || ""}|${vitals.talla || ""}|${vitals.pc || ""}`;
    if (curvaRegistrada.current === clave) return;
    try {
      await api.post(`/crecimiento/${pid}`, {
        fecha_medicion:        hoy.format("YYYY-MM-DD"),
        edad_meses:            edadMeses,
        peso_kg:               vitals.peso  || null,
        talla_cm:              vitals.talla || null,
        perimetro_cefalico_cm: vitals.pc    || null,
        notas:                 "Registrado desde consulta médica",
      });
      curvaRegistrada.current = clave;
    } catch {
      setAlertMsg({ type: "warning", msg: "La consulta se guardó, pero no se pudo registrar en la curva de crecimiento." });
    }
  }, [registrarCurva, paciente, pacId, vitals]);

  // ── copia automática en este equipo ──────────────────────────────────────────
  // Lo que el médico escribe se guarda solo en el navegador. Así puede dejar una
  // consulta a medias, atender a otro paciente y al volver encuentra todo igual.
  const pidBorr = paciente?.id || pacId;
  const citaEf = citaId || historia?.cita_id || null;
  const claveBorr = pidBorr && user?.id ? `consulta_borrador:${user.id}:${pidBorr}:${citaEf || "sc"}` : null;
  const borrClaveRestaurada = useRef(null);
  const [borrListo, setBorrListo] = useState(false);

  // ── signos tomados hoy en pre-clínica: llenan solo lo que esté vacío ──
  const pacienteSignos = paciente?.id || pacId;
  const admiteSignos = !firmada && (!historia?.creado_en || dayjs(historia.creado_en).isSame(dayjs(), "day"));
  useEffect(() => {
    if (!borrListo || !pacienteSignos || !admiteSignos) return undefined;
    let vivo = true;
    api.get(`/signos-vitales/paciente/${pacienteSignos}`)
      .then((r) => {
        const hoy = r.data.data?.hoy;
        if (!vivo) return;
        setPreclinica(hoy ? { ...hoy, pacienteId: pacienteSignos } : null);
        if (!hoy) return;
        setVitals((v) => ({ ...hoy.datos, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x)) }));
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [borrListo, pacienteSignos, admiteSignos]);
  const [borrRecuperado, setBorrRecuperado] = useState(false);
  const hayPendiente = useRef(false);          // la copia local tenía cambios que el servidor no tiene
  const firmaGuardada = useRef(undefined);     // contenido que ya está en el sistema
  const [autoEstado, setAutoEstado] = useState(null); // { ok, hora }
  const [preclinica, setPreclinica] = useState(null); // signos tomados hoy antes de la consulta

  // Lo que se manda al sistema (historia SOAP, signos, dermatología y eco)
  const contenido = {
    subjetivo:   soap.subjetivo,
    objetivo:    { ...vitals, imc: undefined, sc: undefined },
    examen_fisico: soap.examen_fisico,
    diagnostico_cie: soap.diagnostico_cie || null,
    diagnostico_desc: soap.diagnostico_desc || null,
    diagnosticos_secundarios: soap.diagnosticos_secundarios,
    plan:        soap.plan,
    datos_derma: Object.keys(datosDerma).length ? datosDerma : null,
    datos_cardio_eco: Object.keys(datosEco).length ? datosEco : null,
  };
  // La firma incluye las hojas de nutrición y de escalas, que también se guardan solas
  const firmaContenido = JSON.stringify([contenido, nutriEscrita ? datosNutri : null, palTocada.current ? datosPal : null]);
  const hayTexto = !!(soap.subjetivo || soap.examen_fisico || soap.plan || soap.diagnostico_cie || soap.diagnostico_desc
    || (soap.diagnosticos_secundarios || []).some((d) => d?.cie || d?.descripcion)
    || Object.entries(vitals).some(([k, v]) => k !== "imc" && k !== "sc" && v && preclinica?.datos[k] !== v) // imc y sc se recalculan solos; los de pre-clínica no crean un borrador solos
    || Object.keys(datosDerma).length || Object.keys(datosEco).length);

  useEffect(() => {
    if (!claveBorr || buscandoBorrador || borrClaveRestaurada.current === claveBorr) return undefined;
    if (hid && !historia && creadaAqui.current !== hid) return undefined; // esperar a que cargue la historia guardada
    // pequeña espera para que terminen de cargar los datos del servidor y no los pisen
    const t = setTimeout(() => {
      borrClaveRestaurada.current = claveBorr;
      try {
        const raw = localStorage.getItem(claveBorr);
        const d = raw ? JSON.parse(raw) : null;
        if (d && !firmada && Date.now() - (d.t || 0) < 2 * 24 * 3600 * 1000) {
          // Si ya estaba todo guardado en el sistema, manda el sistema (pudo seguirse en otro equipo)
          const pendiente = d.pend !== false;
          if (d.hid && !hid) {
            if (pendiente) creadaAqui.current = d.hid; // no recargar encima de lo recuperado
            setHid(d.hid);
          }
          if (pendiente) {
            hayPendiente.current = true;
            if (d.soap) setSoap(d.soap);
            if (d.vitals) setVitals(d.vitals);
            if (d.datosDerma) setDatosDerma(d.datosDerma);
            if (d.datosEco) setDatosEco(d.datosEco);
          }
          if (pendiente && d.nutriEscrita && d.datosNutri) { nutriRecuperada.current = true; setDatosNutri(d.datosNutri); }
          if (d.datosEst) { setDatosEstBase(d.datosEst); setEstTocada(true); }
          if (pendiente && d.palTocada && d.datosPal) { palTocada.current = true; setDatosPalBase(d.datosPal); }
          if (d.registrarCurva) setRegistrarCurva(true);
          if (d.tab) setTab(d.tab);
          if (pendiente) setBorrRecuperado(true);
        } else if (raw) {
          localStorage.removeItem(claveBorr);
        }
      } catch { /* sin copia local */ }
      setBorrListo(true);
    }, 1200);
    return () => clearTimeout(t);
  }, [claveBorr, hid, historia, firmada, buscandoBorrador]); // eslint-disable-line react-hooks/exhaustive-deps

  const escribirCopia = () => {
    if (!borrListo || !claveBorr || firmada) return;
    if (!(hayTexto || nutriEscrita || estTocada || palTocada.current)) return;
    try {
      localStorage.setItem(claveBorr, JSON.stringify({
        t: Date.now(), hid: hidRef.current || null, pend: firmaContenido !== firmaGuardada.current, firma: firmaContenido,
        tab, soap, vitals, datosDerma, datosEco, datosNutri, datosEst, datosPal, registrarCurva, nutriEscrita, palTocada: palTocada.current,
      }));
    } catch { /* almacenamiento lleno: no se interrumpe la consulta */ }
  };

  useEffect(() => {
    if (!borrListo || !claveBorr) return undefined;
    if (firmada) { try { localStorage.removeItem(claveBorr); } catch { /* nada */ } return undefined; }
    const t = setTimeout(escribirCopia, 500);
    return () => clearTimeout(t);
  }, [borrListo, claveBorr, firmada, hid, tab, soap, vitals, datosDerma, datosEco, datosNutri, datosEst, datosPal, registrarCurva, nutriEscrita, estTocada, autoEstado]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── guardado automático en el sistema (solo borradores propios, nunca firmadas) ──
  const puedeAutoGuardar = borrListo && !firmada && !editMode
    && ["MEDICO", "ADMIN", "SUPER_ADMIN"].includes(user?.tipo)
    && !(historia?.medico_id && Number(historia.medico_id) !== Number(user?.id) && user?.tipo !== "SUPER_ADMIN");

  const autoGuardar = () => {
    if (!puedeAutoGuardar || firmaContenido === firmaGuardada.current) return;
    if (!hidRef.current && !hayTexto && !nutriEscrita && !palTocada.current) return;
    const datos = { ...contenido, paciente_id: paciente?.id || pacId, cita_id: citaId || null };
    const firma = firmaContenido;
    enCola(async () => {
      if (firma === firmaGuardada.current) return;
      if (hidRef.current) {
        await api.put(`/historias/${hidRef.current}`, datos);
      } else {
        const r = await api.post("/historias", { ...datos, estado: "BORRADOR" });
        creadaAqui.current = r.data.id;
        hidRef.current = r.data.id;
        setHid(r.data.id);
      }
      // (La parte de Estética no: programa controles, así que solo se guarda con el botón)
      if (nutriEscrita && (await guardarNutricion(hidRef.current)) === false) throw new Error("nutricion");
      if ((await guardarPaliativos(hidRef.current)) === false) throw new Error("escalas");
      firmaGuardada.current = firma;
      // La copia local queda marcada como ya guardada, aunque la pantalla ya se haya cambiado
      try {
        const d = JSON.parse(localStorage.getItem(claveBorr) || "null");
        if (d?.firma === firma) localStorage.setItem(claveBorr, JSON.stringify({ ...d, pend: false, hid: hidRef.current }));
      } catch { /* sin copia local */ }
      setAutoEstado({ ok: true, hora: dayjs().format("h:mm:ss A") });
    }).catch(() => setAutoEstado({ ok: false }));
  };

  useEffect(() => {
    if (!borrListo) return undefined;
    // Punto de partida: lo cargado ya está guardado, salvo que se haya recuperado algo pendiente
    if (firmaGuardada.current === undefined) firmaGuardada.current = hayPendiente.current ? null : firmaContenido;
    const t = setTimeout(autoGuardar, 2500);
    return () => clearTimeout(t);
  }, [borrListo, firmaContenido, puedeAutoGuardar]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar de paciente o cerrar, se guarda lo último escrito sin esperar
  const vaciarRef = useRef(null);
  vaciarRef.current = () => { escribirCopia(); autoGuardar(); };
  useEffect(() => {
    const alOcultar = () => vaciarRef.current?.();
    window.addEventListener("pagehide", alOcultar);
    return () => { window.removeEventListener("pagehide", alOcultar); alOcultar(); };
  }, []);

  // ── barra de consultas abiertas ──
  const nombrePac = [paciente?.nombres, paciente?.apellidos].filter(Boolean).join(" ");
  useEffect(() => {
    if (!user?.id || !pidBorr || !nombrePac) return;
    const k = `${pidBorr}:${citaEf || "sc"}`;
    if (firmada) { quitarConsulta(user.id, k); return; }
    if (!citaEf && !hid) return;
    if (!["MEDICO", "ADMIN", "SUPER_ADMIN"].includes(user.tipo)) return;
    anotarConsulta(user.id, { k, pacId: pidBorr, citaId: citaEf, hid: hid || null, nombre: nombrePac });
  }, [user?.id, user?.tipo, pidBorr, citaEf, hid, nombrePac, firmada]);

  // ── guardar borrador ─────────────────────────────────────────────────────────
  const handleSave = useCallback(async (sign = false) => {
    setSaving(true);
    setAlertMsg(null);
    try {
      const payload = {
        paciente_id: paciente?.id || pacId,
        cita_id:     citaId || null,
        subjetivo:   soap.subjetivo,
        objetivo:    { ...vitals, imc: undefined, sc: undefined },
        examen_fisico: soap.examen_fisico,
        diagnostico_cie: soap.diagnostico_cie || null,
        diagnostico_desc: soap.diagnostico_desc || null,
        diagnosticos_secundarios: soap.diagnosticos_secundarios,
        plan:        soap.plan,
        estado:      sign ? "FIRMADA" : (firmada ? "FIRMADA" : "BORRADOR"),
        datos_derma: Object.keys(datosDerma).length ? datosDerma : null,
        datos_cardio_eco: Object.keys(datosEco).length ? datosEco : null,
      };

      await colaGuardado.current; // si el guardado automático está en curso, se espera
      const hid = hidRef.current;
      if (hid) {
        const putUrl = (firmada && editMode)
          ? `/historias/${hid}?editar=1`
          : `/historias/${hid}`;
        await enCola(() => api.put(putUrl, payload));
        firmaGuardada.current = firmaContenido;
        if (sign) {
          await api.post(`/historias/${hid}/firmar`, usarFirmaDigital && user?.firma_url ? { firma_digital_url: user.firma_url, colegiatura_firmante: user.numero_colegiatura || null } : {});
          setFirmada(true);
          setAlertMsg(null);
          setShowFacturaPrompt(true);
        } else {
          if (firmada) {
            setAlertMsg(null);
            setShowSavedChangesModal(true);
          } else {
            setAlertMsg({ type: "success", msg: "Guardado como borrador." });
          }
        }
      } else {
        const r = await enCola(async () => {
          const res = await api.post("/historias", payload);
          creadaAqui.current = res.data.id;
          hidRef.current = res.data.id;
          return res;
        });
        firmaGuardada.current = firmaContenido;
        setHid(r.data.id);
        if (sign) {
          await api.post(`/historias/${r.data.id}/firmar`, usarFirmaDigital && user?.firma_url ? { firma_digital_url: user.firma_url, colegiatura_firmante: user.numero_colegiatura || null } : {});
          setFirmada(true);
          setAlertMsg(null);
          setShowFacturaPrompt(true);
        } else {
          setAlertMsg({ type: "success", msg: "Guardado como borrador." });
        }
        await registrarEnCurva();
        await guardarNutricion(r.data.id);
        await guardarEstetica(r.data.id);
        await guardarPaliativos(r.data.id);
        return r.data.id;
      }
      await registrarEnCurva();
      await guardarNutricion(hid);
      await guardarEstetica(hid);
      await guardarPaliativos(hid);
      return hid;
    } catch (e) {
      setAlertMsg({ type: "danger", msg: e.response?.data?.msg || "Error al guardar" });
    } finally {
      setSaving(false);
    }
  }, [soap, vitals, paciente, pacId, citaId, firmada, editMode, datosDerma, datosEco, firmaContenido, enCola, registrarEnCurva, guardarNutricion, guardarEstetica, guardarPaliativos]);

  // Siempre la versión más reciente de handleSave (para guardar desde ventanas que cambian datos)
  const guardarRef = useRef(null);
  guardarRef.current = handleSave;

  // PDF del plan de alimentación: guarda primero (si se puede editar) y lo descarga.
  // En el teléfono abre el menú de compartir (WhatsApp, correo…).
  const descargarPlanNutricion = async () => {
    setGenerandoPdfNutri(true);
    let id = null;
    try {
      id = soloLectura ? hid : await handleSave(false);
      if (!id) return;
      const r = await api.get(`/nutricion/historia/${id}/pdf`, { responseType: "blob" });
      const quien = [paciente?.nombres, paciente?.apellidos].filter(Boolean).join("_") || "paciente";
      const nombre = `plan_alimentacion_${quien}.pdf`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_");
      const blob = new Blob([r.data], { type: "application/pdf" });
      if (await compartirEnTelefono(blob, nombre)) return;
      descargarBlob(blob, nombre);
      setAlertMsg({ type: "success", msg: "PDF del plan descargado." });
    } catch (e) {
      const info = await errorDeBlob(e);
      // Plan B: si el servidor no pudo crear el PDF, se abre la versión para imprimir
      if (info.imprimible && id) {
        try {
          const h = await api.get(`/nutricion/historia/${id}/pdf`, { params: { formato: "html" }, responseType: "text" });
          imprimirHtml(h.data);
          setAlertMsg({ type: "warning", msg: "No se pudo crear el PDF; se abrió el plan para imprimir. En «Destino» elija «Guardar como PDF»." });
          return;
        } catch { /* sigue al mensaje de error */ }
      }
      setAlertMsg({ type: "danger", msg: info.msg || "No se pudo generar el PDF del plan." });
    } finally {
      setGenerandoPdfNutri(false);
    }
  };

  // ── UI ───────────────────────────────────────────────────────────────────────
  const edad = edadDetallada(paciente?.fecha_nacimiento);

  const esDiabetes = modulos.some(m => m.clave === "control_seguimiento_dm1");
  const esEducacionDm = modulos.some(m => m.clave === "educacion_diabetes");

  // Control prenatal: solo pacientes mujeres y personal clínico (igual que en el perfil)
  const muestraEmbarazo = modulos.some(m => m.clave === "control_prenatal")
    && (paciente?.sexo === "F" || paciente?.sexo === "OTRO")
    && ["ADMIN", "MEDICO", "ENFERMERA", "SUPER_ADMIN"].includes(user?.tipo);
  const prellenadoEmbarazo = (() => {
    const [pas, pad] = String(vitals.pa || "").split("/").map((x) => x.trim());
    const d = { profesional: nombreMedico(user) };
    if (vitals.peso) d.peso = String(vitals.peso);
    if (pas) d.pa_s = pas;
    if (pad) d.pa_d = pad;
    if (hid) d.historia_id = hid;
    return d;
  })();

  const TAB_LIST = [
    ...tabsEspecialidad(modulos),   // la especialidad de la clínica va primero y es la que se abre
    { id: "soap",         icon: "bi-clipboard2-pulse", label: "SOAP" },
    ...(muestraEmbarazo ? [{ id: "embarazo", icon: "bi-heart-pulse", label: "Embarazo" }] : []),
    ...(modulos.some(m => m.clave === "hoja_analitica_nefrologia") ? [{ id: "hoja_nefro", icon: "bi-clipboard2-data", label: "Hoja analítica" }] : []),
    { id: "rx",           icon: "bi-capsule",          label: "Prescripción" },
    { id: "estudios",     icon: "bi-eyedropper",       label: "Estudios" },
    { id: "antecedentes", icon: "bi-folder2-open",     label: "Antecedentes" },
    { id: "documentos",   icon: "bi-paperclip",        label: "Documentos" },
    ...(modulos.some(m => m.clave === "inventario") ? [{ id: "insumos", icon: "bi-box-seam", label: "Insumos" }] : []),
  ];

  return (
    <div style={{ background: "#f0f2f5", minHeight: "100vh" }}>
      {/* ── Header barra superior ── */}
      <div style={{
        background: "linear-gradient(135deg, #1a2744 0%, #243b72 100%)",
        padding: "14px 24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap", // en el teléfono los botones bajan a otra línea
        gap: 10,
        boxShadow: "0 2px 12px rgba(0,0,0,.18)",
      }}>
        <div className="d-flex align-items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            style={{
              background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.22)",
              borderRadius: 8, color: "#fff", padding: "5px 14px", fontSize: "0.82rem",
              cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
            }}>
            <i className="bi bi-arrow-left"></i> Volver
          </button>
          <div>
            <div className="d-flex align-items-center gap-2">
              <i className="bi bi-clipboard2-pulse" style={{ color: "#7dd3fc", fontSize: "1.1rem" }}></i>
              <span style={{ color: "#fff", fontWeight: 700, fontSize: "1.05rem", letterSpacing: "0.01em" }}>
                Consulta Médica
              </span>
              {firmada && (
                <span style={{ background: "#22c55e", color: "#fff", borderRadius: 20, padding: "2px 10px", fontSize: "0.72rem", fontWeight: 600 }}>
                  FIRMADA
                </span>
              )}
              {firmada && editMode && (
                <span style={{ background: "#2563eb", color: "#fff", borderRadius: 20, padding: "2px 10px", fontSize: "0.72rem", fontWeight: 600 }}>
                  EDICIÓN
                </span>
              )}
              {!firmada && hid && (
                <span style={{ background: "#f59e0b", color: "#fff", borderRadius: 20, padding: "2px 10px", fontSize: "0.72rem", fontWeight: 600 }}>
                  BORRADOR
                </span>
              )}
            </div>
            <div style={{ color: "rgba(255,255,255,.55)", fontSize: "0.75rem", marginTop: 1 }}>
              {autoEstado && !firmada
                ? (autoEstado.ok ? <><i className="bi bi-cloud-check me-1" />Guardado solo a las {autoEstado.hora}</>
                  : <><i className="bi bi-cloud-slash me-1" />Sin conexión: queda en este equipo</>)
                : "Historia Clínica Electrónica"}
            </div>
          </div>
        </div>
        {!soloLectura && (
          <div className="d-flex align-items-center gap-2 flex-wrap">
            {/* Switch firma digital — solo si no está firmada */}
            {!firmada && (
              <div style={{ display: "flex", alignItems: "center", gap: 7, background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.15)", borderRadius: 8, padding: "5px 10px" }}>
                <i className="bi bi-pen-fill" style={{ color: usarFirmaDigital ? "#86efac" : "rgba(255,255,255,.45)", fontSize: "0.78rem" }} />
                <span style={{ fontSize: "0.73rem", color: usarFirmaDigital ? "#86efac" : "rgba(255,255,255,.6)", fontWeight: 500, whiteSpace: "nowrap" }}>
                  Firma digital
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!usarFirmaDigital && !user?.firma_url) {
                      setShowModalSinFirma(true);
                    } else {
                      setUsarFirmaDigital(v => !v);
                    }
                  }}
                  style={{
                    width: 38, height: 22, borderRadius: 11, flexShrink: 0,
                    background: usarFirmaDigital ? "#22c55e" : "rgba(255,255,255,.2)",
                    border: "none", padding: 0, cursor: "pointer",
                    position: "relative", transition: "background .2s",
                  }}
                >
                  <div style={{
                    width: 16, height: 16, borderRadius: "50%", background: "#fff",
                    position: "absolute", top: 3,
                    left: usarFirmaDigital ? 19 : 3,
                    transition: "left .2s cubic-bezier(.4,0,.2,1)",
                    boxShadow: "0 1px 3px rgba(0,0,0,.3)",
                  }} />
                </button>
              </div>
            )}

            {firmada ? (
              <button
                onClick={() => setShowConfirmSignedEditSave(true)}
                disabled={saving}
                style={{
                  background: "linear-gradient(135deg, #0ea5e9, #0284c7)",
                  border: "none", borderRadius: 8, color: "#fff",
                  padding: "6px 18px", fontSize: "0.82rem",
                  cursor: "pointer", fontWeight: 600,
                  boxShadow: "0 2px 8px rgba(14,165,233,.35)",
                }}>
                <i className="bi bi-save2 me-1"></i>{saving ? "Guardando…" : "Guardar cambios"}
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleSave(false)}
                  disabled={saving}
                  style={{
                    background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.25)",
                    borderRadius: 8, color: "#e2e8f0", padding: "6px 16px", fontSize: "0.82rem",
                    cursor: "pointer", fontWeight: 500,
                  }}>
                  <i className="bi bi-floppy me-1"></i>{saving ? "Guardando…" : "Borrador"}
                </button>
                <button
                  onClick={() => handleSave(true)}
                  disabled={saving}
                  style={{
                    background: "linear-gradient(135deg, #22c55e, #16a34a)",
                    border: "none", borderRadius: 8, color: "#fff",
                    padding: "6px 18px", fontSize: "0.82rem",
                    cursor: "pointer", fontWeight: 600,
                    boxShadow: "0 2px 8px rgba(34,197,94,.4)",
                  }}>
                  <i className="bi bi-check2-circle me-1"></i>Firmar y Cerrar
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="px-3 px-md-4 pt-3">
        {/* ── Banner paciente ── */}
        {paciente && (
          <div style={{
            background: "#fff",
            borderRadius: 12,
            padding: "12px 18px",
            marginBottom: 16,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 14,
            boxShadow: "0 1px 6px rgba(0,0,0,.07)",
            border: "1px solid #e5e7eb",
          }}>
            <div style={{
              width: 46, height: 46, borderRadius: "50%", flexShrink: 0,
              background: colorPaciente(paciente.id), // mismo color que en la barra de consultas abiertas
              color: "#fff", display: "flex", alignItems: "center",
              justifyContent: "center", fontWeight: 700, fontSize: "1rem",
              boxShadow: "0 2px 8px rgba(59,130,246,.35)",
            }}>
              {paciente.nombres?.[0]}{paciente.apellidos?.[0]}
            </div>
            <div style={{ flex: "1 1 180px", minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "0.97rem", color: "#111827" }}>
                {paciente.nombres} {paciente.apellidos}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 }}>
                {edad && (
                  <span style={{
                    background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe",
                    borderRadius: 999, padding: "2px 10px", fontWeight: 700, fontSize: "0.85rem", whiteSpace: "nowrap",
                  }}>
                    <i className="bi bi-calendar-heart me-1" />{edad}
                  </span>
                )}
                {paciente.fecha_nacimiento && (
                  <span style={{ color: "#4b5563", fontSize: "0.8rem" }}>
                    Nació el {dayjs(String(paciente.fecha_nacimiento).slice(0, 10)).format("DD/MM/YYYY")}
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={() => { setConsultaPaciente(paciente); setShowConsultaModal(true); }}
              style={{
                background: "linear-gradient(135deg, #22c55e, #16a34a)",
                border: "none", borderRadius: 8, color: "#fff",
                padding: "6px 14px", fontSize: "0.8rem", cursor: "pointer",
                fontWeight: 600, display: "flex", alignItems: "center", gap: 6,
                boxShadow: "0 2px 6px rgba(34,197,94,.3)",
              }}>
              <i className="bi bi-plus-lg"></i> Nueva Consulta
            </button>
            {/* Clínicas de endocrinología: abrir los módulos de diabetes de este paciente */}
            {[
              { clave: "control_seguimiento_dm1", tab: "diabetes", texto: "Control de Seguimiento", icono: "bi-droplet-half", c1: "#f97316", c2: "#ea580c" },
              { clave: "educacion_diabetes", tab: "educacion_dm", texto: "Educación en Diabetes", icono: "bi-mortarboard-fill", c1: "#14b8a6", c2: "#0d9488" },
            ].filter((m) => modulos.some((x) => x.clave === m.clave)).map((m) => (
              <button key={m.clave} type="button"
                onClick={() => { setTab(m.tab); setTimeout(() => document.querySelector("[data-consulta-tabs]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }}
                title={`Abrir ${m.texto} de este paciente`}
                style={{
                  background: `linear-gradient(135deg, ${m.c1}, ${m.c2})`, border: "none", borderRadius: 8, color: "#fff",
                  padding: "6px 14px", fontSize: "0.8rem", cursor: "pointer", fontWeight: 600,
                  display: "flex", alignItems: "center", gap: 6, boxShadow: `0 2px 6px ${m.c1}55`,
                }}>
                <i className={`bi ${m.icono}`} /> {m.texto}
              </button>
            ))}
            {esVideo && (
              <button
                onClick={() => abrirVideollamada(citaId)}
                title="Abrir la videollamada con el paciente en una ventana aparte"
                style={{
                  background: "linear-gradient(135deg, #0d9488, #0f766e)",
                  border: "none", borderRadius: 8, color: "#fff",
                  padding: "6px 14px", fontSize: "0.8rem", cursor: "pointer",
                  fontWeight: 600, display: "flex", alignItems: "center", gap: 6,
                }}>
                <i className="bi bi-camera-video-fill"></i> Videollamada
              </button>
            )}
          </div>
        )}

        {/* ── Antes de entrar: alergias, signos, receta, estudios, avisos ── */}
        {(paciente?.id || pacId) && (
          <AntesDeEntrar pacienteId={paciente?.id || pacId} excluirHistoria={hid} plegadoPorDefecto={tabsEspecialidad(modulos).length > 0} />
        )}

        {/* ── Tarjeta nuevo / subsecuente ── */}
        {resumenPac && (
          <PacienteResumenCard resumen={resumenPac} />
        )}

        {/* ── Cómo va su diabetes (clínicas de endocrinología) ── */}
        {esDiabetes && (paciente?.id || pacId) && (
          <TarjetaDiabetes pacienteId={paciente?.id || pacId} recarga={tab} onAbrirSeguimiento={() => setTab("diabetes")} puedeEnviarEducacion={esEducacionDm} />
        )}

        {borrRecuperado && !firmada && (
          <div className="alert alert-info py-2 alert-dismissible mb-3" style={{ borderRadius: 10 }}>
            <i className="bi bi-arrow-counterclockwise me-2" />
            Se recuperó lo que había escrito en esta consulta y aún no se había guardado.
            <button type="button" className="btn-close" onClick={() => setBorrRecuperado(false)} />
          </div>
        )}
        {alertMsg && (
          <div className={`alert alert-${alertMsg.type} py-2 alert-dismissible mb-3`} style={{ borderRadius: 10 }}>
            {alertMsg.msg}
            <button className="btn-close" onClick={() => setAlertMsg(null)} />
          </div>
        )}

        {/* ── Tabs principales ── */}
        <div data-consulta-tabs="1" style={{
          background: "linear-gradient(135deg, #1a2744 0%, #243b72 100%)",
          borderRadius: "12px 12px 0 0",
          display: "flex",
          padding: "0 6px",
          overflowX: "auto",
        }}>
          {TAB_LIST.map(t => {
            const isActive = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  flexShrink: 0,
                  padding: "7px 16px",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  borderRadius: "8px 8px 0 0",
                  border: "none",
                  cursor: "pointer",
                  transition: "background .15s",
                  background: isActive ? "#fff" : "rgba(255,255,255,.1)",
                  color: isActive ? "#1a2744" : "rgba(255,255,255,.75)",
                  whiteSpace: "nowrap",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <i className={`bi ${t.icon}`}></i>
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Contenido de tab */}
        <div style={{
          background: "#fff",
          borderRadius: "0 0 12px 12px",
          boxShadow: "0 1px 6px rgba(0,0,0,.06)",
          padding: "20px",
          marginBottom: 24,
        }}>

          {/* ── SOAP ── */}
          {tab === "soap" && (
            <SoapTab
              soap={soap} setSoap={setSoap}
              vitals={vitals} setVitals={setVitals}
              firmada={soloLectura}
              paciente={paciente}
              preclinica={admiteSignos && String(preclinica?.pacienteId) === String(pacienteSignos) ? preclinica : null}
              registrarCurva={registrarCurva}
              setRegistrarCurva={setRegistrarCurva}
              paliativos={esPaliativos}
              lineaEscalas={esPaliativos ? lineaEscalas(datosPal) : ""}
            />
          )}

          {/* ── Prescripción ── */}
          {visitada("rx") && pidBorr && (
            <div style={ocultoSi("rx")}><PrescripcionTab
              claveBorrador={user?.id ? `borrador_rx:${user.id}:${pidBorr}:${citaEf || "sc"}` : null}
              historiaId={hid}
              pacienteId={paciente?.id || pacId}
              citaId={citaId}
              firmada={soloLectura}
              diagnosticoCie={soap.diagnostico_cie}
              diagnosticoDesc={soap.diagnostico_desc}
              firmaDigitalUrl={usarFirmaDigital ? user?.firma_url || null : null}
            /></div>
          )}

          {/* ── Estudios ── */}
          {visitada("estudios") && pidBorr && (
            <div style={ocultoSi("estudios")}><EstudiosTab
              claveBorrador={user?.id ? `borrador_est:${user.id}:${pidBorr}:${citaEf || "sc"}` : null}
              historiaId={hid}
              pacienteId={paciente?.id || pacId}
              citaId={citaId}
              firmada={soloLectura}
              firmaDigitalUrl={usarFirmaDigital ? user?.firma_url || null : null}
            /></div>
          )}

          {/* ── Antecedentes ── */}
          {visitada("antecedentes") && (
            <div style={ocultoSi("antecedentes")}><AntecedentesClinico
              key={paciente?.id || pacId}
              pacienteId={paciente?.id || pacId}
              sexo={paciente?.sexo}
              fechaNacimiento={paciente?.fecha_nacimiento}
              firmada={soloLectura}
            /></div>
          )}

          {/* ── Documentos de la consulta ── */}
          {visitada("documentos") && (
            <div style={ocultoSi("documentos")}><DocumentosTab
              historiaId={hid}
              pacienteId={paciente?.id || pacId}
              firmada={soloLectura}
              onAutoSave={async () => handleSave(false)}
            /></div>
          )}

          {/* ── Hoja analítica de Nefrología, con el paciente de la consulta ── */}
          {tab === "hoja_nefro" && (paciente?.id || pacId) && (
            <Suspense fallback={<div className="text-center text-muted py-4"><span className="spinner-border spinner-border-sm me-2" />Cargando…</div>}>
              <HojaAnaliticaNefrologia embebido pacienteIdFijo={paciente?.id || pacId} vitalesConsulta={vitals} />
            </Suspense>
          )}

          {/* ── Insumos usados (inventario) ── */}
          {visitada("insumos") && pidBorr && (
            <div style={ocultoSi("insumos")}><InsumosConsulta
              historiaId={hid}
              citaId={citaEf}
              pacienteId={pidBorr}
              firmada={soloLectura}
              onAutoSave={async () => handleSave(false)}
            /></div>
          )}

          {/* ── Odontología: el módulo completo (odontograma, sesión, plan…), con el paciente de la consulta ── */}
          {tab === "odontologia" && (paciente?.id || pacId) && (
            <Suspense fallback={<div className="text-center text-muted py-4"><span className="spinner-border spinner-border-sm me-2" />Cargando…</div>}>
              <ConsultaOdontologia embebido pacienteIdFijo={paciente?.id || pacId} citaIdFijo={citaId || null} />
            </Suspense>
          )}

          {/* ── Diabetes y Educación: los módulos completos, con el paciente de la consulta ── */}
          {(tab === "diabetes" || tab === "educacion_dm") && (paciente?.id || pacId) && (
            <Suspense fallback={<div className="text-center text-muted py-4"><span className="spinner-border spinner-border-sm me-2" />Cargando…</div>}>
              {tab === "diabetes"
                ? <ConsultaEndocrinologia embebido pacienteIdFijo={paciente?.id || pacId} vitalesConsulta={vitals} />
                : <ConsultaEducacion embebido pacienteIdFijo={paciente?.id || pacId} />}
            </Suspense>
          )}

          {/* ── Estética ── */}
          {tab === "estetica" && (
            <EsteticaTab
              datos={datosEst}
              setDatos={setDatosEst}
              firmada={soloLectura}
              paciente={paciente}
              pacienteId={paciente?.id || pacId}
              historiaId={hid}
              visitaInicial={hid ? null : visitaEstetica}
              onGuardar={() => guardarRef.current?.(false)}
            />
          )}

          {/* ── Dermatología ── */}
          {tab === "derma" && (
            <DermaTab
              datosDerma={datosDerma}
              setDatosDerma={setDatosDerma}
              firmada={soloLectura}
              paciente={paciente}
              pacienteId={paciente?.id || pacId}
            />
          )}

          {/* ── Control prenatal ── */}
          {tab === "embarazo" && muestraEmbarazo && paciente && (
            <ControlPrenatal paciente={paciente} prellenado={prellenadoEmbarazo} />
          )}

          {/* ── Ecocardiograma (cardiología) ── */}
          {tab === "nutricion" && (
            <NutricionTab
              datos={datosNutri}
              setDatos={setDatosNutri}
              setCalculado={setCalculoNutri}
              vitals={vitals}
              setVitals={setVitals}
              paciente={paciente}
              pacienteId={paciente?.id || pacId}
              historiaId={hid}
              anterior={nutriAnterior}
              firmada={soloLectura}
              generandoPdf={generandoPdfNutri}
              onPdf={descargarPlanNutricion}
              registrarCurva={registrarCurva}
              setRegistrarCurva={setRegistrarCurva}
            />
          )}

          {/* ── Escalas de cuidados paliativos ── */}
          {tab === "escalas" && (
            <EscalasPaliativosTab
              datos={datosPal}
              setDatos={setDatosPal}
              firmada={soloLectura}
              historial={histPal}
              historiaId={hid}
            />
          )}

          {tab === "cardio_eco" && (
            <EcocardiogramaTab
              datos={datosEco}
              setDatos={setDatosEco}
              firmada={soloLectura}
              vitals={vitals}
              paciente={paciente}
              onPrint={() => setShowEcoPrint(true)}
            />
          )}
        </div>{/* /tab-content */}
      </div>{/* /px-3 */}

      {/* Modal consulta sin cita agendada */}
      {showConsultaModal && consultaPaciente && createPortal(
        <ModalConsultaSinCita
          paciente={consultaPaciente}
          onClose={() => { setShowConsultaModal(false); setConsultaPaciente(null); }}
          onCreated={(citaId) => {
            setShowConsultaModal(false);
            navigate(`/consulta-medica?paciente_id=${consultaPaciente.id}&cita_id=${citaId}`);
            setConsultaPaciente(null);
          }}
        />,
        document.body
      )}

      {showEcoPrint && createPortal(
        <PrintEco
          datos={datosEco}
          vitals={vitals}
          paciente={paciente}
          user={user}
          onClose={() => setShowEcoPrint(false)}
        />,
        document.body
      )}

      {showSignedModal && createPortal(
        <ModalHistoriaFirmada
          paciente={paciente}
          onClose={() => setShowSignedModal(false)}
          onVerHistorial={() => {
            setShowSignedModal(false);
            if (paciente?.id) navigate(`/pacientes/${paciente.id}/perfil?tab=historial`);
          }}
        />,
        document.body
      )}

      {showFacturaPrompt && createPortal(
        <ModalCobroConsulta
          paciente={paciente}
          citaId={citaId}
          onOmitir={() => { setShowFacturaPrompt(false); setShowSignedModal(true); }}
          onListo={() => { setShowFacturaPrompt(false); setShowSignedModal(true); }}
          onFacturaFormal={() => {
            setShowFacturaPrompt(false);
            const pid = paciente?.id || pacId;
            navigate(`/facturacion?nueva=1&paciente_id=${pid}${citaId ? `&cita_id=${citaId}` : ""}`);
          }}
        />,
        document.body
      )}

      {showConfirmSignedEditSave && createPortal(
        <ModalConfirmarEdicionFirmada
          onCancel={() => setShowConfirmSignedEditSave(false)}
          onConfirm={async () => {
            setShowConfirmSignedEditSave(false);
            await handleSave(false);
          }}
          saving={saving}
        />,
        document.body
      )}

      {showSavedChangesModal && createPortal(
        <ModalCambiosGuardados
          onClose={() => setShowSavedChangesModal(false)}
        />,
        document.body
      )}

      {showModalSinFirma && createPortal(
        <ModalSinFirma
          onClose={() => setShowModalSinFirma(false)}
          onIrAPerfil={() => { setShowModalSinFirma(false); navigate("/perfil"); }}
        />,
        document.body
      )}
    </div>
  );
}
