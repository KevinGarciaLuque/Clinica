/**
 * utils/accesoPacientes.js
 * Modo «Cada médico sus pacientes» (opcional por clínica, apagado por defecto).
 *
 * Con clinicas.pacientes_por_medico = 1, un MEDICO/PSICOLOGO solo ve los pacientes
 * que le pertenecen: los que él registró (pacientes.medico_id), los que tienen
 * citas o consultas con él, y los que otro médico le compartió.
 * Administración, recepción y enfermería siguen viendo todos.
 * Con el modo apagado (todas las clínicas existentes) nada cambia.
 */
const pool = require("../db");

const ROLES_PRIVADOS = new Set(["MEDICO", "PSICOLOGO"]);
const cache = new Map(); // clinicaId -> { v, t }
const TTL = 30 * 1000;

let esquemaListo = false;
async function asegurarEsquema() {
  if (esquemaListo) return;
  const [c1] = await pool.query("SHOW COLUMNS FROM clinicas LIKE 'pacientes_por_medico'");
  if (!c1.length) await pool.query("ALTER TABLE clinicas ADD COLUMN pacientes_por_medico TINYINT(1) NULL");
  const [c2] = await pool.query("SHOW COLUMNS FROM pacientes LIKE 'medico_id'");
  if (!c2.length) await pool.query("ALTER TABLE pacientes ADD COLUMN medico_id INT UNSIGNED NULL");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS paciente_medicos_compartidos (
      id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      clinica_id  INT UNSIGNED NOT NULL,
      paciente_id INT UNSIGNED NOT NULL,
      medico_id   INT UNSIGNED NOT NULL,
      compartido_por INT UNSIGNED NULL,
      creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_pac_med (paciente_id, medico_id),
      INDEX idx_pmc_medico (medico_id, clinica_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  esquemaListo = true;
}

async function modoPrivado(clinicaId) {
  if (!clinicaId) return false;
  const k = Number(clinicaId);
  const c = cache.get(k);
  if (c && Date.now() - c.t < TTL) return c.v;
  let v = false;
  try {
    await asegurarEsquema();
    const [[r]] = await pool.query("SELECT pacientes_por_medico FROM clinicas WHERE id=?", [k]);
    v = Number(r?.pacientes_por_medico) === 1;
  } catch { v = false; }
  cache.set(k, { v, t: Date.now() });
  return v;
}

function limpiarCache(clinicaId) { cache.delete(Number(clinicaId)); }

function clinicaDe(req) {
  return req.tenant?.clinica_id || req.user?.clinica_id || null;
}

/** ¿Este usuario está restringido a sus propios pacientes? */
async function restringido(req) {
  if (!ROLES_PRIVADOS.has(req.user?.tipo)) return false;
  return modoPrivado(clinicaDe(req));
}

function condicion(alias, medicoId) {
  return {
    sql: ` AND (${alias}.medico_id = ?
       OR EXISTS (SELECT 1 FROM citas ac WHERE ac.paciente_id = ${alias}.id AND ac.medico_id = ?)
       OR EXISTS (SELECT 1 FROM historias_clinicas ah WHERE ah.paciente_id = ${alias}.id AND ah.medico_id = ?)
       OR EXISTS (SELECT 1 FROM paciente_medicos_compartidos am WHERE am.paciente_id = ${alias}.id AND am.medico_id = ?))`,
    params: [medicoId, medicoId, medicoId, medicoId],
  };
}

/**
 * Fragmento SQL (" AND (...)") para limitar una consulta sobre pacientes.
 * alias = alias/tabla de pacientes en la consulta ("p", "pacientes"…).
 */
async function filtroPacientes(req, alias = "p") {
  if (!(await restringido(req))) return { sql: "", params: [] };
  return condicion(alias, req.user.id);
}

/** ¿Puede este usuario ver al paciente? (true siempre fuera del modo privado) */
async function puedeVerPaciente(req, pacienteId) {
  if (!(await restringido(req))) return true;
  const c = condicion("p", req.user.id);
  const [[r]] = await pool.query(
    `SELECT p.id FROM pacientes p WHERE p.id = ? AND p.clinica_id = ?${c.sql} LIMIT 1`,
    [pacienteId, clinicaDe(req), ...c.params]
  );
  return !!r;
}

/** Corta la petición con 403 si el paciente no es del médico. Devuelve true si cortó. */
async function negarSiNoPuede(req, res, pacienteId) {
  if (!pacienteId) return false;
  if (await puedeVerPaciente(req, pacienteId)) return false;
  res.status(403).json({ ok: false, msg: "Este paciente pertenece a otro médico de la clínica.", paciente_ajeno: true });
  return true;
}

module.exports = {
  asegurarEsquema, modoPrivado, limpiarCache, restringido,
  filtroPacientes, puedeVerPaciente, negarSiNoPuede, ROLES_PRIVADOS,
};
