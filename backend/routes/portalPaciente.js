/**
 * routes/portalPaciente.js — Portal del paciente  (/api/portal)
 *
 * Acceso sin contraseña: el paciente escribe su correo y recibe un enlace de
 * un solo uso (15 min). Al abrirlo obtiene una sesión de 7 días para ver sus
 * citas, recetas y estudios pendientes en todas las clínicas donde ese correo
 * esté registrado.
 *
 * - Solo lectura sobre los datos clínicos; confirmar/cancelar citas reutiliza
 *   los enlaces de /mi-cita (routes/citaPublica.js).
 * - Tabla nueva portal_accesos; no modifica tablas existentes.
 * - La sesión se firma con una clave derivada distinta a la del personal: un
 *   token del portal nunca sirve para las rutas internas, ni al revés.
 */
const router    = require("express").Router();
const crypto    = require("crypto");
const jwt       = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const dayjs     = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
dayjs.extend(require("dayjs/plugin/timezone"));
const pool      = require("../db");
const { enviarEmail } = require("../utils/mailer");
const { obtenerToken } = require("../utils/citaEnlace");
const { urlPublica } = require("../utils/urlPublica");

const ACCESO_MINUTOS = 15;
const SESION = "7d";

let tablaLista = null;
function asegurarTabla() {
  if (!tablaLista) {
    tablaLista = pool.query(`
      CREATE TABLE IF NOT EXISTS portal_accesos (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        email       VARCHAR(120) NOT NULL,
        token_hash  CHAR(64) NOT NULL UNIQUE,
        expira_en   DATETIME NOT NULL,
        usado_en    DATETIME NULL,
        ip          VARCHAR(45) NULL,
        creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_portal_accesos_email (email, creado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `).catch((e) => { tablaLista = null; throw e; });
  }
  return tablaLista;
}

// Tablas del acceso por DNI + PIN y de las invitaciones que manda la clínica (aditivas)
let tablasExtra = null;
function asegurarTablasExtra() {
  if (!tablasExtra) {
    tablasExtra = Promise.all([
      pool.query(`
        CREATE TABLE IF NOT EXISTS portal_invitaciones (
          id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          token_hash  CHAR(64) NOT NULL UNIQUE,
          paciente_id INT NOT NULL,
          clinica_id  INT NOT NULL,
          creado_por  INT NULL,
          expira_en   DATETIME NOT NULL,
          usado_en    DATETIME NULL,
          creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_portal_inv_paciente (paciente_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`),
      pool.query(`
        CREATE TABLE IF NOT EXISTS portal_pines (
          dni             VARCHAR(30) NOT NULL PRIMARY KEY,
          pin_hash        VARCHAR(255) NOT NULL,
          intentos        INT NOT NULL DEFAULT 0,
          bloqueado_hasta DATETIME NULL,
          creado_en       DATETIME DEFAULT CURRENT_TIMESTAMP,
          actualizado_en  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`),
      // Pacientes que ya entraron a su aplicación (para el conteo del superadministrador)
      pool.query(`
        CREATE TABLE IF NOT EXISTS portal_uso (
          paciente_id    INT NOT NULL PRIMARY KEY,
          clinica_id     INT NOT NULL,
          primer_acceso  DATETIME DEFAULT CURRENT_TIMESTAMP,
          ultimo_acceso  DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_portal_uso_clinica (clinica_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`),
      // Citas que el paciente agendó desde su aplicación: al aprobarlas quedan confirmadas
      // y el paciente ve el aviso en su aplicación hasta que lo cierra.
      pool.query(`
        CREATE TABLE IF NOT EXISTS portal_citas_app (
          cita_id     INT NOT NULL PRIMARY KEY,
          paciente_id INT NOT NULL,
          creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
          visto_en    DATETIME NULL,
          INDEX idx_portal_citas_app_pac (paciente_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`),
    ]).catch((e) => { tablasExtra = null; throw e; });
  }
  return tablasExtra;
}

function claveSesion() {
  if (!process.env.JWT_SECRET) return null;
  return crypto.createHmac("sha256", process.env.JWT_SECRET).update("portal-paciente").digest("hex");
}

const sha256 = (t) => crypto.createHash("sha256").update(t).digest("hex");
const normalizarEmail = (e) => String(e || "").trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const escapar = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const limiterAcceso = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, msg: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
});

const limiterEntrar = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, msg: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
});

const limiterPortal = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, msg: "Demasiadas solicitudes. Intenta de nuevo en unos minutos." },
});

