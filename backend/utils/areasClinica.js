/**
 * utils/areasClinica.js
 * Centros médicos multiespecialidad (opcional; ninguna clínica existente lo usa).
 *
 * - clinica_areas: especialidades que atiende el centro (ids de tipos_clinica).
 *   Al guardarlas se habilitan en la clínica los módulos propios de cada especialidad
 *   (clinica_modulos.extra = 2 marca los que se agregaron por área).
 * - usuarios.area_tipo_id: especialidad del médico dentro del centro. Con ella, el
 *   médico ve los módulos comunes + los de su especialidad, y no los de las demás.
 *   Administración y recepción (sin área) ven todos.
 * Los pacientes siguen siendo compartidos entre los médicos del centro.
 */
const pool = require("../db");

// Módulos que no son de ninguna especialidad en particular
const COMUNES = new Set([
  "dashboard", "pacientes", "citas", "plantillas", "consulta", "historia_clinica", "estudios",
  "recordatorios", "inventario", "chat_ia", "caja", "facturacion", "finanzas", "estadisticas",
  "exportar_pacientes", "admin_usuarios", "admin_horarios", "admin_servicios", "admin_plantillas",
  "documentos_clinicos", "catalogos", "admin_config",
]);
// Lo que cada especialidad necesita aunque su tipo no lo tenga enlazado (mismo criterio que el preset)
const PROPIOS_POR_CLAVE = [
  [["derma", "estetica"], ["ficha_estetica", "galeria_estetica", "presupuestos", "consentimientos_esteticos", "seguimiento_postop", "biopsias_patologia"]],
  [["pedi"], ["curva_crecimiento", "vacunas"]],
  [["psico"], ["consulta_psicologica"]],
  [["dental", "odonto"], ["consulta_odontologica"]],
  [["endocrino"], ["control_seguimiento_dm1", "educacion_diabetes"]],
  [["nutri"], ["nutricion_consulta", "curva_crecimiento"]],
  [["paliativ"], ["escalas_paliativos"]],
  [["nefro"], ["hoja_analitica_nefrologia"]],
];
const HABILITAR_SIEMPRE = ["consulta", "historia_clinica", "estudios"];

