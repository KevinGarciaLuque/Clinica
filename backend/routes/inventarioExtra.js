/**
 * routes/inventarioExtra.js  (montado en /api/inventario, antes de routes/inventario.js)
 *
 * GET    /resumen                → panel: valor del inventario, agotados, bajo stock, por vencer, movimiento del mes
 * GET    /kits                   → kits por procedimiento con sus productos
 * POST   /kits                   → crear kit { nombre, descripcion, items: [{ item_id, cantidad }] }
 * PUT    /kits/:id               → editar kit
 * DELETE /kits/:id               → quitar kit (se desactiva)
 * GET    /consumos?historia_id=&cita_id=&paciente_id=  → lo usado en una consulta
 * POST   /consumos               → registrar lo usado { paciente_id, historia_id?, cita_id?, item_id, cantidad, lote_id? }
 *                                  o un kit completo { ..., kit_id }
 * DELETE /consumos/:id           → quitar (devuelve el producto al stock y a su lote)
 */
const router = require("express").Router();
const pool = require("../db");
const auth = require("../middlewares/auth");
const { asegurarInventarioPro, descontar, devolver, avisarBajoStock, r2 } = require("../utils/inventarioUtil");

const clinicaOf = (req) => (req.user.super ? req.tenant?.clinica_id : req.user.clinica_id);
const ROLES_USO = ["SUPER_ADMIN", "ADMIN", "MEDICO", "ENFERMERA", "PSICOLOGO"];