// DNI sin guiones ni espacios, en mayúsculas: "0801-1990-12345" → "0801199012345"
const normalizarDni = (d) => String(d || "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 30);
const DNI_SQL = "REPLACE(REPLACE(UPPER(p.dni), '-', ''), ' ', '')";
const PIN_RE = /^\d{6}$/;
const PIN_MAX_INTENTOS = 5;
const PIN_BLOQUEO_MIN = 15;
const INVITACION_DIAS = 7;

// Índice para buscar rápido por identidad y por correo: columnas calculadas (no se escriben
// nunca a mano; la base de datos las mantiene sola) con su índice. Aditivo: si no se puede
// crear, se sigue buscando como antes.
let indicePortal = { dni: false, email: false };
async function asegurarIndicePortal() {
  const cols = [
    ["dni_norm", "VARCHAR(30) AS (REPLACE(REPLACE(UPPER(dni), '-', ''), ' ', '')) VIRTUAL", "idx_pacientes_dni_norm", "dni"],
    ["email_norm", "VARCHAR(120) AS (LOWER(TRIM(email))) VIRTUAL", "idx_pacientes_email_norm", "email"],
  ];
  for (const [col, def, idx, k] of cols) {
    try {
      const [c] = await pool.query("SHOW COLUMNS FROM pacientes LIKE ?", [col]);
      if (!c.length) await pool.query(`ALTER TABLE pacientes ADD COLUMN ${col} ${def}`);
      const [i] = await pool.query("SHOW INDEX FROM pacientes WHERE Key_name = ?", [idx]);
      if (!i.length) await pool.query(`ALTER TABLE pacientes ADD INDEX ${idx} (${col})`);
      indicePortal[k] = true;
    } catch (e) {
      console.error(`[portal] índice ${col}:`, e.message);
    }
  }
  return indicePortal;
}

// La aplicación del paciente es un módulo del plan Profesional: solo cuentan las clínicas
// donde el SUPER_ADMIN lo encendió (clinica_modulos.habilitado = 1).
const SQL_APP_ACTIVA = `SELECT 1 FROM clinica_modulos cm JOIN modulos_sistema ms ON ms.id = cm.modulo_id
   WHERE cm.clinica_id = p.clinica_id AND ms.clave = 'app_paciente' AND ms.disponible = 1 AND cm.habilitado = 1`;

async function pacientesDonde(condicion, valor) {
  const [rows] = await pool.query(
    `SELECT p.id, p.clinica_id, p.nombres, p.apellidos, p.dni, p.fecha_nacimiento, p.telefono, p.email,
            c.nombre AS clinica, c.slug AS clinica_slug, c.logo_url, c.telefono AS clinica_telefono,
            COALESCE(c.timezone, 'America/Tegucigalpa') AS tz
     FROM pacientes p
     JOIN clinicas c ON c.id = p.clinica_id
     WHERE ${condicion} AND p.activo = 1 AND c.activo = 1
       AND EXISTS (${SQL_APP_ACTIVA})
     ORDER BY c.nombre`,
    [valor]
  );
  return rows;
}
const pacientesDeEmail = (email) => pacientesDonde(indicePortal.email ? "p.email_norm = ?" : "LOWER(p.email) = ?", email);
const pacientesDeDni = (dni) => pacientesDonde(indicePortal.dni ? "p.dni_norm = ?" : `${DNI_SQL} = ?`, dni);

// Registra que estos pacientes entraron a su aplicación (no detiene la entrada si falla)
async function registrarUso(pacientes) {
  try {
    if (!pacientes?.length) return;
    await asegurarTablasExtra();
    await pool.query(
      `INSERT INTO portal_uso (paciente_id, clinica_id) VALUES ?
       ON DUPLICATE KEY UPDATE ultimo_acceso = NOW()`,
      [pacientes.map((p) => [p.id, p.clinica_id])]
    );
  } catch (e) {
    console.error("[portal] registrarUso:", e.message);
  }
}
const pacientesDeId = (id) => pacientesDonde("p.id = ?", id);

// La sesión puede venir de un correo, de un DNI (con PIN) o de una invitación a un paciente sin DNI
function pacientesDeSesion(payload) {
  if (payload.email) return pacientesDeEmail(payload.email);
  if (payload.dni) return pacientesDeDni(payload.dni);
  if (payload.pid) return pacientesDeId(payload.pid);
  return Promise.resolve([]);
}

function plantillaAcceso({ nombre, link }) {
  return `
  <div style="font-family:'Segoe UI',Arial,sans-serif;background:#f1f5f9;padding:24px">
    <div style="background:#fff;border-radius:12px;max-width:520px;margin:auto;padding:32px">
      <h2 style="color:#0E1F3C;margin:0 0 8px">Hola ${escapar(nombre)} 👋</h2>
      <p style="color:#475569">Recibimos una solicitud para entrar a tu <strong>aplicación de paciente</strong>,
        donde puedes ver tus citas, recetas y estudios.</p>
      <p style="text-align:center;margin:28px 0">
        <a href="${link}" style="display:inline-block;background:#2D6BE8;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600">Entrar a mi aplicación</a>
      </p>
      <p style="color:#94a3b8;font-size:13px">El enlace funciona una sola vez y vence en ${ACCESO_MINUTOS} minutos.
        Si no fuiste tú, ignora este mensaje: nadie puede entrar sin abrir este correo.</p>
    </div>
  </div>`;
}

// ── POST /api/portal/acceso  { email }  → envía el enlace de entrada ──────────
router.post("/acceso", limiterAcceso, async (req, res) => {
  const email = normalizarEmail(req.body?.email);
  if (!EMAIL_RE.test(email) || email.length > 120) {
    return res.status(400).json({ ok: false, msg: "Escribe un correo válido." });
  }
  // Respuesta idéntica exista o no el correo: no revela quién es paciente
  const respuesta = { ok: true, msg: "Si tu correo está registrado en una clínica, te enviamos un enlace para entrar." };
  try {
    if (!claveSesion() || !process.env.FRONTEND_URL) {
      console.error("[portal] Falta JWT_SECRET o FRONTEND_URL");
      return res.status(503).json({ ok: false, msg: "El portal no está disponible en este momento." });
    }
    await asegurarTabla();
    const pacientes = await pacientesDeEmail(email);
    if (!pacientes.length) return res.json(respuesta);

    // Máximo 3 enlaces por correo cada 15 min (además del límite por IP)
    const [[{ recientes }]] = await pool.query(
      "SELECT COUNT(*) AS recientes FROM portal_accesos WHERE email = ? AND creado_en > NOW() - INTERVAL 15 MINUTE",
      [email]
    );
    if (recientes >= 3) return res.json(respuesta);

    const token = crypto.randomBytes(32).toString("hex");
    await pool.query(
      `INSERT INTO portal_accesos (email, token_hash, expira_en, ip)
       VALUES (?, ?, NOW() + INTERVAL ${ACCESO_MINUTOS} MINUTE, ?)`,
      [email, sha256(token), String(req.ip || "").slice(0, 45)]
    );

    const link = `${urlPublica()}/portal/entrar/${token}`;
    await enviarEmail({
      to: email,
      subject: "Tu enlace para entrar a tu aplicación de paciente",
      html: plantillaAcceso({ nombre: pacientes[0].nombres.split(" ")[0], link }),
    });
    res.json(respuesta);
  } catch (e) {
    console.error("[portal] acceso:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo enviar el enlace. Intenta de nuevo." });
  }
});

