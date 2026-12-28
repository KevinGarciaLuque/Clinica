/**
 * routes/perinatal.js — Control prenatal: Historia Clínica Perinatal CLAP/SMR – OPS/OMS  (/api/perinatal)
 *
 * Un embarazo por registro (la paciente puede tener varios a lo largo del tiempo). Los datos de
 * cada bloque de la hoja (antecedentes, gestación actual, parto, recién nacido, egreso…) se guardan
 * en `datos` (JSON); los controles prenatales y del puerperio van en su propia tabla.
 *
 *  GET    /paciente/:pid              → embarazos de la paciente con sus controles
 *  POST   /                           → nuevo embarazo { paciente_id, fum?, datos? }
 *  PUT    /:id                        → guardar datos { fum?, datos?, estado? }
 *  DELETE /:id                        → eliminar (autor, ADMIN o SUPER_ADMIN)
 *  POST   /:id/controles              → nuevo control { tipo: PRENATAL|PUERPERIO, fecha, datos }
 *  PUT    /controles/:cid             → editar control
 *  DELETE /controles/:cid             → eliminar control
 *
 * Módulo «control_prenatal»: solo para pacientes de sexo femenino.
 */
const router = require("express").Router();
const pool = require("../db");
const auth = require("../middlewares/auth");
const { requireModulo } = require("../middlewares/moduloPermiso");
const { negarSiNoPuede } = require("../utils/accesoPacientes");

const LEER = ["ADMIN", "MEDICO", "ENFERMERA", "SUPER_ADMIN"];
const ESCRIBIR = ["ADMIN", "MEDICO", "ENFERMERA", "SUPER_ADMIN"];
const modulo = requireModulo("control_prenatal");
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_JSON = 200000;

