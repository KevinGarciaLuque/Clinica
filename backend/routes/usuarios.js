/**
 * routes/usuarios.js
 * Gestión de usuarios por clínica (médicos, recepcionistas, enfermeras, admins)
 * SUPER_ADMIN puede gestionar usuarios de cualquier clínica
 * ADMIN solo puede gestionar usuarios de su propia clínica
 */

const router = require("express").Router();
const pool   = require("../db");
const argon2 = require("argon2");
const crypto = require("crypto");
const auth   = require("../middlewares/auth");
const { enviarEmail, templateCredenciales } = require("../utils/mailer");
const { urlPublica } = require("../utils/urlPublica");
const { asegurarEsquemaAreas, areasDeClinica } = require("../utils/areasClinica");

// Especialidad del médico dentro de un centro multiespecialidad (solo áreas de esa clínica)
async function areaValida(clinicaId, areaId) {
  if (!areaId) return null;
  const areas = await areasDeClinica(clinicaId, { conBase: true });
  return areas.some((a) => a.id === Number(areaId)) ? Number(areaId) : null;
}

function generarPassword() {
  return crypto.randomBytes(9).toString("base64url");
}

// Garantiza usuarios.nombre_display (migración 067). Se auto-aplica en caliente.
let nombreDisplayColReady = false;
async function ensureNombreDisplayColumn() {
  if (nombreDisplayColReady) return;
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM usuarios LIKE 'nombre_display'");
    if (!cols.length) {
      await pool.query("ALTER TABLE usuarios ADD COLUMN nombre_display VARCHAR(150) NULL AFTER apellidos");
    }
    // Sexo del médico ('F' → "Dra.", 'M' → "Dr."); columna nueva y opcional
    const [colSexo] = await pool.query("SHOW COLUMNS FROM usuarios LIKE 'sexo'");
    if (!colSexo.length) {
      await pool.query("ALTER TABLE usuarios ADD COLUMN sexo ENUM('F','M') NULL");
    }
    nombreDisplayColReady = true;
  } catch (e) {
    console.error("ensureNombreDisplayColumn:", e.message);
  }
}

// Función clínica (solo clínicas de endocrinología): a qué pantalla lo lleva "Consulta".
// NULL = médico normal. Migración 078; también se auto-aplica en caliente.
const FUNCIONES_CLINICA = ["EDUCADOR_DIABETES", "CONTROL_SEGUIMIENTO"];
let funcionColReady = false;
async function ensureFuncionColumn() {
  if (funcionColReady) return;
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM usuarios LIKE 'funcion_clinica'");
    if (!cols.length) {
      await pool.query("ALTER TABLE usuarios ADD COLUMN funcion_clinica VARCHAR(30) NULL");
    }
    funcionColReady = true;
  } catch (e) {
    console.error("ensureFuncionColumn:", e.message);
  }
}

async function esClinicaEndocrinologia(clinicaId) {
  const [[r]] = await pool.query(
    `SELECT tc.clave FROM clinicas c JOIN tipos_clinica tc ON tc.id = c.tipo_id WHERE c.id = ? LIMIT 1`,
    [clinicaId]
  );
  return r?.clave === "endocrinologia";
}

// Deja visible para el usuario solo el módulo que corresponde a su función
// (Educación en Diabetes o Control de Seguimiento). Sin función: vuelve al valor de la clínica.
async function sincronizarModulosFuncion(usuarioId, funcion) {
  try {
    const [mods] = await pool.query(
      "SELECT id, clave FROM modulos_sistema WHERE clave IN ('educacion_diabetes','control_seguimiento_dm1')"
    );
    const edu = mods.find(m => m.clave === "educacion_diabetes")?.id;
    const seg = mods.find(m => m.clave === "control_seguimiento_dm1")?.id;
    if (!edu || !seg) return;
    if (!funcion) {
      await pool.query("DELETE FROM usuario_modulos WHERE usuario_id=? AND modulo_id IN (?,?)", [usuarioId, edu, seg]);
      return;
    }
    const eduOn = funcion === "EDUCADOR_DIABETES" ? 1 : 0;
    await pool.query(
      `INSERT INTO usuario_modulos (usuario_id, modulo_id, habilitado) VALUES (?,?,?),(?,?,?)
       ON DUPLICATE KEY UPDATE habilitado = VALUES(habilitado)`,
      [usuarioId, edu, eduOn, usuarioId, seg, eduOn ? 0 : 1]
    );
  } catch (e) {
    console.error("sincronizarModulosFuncion:", e.message);
  }
}