// ── POST /api/portal/entrar  { token }  → canjea el enlace por una sesión ─────
router.post("/entrar", limiterEntrar, async (req, res) => {
  try {
    const token = String(req.body?.token || "");
    const clave = claveSesion();
    if (!/^[a-f0-9]{64}$/.test(token) || !clave) {
      return res.status(400).json({ ok: false, msg: "El enlace no es válido." });
    }
    await asegurarTabla();
    await asegurarTablasExtra();
    // ¿Es una invitación enviada por la clínica (WhatsApp)?
    const [inv] = await pool.query(
      "UPDATE portal_invitaciones SET usado_en = NOW() WHERE token_hash = ? AND usado_en IS NULL AND expira_en > NOW()",
      [sha256(token)]
    );
    if (inv.affectedRows) {
      const [[i]] = await pool.query("SELECT paciente_id FROM portal_invitaciones WHERE token_hash = ?", [sha256(token)]);
      const [pac] = await pacientesDeId(i.paciente_id);
      if (!pac) return res.status(400).json({ ok: false, msg: "La aplicación no está disponible por ahora para tu clínica, o este enlace ya no está activo." });
      const dni = normalizarDni(pac.dni);
      const datos = dni.length >= 5 ? { dni } : { pid: pac.id };
      const sesion = jwt.sign({ ...datos, tipo: "portal_paciente" }, clave, { expiresIn: SESION });
      registrarUso(await pacientesDeSesion(datos));
      return res.json({ ok: true, token: sesion });
    }
    // Se marca usado en la misma sentencia: dos clics simultáneos no generan dos sesiones
    const [r] = await pool.query(
      "UPDATE portal_accesos SET usado_en = NOW() WHERE token_hash = ? AND usado_en IS NULL AND expira_en > NOW()",
      [sha256(token)]
    );
    if (!r.affectedRows) {
      return res.status(400).json({ ok: false, msg: "El enlace ya se usó o venció. Entra con tu DNI y PIN, o pide un enlace nuevo." });
    }
    const [[acceso]] = await pool.query("SELECT email FROM portal_accesos WHERE token_hash = ?", [sha256(token)]);
    const sesion = jwt.sign({ email: acceso.email, tipo: "portal_paciente" }, clave, { expiresIn: SESION });
    registrarUso(await pacientesDeEmail(acceso.email));
    res.json({ ok: true, token: sesion });
  } catch (e) {
    console.error("[portal] entrar:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo iniciar sesión." });
  }
});

// ── Middleware de sesión del portal ──────────────────────────────────────────
async function sesionPortal(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const clave = claveSesion();
    if (!header.startsWith("Bearer ") || !clave) {
      return res.status(401).json({ ok: false, msg: "Inicia sesión para continuar." });
    }
    let payload;
    try {
      payload = jwt.verify(header.slice(7), clave);
    } catch {
      return res.status(401).json({ ok: false, msg: "Tu sesión venció. Vuelve a entrar." });
    }
    if (payload.tipo !== "portal_paciente" || !(payload.email || payload.dni || payload.pid)) {
      return res.status(401).json({ ok: false, msg: "Sesión inválida." });
    }
    const pacientes = await pacientesDeSesion(payload);
    if (!pacientes.length) return res.status(401).json({ ok: false, msg: "Tu cuenta ya no está activa." });
    req.portal = {
      email: payload.email || null,
      dni: payload.dni || null,
      via: payload.email ? "correo" : payload.dni ? "dni" : "invitacion",
      pacientes,
      ids: pacientes.map((p) => p.id),
    };
    next();
  } catch (e) {
    console.error("[portal] sesión:", e.message);
    res.status(500).json({ ok: false, msg: "Error del servidor." });
  }
}

// ── GET /api/portal/yo ───────────────────────────────────────────────────────
router.get("/yo", limiterPortal, sesionPortal, async (req, res) => {
  let conPin = new Set();
  try {
    await asegurarTablasExtra();
    const dnis = [...new Set(req.portal.pacientes.map((p) => normalizarDni(p.dni)).filter((d) => d.length >= 5))];
    if (dnis.length) {
      const [r] = await pool.query("SELECT dni FROM portal_pines WHERE dni IN (?)", [dnis]);
      conPin = new Set(r.map((x) => x.dni));
    }
  } catch (e) {
    console.error("[portal] yo/pin:", e.message);
  }
  res.json({
    ok: true,
    data: {
      email: req.portal.email,
      via: req.portal.via,
      perfiles: req.portal.pacientes.map((p) => ({
        email: p.email || null,
        tiene_dni: normalizarDni(p.dni).length >= 5,
        tiene_pin: conPin.has(normalizarDni(p.dni)),
        id: p.id,
        nombres: p.nombres,
        apellidos: p.apellidos,
        dni: p.dni,
        fecha_nacimiento: p.fecha_nacimiento ? dayjs(p.fecha_nacimiento).format("YYYY-MM-DD") : null,
        telefono: p.telefono,
        clinica: p.clinica,
        clinica_slug: p.clinica_slug,
        clinica_telefono: p.clinica_telefono,
        logo_url: p.logo_url,
      })),
    },
  });
});

