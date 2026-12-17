/**
 * Recepción con acceso limitado (pre-clínica): solo pacientes, citas, signos
 * vitales y subida de documentos. Se bloquea en el servidor: todo lo que no
 * está en esta lista se niega.
 */
const pool = require("../db");

let listo = null;
function asegurarEsquema() {
  if (!listo) {
    listo = (async () => {
      const [col] = await pool.query("SHOW COLUMNS FROM usuarios LIKE 'acceso_limitado'");
      if (!col.length) await pool.query("ALTER TABLE usuarios ADD COLUMN acceso_limitado TINYINT(1) NULL");
    })().catch((e) => { listo = null; throw e; });
  }
  return listo;
}

const esLimitado = (user) => user?.tipo === "RECEPCIONISTA" && Number(user.acceso_limitado) === 1;

const PERMITIDO = [
  // Sesión, perfil propio y datos generales de la aplicación
  ["*",   /^\/auth(\/.*)?$/],
  ["GET", /^\/clinicas$/],
  ["GET", /^\/clinicas\/\d+$/],
  ["GET", /^\/clinicas\/(modulos|tiene-recepcionista|preferencias|mi-licencia|almacenamiento\/estado)$/],
  ["*",   /^\/soporte(\/.*)?$/],
  ["*",   /^\/novedades(\/.*)?$/],
  ["GET", /^\/(config-sistema|eventos-festivos)(\/.*)?$/],
  ["GET", /^\/resenas\/mis-pendientes$/],
  ["GET", /^\/google\/status$/],
  // Pacientes (registrar y editar, sin borrar ni exportar)
  ["GET",    /^\/pacientes$/],
  ["POST",   /^\/pacientes$/],
  ["GET",    /^\/pacientes\/\d+$/],
  ["PUT",    /^\/pacientes\/\d+$/],
  ["POST",   /^\/pacientes\/\d+\/foto$/],
  ["DELETE", /^\/pacientes\/\d+\/foto$/],
  // Documentos: ver y subir, sin borrar
  ["GET",  /^\/pacientes\/\d+\/documentos(\/por-historia|\/\d+\/view)?$/],
  ["POST", /^\/pacientes\/\d+\/documentos$/],
  // Citas (el resumen de la consulta anterior queda fuera)
  ["GET",    /^\/citas(\/slots|\/google-externos)?$/],
  ["POST",   /^\/citas$/],
  ["PUT",    /^\/citas\/\d+$/],
  ["PATCH",  /^\/citas\/\d+\/estado$/],
  ["DELETE", /^\/citas\/\d+$/],
  ["GET",  /^\/usuarios\/(medicos|especialidades)$/],
  ["GET",  /^\/(catalogos-tipos-cita|ausencias|sucursales|horarios)(\/.*)?$/],
  ["GET",  /^\/dashboard\/sala-espera$/],
  ["GET",  /^\/estadisticas\/asistencia$/],
  ["*",    /^\/(lista-espera|controles|videoconsultas|recordatorios-whatsapp)(\/.*)?$/],
  ["GET",  /^\/recordatorios\/plantillas$/],
  ["POST", /^\/recordatorios\/enviar-manual$/],
  // Signos vitales
  ["*", /^\/signos-vitales(\/.*)?$/],
];

function rutaPermitida(req) {
  const ruta = String(req.originalUrl || "").split("?")[0].replace(/^\/api/, "").replace(/\/+$/, "");
  const metodo = req.method === "HEAD" ? "GET" : req.method;
  return PERMITIDO.some(([m, re]) => (m === "*" || m === metodo) && re.test(ruta));
}

module.exports = { asegurarEsquema, esLimitado, rutaPermitida };
