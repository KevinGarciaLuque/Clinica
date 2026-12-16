/**
 * Signos vitales tomados antes de la consulta (pre-clínica).
 * Un registro por paciente y día; la consulta de ese día los trae llenos.
 */
const router = require("express").Router();
const pool = require("../db");
const auth = require("../middlewares/auth");
const { zonaClinica } = require("../utils/zonaHoraria");
const { asegurarEsquema: asegurarAcceso, negarSiNoPuede } = require("../utils/accesoPacientes");
const dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
dayjs.extend(require("dayjs/plugin/timezone"));

const CAMPOS = ["pa", "fc", "fr", "temp", "spo2", "peso", "talla", "pc"];

let listo = null;
function asegurarTabla() {
  if (!listo) {
    listo = pool.query(`
      CREATE TABLE IF NOT EXISTS signos_vitales (
        id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        clinica_id     INT UNSIGNED NOT NULL,
        paciente_id    INT UNSIGNED NOT NULL,
        fecha          DATE NOT NULL,
        datos          TEXT NOT NULL,
        registrado_por INT UNSIGNED NULL,
        registrado_en  DATETIME NOT NULL,
        UNIQUE KEY uq_signos_dia (clinica_id, paciente_id, fecha)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `).catch((e) => { listo = null; throw e; });
  }
  return listo;
}

const ROLES = ["ADMIN", "MEDICO", "ENFERMERA", "RECEPCIONISTA", "SUPER_ADMIN"];

// Comprueba que el paciente sea de la clínica y devuelve la fecha local
async function validar(req, res) {
  const clinicaId = req.tenant?.clinica_id || req.user.clinica_id;
  await asegurarTabla();
  await asegurarAcceso();
  const [[p]] = await pool.query("SELECT id FROM pacientes WHERE id=? AND clinica_id=?", [req.params.pacienteId, clinicaId]);
  if (!p) { res.status(404).json({ ok: false, msg: "Paciente no encontrado" }); return null; }
  if (await negarSiNoPuede(req, res, req.params.pacienteId)) return null;
  const ahora = dayjs().tz(await zonaClinica(clinicaId));
  return { clinicaId, hoy: ahora.format("YYYY-MM-DD"), ahora: ahora.format("YYYY-MM-DD HH:mm:ss") };
}

router.get("/paciente/:pacienteId", auth(...ROLES), async (req, res) => {
  try {
    const ctx = await validar(req, res);
    if (!ctx) return;
    const [rows] = await pool.query(
      `SELECT s.datos, DATE_FORMAT(s.fecha,'%Y-%m-%d') AS fecha, DATE_FORMAT(s.registrado_en,'%H:%i') AS hora,
              CONCAT(u.nombres,' ',u.apellidos) AS por
         FROM signos_vitales s LEFT JOIN usuarios u ON u.id = s.registrado_por
        WHERE s.clinica_id=? AND s.paciente_id=? ORDER BY s.fecha DESC LIMIT 8`,
      [ctx.clinicaId, req.params.pacienteId]
    );
    const historial = rows.map((r) => {
      let datos = {};
      try { datos = JSON.parse(r.datos); } catch { /* registro ilegible */ }
      return { ...r, datos };
    });
    res.json({ ok: true, data: { hoy: historial.find((r) => r.fecha === ctx.hoy) || null, historial } });
  } catch (e) {
    console.error("[signos-vitales]", e.message);
    res.status(500).json({ ok: false, msg: "No se pudieron cargar los signos" });
  }
});

router.post("/paciente/:pacienteId", auth(...ROLES), async (req, res) => {
  try {
    const ctx = await validar(req, res);
    if (!ctx) return;
    const datos = {};
    for (const k of CAMPOS) {
      const v = String(req.body?.[k] ?? "").trim().slice(0, 15);
      if (v) datos[k] = v;
    }
    if (!Object.keys(datos).length) return res.status(400).json({ ok: false, msg: "Escriba al menos un signo" });
    await pool.query(
      `INSERT INTO signos_vitales (clinica_id, paciente_id, fecha, datos, registrado_por, registrado_en)
       VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE datos=VALUES(datos), registrado_por=VALUES(registrado_por), registrado_en=VALUES(registrado_en)`,
      [ctx.clinicaId, req.params.pacienteId, ctx.hoy, JSON.stringify(datos), req.user.id, ctx.ahora]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("[signos-vitales]", e.message);
    res.status(500).json({ ok: false, msg: "No se pudieron guardar los signos" });
  }
});

module.exports = router;