// ── POST /api/portal/entrar-dni  { dni, pin }  → sesión con DNI + PIN ─────────
router.post("/entrar-dni", limiterEntrar, async (req, res) => {
  const dni = normalizarDni(req.body?.dni);
  const pin = String(req.body?.pin || "");
  const clave = claveSesion();
  if (dni.length < 5 || !PIN_RE.test(pin)) {
    return res.status(400).json({ ok: false, msg: "Escribe tu número de identidad y tu PIN de 6 números." });
  }
  if (!clave) return res.status(503).json({ ok: false, msg: "El portal no está disponible en este momento." });
  const malo = { ok: false, msg: "Identidad o PIN incorrectos." };
  try {
    await asegurarTablasExtra();
    const [[fila]] = await pool.query(
      "SELECT pin_hash, intentos, bloqueado_hasta > NOW() AS bloqueado FROM portal_pines WHERE dni = ?",
      [dni]
    );
    if (!fila) return res.status(401).json(malo);
    if (fila.bloqueado) {
      return res.status(429).json({ ok: false, msg: `Demasiados intentos con esta identidad. Espera ${PIN_BLOQUEO_MIN} minutos.` });
    }
    const argon2 = require("argon2");
    const bien = await argon2.verify(fila.pin_hash, pin).catch(() => false);
    if (!bien) {
      const intentos = fila.intentos + 1;
      await pool.query(
        `UPDATE portal_pines SET intentos = ?, bloqueado_hasta = ${intentos >= PIN_MAX_INTENTOS ? `NOW() + INTERVAL ${PIN_BLOQUEO_MIN} MINUTE` : "bloqueado_hasta"} WHERE dni = ?`,
        [intentos >= PIN_MAX_INTENTOS ? 0 : intentos, dni]
      );
      return res.status(401).json(malo);
    }
    const pacientes = await pacientesDeDni(dni);
    if (!pacientes.length) {
      return res.status(403).json({ ok: false, msg: "La aplicación no está disponible por ahora para tu clínica. Consulta con tu clínica." });
    }
    await pool.query("UPDATE portal_pines SET intentos = 0, bloqueado_hasta = NULL WHERE dni = ?", [dni]);
    registrarUso(pacientes);
    const sesion = jwt.sign({ dni, tipo: "portal_paciente" }, clave, { expiresIn: SESION });
    res.json({ ok: true, token: sesion });
  } catch (e) {
    console.error("[portal] entrar-dni:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo iniciar sesión." });
  }
});

// ── POST /api/portal/pin  { paciente_id, pin }  → crear o cambiar el PIN ───────
router.post("/pin", limiterAcceso, sesionPortal, async (req, res) => {
  const pin = String(req.body?.pin || "");
  if (!PIN_RE.test(pin)) return res.status(400).json({ ok: false, msg: "El PIN debe tener 6 números." });
  if (/^(\d)\1{5}$/.test(pin) || ["123456", "654321"].includes(pin)) {
    return res.status(400).json({ ok: false, msg: "Ese PIN es muy fácil de adivinar. Elige otro." });
  }
  const perfil = req.portal.pacientes.find((p) => p.id === Number(req.body?.paciente_id)) || req.portal.pacientes[0];
  const dni = normalizarDni(perfil?.dni);
  if (dni.length < 5) {
    return res.status(400).json({ ok: false, msg: "Tu expediente no tiene número de identidad. Pídele a tu clínica que lo agregue." });
  }
  try {
    await asegurarTablasExtra();
    const hash = await require("argon2").hash(pin);
    await pool.query(
      `INSERT INTO portal_pines (dni, pin_hash) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE pin_hash = VALUES(pin_hash), intentos = 0, bloqueado_hasta = NULL`,
      [dni, hash]
    );
    res.json({ ok: true, msg: "¡Listo! La próxima vez entra con tu identidad y este PIN." });
  } catch (e) {
    console.error("[portal] pin:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo guardar el PIN." });
  }
});

// ── POST /api/portal/invitar/:pacienteId  (personal de la clínica) ───────────
// Crea un enlace personal de un solo uso (7 días) para mandarlo por WhatsApp.
router.post("/invitar/:pacienteId(\\d+)", require("../middlewares/auth")(), async (req, res) => {
  try {
    const clinicaId = req.tenant?.clinica_id || req.user?.clinica_id;
    const pacienteId = Number(req.params.pacienteId);
    const [[pac]] = await pool.query(
      "SELECT id, nombres, telefono, email, dni FROM pacientes WHERE id = ? AND clinica_id = ? AND activo = 1",
      [pacienteId, clinicaId]
    );
    if (!pac) return res.status(404).json({ ok: false, msg: "Paciente no encontrado." });
    const [[app]] = await pool.query(
      `SELECT 1 AS ok FROM clinica_modulos cm JOIN modulos_sistema ms ON ms.id = cm.modulo_id
       WHERE cm.clinica_id = ? AND ms.clave = 'app_paciente' AND ms.disponible = 1 AND cm.habilitado = 1`,
      [clinicaId]
    );
    if (!app) {
      return res.status(403).json({ ok: false, modulo_bloqueado: true, msg: "La aplicación del paciente es parte del plan Profesional. Pida que la activen para su clínica." });
    }
    const { negarSiNoPuede } = require("../utils/accesoPacientes");
    if (await negarSiNoPuede(req, res, pacienteId)) return;
    await asegurarTablasExtra();
    const token = crypto.randomBytes(32).toString("hex");
    await pool.query(
      `INSERT INTO portal_invitaciones (token_hash, paciente_id, clinica_id, creado_por, expira_en)
       VALUES (?, ?, ?, ?, NOW() + INTERVAL ${INVITACION_DIAS} DAY)`,
      [sha256(token), pacienteId, clinicaId, req.user?.id || null]
    );
    const [[cl]] = await pool.query("SELECT nombre FROM clinicas WHERE id = ?", [clinicaId]);
    const url = `${urlPublica()}/portal/entrar/${token}`;
    const nombre = String(pac.nombres || "").split(" ")[0];
    const tieneDni = normalizarDni(pac.dni).length >= 5;
    const whatsapp_texto =
      `Hola ${nombre}, le saluda ${cl?.nombre || "su clínica"}. ` +
      `Desde su aplicación de paciente Medic-KG puede ver sus citas, recetas y exámenes pendientes. Entre aquí: ${url}` +
      (tieneDni ? " — Al entrar, cree su PIN para volver cuando quiera con su número de identidad." : "");
    res.json({ ok: true, data: { url, dias: INVITACION_DIAS, telefono: pac.telefono || null, whatsapp_texto, tiene_dni: tieneDni } });
  } catch (e) {
    console.error("[portal] invitar:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo crear la invitación." });
  }
});

