/**
 * routes/recordatoriosWhatsapp.js — Recordatorios de citas por WhatsApp "con un clic".
 *
 * No usa ninguna cuenta de WhatsApp Business: arma el mensaje (con el enlace para
 * confirmar o cancelar la cita) y el número del paciente; recepción toca el botón,
 * se abre WhatsApp con el mensaje listo y solo presiona Enviar.
 *
 *  GET  /api/recordatorios-whatsapp?fecha=YYYY-MM-DD   → citas del día (por defecto mañana)
 *  POST /api/recordatorios-whatsapp/:citaId/enviado    → marca el recordatorio como enviado
 */
const router = require("express").Router();
const pool = require("../db");
const { DIA_SQL } = require("../utils/rangoDias");
const auth = require("../middlewares/auth");
const { zonaClinica, ahoraClinica } = require("../utils/zonaHoraria");
const { tituloMedico } = require("../utils/tituloMedico");
const { enlaceCita, asegurarTabla: asegurarEnlaces } = require("../utils/citaEnlace");
const { citasConVideo } = require("./videoconsultas");
const { filtroSucursal } = require("../utils/sucursales");
const { requireModuloPago, modulosPago, activo } = require("../utils/modulosPago");

const ROLES = ["ADMIN", "MEDICO", "PSICOLOGO", "RECEPCIONISTA", "ENFERMERA", "SUPER_ADMIN"];
const ESTADOS_ACTIVOS = ["PENDIENTE", "CONFIRMADA", "PENDIENTE_APROBACION"];
const conPago = requireModuloPago("whatsapp_recordatorios");

const CODIGO_PAIS = {
  HN: "504", GT: "502", SV: "503", NI: "505", CR: "506", PA: "507", MX: "52", US: "1", DO: "1",
  CO: "57", PE: "51", EC: "593", BO: "591", CL: "56", AR: "54", VE: "58", ES: "34", PY: "595", UY: "598",
};

