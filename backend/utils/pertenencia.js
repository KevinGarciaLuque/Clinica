/**
 * utils/pertenencia.js — Los números de paciente, cita, consulta o médico que llegan en una
 * petición deben ser de la clínica del usuario.
 *
 * Sin esto, una ruta que guarda «cita para el paciente X» sin revisar de quién es X permite
 * usar un paciente de otra clínica y luego ver sus datos. Lo aplica auth() a todas las rutas.
 * Las rutas que reciben archivos leen el cuerpo después: ahí se agrega `exigirPertenencia`.
 */
const pool = require("../db");

const REGLAS = [
  { tabla: "pacientes",          params: ["paciente_id", "pacienteId", "pid"], campos: ["paciente_id", "pacienteId"] },
  { tabla: "citas",              params: ["cita_id", "citaId"],                campos: ["cita_id", "citaId"] },
  { tabla: "historias_clinicas", params: ["historia_id", "historiaId", "hid"], campos: ["historia_id", "historiaId"] },
  { tabla: "usuarios",           params: ["medico_id", "medicoId"],            campos: ["medico_id", "medicoId"] },
];

/** Se convierte el texto a número igual que lo haría la base de datos ("12", "12.0", "1e3", "12abc") */
function aNumero(v) {
  const n = Number(v);
  return Math.round(Number.isNaN(n) ? parseFloat(v) : n);
}

function idsDe(req, regla) {
  const valores = [
    ...regla.params.map((k) => req.params?.[k]),
    ...regla.campos.map((k) => req.body?.[k]),
    ...regla.campos.map((k) => req.query?.[k]),
  ].flat();
  return [...new Set(valores.map(aNumero).filter((n) => Number.isFinite(n) && n > 0))];
}

/** true si algún número de la petición pertenece a OTRA clínica. Los que no existen no se juzgan aquí. */
async function usaDatosDeOtraClinica(req, clinicaId) {
  for (const regla of REGLAS) {
    const ids = idsDe(req, regla);
    if (!ids.length) continue;
    const [filas] = await pool.query(
      `SELECT id FROM ${regla.tabla} WHERE id IN (?) AND clinica_id <> ? LIMIT 1`,
      [ids, clinicaId]
    );
    if (filas.length) {
      console.warn(`[pertenencia] usuario ${req.user?.id} (clínica ${clinicaId}) pidió ${regla.tabla} ${filas[0].id} de otra clínica: ${req.method} ${req.baseUrl}${req.path}`);
      return true;
    }
  }
  return false;
}

const RECHAZO = { ok: false, msg: "No encontrado" };

/** Para después de multer, cuando el cuerpo de la petición recién está disponible */
async function exigirPertenencia(req, res, next) {
  try {
    if (!req.user?.super && req.user?.clinica_id && await usaDatosDeOtraClinica(req, req.user.clinica_id)) {
      return res.status(404).json(RECHAZO);
    }
    next();
  } catch (e) {
    console.error("[pertenencia]", e.message);
    res.status(500).json({ ok: false, msg: "No se pudo verificar el acceso" });
  }
}

module.exports = { usaDatosDeOtraClinica, exigirPertenencia, RECHAZO };