// ── GET /api/portal/avisos  → respuestas de la clínica a citas pedidas desde la app ──
router.get("/avisos", limiterPortal, sesionPortal, async (req, res) => {
  try {
    await asegurarTablasExtra();
    const [rows] = await pool.query(
      `SELECT a.cita_id, c.estado, DATE_FORMAT(c.inicio, '%Y-%m-%d %H:%i:%s') AS inicio,
              CONCAT(u.nombres, ' ', u.apellidos) AS medico, cl.nombre AS clinica
       FROM portal_citas_app a
       JOIN citas c     ON c.id = a.cita_id
       JOIN usuarios u  ON u.id = c.medico_id
       JOIN clinicas cl ON cl.id = c.clinica_id
       WHERE a.paciente_id IN (?) AND a.visto_en IS NULL
         AND c.estado <> 'PENDIENTE_APROBACION'
         AND a.creado_en > NOW() - INTERVAL 60 DAY
       ORDER BY c.inicio`,
      [req.portal.ids]
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error("[portal] avisos:", e.message);
    res.json({ ok: true, data: [] });
  }
});

// ── POST /api/portal/avisos/:citaId/visto ────────────────────────────────────
router.post("/avisos/:citaId(\\d+)/visto", limiterPortal, sesionPortal, async (req, res) => {
  try {
    await pool.query(
      "UPDATE portal_citas_app SET visto_en = NOW() WHERE cita_id = ? AND paciente_id IN (?)",
      [Number(req.params.citaId), req.portal.ids]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("[portal] aviso visto:", e.message);
    res.status(500).json({ ok: false });
  }
});

// ── GET /api/portal/uso-por-clinica  (solo superadministrador) ───────────────
// Cuántos pacientes de cada clínica ya entraron a su aplicación.
router.get("/uso-por-clinica", require("../middlewares/auth")("SUPER_ADMIN"), async (_req, res) => {
  try {
    await asegurarTablasExtra();
    const [rows] = await pool.query(
      `SELECT c.id AS clinica_id, COUNT(u.paciente_id) AS pacientes,
              SUM(u.ultimo_acceso > NOW() - INTERVAL 30 DAY) AS activos_30d,
              MAX(IFNULL(cm.habilitado, 0)) AS activa
       FROM clinicas c
       LEFT JOIN portal_uso u ON u.clinica_id = c.id
       LEFT JOIN modulos_sistema ms ON ms.clave = 'app_paciente'
       LEFT JOIN clinica_modulos cm ON cm.clinica_id = c.id AND cm.modulo_id = ms.id
       GROUP BY c.id`
    );
    res.json({ ok: true, data: rows.map((r) => ({ clinica_id: r.clinica_id, pacientes: Number(r.pacientes), activos_30d: Number(r.activos_30d || 0), activa: Number(r.activa) === 1 })) });
  } catch (e) {
    console.error("[portal] uso-por-clinica:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo cargar el conteo." });
  }
});

// ── GET /api/portal/citas ────────────────────────────────────────────────────
router.get("/citas", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.paciente_id, c.estado, c.motivo,
              DATE_FORMAT(c.inicio, '%Y-%m-%d %H:%i:%s') AS inicio,
              CONCAT(u.nombres, ' ', u.apellidos) AS medico,
              cl.nombre AS clinica, COALESCE(cl.timezone, 'America/Tegucigalpa') AS tz
       FROM citas c
       JOIN usuarios u  ON u.id = c.medico_id
       JOIN clinicas cl ON cl.id = c.clinica_id
       WHERE c.paciente_id IN (?)
       ORDER BY c.inicio DESC
       LIMIT 200`,
      [req.portal.ids]
    );

    const proximas = [];
    const anteriores = [];
    for (const c of rows) {
      const futura = c.inicio > dayjs().tz(c.tz).format("YYYY-MM-DD HH:mm:ss");
      const item = { id: c.id, inicio: c.inicio, estado: c.estado, motivo: c.motivo, medico: c.medico, clinica: c.clinica };
      if (futura && !["CANCELADA", "NO_ASISTIO", "COMPLETADA"].includes(c.estado)) {
        // Enlace a /mi-cita para confirmar o cancelar (mismo flujo del recordatorio)
        if (["PENDIENTE", "CONFIRMADA"].includes(c.estado)) item.enlace = await obtenerToken(c.id);
        proximas.push(item);
      } else {
        anteriores.push(item);
      }
    }
    proximas.reverse(); // la más cercana primero
    res.json({ ok: true, data: { proximas, anteriores } });
  } catch (e) {
    console.error("[portal] citas:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudieron cargar tus citas." });
  }
});

// ── GET /api/portal/recetas ──────────────────────────────────────────────────
router.get("/recetas", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const [recetas] = await pool.query(
      `SELECT pr.id, pr.codigo_qr, DATE_FORMAT(pr.creado_en, '%Y-%m-%d %H:%i:%s') AS fecha,
              CONCAT(u.nombres, ' ', u.apellidos) AS medico, cl.nombre AS clinica
       FROM prescripciones pr
       JOIN usuarios u  ON u.id = pr.medico_id
       JOIN clinicas cl ON cl.id = pr.clinica_id
       WHERE pr.paciente_id IN (?)
       ORDER BY pr.creado_en DESC
       LIMIT 100`,
      [req.portal.ids]
    );
    if (recetas.length) {
      const [items] = await pool.query(
        `SELECT pi.prescripcion_id, COALESCE(m.nombre_generico, pi.medicamento_texto) AS medicamento,
                pi.dosis, pi.duracion, pi.instrucciones
         FROM prescripcion_items pi
         LEFT JOIN medicamentos m ON m.id = pi.medicamento_id
         WHERE pi.prescripcion_id IN (?)`,
        [recetas.map((r) => r.id)]
      );
      for (const r of recetas) r.items = items.filter((i) => i.prescripcion_id === r.id);
    }
    res.json({ ok: true, data: recetas });
  } catch (e) {
    console.error("[portal] recetas:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudieron cargar tus recetas." });
  }
});

// ── GET /api/portal/estudios  (solo solicitudes; los resultados los explica el médico) ──
router.get("/estudios", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT es.id, es.tipo, es.descripcion, es.urgente, es.estado,
              DATE_FORMAT(es.creado_en, '%Y-%m-%d %H:%i:%s') AS fecha,
              CONCAT(u.nombres, ' ', u.apellidos) AS medico, cl.nombre AS clinica
       FROM estudios_solicitudes es
       JOIN usuarios u  ON u.id = es.medico_id
       JOIN clinicas cl ON cl.id = es.clinica_id
       WHERE es.paciente_id IN (?)
       ORDER BY es.creado_en DESC
       LIMIT 100`,
      [req.portal.ids]
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error("[portal] estudios:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudieron cargar tus estudios." });
  }
});

