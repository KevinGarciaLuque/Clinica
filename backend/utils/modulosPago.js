/**
 * utils/modulosPago.js — Módulos que se cobran aparte.
 *
 * A diferencia del resto, están APAGADOS mientras el SUPER_ADMIN no los active en
 * Permisos (por clínica o por usuario). No van ligados a tipos de clínica ni al
 * preset, así que «reaplicar preset» no los apaga a quien ya los paga.
 */
const pool = require("../db");

const MODULOS_PAGO = ["whatsapp_recordatorios", "app_paciente"];

/** Módulos de pago con su estado para una clínica y (opcional) un usuario */
async function modulosPago(clinicaId, usuarioId = null) {
  const [rows] = await pool.query(
    `SELECT ms.id, ms.id AS modulo_id, ms.clave, ms.nombre, ms.icono, ms.ruta, ms.orden,
            IFNULL(cm.habilitado, 0) AS habilitado_clinica, um.habilitado AS habilitado_usuario
     FROM modulos_sistema ms
     LEFT JOIN clinica_modulos cm ON cm.clinica_id = ? AND cm.modulo_id = ms.id
     LEFT JOIN usuario_modulos um ON um.usuario_id = ? AND um.modulo_id = ms.id
     WHERE ms.clave IN (?) AND ms.disponible = 1
     ORDER BY ms.orden`,
    [clinicaId, usuarioId, MODULOS_PAGO]
  );
  return rows;
}

/** El permiso puesto al usuario manda; si no tiene, el de la clínica */
const activo = (m) => Number(m.habilitado_usuario ?? m.habilitado_clinica) === 1;

function requireModuloPago(clave) {
  return async (req, res, next) => {
    try {
      if (req.user?.super) return next();
      const lista = await modulosPago(req.user?.clinica_id, req.user?.id);
      if (lista.some((m) => m.clave === clave && activo(m))) return next();
      return res.status(403).json({ ok: false, msg: "Esta función no está activada para su clínica.", modulo_bloqueado: true });
    } catch (e) {
      console.error("[requireModuloPago]", e);
      return res.status(500).json({ ok: false, msg: "Error validando permisos de módulo" });
    }
  };
}

module.exports = { MODULOS_PAGO, modulosPago, activo, requireModuloPago };