// Número en formato internacional (solo dígitos) para wa.me
function telefonoWhatsapp(tel, pais) {
  let d = String(tel || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  const cod = CODIGO_PAIS[String(pais || "HN").toUpperCase()] || "504";
  if (String(tel).trim().startsWith("+")) return d;
  if (d.startsWith(cod) && d.length > cod.length + 6) return d;
  return cod + d;
}

const MENSAJE_BASE =
  "Hola {nombre} 👋\n\nLe recordamos su cita en *{clinica}* con {medico}:\n📅 {fecha}\n🕐 {hora}\n\n" +
  "Por favor confirme o cancele aquí 👉 {enlace_cita}\n\n¡Le esperamos!";

let tablaLista = false;
async function asegurarTabla() {
  if (tablaLista) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS whatsapp_recordatorios_manuales (
      cita_id     INT UNSIGNED NOT NULL PRIMARY KEY,
      clinica_id  INT UNSIGNED NOT NULL,
      usuario_id  INT UNSIGNED NULL,
      veces       INT NOT NULL DEFAULT 1,
      enviado_en  DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_wrm_clinica (clinica_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  tablaLista = true;
}

const clinicaDe = (req) => req.tenant?.clinica_id || req.user?.clinica_id;

/** Plantilla de WhatsApp de la clínica (Recordatorios → Plantillas), si tiene una activa */
async function plantillaClinica(clinicaId) {
  try {
    const [[p]] = await pool.query(
      `SELECT contenido FROM plantillas_recordatorio
       WHERE clinica_id = ? AND tipo = 'WHATSAPP' AND activo = 1
       ORDER BY es_predeterminada DESC, horas_antes DESC LIMIT 1`,
      [clinicaId]
    );
    return p?.contenido || null;
  } catch { return null; } // la clínica no tiene el módulo de recordatorios
}

function rellenar(texto, v) {
  let t = String(texto || "");
  for (const [k, val] of Object.entries(v)) t = t.split(`{${k}}`).join(val ?? "");
  // Si la plantilla de la clínica no traía el enlace, se agrega al final
  if (v.enlace_cita && !t.includes(v.enlace_cita)) t += `\n\nConfirme o cancele su cita aquí 👉 ${v.enlace_cita}`;
  return t;
}

const SELECT_CITAS =
  `SELECT c.id, c.medico_id, c.estado, DATE_FORMAT(c.inicio, '%Y-%m-%d %H:%i') AS inicio, c.tipo_consulta,
          p.id AS paciente_id, p.nombres, p.apellidos, p.telefono,
          u.nombres AS med_nombres, u.apellidos AS med_apellidos, u.sexo AS med_sexo, u.tipo AS med_tipo,
          e.accion AS respuesta, DATE_FORMAT(e.accion_en, '%Y-%m-%d %H:%i') AS respuesta_en,
          UNIX_TIMESTAMP(e.accion_en) AS respuesta_ts, UNIX_TIMESTAMP(w.enviado_en) AS enviado_ts,
          w.enviado_en, w.veces
   FROM citas c
   JOIN pacientes p ON p.id = c.paciente_id
   JOIN usuarios u ON u.id = c.medico_id
   LEFT JOIN cita_enlaces e ON e.cita_id = c.id
   LEFT JOIN whatsapp_recordatorios_manuales w ON w.cita_id = c.id`;

/**
 * Exámenes que el médico le pidió al paciente y aún no se han recibido (de los últimos 6 meses).
 * @returns {Map<pacienteId, string[]>}
 */
async function examenesPendientes(clinicaId, pacienteIds) {
  const mapa = new Map();
  if (!pacienteIds.length) return mapa;
  try {
    const [rows] = await pool.query(
      `SELECT paciente_id, descripcion FROM estudios_solicitudes
       WHERE clinica_id = ? AND paciente_id IN (?) AND estado IN ('SOLICITADO','EN_PROCESO')
         AND creado_en >= DATE_SUB(NOW(), INTERVAL 180 DAY)
       ORDER BY creado_en ASC`,
      [clinicaId, pacienteIds]
    );
    for (const r of rows) {
      const lista = mapa.get(r.paciente_id) || [];
      // Una línea por examen (el médico suele escribir uno por renglón o separados por comas)
      for (const parte of String(r.descripcion || "").split(/\r?\n|;/)) {
        const t = parte.replace(/^\s*(?:[-•*]+|\d+[.)])\s*/, "").trim();
        if (t && !lista.includes(t)) lista.push(t.length > 120 ? `${t.slice(0, 117)}…` : t);
      }
      mapa.set(r.paciente_id, lista.slice(0, 8));
    }
  } catch { /* la clínica no usa estudios */ }
  return mapa;
}

const diaLargo = (fecha) =>
  new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Mensaje del recordatorio y enlace wa.me de una cita */
async function armarRecordatorio(c, clinica, plantilla, esVideo, examenes = []) {
  const [h, m] = c.inicio.slice(11, 16).split(":").map(Number);
  const hora = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
  const medico = `${tituloMedico(c.med_sexo, { tipo: c.med_tipo })}${c.med_nombres} ${c.med_apellidos}`.trim();
  const enlace = await enlaceCita(c.id);
  const textoExamenes = examenes.map((e) => `• ${e}`).join("\n");
  const usaVariable = String(plantilla || "").includes("{examenes}");
  let mensaje = rellenar(plantilla, {
    nombre: String(c.nombres || "").split(" ")[0], paciente: `${c.nombres} ${c.apellidos}`.trim(),
    clinica: clinica?.nombre || "la clínica", medico, fecha: diaLargo(c.inicio.slice(0, 10)), hora, enlace_cita: enlace || "",
    examenes: textoExamenes,
  });
  // Exámenes pendientes: si la plantilla no los pone con {examenes}, se agregan solos
  if (examenes.length && !usaVariable) {
    mensaje += `\n\n🧪 *Recuerde presentar sus exámenes pendientes:*\n${textoExamenes}`;
  }
  if (esVideo && enlace) {
    mensaje += `\n\n📹 *Es una videoconsulta:* a la hora de su cita entre desde el mismo enlace y toque «Entrar a la videoconsulta». No necesita instalar nada.`;
  }
  const tel = telefonoWhatsapp(c.telefono, clinica?.pais);
  return { hora, medico, mensaje, whatsapp: tel ? `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}` : null };
}

/**
 * GET /cita/:citaId → respuesta del paciente (para el detalle de la cita). La respuesta se
 * ve siempre; el enlace de envío solo si el módulo de pago está activado.
 */
router.get("/cita/:citaId", auth(...ROLES), async (req, res) => {
  try {
    const clinicaId = clinicaDe(req);
    await asegurarTabla();
    await asegurarEnlaces();
    const fs = await filtroSucursal(req, "c.sucursal_id");
    const [[c]] = await pool.query(`${SELECT_CITAS} WHERE c.clinica_id = ? AND c.id = ?${fs.sql}`, [clinicaId, req.params.citaId, ...fs.params]);
    if (!c) return res.status(404).json({ ok: false, msg: "Cita no encontrada." });
    const puedeEnviar = !!req.user.super ||
      (await modulosPago(req.user.clinica_id, req.user.id)).some((m) => m.clave === "whatsapp_recordatorios" && activo(m));
    let whatsapp = null;
    if (puedeEnviar && ESTADOS_ACTIVOS.includes(c.estado)) {
      const [[clinica]] = await pool.query("SELECT nombre, pais FROM clinicas WHERE id = ?", [clinicaId]);
      const conVideo = await citasConVideo([c.id]);
      const exs = (await examenesPendientes(clinicaId, [c.paciente_id])).get(c.paciente_id) || [];
      ({ whatsapp } = await armarRecordatorio(c, clinica, (await plantillaClinica(clinicaId)) || MENSAJE_BASE, conVideo.has(c.id), exs));
    }
    res.json({ ok: true, data: {
      estado: c.estado, respuesta: c.respuesta || null, respuesta_ts: c.respuesta_ts || null,
      enviado_ts: c.enviado_ts || null, puede_enviar: puedeEnviar, sin_telefono: !c.telefono, whatsapp,
    } });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

/**
 * GET /pendientes → cuántas citas de mañana faltan por recordar (para el contador del menú).
 * Solo cuenta las que tienen teléfono, sin enviar y sin respuesta del paciente.
 * Los médicos cuentan solo sus citas (igual que el filtro «Solo mis citas»).
 */
router.get("/pendientes", auth(...ROLES), conPago, async (req, res) => {
  try {
    const clinicaId = clinicaDe(req);
    if (!clinicaId) return res.json({ ok: true, pendientes: 0 });
    await asegurarTabla();
    await asegurarEnlaces();
    const tz = await zonaClinica(clinicaId);
    const fecha = ahoraClinica(tz).add(1, "day").format("YYYY-MM-DD");
    const fs = await filtroSucursal(req, "c.sucursal_id");
    const soloMias = ["MEDICO", "PSICOLOGO"].includes(req.user.tipo);
    const [[r]] = await pool.query(
      `SELECT COUNT(*) AS n
       FROM citas c
       JOIN pacientes p ON p.id = c.paciente_id
       LEFT JOIN cita_enlaces e ON e.cita_id = c.id
       LEFT JOIN whatsapp_recordatorios_manuales w ON w.cita_id = c.id
       WHERE c.clinica_id = ? AND ${DIA_SQL("c.inicio")} AND c.estado IN ('PENDIENTE','PENDIENTE_APROBACION')
         AND TRIM(IFNULL(p.telefono, '')) <> '' AND w.cita_id IS NULL AND e.accion IS NULL
         ${soloMias ? "AND c.medico_id = ?" : ""}${fs.sql}`,
      [clinicaId, fecha, fecha, ...(soloMias ? [req.user.id] : []), ...fs.params]
    );
    res.json({ ok: true, fecha, pendientes: Number(r.n) || 0 });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

/**
 * GET /resumen?mias=1 → datos para el panel:
 *  - semana: próximos 7 días con citas, enviados y pendientes
 *  - periodo: últimos 30 días (recordatorios enviados, respuestas y asistencia con/sin recordatorio)
 *  - serie: últimos 14 días, enviados y confirmados por día
 */
router.get("/resumen", auth(...ROLES), conPago, async (req, res) => {
  try {
    const clinicaId = clinicaDe(req);
    if (!clinicaId) return res.status(400).json({ ok: false, msg: "Seleccione una clínica." });
    await asegurarTabla();
    await asegurarEnlaces();
    const tz = await zonaClinica(clinicaId);
    const hoy = ahoraClinica(tz).startOf("day");
    const f = (d) => d.format("YYYY-MM-DD");
    const fs = await filtroSucursal(req, "c.sucursal_id");
    const mias = req.query.mias === "1";
    const filtroMed = mias ? " AND c.medico_id = ?" : "";
    const pMed = mias ? [req.user.id] : [];
    const BASE = `FROM citas c
       JOIN pacientes p ON p.id = c.paciente_id
       LEFT JOIN cita_enlaces e ON e.cita_id = c.id
       LEFT JOIN whatsapp_recordatorios_manuales w ON w.cita_id = c.id
       WHERE c.clinica_id = ? AND c.inicio >= ? AND c.inicio < ?${filtroMed}${fs.sql}`;

    // Próximos 7 días
    const [sem] = await pool.query(
      `SELECT DATE_FORMAT(c.inicio, '%Y-%m-%d') AS fecha,
              COUNT(*) AS citas,
              SUM(w.cita_id IS NOT NULL) AS enviados,
              SUM(c.estado = 'CONFIRMADA' OR e.accion = 'CONFIRMADA') AS confirmaron,
              SUM(w.cita_id IS NULL AND e.accion IS NULL AND c.estado IN ('PENDIENTE','PENDIENTE_APROBACION')
                  AND TRIM(IFNULL(p.telefono,'')) <> '') AS pendientes
       ${BASE} AND c.estado IN (?)
       GROUP BY DATE_FORMAT(c.inicio, '%Y-%m-%d')`,
      [clinicaId, f(hoy), f(hoy.add(7, "day")), ...pMed, ...fs.params, ESTADOS_ACTIVOS]
    );
    const porDia = Object.fromEntries(sem.map((r) => [r.fecha, r]));
    const semana = Array.from({ length: 7 }, (_, i) => {
      const fecha = f(hoy.add(i, "day"));
      const r = porDia[fecha] || {};
      return { fecha, citas: Number(r.citas) || 0, enviados: Number(r.enviados) || 0, confirmaron: Number(r.confirmaron) || 0, pendientes: Number(r.pendientes) || 0 };
    });

    // Últimos 30 días (hasta hoy)
    const desde = f(hoy.subtract(30, "day"));
    const hasta = f(hoy.add(1, "day"));
    const [[per]] = await pool.query(
      `SELECT SUM(w.cita_id IS NOT NULL) AS enviados,
              SUM(w.cita_id IS NOT NULL AND e.accion = 'CONFIRMADA') AS confirmaron,
              SUM(w.cita_id IS NOT NULL AND e.accion = 'CANCELADA') AS cancelaron,
              SUM(w.cita_id IS NOT NULL AND e.accion IS NULL) AS sin_respuesta
       ${BASE}`,
      [clinicaId, desde, hasta, ...pMed, ...fs.params]
    );
    // Asistencia de citas ya pasadas: con recordatorio vs. sin recordatorio
    const [asis] = await pool.query(
      `SELECT (w.cita_id IS NOT NULL) AS con, c.estado, COUNT(*) AS n
       ${BASE} AND c.estado IN ('COMPLETADA','NO_ASISTIO')
       GROUP BY (w.cita_id IS NOT NULL), c.estado`,
      [clinicaId, desde, f(hoy), ...pMed, ...fs.params]
    );
    const asistencia = (con) => {
      const fila = (estado) => Number(asis.find((a) => Number(a.con) === con && a.estado === estado)?.n) || 0;
      const vinieron = fila("COMPLETADA"), faltaron = fila("NO_ASISTIO");
      const total = vinieron + faltaron;
      return { vinieron, faltaron, total, pct: total ? Math.round((vinieron / total) * 100) : null };
    };
    const enviados = Number(per.enviados) || 0;
    const confirmaron = Number(per.confirmaron) || 0;

    // Serie de 14 días
    const [ser] = await pool.query(
      `SELECT DATE_FORMAT(c.inicio, '%Y-%m-%d') AS fecha,
              SUM(w.cita_id IS NOT NULL) AS enviados,
              SUM(w.cita_id IS NOT NULL AND e.accion = 'CONFIRMADA') AS confirmaron
       ${BASE}
       GROUP BY DATE_FORMAT(c.inicio, '%Y-%m-%d')`,
      [clinicaId, f(hoy.subtract(13, "day")), hasta, ...pMed, ...fs.params]
    );
    const serieMap = Object.fromEntries(ser.map((r) => [r.fecha, r]));
    const serie = Array.from({ length: 14 }, (_, i) => {
      const fecha = f(hoy.subtract(13 - i, "day"));
      const r = serieMap[fecha] || {};
      return { fecha, enviados: Number(r.enviados) || 0, confirmaron: Number(r.confirmaron) || 0 };
    });

    res.json({
      ok: true, hoy: f(hoy), semana, serie,
      periodo: {
        dias: 30, enviados, confirmaron,
        cancelaron: Number(per.cancelaron) || 0, sin_respuesta: Number(per.sin_respuesta) || 0,
        tasa_confirmacion: enviados ? Math.round((confirmaron / enviados) * 100) : null,
        con_recordatorio: asistencia(1), sin_recordatorio: asistencia(0),
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

router.get("/", auth(...ROLES), conPago, async (req, res) => {
  try {
    const clinicaId = clinicaDe(req);
    if (!clinicaId) return res.status(400).json({ ok: false, msg: "Seleccione una clínica." });
    await asegurarTabla();
    await asegurarEnlaces();
    const tz = await zonaClinica(clinicaId);
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha || "")
      ? req.query.fecha
      : ahoraClinica(tz).add(1, "day").format("YYYY-MM-DD");

    const [[clinica]] = await pool.query("SELECT nombre, pais FROM clinicas WHERE id = ?", [clinicaId]);
    const fs = await filtroSucursal(req, "c.sucursal_id");
    const [citas] = await pool.query(
      `${SELECT_CITAS}
       WHERE c.clinica_id = ? AND ${DIA_SQL("c.inicio")} AND c.estado IN (?)${fs.sql}
       ORDER BY c.inicio ASC`,
      [clinicaId, fecha, fecha, ESTADOS_ACTIVOS, ...fs.params]
    );

    const plantilla = (await plantillaClinica(clinicaId)) || MENSAJE_BASE;
    const dia = diaLargo(fecha);

    const conVideo = await citasConVideo(citas.map((c) => c.id));
    const pendientesEx = await examenesPendientes(clinicaId, [...new Set(citas.map((c) => c.paciente_id))]);
    const data = [];
    for (const c of citas) {
      const examenes = pendientesEx.get(c.paciente_id) || [];
      const { hora, medico, mensaje, whatsapp } = await armarRecordatorio(c, clinica, plantilla, conVideo.has(c.id), examenes);
      data.push({
        cita_id: c.id, inicio: c.inicio, hora, es_video: conVideo.has(c.id), estado: c.estado, tipo_consulta: c.tipo_consulta,
        paciente_id: c.paciente_id, paciente: `${c.nombres} ${c.apellidos}`.trim(), telefono: c.telefono || null,
        medico, mia: Number(c.medico_id) === Number(req.user.id), respuesta: c.estado === "CONFIRMADA" && !c.respuesta ? "CONFIRMADA" : c.respuesta || null,
        respuesta_en: c.respuesta_en, enviado_en: c.enviado_en || null, veces: c.veces || 0,
        whatsapp,
        mensaje,
        examenes,
      });
    }
    res.json({ ok: true, fecha, dia, data, soy_medico: ["MEDICO", "PSICOLOGO"].includes(req.user.tipo) });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

router.post("/:citaId/enviado", auth(...ROLES), conPago, async (req, res) => {
  try {
    const clinicaId = clinicaDe(req);
    await asegurarTabla();
    const [[c]] = await pool.query("SELECT id FROM citas WHERE id = ? AND clinica_id = ?", [req.params.citaId, clinicaId]);
    if (!c) return res.status(404).json({ ok: false, msg: "Cita no encontrada." });
    await pool.query(
      `INSERT INTO whatsapp_recordatorios_manuales (cita_id, clinica_id, usuario_id) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE veces = veces + 1, enviado_en = CURRENT_TIMESTAMP, usuario_id = VALUES(usuario_id)`,
      [c.id, clinicaId, req.user.id]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

module.exports = router;