// ── Nutrición: plan de alimentación y peso en casa ─────────────────────────────
// Solo aparece para pacientes con una hoja de nutrición en alguna consulta.
const nutri = () => require("./nutricion");

// GET /api/portal/nutricion → por perfil: último plan, meta y pesos (consultas + casa)
router.get("/nutricion", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const { asegurarTablas, formatear, SELECT } = nutri();
    await asegurarTablas();
    const { GRUPOS, TIEMPOS, DIAS } = require("../data/nutricionEquivalentes");
    const perfiles = [];
    for (const p of req.portal.pacientes) {
      const [consultas] = await pool.query(
        `SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, peso, peso_meta FROM nutricion_consultas
         WHERE paciente_id = ? AND clinica_id = ? ORDER BY fecha ASC, id ASC`,
        [p.id, p.clinica_id]
      );
      if (!consultas.length) continue;
      const [[conPlan]] = await pool.query(
        `${SELECT} WHERE n.paciente_id = ? AND n.clinica_id = ? AND n.plan IS NOT NULL AND n.plan NOT IN ('{}', '')
         ORDER BY n.fecha DESC, n.id DESC LIMIT 1`,
        [p.id, p.clinica_id]
      );
      const [casa] = await pool.query(
        "SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, peso FROM nutricion_peso_casa WHERE paciente_id = ? ORDER BY fecha ASC",
        [p.id]
      );
      const plan = formatear(conPlan);
      const meta = [...consultas].reverse().find((c) => c.peso_meta)?.peso_meta;
      perfiles.push({
        paciente_id: p.id, nombre: `${p.nombres} ${p.apellidos}`.trim(), clinica: p.clinica,
        plan: plan ? { fecha: plan.fecha, historia_id: plan.historia_id, plan: plan.plan, requerimiento: plan.requerimiento } : null,
        peso_meta: meta ? Number(meta) : null,
        pesos: [
          ...consultas.filter((c) => c.peso).map((c) => ({ fecha: c.fecha, peso: Number(c.peso), origen: "consulta" })),
          ...casa.map((c) => ({ fecha: c.fecha, peso: Number(c.peso), origen: "casa" })),
        ].sort((a, b) => a.fecha.localeCompare(b.fecha)),
      });
    }
    res.json({ ok: true, data: { perfiles, grupos: GRUPOS, tiempos: TIEMPOS, dias: DIAS } });
  } catch (e) {
    console.error("[portal] nutricion:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo cargar tu plan de alimentación." });
  }
});

// POST /api/portal/nutricion/peso { paciente_id, peso } → anota el peso de hoy (uno por día)
router.post("/nutricion/peso", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const p = req.portal.pacientes.find((x) => x.id === Number(req.body?.paciente_id));
    if (!p) return res.status(403).json({ ok: false, msg: "Perfil no válido." });
    const peso = Number(String(req.body?.peso ?? "").replace(",", "."));
    if (!Number.isFinite(peso) || peso < 1 || peso > 400) return res.status(400).json({ ok: false, msg: "Escribe un peso válido en kilos." });
    await nutri().asegurarTablas();
    const hoy = dayjs().tz(p.tz).format("YYYY-MM-DD");
    await pool.query(
      `INSERT INTO nutricion_peso_casa (clinica_id, paciente_id, fecha, peso) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE peso = VALUES(peso), creado_en = CURRENT_TIMESTAMP`,
      [p.clinica_id, p.id, hoy, Math.round(peso * 10) / 10]
    );
    res.json({ ok: true, fecha: hoy });
  } catch (e) {
    console.error("[portal] peso:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo guardar tu peso." });
  }
});