// ── Panel de resumen ──────────────────────────────────────────────────────────
router.get("/resumen", auth(), async (req, res) => {
  try {
    const cid = clinicaOf(req);
    if (!cid) return res.json({ ok: true, data: null });
    await asegurarInventarioPro();
    const [[t]] = await pool.query(
      `SELECT COUNT(*) AS productos,
              SUM(stock_actual <= 0) AS agotados,
              SUM(stock_actual > 0 AND stock_minimo > 0 AND stock_actual <= stock_minimo) AS bajo,
              COALESCE(SUM(GREATEST(stock_actual,0) * COALESCE(precio_costo,0)),0) AS valor_costo,
              COALESCE(SUM(GREATEST(stock_actual,0) * COALESCE(precio_venta,0)),0) AS valor_venta,
              SUM(precio_costo IS NULL OR precio_costo = 0) AS sin_costo
       FROM inventario_items WHERE clinica_id = ? AND activo = 1`, [cid]);
    const [[v]] = await pool.query(
      `SELECT SUM(l.vence < CURDATE()) AS vencidos,
              SUM(l.vence >= CURDATE() AND l.vence <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)) AS por_vencer
       FROM inventario_lotes l JOIN inventario_items i ON i.id = l.item_id AND i.activo = 1
       WHERE l.clinica_id = ? AND l.cantidad > 0 AND l.vence IS NOT NULL`, [cid]);
    // Movimiento del mes: entradas (compras/reposición) y salidas (consumo), valorizadas al costo.
    // Las devoluciones por corrección no cuentan como compra.
    const [[m]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN m.tipo='ENTRADA' AND (m.motivo IS NULL OR m.motivo NOT LIKE 'Devuelto%') THEN m.cantidad * COALESCE(i.precio_costo,0) END),0) AS entradas_valor,
              COALESCE(SUM(CASE WHEN m.tipo='SALIDA' AND (m.motivo IS NULL OR m.motivo NOT LIKE 'Baja por vencimiento%') THEN m.cantidad * COALESCE(i.precio_costo,0) END),0) AS salidas_valor,
              COALESCE(SUM(CASE WHEN m.tipo='SALIDA' AND m.motivo LIKE 'Baja por vencimiento%' THEN m.cantidad * COALESCE(i.precio_costo,0) END),0) AS bajas_valor,
              COUNT(DISTINCT CASE WHEN m.tipo='SALIDA' AND (m.motivo IS NULL OR m.motivo NOT LIKE 'Baja por vencimiento%') THEN m.item_id END) AS productos_usados
       FROM inventario_movimientos m JOIN inventario_items i ON i.id = m.item_id
       WHERE m.clinica_id = ? AND m.creado_en >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`, [cid]);
    const [top] = await pool.query(
      `SELECT i.id, i.nombre, i.unidad_medida, SUM(m.cantidad) AS cantidad
       FROM inventario_movimientos m JOIN inventario_items i ON i.id = m.item_id
       WHERE m.clinica_id = ? AND m.tipo = 'SALIDA' AND m.creado_en >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
         AND (m.motivo IS NULL OR m.motivo NOT LIKE 'Baja por vencimiento%')
       GROUP BY i.id ORDER BY cantidad DESC LIMIT 5`, [cid]);
    const n = (x) => Number(x || 0);
    res.json({
      ok: true,
      data: {
        productos: n(t.productos), agotados: n(t.agotados), bajo: n(t.bajo), sin_costo: n(t.sin_costo),
        valor_costo: r2(t.valor_costo), valor_venta: r2(t.valor_venta),
        vencidos: n(v.vencidos), por_vencer: n(v.por_vencer),
        entradas_mes: r2(m.entradas_valor), consumo_mes: r2(m.salidas_valor), bajas_vencidos_mes: r2(m.bajas_valor), productos_usados_mes: n(m.productos_usados),
        mas_usados: top.map((x) => ({ ...x, cantidad: Number(x.cantidad) })),
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ── Kits por procedimiento ────────────────────────────────────────────────────
async function kitsDe(cid, soloId = null) {
  const [kits] = await pool.query(
    `SELECT id, nombre, descripcion FROM inventario_kits WHERE clinica_id = ? AND activo = 1 ${soloId ? "AND id = ?" : ""} ORDER BY nombre`,
    soloId ? [cid, soloId] : [cid]);
  if (!kits.length) return [];
  const [items] = await pool.query(
    `SELECT k.kit_id, k.item_id, k.cantidad, i.nombre, i.unidad_medida, i.stock_actual, i.activo
     FROM inventario_kit_items k JOIN inventario_items i ON i.id = k.item_id
     WHERE k.kit_id IN (?) ORDER BY k.id`, [kits.map((k) => k.id)]);
  return kits.map((k) => ({
    ...k,
    items: items.filter((x) => x.kit_id === k.id).map((x) => ({ ...x, cantidad: Number(x.cantidad), stock_actual: Number(x.stock_actual) })),
  }));
}

function itemsValidos(lista) {
  return (Array.isArray(lista) ? lista : [])
    .map((x) => ({ item_id: Number(x.item_id) || 0, cantidad: r2(x.cantidad) }))
    .filter((x) => x.item_id && x.cantidad > 0)
    .slice(0, 40);
}

router.get("/kits", auth(), async (req, res) => {
  try {
    const cid = clinicaOf(req);
    if (!cid) return res.json({ ok: true, data: [] });
    await asegurarInventarioPro();
    res.json({ ok: true, data: await kitsDe(cid) });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

async function guardarKit(req, res, id = null) {
  const cid = clinicaOf(req);
  const nombre = String(req.body?.nombre || "").trim().slice(0, 150);
  const items = itemsValidos(req.body?.items);
  if (!nombre) return res.status(400).json({ ok: false, msg: "Ponga un nombre al kit" });
  if (!items.length) return res.status(400).json({ ok: false, msg: "Agregue al menos un producto al kit" });
  await asegurarInventarioPro();
  const [propios] = await pool.query("SELECT id FROM inventario_items WHERE clinica_id = ? AND id IN (?)", [cid, items.map((x) => x.item_id)]);
  const ok = new Set(propios.map((x) => x.id));
  const finales = items.filter((x) => ok.has(x.item_id));
  if (!finales.length) return res.status(400).json({ ok: false, msg: "Los productos no son de esta clínica" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let kitId = id;
    if (id) {
      const [u] = await conn.query("UPDATE inventario_kits SET nombre = ?, descripcion = ? WHERE id = ? AND clinica_id = ? AND activo = 1",
        [nombre, String(req.body?.descripcion || "").trim().slice(0, 300) || null, id, cid]);
      if (!u.affectedRows) { await conn.rollback(); return res.status(404).json({ ok: false, msg: "Kit no encontrado" }); }
      await conn.query("DELETE FROM inventario_kit_items WHERE kit_id = ?", [id]);
    } else {
      const [r] = await conn.query("INSERT INTO inventario_kits (clinica_id, nombre, descripcion) VALUES (?,?,?)",
        [cid, nombre, String(req.body?.descripcion || "").trim().slice(0, 300) || null]);
      kitId = r.insertId;
    }
    await conn.query("INSERT INTO inventario_kit_items (kit_id, item_id, cantidad) VALUES ?", [finales.map((x) => [kitId, x.item_id, x.cantidad])]);
    await conn.commit();
    res.status(id ? 200 : 201).json({ ok: true, id: kitId });
  } catch (e) {
    await conn.rollback().catch(() => {});
    res.status(500).json({ ok: false, msg: e.message });
  } finally {
    conn.release();
  }
}

router.post("/kits", auth("SUPER_ADMIN", "ADMIN", "MEDICO"), (req, res) => guardarKit(req, res).catch((e) => res.status(500).json({ ok: false, msg: e.message })));
router.put("/kits/:id", auth("SUPER_ADMIN", "ADMIN", "MEDICO"), (req, res) => guardarKit(req, res, Number(req.params.id)).catch((e) => res.status(500).json({ ok: false, msg: e.message })));
router.delete("/kits/:id", auth("SUPER_ADMIN", "ADMIN", "MEDICO"), async (req, res) => {
  try {
    await asegurarInventarioPro();
    const [u] = await pool.query("UPDATE inventario_kits SET activo = 0 WHERE id = ? AND clinica_id = ?", [req.params.id, clinicaOf(req)]);
    if (!u.affectedRows) return res.status(404).json({ ok: false, msg: "Kit no encontrado" });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ── Lo usado en la consulta ───────────────────────────────────────────────────
/** Condición para "esta consulta": por historia y, mientras no exista, por cita del paciente. */
function filtroConsulta({ historiaId, citaId, pacienteId }) {
  if (historiaId && citaId) return ["(c.historia_id = ? OR (c.historia_id IS NULL AND c.cita_id = ? AND c.paciente_id = ?))", [historiaId, citaId, pacienteId]];
  if (historiaId) return ["c.historia_id = ?", [historiaId]];
  if (citaId) return ["c.cita_id = ? AND c.paciente_id = ?", [citaId, pacienteId]];
  return null;
}

async function listaConsumos(cid, q) {
  const f = filtroConsulta(q);
  if (!f) return [];
  const [rows] = await pool.query(
    `SELECT c.id, c.item_id, c.lote_id, c.kit_id, c.cantidad, c.creado_en, i.nombre, i.unidad_medida, i.precio_venta,
            l.lote, DATE_FORMAT(l.vence,'%Y-%m-%d') AS vence, k.nombre AS kit, u.nombres AS usu_nombres, u.apellidos AS usu_apellidos
     FROM inventario_consumos c
     JOIN inventario_items i ON i.id = c.item_id
     LEFT JOIN inventario_lotes l ON l.id = c.lote_id
     LEFT JOIN inventario_kits k ON k.id = c.kit_id
     LEFT JOIN usuarios u ON u.id = c.usuario_id
     WHERE c.clinica_id = ? AND ${f[0]}
     ORDER BY c.id`, [cid, ...f[1]]);
  return rows.map((r) => ({ ...r, cantidad: Number(r.cantidad) }));
}

const paramsConsulta = (src) => ({
  historiaId: Number(src.historia_id) || null,
  citaId: Number(src.cita_id) || null,
  pacienteId: Number(src.paciente_id) || null,
});

router.get("/consumos", auth(), async (req, res) => {
  try {
    const cid = clinicaOf(req);
    if (!cid) return res.json({ ok: true, data: [] });
    await asegurarInventarioPro();
    res.json({ ok: true, data: await listaConsumos(cid, paramsConsulta(req.query)) });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

router.post("/consumos", auth(...ROLES_USO), async (req, res) => {
  const cid = clinicaOf(req);
  const q = paramsConsulta(req.body || {});
  if (!cid || !q.pacienteId) return res.status(400).json({ ok: false, msg: "Falta el paciente" });
  if (!q.historiaId && !q.citaId) return res.status(400).json({ ok: false, msg: "Escriba algo en la consulta para poder anotar lo usado" });
  try { await asegurarInventarioPro(); } catch (e) { return res.status(500).json({ ok: false, msg: e.message }); }

  // Validar paciente / historia de esta clínica
  const [[pac]] = await pool.query("SELECT id, nombres, apellidos FROM pacientes WHERE id = ? AND clinica_id = ?", [q.pacienteId, cid]);
  if (!pac) return res.status(404).json({ ok: false, msg: "Paciente no encontrado" });
  if (q.historiaId) {
    const [[h]] = await pool.query("SELECT id FROM historias_clinicas WHERE id = ? AND clinica_id = ? AND paciente_id = ?", [q.historiaId, cid, pac.id]);
    if (!h) return res.status(404).json({ ok: false, msg: "Consulta no encontrada" });
  }

  if (q.citaId) {
    const [[ct]] = await pool.query("SELECT id FROM citas WHERE id = ? AND clinica_id = ? AND paciente_id = ?", [q.citaId, cid, pac.id]);
    if (!ct) q.citaId = null;
    if (!q.historiaId && !q.citaId) return res.status(404).json({ ok: false, msg: "Cita no encontrada" });
  }

  // Qué se descuenta: un producto o un kit
  const kitId = Number(req.body.kit_id) || null;
  let lineas;
  if (kitId) {
    const [kit] = await kitsDe(cid, kitId);
    if (!kit) return res.status(404).json({ ok: false, msg: "Kit no encontrado" });
    const veces = Math.max(1, Math.min(Number(req.body.veces) || 1, 50));
    lineas = kit.items.filter((x) => x.activo).map((x) => ({ item_id: x.item_id, cantidad: r2(x.cantidad * veces), lote_id: null, kit_id: kit.id, kitNombre: kit.nombre }));
    if (!lineas.length) return res.status(400).json({ ok: false, msg: "El kit no tiene productos activos" });
  } else {
    const cantidad = r2(req.body.cantidad);
    if (!(Number(req.body.item_id) > 0) || !(cantidad > 0)) return res.status(400).json({ ok: false, msg: "Elija el producto y la cantidad" });
    lineas = [{ item_id: Number(req.body.item_id), cantidad, lote_id: Number(req.body.lote_id) || null, kit_id: null }];
  }

  const nombrePac = `${pac.nombres || ""} ${pac.apellidos || ""}`.trim();
  const conn = await pool.getConnection();
  const avisos = [];
  const cruces = [];
  try {
    await conn.beginTransaction();
    // Las líneas anotadas antes de que existiera la historia quedan unidas a ella
    if (q.historiaId && q.citaId) {
      await conn.query("UPDATE inventario_consumos SET historia_id = ? WHERE clinica_id = ? AND historia_id IS NULL AND cita_id = ? AND paciente_id = ?",
        [q.historiaId, cid, q.citaId, pac.id]);
    }
    for (const ln of lineas) {
      const r = await descontar(conn, {
        cid, itemId: ln.item_id, cantidad: ln.cantidad, loteId: ln.lote_id, usuarioId: req.user.id,
        motivo: `Usado en consulta${ln.kitNombre ? ` (kit ${ln.kitNombre})` : ""} — ${nombrePac}`,
        referencia: q.historiaId ? `Consulta #${q.historiaId}` : (q.citaId ? `Cita #${q.citaId}` : null),
        pacienteId: pac.id, historiaId: q.historiaId, permitirNegativo: true,
      });
      for (const p of r.partes) {
        await conn.query(
          `INSERT INTO inventario_consumos (clinica_id, paciente_id, historia_id, cita_id, item_id, lote_id, kit_id, cantidad, usuario_id)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          [cid, pac.id, q.historiaId, q.citaId, ln.item_id, p.lote_id, ln.kit_id, p.cantidad, req.user.id]);
      }
      for (const v of r.vencidosUsados) avisos.push(`Ojo: «${r.item.nombre}» salió del lote ${v.lote}, que está vencido. Revise que no se haya aplicado un producto vencido.`);
      if (r.despues < 0) avisos.push(`«${r.item.nombre}» quedó en ${r.despues} ${r.item.unidad_medida}: revise el stock en Inventario.`);
      cruces.push(r);
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback().catch(() => {});
    conn.release();
    return res.status(e.status || 500).json({ ok: false, msg: e.message });
  }
  conn.release();
  for (const r of cruces) avisarBajoStock(cid, r.item, r.antes, r.despues);
  res.status(201).json({ ok: true, avisos, data: await listaConsumos(cid, q) });
});

router.delete("/consumos/:id", auth(...ROLES_USO), async (req, res) => {
  const cid = clinicaOf(req);
  try { await asegurarInventarioPro(); } catch (e) { return res.status(500).json({ ok: false, msg: e.message }); }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[c]] = await conn.query(
      `SELECT c.*, p.nombres, p.apellidos FROM inventario_consumos c JOIN pacientes p ON p.id = c.paciente_id
       WHERE c.id = ? AND c.clinica_id = ? FOR UPDATE`, [req.params.id, cid]);
    if (!c) { await conn.rollback(); return res.status(404).json({ ok: false, msg: "No encontrado" }); }
    await devolver(conn, {
      cid, itemId: c.item_id, cantidad: c.cantidad, loteId: c.lote_id, usuarioId: req.user.id,
      motivo: `Devuelto (se quitó de la consulta) — ${`${c.nombres || ""} ${c.apellidos || ""}`.trim()}`,
      referencia: c.historia_id ? `Consulta #${c.historia_id}` : (c.cita_id ? `Cita #${c.cita_id}` : null),
      pacienteId: c.paciente_id, historiaId: c.historia_id,
    });
    await conn.query("DELETE FROM inventario_consumos WHERE id = ?", [c.id]);
    await conn.commit();
    res.json({ ok: true, data: await listaConsumos(cid, { historiaId: c.historia_id, citaId: c.cita_id, pacienteId: c.paciente_id }) });
  } catch (e) {
    await conn.rollback().catch(() => {});
    res.status(500).json({ ok: false, msg: e.message });
  } finally {
    conn.release();
  }
});

module.exports = router;