let listo = null;
function asegurarTablas() {
  if (!listo) {
    listo = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS embarazos (
          id             INT AUTO_INCREMENT PRIMARY KEY,
          clinica_id     INT NOT NULL,
          paciente_id    INT NOT NULL,
          estado         VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
          fum            DATE NULL,
          fpp            DATE NULL,
          datos          LONGTEXT NULL,
          creado_por     INT NULL,
          creado_en      DATETIME DEFAULT CURRENT_TIMESTAMP,
          actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_emb_paciente (clinica_id, paciente_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS embarazo_controles (
          id           INT AUTO_INCREMENT PRIMARY KEY,
          embarazo_id  INT NOT NULL,
          clinica_id   INT NOT NULL,
          tipo         VARCHAR(20) NOT NULL DEFAULT 'PRENATAL',
          fecha        DATE NOT NULL,
          datos        LONGTEXT NULL,
          creado_por   INT NULL,
          creado_en    DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_embc_emb (embarazo_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    })().catch((e) => { listo = null; throw e; });
  }
  return listo;
}

const clinicaDe = (req) => req.tenant?.clinica_id || req.user?.clinica_id;
const leerJson = (t) => { try { return t ? JSON.parse(t) : {}; } catch { return {}; } };
const fecha = (d) => {
  if (!d) return null;
  if (typeof d === "string") return d.slice(0, 10);
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/** Objeto JSON limitado en tamaño, o error */
function datosValidos(v) {
  if (v == null) return { ok: true, texto: null };
  if (typeof v !== "object" || Array.isArray(v)) return { ok: false, msg: "Datos inválidos" };
  const texto = JSON.stringify(v);
  if (texto.length > MAX_JSON) return { ok: false, msg: "Los datos son demasiado grandes" };
  return { ok: true, texto };
}

/** FPP por regla de Naegele (FUM + 280 días) */
function fppDe(fum) {
  if (!FECHA_RE.test(fum || "")) return null;
  const [y, m, d] = fum.split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d + 280));
  return f.toISOString().slice(0, 10);
}

const filaEmbarazo = (e, controles = []) => ({
  id: e.id, paciente_id: e.paciente_id, estado: e.estado, fum: fecha(e.fum), fpp: fecha(e.fpp),
  datos: leerJson(e.datos), creado_por: e.creado_por, creado_en: e.creado_en, actualizado_en: e.actualizado_en,
  controles: controles.map((c) => ({ id: c.id, tipo: c.tipo, fecha: fecha(c.fecha), datos: leerJson(c.datos), creado_por: c.creado_por })),
});

async function pacienteMujer(cid, pid) {
  const [[p]] = await pool.query("SELECT id, sexo FROM pacientes WHERE id = ? AND clinica_id = ?", [pid, cid]);
  if (!p) return "Paciente no encontrada";
  if (p.sexo === "M") return "El control prenatal es solo para pacientes de sexo femenino";
  return null;
}

async function embarazoDe(req, id) {
  const [[e]] = await pool.query("SELECT * FROM embarazos WHERE id = ? AND clinica_id = ?", [id, clinicaDe(req)]);
  return e || null;
}

const puedeBorrar = (req, creadoPor) => req.user.super || req.user.tipo === "ADMIN" || Number(creadoPor) === Number(req.user.id);

router.get("/paciente/:pid", auth(...LEER), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const cid = clinicaDe(req);
    if (await negarSiNoPuede(req, res, req.params.pid)) return;
    const [embs] = await pool.query(
      "SELECT * FROM embarazos WHERE clinica_id = ? AND paciente_id = ? ORDER BY (estado = 'ACTIVO') DESC, creado_en DESC",
      [cid, req.params.pid]);
    const ids = embs.map((e) => e.id);
    const [ctrls] = ids.length
      ? await pool.query("SELECT * FROM embarazo_controles WHERE embarazo_id IN (?) ORDER BY fecha ASC, id ASC", [ids])
      : [[]];
    res.json({ ok: true, data: embs.map((e) => filaEmbarazo(e, ctrls.filter((c) => c.embarazo_id === e.id))) });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

router.post("/", auth(...ESCRIBIR), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const cid = clinicaDe(req);
    const pid = Number(req.body.paciente_id);
    if (!cid || !pid) return res.status(400).json({ ok: false, msg: "Falta la paciente" });
    if (await negarSiNoPuede(req, res, pid)) return;
    const err = await pacienteMujer(cid, pid);
    if (err) return res.status(400).json({ ok: false, msg: err });
    const fum = FECHA_RE.test(req.body.fum || "") ? req.body.fum : null;
    const d = datosValidos(req.body.datos || {});
    if (!d.ok) return res.status(400).json({ ok: false, msg: d.msg });
    const [r] = await pool.query(
      "INSERT INTO embarazos (clinica_id, paciente_id, estado, fum, fpp, datos, creado_por) VALUES (?,?,?,?,?,?,?)",
      [cid, pid, "ACTIVO", fum, fppDe(fum), d.texto, req.user.id]);
    const [[e]] = await pool.query("SELECT * FROM embarazos WHERE id = ?", [r.insertId]);
    res.json({ ok: true, data: filaEmbarazo(e) });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

router.put("/:id", auth(...ESCRIBIR), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const e = await embarazoDe(req, req.params.id);
    if (!e) return res.status(404).json({ ok: false, msg: "Embarazo no encontrado" });
    if (await negarSiNoPuede(req, res, e.paciente_id)) return;
    const sets = [], vals = [];
    if (req.body.fum !== undefined) {
      const fum = FECHA_RE.test(req.body.fum || "") ? req.body.fum : null;
      sets.push("fum = ?", "fpp = ?"); vals.push(fum, fppDe(fum));
    }
    if (req.body.datos !== undefined) {
      const d = datosValidos(req.body.datos);
      if (!d.ok) return res.status(400).json({ ok: false, msg: d.msg });
      sets.push("datos = ?"); vals.push(d.texto);
    }
    if (req.body.estado !== undefined) {
      if (!["ACTIVO", "CERRADO"].includes(req.body.estado)) return res.status(400).json({ ok: false, msg: "Estado inválido" });
      sets.push("estado = ?"); vals.push(req.body.estado);
    }
    if (sets.length) await pool.query(`UPDATE embarazos SET ${sets.join(", ")} WHERE id = ?`, [...vals, e.id]);
    const [[n]] = await pool.query("SELECT * FROM embarazos WHERE id = ?", [e.id]);
    const [ctrls] = await pool.query("SELECT * FROM embarazo_controles WHERE embarazo_id = ? ORDER BY fecha ASC, id ASC", [e.id]);
    res.json({ ok: true, data: filaEmbarazo(n, ctrls) });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

router.delete("/:id", auth(...ESCRIBIR), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const e = await embarazoDe(req, req.params.id);
    if (!e) return res.status(404).json({ ok: false, msg: "Embarazo no encontrado" });
    if (!puedeBorrar(req, e.creado_por)) return res.status(403).json({ ok: false, msg: "Solo quien lo registró o el administrador puede eliminarlo" });
    await pool.query("DELETE FROM embarazo_controles WHERE embarazo_id = ?", [e.id]);
    await pool.query("DELETE FROM embarazos WHERE id = ?", [e.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

router.post("/:id/controles", auth(...ESCRIBIR), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const e = await embarazoDe(req, req.params.id);
    if (!e) return res.status(404).json({ ok: false, msg: "Embarazo no encontrado" });
    if (await negarSiNoPuede(req, res, e.paciente_id)) return;
    const tipo = req.body.tipo === "PUERPERIO" ? "PUERPERIO" : "PRENATAL";
    if (!FECHA_RE.test(req.body.fecha || "")) return res.status(400).json({ ok: false, msg: "Fecha inválida" });
    const d = datosValidos(req.body.datos || {});
    if (!d.ok) return res.status(400).json({ ok: false, msg: d.msg });
    const [r] = await pool.query(
      "INSERT INTO embarazo_controles (embarazo_id, clinica_id, tipo, fecha, datos, creado_por) VALUES (?,?,?,?,?,?)",
      [e.id, e.clinica_id, tipo, req.body.fecha, d.texto, req.user.id]);
    res.json({ ok: true, id: r.insertId });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

async function controlDe(req, cid) {
  const [[c]] = await pool.query(
    `SELECT c.*, e.paciente_id FROM embarazo_controles c JOIN embarazos e ON e.id = c.embarazo_id
     WHERE c.id = ? AND c.clinica_id = ? AND e.clinica_id = c.clinica_id`, [cid, clinicaDe(req)]);
  return c || null;
}

router.put("/controles/:cid", auth(...ESCRIBIR), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const c = await controlDe(req, req.params.cid);
    if (!c) return res.status(404).json({ ok: false, msg: "Control no encontrado" });
    if (await negarSiNoPuede(req, res, c.paciente_id)) return;
    if (!FECHA_RE.test(req.body.fecha || "")) return res.status(400).json({ ok: false, msg: "Fecha inválida" });
    const d = datosValidos(req.body.datos || {});
    if (!d.ok) return res.status(400).json({ ok: false, msg: d.msg });
    await pool.query("UPDATE embarazo_controles SET fecha = ?, datos = ? WHERE id = ?", [req.body.fecha, d.texto, c.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

router.delete("/controles/:cid", auth(...ESCRIBIR), modulo, async (req, res) => {
  try {
    await asegurarTablas();
    const c = await controlDe(req, req.params.cid);
    if (!c) return res.status(404).json({ ok: false, msg: "Control no encontrado" });
    if (!puedeBorrar(req, c.creado_por)) return res.status(403).json({ ok: false, msg: "Solo quien lo registró o el administrador puede eliminarlo" });
    await pool.query("DELETE FROM embarazo_controles WHERE id = ?", [c.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, msg: e.message }); }
});

module.exports = router;
module.exports.asegurarTablas = asegurarTablas;