// GET /api/portal/nutricion/:pacienteId/pdf → PDF del último plan
router.get("/nutricion/:pacienteId(\\d+)/pdf", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const p = req.portal.pacientes.find((x) => x.id === Number(req.params.pacienteId));
    if (!p) return res.status(403).json({ ok: false, msg: "Perfil no válido." });
    const { asegurarTablas, formatear, SELECT, documentoPlan } = nutri();
    await asegurarTablas();
    const [[r]] = await pool.query(
      `${SELECT} WHERE n.paciente_id = ? AND n.clinica_id = ? AND n.plan IS NOT NULL AND n.plan NOT IN ('{}', '')
       ORDER BY n.fecha DESC, n.id DESC LIMIT 1`,
      [p.id, p.clinica_id]
    );
    if (!r) return res.status(404).json({ ok: false, msg: "Aún no tienes un plan de alimentación." });
    const n = formatear(r);
    const [a, m, d] = String(n.fecha).split("-");
    const datos = {
      clinica: { nombre: p.clinica, telefono: p.clinica_telefono }, logo: p.logo_url || null, medico: "",
      paciente: `${p.nombres} ${p.apellidos}`.trim(), fecha: `${d}/${m}/${a}`,
      req: n.requerimiento || {}, plan: n.plan || {}, medidas: n.medidas || {},
    };
    if (req.query.formato === "html") {
      const { html } = await documentoPlan(datos, { soloHtml: true });
      return res.type("html").send(html);
    }
    const { pdf } = await documentoPlan(datos);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="mi_plan_de_alimentacion.pdf"');
    res.send(pdf);
  } catch (e) {
    console.error("[portal] pdf nutricion:", e.message);
    if (!res.headersSent) res.status(500).json({ ok: false, msg: "No se pudo generar el PDF.", imprimible: true });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// Mi estética: procedimientos, indicaciones, próximos controles, presupuestos,
// paquetes (sesiones y saldo) y consentimientos del paciente.
// ═════════════════════════════════════════════════════════════════════════════
router.get("/estetica", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const { leerDatos } = require("./esteticaDatos");
    const hoy = dayjs().format("YYYY-MM-DD");
    const perfiles = [];
    for (const p of req.portal.pacientes) {
      const [regs] = await pool.query(
        "SELECT * FROM estetica_registros WHERE paciente_id = ? AND clinica_id = ? AND activo = 1 ORDER BY creado_en DESC, id DESC",
        [p.id, p.clinica_id]).catch(() => [[]]);
      if (!regs.length) continue;
      const items = regs.map((r) => ({ ...leerDatos(r.datos), _id: r.id, _tipo: r.tipo, _fecha: r.creado_en }));
      const fechaDe = (x) => String(x.creado_en || "").slice(0, 10) || dayjs(x._fecha).format("YYYY-MM-DD");

      // Estado de pago de los presupuestos cobrados
      const fids = [...new Set(items.filter((x) => x._tipo === "presupuesto" && Number(x.factura_id)).map((x) => Number(x.factura_id)))];
      const facturas = new Map();
      if (fids.length) {
        const [fs] = await pool.query(
          `SELECT f.id, f.estado, f.total, (SELECT COALESCE(SUM(pg.monto),0) FROM pagos pg WHERE pg.factura_id = f.id) AS pagado
           FROM facturas f WHERE f.clinica_id = ? AND f.id IN (?)`, [p.clinica_id, fids]).catch(() => [[]]);
        fs.forEach((f) => facturas.set(f.id, { estado: f.estado, total: Number(f.total), pagado: Number(f.pagado) }));
      }

      const procedimientos = items.filter((x) => x._tipo === "procedimiento").map((x) => ({
        id: x._id, fecha: fechaDe(x), nombre: x.nombre || "Procedimiento",
        zonas: Object.keys(x.zonas || {}), zonas_cuerpo: x.zonas_cuerpo || [],
        indicaciones: x.indicaciones || "", mantenimiento_fecha: x.mantenimiento_fecha || null,
      }));
      const uso = {};
      items.filter((x) => x._tipo === "procedimiento" && x.paquete?.presupuesto_id).forEach((x) => {
        const k = `${x.paquete.presupuesto_id}|${x.paquete.indice}`; uso[k] = (uso[k] || 0) + 1;
      });
      const presupuestos = items.filter((x) => x._tipo === "presupuesto" && !["BORRADOR", "RECHAZADO"].includes(x.estado)).map((x) => {
        const f = facturas.get(Number(x.factura_id)) || null;
        return {
          id: x._id, fecha: fechaDe(x), titulo: x.titulo || "", estado: x.estado, total: Number(x.total) || 0,
          procedimientos: (x.procedimientos || []).filter((y) => y?.nombre).map((y, i) => ({
            nombre: y.nombre, precio: Number(y.precio) || 0, sesiones: Number(y.sesiones) || 0,
            usadas: uso[`${x._id}|${i}`] || 0,
          })),
          pago: f && f.estado !== "ANULADA" ? f : null,
        };
      });
      const consentimientos = items.filter((x) => x._tipo === "consentimiento").map((x) => ({
        id: x._id, procedimiento: x.procedimiento || "", firmado: !!x.firmado, firmado_en: x.firmado_en || null, fecha: fechaDe(x),
      }));
      // Próximos: controles agendados y mantenimientos
      const proximos = [];
      items.filter((x) => x._tipo === "procedimiento").forEach((x) => {
        (x.controles_agendados || []).filter((c) => c.fecha >= hoy).forEach((c) => proximos.push({ tipo: "control", fecha: c.fecha, hora: c.hora || null, texto: `Control ${c.label} — ${x.nombre || ""}`.trim() }));
        if (x.mantenimiento_fecha && x.mantenimiento_fecha >= hoy) proximos.push({ tipo: "mantenimiento", fecha: x.mantenimiento_fecha, texto: `Mantenimiento de ${x.nombre || "su procedimiento"}` });
      });
      proximos.sort((a, b) => a.fecha.localeCompare(b.fecha));

      perfiles.push({
        paciente_id: p.id, nombre: `${p.nombres} ${p.apellidos}`.trim(), clinica: p.clinica, clinica_telefono: p.clinica_telefono,
        procedimientos, presupuestos, consentimientos, proximos: proximos.slice(0, 6),
      });
    }
    res.json({ ok: true, data: { perfiles } });
  } catch (e) {
    console.error("[portal] estetica:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo cargar tu información." });
  }
});