let listo = false;
async function asegurarEsquemaAreas() {
  if (listo) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS clinica_areas (
      clinica_id INT UNSIGNED NOT NULL,
      tipo_id    INT UNSIGNED NOT NULL,
      creado_en  DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (clinica_id, tipo_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const [c] = await pool.query("SHOW COLUMNS FROM usuarios LIKE 'area_tipo_id'");
  if (!c.length) await pool.query("ALTER TABLE usuarios ADD COLUMN area_tipo_id INT UNSIGNED NULL");
  const [e] = await pool.query("SHOW COLUMNS FROM clinica_modulos LIKE 'extra'");
  if (!e.length) await pool.query("ALTER TABLE clinica_modulos ADD COLUMN extra TINYINT(1) NULL");
  listo = true;
}

let generalCache = null;
async function modulosDeGeneral() {
  if (generalCache) return generalCache;
  const [r] = await pool.query(
    `SELECT ms.clave FROM tipo_clinica_modulos tcm
     JOIN tipos_clinica t ON t.id = tcm.tipo_id JOIN modulos_sistema ms ON ms.id = tcm.modulo_id
     WHERE t.clave = 'general'`);
  generalCache = new Set(r.map((x) => x.clave));
  setTimeout(() => { generalCache = null; }, 10 * 60 * 1000);
  return generalCache;
}

/** Módulos propios de una especialidad (tipo de clínica), sin los comunes. */
async function propiosDeTipo(tipoId) {
  if (!tipoId) return new Set();
  const [[t]] = await pool.query("SELECT clave FROM tipos_clinica WHERE id=?", [tipoId]);
  if (!t) return new Set();
  const clave = String(t.clave || "").toLowerCase();
  const general = await modulosDeGeneral();
  const [r] = await pool.query(
    `SELECT ms.clave FROM tipo_clinica_modulos tcm JOIN modulos_sistema ms ON ms.id = tcm.modulo_id
     WHERE tcm.tipo_id = ? AND ms.disponible = 1`, [tipoId]);
  const out = new Set(r.map((x) => x.clave).filter((k) => !general.has(k) && !COMUNES.has(k)));
  for (const [claves, mods] of PROPIOS_POR_CLAVE) {
    if (claves.some((c) => clave.includes(c))) mods.forEach((m) => out.add(m));
  }
  return out;
}

/**
 * Especialidades del centro. Con conBase, la especialidad principal de la clínica
 * (su tipo) va primero con es_base = 1, para que sus médicos también la elijan.
 */
async function areasDeClinica(clinicaId, { conBase = false } = {}) {
  await asegurarEsquemaAreas();
  const [r] = await pool.query(
    `SELECT t.id, t.clave, t.nombre, t.icono, t.color, 0 AS es_base FROM clinica_areas ca
     JOIN tipos_clinica t ON t.id = ca.tipo_id WHERE ca.clinica_id = ? ORDER BY t.nombre`, [clinicaId]);
  if (!conBase || !r.length) return r;
  const [[b]] = await pool.query(
    `SELECT t.id, t.clave, t.nombre, t.icono, t.color, 1 AS es_base FROM clinicas c
     JOIN tipos_clinica t ON t.id = c.tipo_id WHERE c.id = ?`, [clinicaId]);
  return b && !r.some((a) => a.id === b.id) ? [b, ...r] : r;
}

/** Guarda las especialidades del centro y habilita los módulos de cada una. */
async function guardarAreas(clinicaId, tipoIds) {
  await asegurarEsquemaAreas();
  const ids = [...new Set((tipoIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const [validos] = ids.length
    ? await pool.query("SELECT id FROM tipos_clinica WHERE id IN (?)", [ids]) : [[]];
  const finales = validos.map((v) => v.id);

  await pool.query("DELETE FROM clinica_areas WHERE clinica_id=?", [clinicaId]);
  if (finales.length) {
    await pool.query("INSERT INTO clinica_areas (clinica_id, tipo_id) VALUES ?", [finales.map((t) => [clinicaId, t])]);
  }

  // Módulos que el centro necesita por sus especialidades
  const necesarios = new Set(finales.length ? HABILITAR_SIEMPRE : []);
  for (const t of finales) (await propiosDeTipo(t)).forEach((m) => necesarios.add(m));
  const [mods] = await pool.query("SELECT id, clave FROM modulos_sistema WHERE disponible=1");
  const porClave = new Map(mods.map((m) => [m.clave, m.id]));

  const [actuales] = await pool.query(
    "SELECT modulo_id, habilitado, extra FROM clinica_modulos WHERE clinica_id=?", [clinicaId]);
  const actual = new Map(actuales.map((a) => [a.modulo_id, a]));

  for (const clave of necesarios) {
    const mid = porClave.get(clave);
    if (!mid) continue;
    const a = actual.get(mid);
    if (a && Number(a.habilitado) === 1) continue; // ya estaba activo: no se toca
    // extra = 2: estaba apagado en la clínica · extra = 3: no tenía ajuste propio
    await pool.query(
      "INSERT INTO clinica_modulos (clinica_id, modulo_id, habilitado, extra) VALUES (?,?,1,?)",
      [clinicaId, mid, a ? 2 : 3]).catch(() => pool.query(
      "UPDATE clinica_modulos SET habilitado=1, extra=2 WHERE clinica_id=? AND modulo_id=?", [clinicaId, mid]));
  }
  // Los que se habían agregado por un área que ya no está, vuelven a como estaban
  for (const a of actuales) {
    const ex = Number(a.extra);
    if (ex !== 2 && ex !== 3) continue;
    const clave = mods.find((m) => m.id === a.modulo_id)?.clave;
    if (clave && !necesarios.has(clave)) {
      if (ex === 3) await pool.query("DELETE FROM clinica_modulos WHERE clinica_id=? AND modulo_id=?", [clinicaId, a.modulo_id]);
      else await pool.query("UPDATE clinica_modulos SET habilitado=0, extra=NULL WHERE clinica_id=? AND modulo_id=?", [clinicaId, a.modulo_id]);
    }
  }
  return areasDeClinica(clinicaId);
}

/**
 * Claves de módulos que este usuario NO debe ver por ser de otra especialidad del centro.
 * Vacío si la clínica no es multiespecialidad o el usuario no tiene área.
 */
async function ocultosParaUsuario(clinicaId, usuarioId, tipoUsuario) {
  if (tipoUsuario === "ADMIN" || tipoUsuario === "SUPER_ADMIN") return new Set();
  await asegurarEsquemaAreas();
  const areas = await areasDeClinica(clinicaId, { conBase: true });
  if (!areas.length) return new Set();
  const [[u]] = await pool.query("SELECT area_tipo_id FROM usuarios WHERE id=?", [usuarioId]);
  if (!u?.area_tipo_id || !areas.some((a) => a.id === Number(u.area_tipo_id))) return new Set();
  const mios = await propiosDeTipo(u.area_tipo_id);
  const ocultos = new Set();
  for (const a of areas) {
    if (a.id === Number(u.area_tipo_id)) continue;
    (await propiosDeTipo(a.id)).forEach((m) => { if (!mios.has(m)) ocultos.add(m); });
  }
  return ocultos;
}

module.exports = { asegurarEsquemaAreas, areasDeClinica, guardarAreas, ocultosParaUsuario, propiosDeTipo };
