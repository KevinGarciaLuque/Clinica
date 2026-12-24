/**
 * routes/notasEvolucion.js — Hoja de evolución  (/api/notas-evolucion)
 *
 * Cuando el paciente vuelve solo para ver cómo sigue (seguimiento), el médico no
 * abre una consulta nueva: escribe una nota con la fecha del día y cómo evoluciona,
 * unida a la consulta original. No cuenta como consulta nueva.
 *
 * Tabla nueva notas_evolucion (CREATE TABLE IF NOT EXISTS); no modifica ninguna existente.
 */
const router = require("express").Router();
const pool   = require("../db");
const auth   = require("../middlewares/auth");
const { negarSiNoPuede } = require("../utils/accesoPacientes");

const LEER     = ["ADMIN", "MEDICO", "PSICOLOGO", "ENFERMERA", "RECEPCIONISTA", "SUPER_ADMIN"];
const ESCRIBIR = ["ADMIN", "MEDICO", "PSICOLOGO", "SUPER_ADMIN"];
const clinicaDe = (req) => (req.user.super ? req.tenant?.clinica_id : req.user.clinica_id);
const FECHA_RE = /^\d{4}-\d{2}-\d{2}(T| )\d{2}:\d{2}(:\d{2})?$/;
// Consultas con tiempo máximo: si la base no responde, se avisa en vez de quedar «Guardando…»
const q = (sql, params, ms = 15000) => pool.query({ sql, timeout: ms }, params);
const VITALES = ["pa", "fc", "fr", "temp", "spo2", "peso", "talla"];

let tabla = null;
function asegurarTabla() {
  if (!tabla) {
    // Primero se pregunta si ya existe (no toma bloqueos); solo si falta se crea
    tabla = pool.query({ sql: "SHOW TABLES LIKE 'notas_evolucion'", timeout: 10000 })
      .then(([t]) => (t.length ? null : pool.query(`
      CREATE TABLE IF NOT EXISTS notas_evolucion (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        clinica_id  INT UNSIGNED NOT NULL,
        paciente_id INT UNSIGNED NOT NULL,
        historia_id INT UNSIGNED NULL,
        cita_id     INT UNSIGNED NULL,
        medico_id   INT UNSIGNED NOT NULL,
        fecha       DATETIME NOT NULL,
        evolucion   TEXT NOT NULL,
        indicaciones TEXT NULL,
        signos      TEXT NULL,
        creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
        actualizado_en DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_ne_paciente (paciente_id, fecha),
        INDEX idx_ne_historia (historia_id),
        INDEX idx_ne_clinica (clinica_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `)))
      .catch((e) => { tabla = null; throw e; });
  }
  return tabla;
}