/** Presupuesto del paciente en PDF (solo los suyos y ya enviados por la clínica) */
router.get("/estetica/presupuesto/:id(\\d+)/pdf", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const [[reg]] = await pool.query(
      "SELECT * FROM estetica_registros WHERE id = ? AND tipo = 'presupuesto' AND activo = 1", [req.params.id]);
    const { leerDatos, documentoPresupuesto } = require("./esteticaDatos");
    if (!reg || !req.portal.ids.includes(reg.paciente_id) || ["BORRADOR", "RECHAZADO"].includes(leerDatos(reg.datos).estado))
      return res.status(404).json({ ok: false, msg: "Presupuesto no encontrado." });
    if (req.query.formato === "html") return res.type("html").send((await documentoPresupuesto(reg, reg.clinica_id, { soloHtml: true })).html);
    const { pdf } = await documentoPresupuesto(reg, reg.clinica_id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="presupuesto_${reg.id}.pdf"`);
    res.send(pdf);
  } catch (e) {
    console.error("[portal] pdf presupuesto:", e.message);
    if (!res.headersSent) res.status(500).json({ ok: false, msg: "No se pudo generar el PDF.", imprimible: true });
  }
});

/** Firmar un consentimiento pendiente desde el portal: se abre la misma página de firma */
router.post("/estetica/consentimiento/:id(\\d+)/firmar", limiterPortal, sesionPortal, async (req, res) => {
  try {
    const [[reg]] = await pool.query(
      "SELECT * FROM estetica_registros WHERE id = ? AND tipo = 'consentimiento' AND activo = 1", [req.params.id]);
    const { leerDatos } = require("./esteticaDatos");
    if (!reg || !req.portal.ids.includes(reg.paciente_id)) return res.status(404).json({ ok: false, msg: "Consentimiento no encontrado." });
    if (leerDatos(reg.datos).firmado) return res.status(400).json({ ok: false, msg: "Este consentimiento ya está firmado." });
    const { url } = await require("./esteticaPublico").crearEnlace({
      clinicaId: reg.clinica_id, pacienteId: reg.paciente_id, registroId: reg.id, tipo: "firma", usuarioId: null });
    res.json({ ok: true, data: { ruta: new URL(url).pathname } });
  } catch (e) {
    console.error("[portal] firmar:", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo abrir el consentimiento." });
  }
});

module.exports = router;
module.exports.asegurarTabla = asegurarTabla;
module.exports.asegurarTablasExtra = asegurarTablasExtra;

// Auto-migrate: índice + carga única del conteo con quienes ya habían entrado antes
module.exports.prepararPortal = async () => {
  await asegurarIndicePortal();
  await asegurarTablasExtra();
  await pool.query("CREATE TABLE IF NOT EXISTS migraciones_unicas (clave VARCHAR(100) PRIMARY KEY, aplicada_en DATETIME DEFAULT CURRENT_TIMESTAMP)");
  const [m] = await pool.query("INSERT IGNORE INTO migraciones_unicas (clave) VALUES ('portal_uso_inicial_v1')");
  if (!m.affectedRows) return;
  await pool.query(
    `INSERT IGNORE INTO portal_uso (paciente_id, clinica_id, primer_acceso, ultimo_acceso)
     SELECT p.id, p.clinica_id, MIN(i.usado_en), MAX(i.usado_en)
     FROM portal_invitaciones i JOIN pacientes p ON p.id = i.paciente_id
     WHERE i.usado_en IS NOT NULL GROUP BY p.id, p.clinica_id`
  );
  await pool.query(
    `INSERT IGNORE INTO portal_uso (paciente_id, clinica_id, primer_acceso, ultimo_acceso)
     SELECT p.id, p.clinica_id, pp.creado_en, pp.actualizado_en
     FROM portal_pines pp JOIN pacientes p ON ${indicePortal.dni ? "p.dni_norm" : DNI_SQL} = pp.dni`
  );
  await pool.query(
    `INSERT IGNORE INTO portal_uso (paciente_id, clinica_id, primer_acceso, ultimo_acceso)
     SELECT p.id, p.clinica_id, MIN(a.usado_en), MAX(a.usado_en)
     FROM portal_accesos a JOIN pacientes p ON ${indicePortal.email ? "p.email_norm" : "LOWER(p.email)"} = a.email
     WHERE a.usado_en IS NOT NULL GROUP BY p.id, p.clinica_id`
  );
};

// Para otras rutas públicas (agendar): devuelve los expedientes del paciente con sesión
// del portal, o [] si no hay sesión válida. Nunca lanza error.
module.exports.marcarCitaApp = async (citaId, pacienteId) => {
  try {
    await asegurarTablasExtra();
    await pool.query("INSERT IGNORE INTO portal_citas_app (cita_id, paciente_id) VALUES (?, ?)", [citaId, pacienteId]);
  } catch (e) {
    console.error("[portal] marcarCitaApp:", e.message);
  }
};

module.exports.esCitaApp = async (citaId) => {
  try {
    await asegurarTablasExtra();
    const [[r]] = await pool.query("SELECT cita_id FROM portal_citas_app WHERE cita_id = ?", [citaId]);
    return !!r;
  } catch {
    return false;
  }
};

module.exports.pacientesDelPortal = async (authHeader) => {
  try {
    const clave = claveSesion();
    if (!clave || !String(authHeader || "").startsWith("Bearer ")) return [];
    const payload = jwt.verify(String(authHeader).slice(7), clave);
    if (payload.tipo !== "portal_paciente") return [];
    return await pacientesDeSesion(payload);
  } catch {
    return [];
  }
};