// GET /api/usuarios/mi-funcion  → función clínica del usuario autenticado
const { asegurarEsquema: asegurarAccesoLimitado } = require("../utils/accesoLimitado");
router.get("/mi-funcion", auth(), async (req, res) => {
  try {
    await ensureFuncionColumn();
    const [[u]] = await pool.query("SELECT funcion_clinica FROM usuarios WHERE id=? LIMIT 1", [req.user.id ?? req.user.uid]);
    res.json({ ok: true, data: { funcion_clinica: u?.funcion_clinica || null } });
  } catch (e) {
    res.json({ ok: true, data: { funcion_clinica: null } });
  }
});

// ──────────────────────────────────────────────
// GET /api/usuarios  → lista de usuarios de la clínica
// ──────────────────────────────────────────────
router.get("/", auth("SUPER_ADMIN","ADMIN","RECEPCIONISTA"), async (req, res) => {
  try {
    const clinicaId = req.user.super
      ? (req.query.clinica_id || req.tenant?.clinica_id)
      : req.user.clinica_id;

    if (!clinicaId) return res.status(400).json({ ok: false, msg: "Falta clinica_id" });

    const { tipo } = req.query;
    await ensureNombreDisplayColumn();
    await ensureFuncionColumn();
    await asegurarEsquemaAreas();
    await asegurarAccesoLimitado();
    let sql = `SELECT u.id, u.nombres, u.apellidos, u.nombre_display, u.sexo, u.email, u.tipo, u.activo, u.funcion_clinica,
                      u.telefono, u.numero_colegiatura, u.firma_url, u.area_tipo_id, u.acceso_limitado,
                      e.nombre AS especialidad, e.id AS especialidad_id,
                      u.creado_en
               FROM usuarios u
               LEFT JOIN especialidades e ON e.id = u.especialidad_id
               WHERE u.clinica_id = ?`;
    const params = [clinicaId];

    if (tipo) { sql += " AND u.tipo = ?"; params.push(tipo); }
    sql += " ORDER BY u.tipo, u.apellidos";

    const [rows] = await pool.query(sql, params);
    res.json({ ok: true, data: rows });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// GET /api/usuarios/especialidades  → catálogo de especialidades
router.get("/especialidades", auth(), async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT id, nombre FROM especialidades ORDER BY nombre");
    res.json({ ok: true, data: rows });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// GET /api/usuarios/medicos  → solo médicos activos (para selects de citas/horarios)
router.get("/medicos", auth(), async (req, res) => {
  try {
    await ensureNombreDisplayColumn();
    const clinicaId = req.user.super
      ? (req.tenant?.clinica_id || req.query.clinica_id)
      : req.user.clinica_id;

    let rows;
    if (!clinicaId && req.user.super) {
      // SUPER_ADMIN sin clínica específica → traer todos los médicos de todas las clínicas
      [rows] = await pool.query(
        `SELECT u.id, u.nombres, u.apellidos, u.nombre_display, u.sexo, u.clinica_id,
                c.nombre AS clinica_nombre,
                e.nombre AS especialidad
         FROM usuarios u
         LEFT JOIN especialidades e ON e.id = u.especialidad_id
         LEFT JOIN clinicas c ON c.id = u.clinica_id
         WHERE u.tipo='MEDICO' AND u.activo=1
         ORDER BY c.nombre, u.apellidos`
      );
    } else {
      if (!clinicaId) return res.json({ ok: true, data: [] });
      [rows] = await pool.query(
        `SELECT u.id, u.nombres, u.apellidos, u.nombre_display, u.sexo, u.clinica_id,
                e.nombre AS especialidad
         FROM usuarios u LEFT JOIN especialidades e ON e.id = u.especialidad_id
         WHERE u.clinica_id=? AND u.tipo='MEDICO' AND u.activo=1
         ORDER BY u.apellidos`,
        [clinicaId]
      );
    }
    res.json({ ok: true, data: rows });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// GET /api/usuarios/:id
router.get("/:id", auth("SUPER_ADMIN","ADMIN"), async (req, res) => {
  try {
    await ensureNombreDisplayColumn();
    await ensureFuncionColumn();
    const clinicaId = req.user.super ? null : req.user.clinica_id;
    await asegurarEsquemaAreas();
    let sql = `SELECT u.id, u.clinica_id, u.nombres, u.apellidos, u.nombre_display, u.sexo, u.email, u.tipo,
                      u.activo, u.funcion_clinica, u.telefono, u.numero_colegiatura, u.firma_url, u.area_tipo_id,
                      e.nombre AS especialidad, e.id AS especialidad_id
               FROM usuarios u LEFT JOIN especialidades e ON e.id = u.especialidad_id
               WHERE u.id=?`;
    const params = [req.params.id];
    if (clinicaId) { sql += " AND u.clinica_id=?"; params.push(clinicaId); }

    const [rows] = await pool.query(sql, params);
    if (!rows.length) return res.status(404).json({ ok: false, msg: "Usuario no encontrado" });
    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// POST /api/usuarios  → crear usuario
router.post("/", auth("SUPER_ADMIN","ADMIN"), async (req, res) => {
  try {
    const clinicaId = req.user.super
      ? (req.body.clinica_id || req.tenant?.clinica_id)
      : req.user.clinica_id;

    if (!clinicaId) return res.status(400).json({ ok: false, msg: "Falta clinica_id" });

    await ensureNombreDisplayColumn();
    const { nombres, apellidos, nombre_display, email, password, tipo,
            especialidad_id, telefono, numero_colegiatura, funcion_clinica, sexo } = req.body;

    if (!nombres || !apellidos || !email || !password || !tipo) {
      return res.status(400).json({ ok: false, msg: "nombres, apellidos, email, password y tipo son obligatorios" });
    }

    const tiposValidos = ["ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA"];
    if (!tiposValidos.includes(tipo)) {
      return res.status(400).json({ ok: false, msg: `tipo inválido. Válidos: ${tiposValidos.join(", ")}` });
    }

    // No permitir que un ADMIN de clínica cree otro SUPER_ADMIN
    if (!req.user.super && tipo === "SUPER_ADMIN") {
      return res.status(403).json({ ok: false, msg: "No puedes crear un SUPER_ADMIN" });
    }

    // Email único por clínica
    const [exist] = await pool.query(
      "SELECT id FROM usuarios WHERE clinica_id=? AND email=?",
      [clinicaId, email]
    );
    if (exist.length) return res.status(409).json({ ok: false, msg: "Email ya registrado en esta clínica" });

    const hash = await argon2.hash(password);

    const [r] = await pool.query(
      `INSERT INTO usuarios
         (clinica_id, nombres, apellidos, nombre_display, email, password_hash, tipo, especialidad_id, telefono, numero_colegiatura)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [clinicaId, nombres, apellidos, (nombre_display && nombre_display.trim()) || null, email, hash, tipo,
       especialidad_id||null, telefono||null, numero_colegiatura||null]
    );

    // Función clínica (solo médicos de clínicas de endocrinología)
    if (FUNCIONES_CLINICA.includes(funcion_clinica) && tipo === "MEDICO" && await esClinicaEndocrinologia(clinicaId)) {
      await ensureFuncionColumn();
      await pool.query("UPDATE usuarios SET funcion_clinica=? WHERE id=?", [funcion_clinica, r.insertId]);
      await sincronizarModulosFuncion(r.insertId, funcion_clinica);
    }

    if (["F", "M"].includes(sexo)) {
      await pool.query("UPDATE usuarios SET sexo=? WHERE id=?", [sexo, r.insertId]);
    }

    if (tipo === "RECEPCIONISTA" && Number(req.body.acceso_limitado) === 1) {
      await asegurarAccesoLimitado();
      await pool.query("UPDATE usuarios SET acceso_limitado=1 WHERE id=?", [r.insertId]);
    }

    if (req.body.area_tipo_id) {
      await asegurarEsquemaAreas();
      const area = await areaValida(clinicaId, req.body.area_tipo_id);
      if (area) await pool.query("UPDATE usuarios SET area_tipo_id=? WHERE id=?", [area, r.insertId]);
    }

    res.status(201).json({ ok: true, id: r.insertId });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// PUT /api/usuarios/:id  → actualizar usuario
router.put("/:id", auth("SUPER_ADMIN","ADMIN"), async (req, res) => {
  try {
    const clinicaId = req.user.super ? null : req.user.clinica_id;

    // Verificar que el usuario pertenece a la clínica del que edita
    const [rows] = await pool.query(
      "SELECT id, clinica_id, tipo FROM usuarios WHERE id=?",
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ ok: false, msg: "Usuario no encontrado" });
    if (clinicaId && rows[0].clinica_id !== clinicaId) {
      return res.status(403).json({ ok: false, msg: "No tienes acceso a este usuario" });
    }
    // Proteger SUPER_ADMIN: nadie puede modificar su tipo ni desactivarlo
    if (rows[0].tipo === "SUPER_ADMIN" && String(rows[0].id) !== String(req.user.uid)) {
      return res.status(403).json({ ok: false, msg: "No se puede modificar un SUPER_ADMIN" });
    }

    await ensureNombreDisplayColumn();
    const { nombres, apellidos, nombre_display, email, password, tipo,
            especialidad_id, telefono, numero_colegiatura, firma_url, activo, funcion_clinica, sexo } = req.body;

    let passwordHash = undefined;
    if (password) {
      passwordHash = await argon2.hash(password);
    }

    // Construir campos dinámicamente para permitir limpiar valores (ej. especialidad_id → null)
    const fields = [];
    const values = [];
    if (nombres      !== undefined) { fields.push("nombres=?");            values.push(nombres || null); }
    if (apellidos    !== undefined) { fields.push("apellidos=?");          values.push(apellidos || null); }
    if (nombre_display !== undefined) { fields.push("nombre_display=?");   values.push((nombre_display && nombre_display.trim()) || null); }
    if (sexo         !== undefined) { fields.push("sexo=?");               values.push(["F", "M"].includes(sexo) ? sexo : null); }
    if (email        !== undefined) { fields.push("email=?");              values.push(email || null); }
    if (passwordHash !== undefined) { fields.push("password_hash=?");      values.push(passwordHash); }
    if (tipo         !== undefined) { fields.push("tipo=?");               values.push(tipo || null); }
    if (especialidad_id !== undefined) { fields.push("especialidad_id=?"); values.push(especialidad_id || null); }
    if (telefono     !== undefined) { fields.push("telefono=?");           values.push(telefono || null); }
    if (numero_colegiatura !== undefined) { fields.push("numero_colegiatura=?"); values.push(numero_colegiatura || null); }
    if (firma_url    !== undefined) { fields.push("firma_url=?");          values.push(firma_url || null); }
    if (activo       !== undefined) { fields.push("activo=?");             values.push(activo); }
    if (req.body.area_tipo_id !== undefined) {
      await asegurarEsquemaAreas();
      fields.push("area_tipo_id=?"); values.push(await areaValida(rows[0].clinica_id, req.body.area_tipo_id));
    }

    // Acceso limitado: solo tiene sentido en recepción
    const tipoNuevo = tipo !== undefined ? tipo : rows[0].tipo;
    if (req.body.acceso_limitado !== undefined || tipoNuevo !== "RECEPCIONISTA") {
      await asegurarAccesoLimitado();
      fields.push("acceso_limitado=?");
      values.push(tipoNuevo === "RECEPCIONISTA" && Number(req.body.acceso_limitado) === 1 ? 1 : null);
    }

    // Función clínica: solo aplica a médicos de clínicas de endocrinología ("" / null = médico normal)
    let funcionFinal;
    if (funcion_clinica !== undefined || (tipo !== undefined && tipo !== "MEDICO")) {
      await ensureFuncionColumn();
      const tipoFinal = tipo !== undefined ? tipo : rows[0].tipo;
      const valida = FUNCIONES_CLINICA.includes(funcion_clinica) && tipoFinal === "MEDICO"
        && await esClinicaEndocrinologia(rows[0].clinica_id);
      funcionFinal = valida ? funcion_clinica : null;
      fields.push("funcion_clinica=?"); values.push(funcionFinal);
    }

    if (!fields.length) return res.json({ ok: true });
    values.push(req.params.id);
    await pool.query(`UPDATE usuarios SET ${fields.join(", ")} WHERE id=?`, values);

    if (funcionFinal !== undefined) await sincronizarModulosFuncion(req.params.id, funcionFinal);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// DELETE /api/usuarios/:id  → eliminar permanentemente (FK en CASCADE)
router.delete("/:id", auth("SUPER_ADMIN","ADMIN"), async (req, res) => {
  try {
    const clinicaId = req.user.super ? null : req.user.clinica_id;

    // Verificar que el usuario pertenece a la clínica del que elimina
    const [rows] = await pool.query("SELECT id, clinica_id, tipo FROM usuarios WHERE id=? LIMIT 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ ok: false, msg: "Usuario no encontrado" });
    if (clinicaId && rows[0].clinica_id !== clinicaId) {
      return res.status(403).json({ ok: false, msg: "No tienes acceso a este usuario" });
    }
    // Evitar que se elimine a sí mismo
    if (rows[0].id === req.user.id) {
      return res.status(400).json({ ok: false, msg: "No puedes eliminarte a ti mismo" });
    }
    // Proteger SUPER_ADMIN: nunca se puede eliminar
    if (rows[0].tipo === "SUPER_ADMIN") {
      return res.status(403).json({ ok: false, msg: "No se puede eliminar un SUPER_ADMIN" });
    }

    await pool.query("DELETE FROM usuarios WHERE id=?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// POST /api/usuarios/:id/reset-password  → admin resetea contraseña
router.post("/:id/reset-password", auth("SUPER_ADMIN","ADMIN"), async (req, res) => {
  try {
    const { nueva_password } = req.body;
    if (!nueva_password || nueva_password.length < 8) {
      return res.status(400).json({ ok: false, msg: "La contraseña debe tener al menos 8 caracteres" });
    }
    const hash = await argon2.hash(nueva_password);
    await pool.query("UPDATE usuarios SET password_hash=? WHERE id=?", [hash, req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// POST /api/usuarios/:id/reenviar-credenciales  (SUPER_ADMIN, ADMIN)
// Genera una contraseña nueva para el usuario y se la envía por correo.
router.post("/:id/reenviar-credenciales", auth("SUPER_ADMIN","ADMIN"), async (req, res) => {
  try {
    const [[usuario]] = await pool.query(
      `SELECT u.id, u.nombres, u.apellidos, u.email, u.tipo, u.clinica_id, c.nombre AS clinica_nombre
       FROM usuarios u
       LEFT JOIN clinicas c ON c.id = u.clinica_id
       WHERE u.id=? LIMIT 1`,
      [req.params.id]
    );
    if (!usuario) return res.status(404).json({ ok: false, msg: "Usuario no encontrado" });
    if (!req.user.super && Number(usuario.clinica_id) !== Number(req.user.clinica_id)) {
      return res.status(403).json({ ok: false, msg: "No autorizado" });
    }
    if (!usuario.email) {
      return res.status(409).json({ ok: false, msg: "Este usuario no tiene correo registrado" });
    }

    const password = generarPassword();
    const hash = await argon2.hash(password);
    await pool.query("UPDATE usuarios SET password_hash=? WHERE id=?", [hash, usuario.id]);

    const frontendUrl = urlPublica();
    await enviarEmail({
      to: usuario.email,
      subject: "Tus credenciales de acceso a Medic-KG",
      html: templateCredenciales({
        nombres: `${usuario.nombres} ${usuario.apellidos}`,
        email: usuario.email,
        password,
        loginUrl: `${frontendUrl}/login`,
        clinicaNombre: usuario.clinica_nombre,
      }),
    });

    res.json({ ok: true, msg: "Credenciales reenviadas" });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

module.exports = router;