function limpiarSignos(s) {
  if (!s || typeof s !== "object") return null;
  const out = {};
  for (const k of VITALES) {
    const v = String(s[k] ?? "").trim().slice(0, 20);
    if (v) out[k] = v;
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

function leerFila(r) {
  let signos = {};
  try { signos = r.signos ? (typeof r.signos === "string" ? JSON.parse(r.signos) : r.signos) : {}; } catch { signos = {}; }
  return { ...r, signos };
}

const SELECT = `
  SELECT n.id, n.paciente_id, n.historia_id, n.cita_id, n.medico_id,
         DATE_FORMAT(n.fecha, '%Y-%m-%dT%H:%i:%s') AS fecha,
         n.evolucion, n.indicaciones, n.signos, n.creado_en, n.actualizado_en,
         u.nombres AS med_nombres, u.apellidos AS med_apellidos, u.nombre_display AS med_nombre_display,
         u.sexo AS med_sexo, u.numero_colegiatura AS med_colegiatura, e.nombre AS especialidad
  FROM notas_evolucion n
  JOIN usuarios u ON u.id = n.medico_id
  LEFT JOIN especialidades e ON e.id = u.especialidad_id`;

// GET /api/notas-evolucion?paciente_id=  → notas del paciente (más recientes primero)
router.get("/", auth(...LEER), async (req, res) => {
  try {
    await asegurarTabla();
    const cid = clinicaDe(req);
    const pid = Number(req.query.paciente_id);
    if (!cid || !pid) return res.status(400).json({ ok: false, msg: "Falta paciente_id" });
    if (await negarSiNoPuede(req, res, pid)) return;
    const [rows] = await pool.query(
      `${SELECT} WHERE n.clinica_id = ? AND n.paciente_id = ? ORDER BY n.fecha DESC, n.id DESC LIMIT 500`, [cid, pid]);
    res.json({ ok: true, data: rows.map(leerFila) });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

// Valida paciente / consulta / cita de la clínica
async function validar(cid, { paciente_id, historia_id, cita_id }) {
  const [[p]] = await q("SELECT id FROM pacientes WHERE id=? AND clinica_id=?", [paciente_id, cid]);
  if (!p) return "Paciente no encontrado";
  if (historia_id) {
    const [[h]] = await q("SELECT id FROM historias_clinicas WHERE id=? AND clinica_id=? AND paciente_id=?", [historia_id, cid, paciente_id]);
    if (!h) return "La consulta elegida no es de este paciente";
  }
  if (cita_id) {
    const [[c]] = await q("SELECT id FROM citas WHERE id=? AND clinica_id=? AND paciente_id=?", [cita_id, cid, paciente_id]);
    if (!c) return "La cita no es de este paciente";
  }
  return null;
}

// POST /api/notas-evolucion  { paciente_id, historia_id?, cita_id?, fecha, evolucion, indicaciones?, signos?, completar_cita? }
router.post("/", auth(...ESCRIBIR), async (req, res) => {
  const t0 = Date.now();
  let paso = "inicio";
  const marca = (p) => { paso = p; };
  try {
    marca("tabla");
    await asegurarTabla();
    const cid = clinicaDe(req);
    const paciente_id = Number(req.body.paciente_id);
    const historia_id = Number(req.body.historia_id) || null;
    const cita_id = Number(req.body.cita_id) || null;
    const evolucion = String(req.body.evolucion || "").trim();
    const fecha = String(req.body.fecha || "").trim();
    if (!cid || !paciente_id) return res.status(400).json({ ok: false, msg: "Falta el paciente" });
    if (!evolucion) return res.status(400).json({ ok: false, msg: "Escriba cómo evoluciona el paciente" });
    if (!FECHA_RE.test(fecha)) return res.status(400).json({ ok: false, msg: "Fecha inválida" });
    marca("acceso");
    if (await negarSiNoPuede(req, res, paciente_id)) return;
    marca("validar");
    const err = await validar(cid, { paciente_id, historia_id, cita_id });
    if (err) return res.status(400).json({ ok: false, msg: err });

    marca("guardar");
    const [r] = await q(
      `INSERT INTO notas_evolucion (clinica_id, paciente_id, historia_id, cita_id, medico_id, fecha, evolucion, indicaciones, signos)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [cid, paciente_id, historia_id, cita_id, req.user.id, fecha.replace("T", " "), evolucion.slice(0, 20000),
       String(req.body.indicaciones || "").trim().slice(0, 10000) || null, limpiarSignos(req.body.signos)]);

    marca("leer");
    const [[nota]] = await q(`${SELECT} WHERE n.id = ?`, [r.insertId]);
    res.json({ ok: true, data: leerFila(nota) });
    if (Date.now() - t0 > 3000) console.warn(`[notas-evolucion] guardar tardó ${Date.now() - t0} ms`);

    // Cita de seguimiento atendida: después de responder, para que nunca detenga el guardado
    if (cita_id && req.body.completar_cita) {
      q("UPDATE citas SET estado='COMPLETADA' WHERE id=? AND clinica_id=? AND estado IN ('PENDIENTE','CONFIRMADA','EN_ESPERA','EN_ATENCION')",
        [cita_id, cid], 20000)
        .catch((e) => console.warn(`[notas-evolucion] no se pudo completar la cita ${cita_id}:`, e.message));
    }
  } catch (e) {
    console.error(`[notas-evolucion] error al guardar (paso: ${paso}, ${Date.now() - t0} ms):`, e.message);
    const tiempo = /timeout|timed out/i.test(e.message || "");
    if (!res.headersSent) res.status(500).json({ ok: false, paso, msg: tiempo ? `La base de datos no respondió a tiempo (paso: ${paso}). Intente de nuevo en un momento.` : e.message });
  }
});

async function notaEditable(req, res) {
  await asegurarTabla();
  const [[n]] = await pool.query("SELECT * FROM notas_evolucion WHERE id=? AND clinica_id=?", [req.params.id, clinicaDe(req)]);
  if (!n) { res.status(404).json({ ok: false, msg: "Nota no encontrada" }); return null; }
  const esAdmin = req.user.tipo === "ADMIN" || req.user.super;
  if (!esAdmin && Number(n.medico_id) !== Number(req.user.id)) {
    res.status(403).json({ ok: false, msg: "Solo el médico que escribió la nota puede cambiarla" }); return null;
  }
  return n;
}

// PUT /api/notas-evolucion/:id
router.put("/:id", auth(...ESCRIBIR), async (req, res) => {
  try {
    const n = await notaEditable(req, res);
    if (!n) return;
    const evolucion = req.body.evolucion !== undefined ? String(req.body.evolucion || "").trim() : n.evolucion;
    if (!evolucion) return res.status(400).json({ ok: false, msg: "Escriba cómo evoluciona el paciente" });
    const fecha = req.body.fecha !== undefined ? String(req.body.fecha).trim() : null;
    if (fecha && !FECHA_RE.test(fecha)) return res.status(400).json({ ok: false, msg: "Fecha inválida" });
    const historia_id = req.body.historia_id !== undefined ? (Number(req.body.historia_id) || null) : n.historia_id;
    const err = await validar(clinicaDe(req), { paciente_id: n.paciente_id, historia_id });
    if (err) return res.status(400).json({ ok: false, msg: err });
    await pool.query(
      `UPDATE notas_evolucion SET evolucion=?, indicaciones=?, signos=?, historia_id=?, fecha=COALESCE(?, fecha) WHERE id=?`,
      [evolucion.slice(0, 20000),
       req.body.indicaciones !== undefined ? (String(req.body.indicaciones || "").trim().slice(0, 10000) || null) : n.indicaciones,
       req.body.signos !== undefined ? limpiarSignos(req.body.signos) : n.signos,
       historia_id, fecha ? fecha.replace("T", " ") : null, n.id]);
    const [[nota]] = await pool.query(`${SELECT} WHERE n.id = ?`, [n.id]);
    res.json({ ok: true, data: leerFila(nota) });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

// DELETE /api/notas-evolucion/:id
router.delete("/:id", auth(...ESCRIBIR), async (req, res) => {
  try {
    const n = await notaEditable(req, res);
    if (!n) return;
    await pool.query("DELETE FROM notas_evolucion WHERE id=?", [n.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

module.exports = router;
module.exports.asegurarTabla = asegurarTabla;
