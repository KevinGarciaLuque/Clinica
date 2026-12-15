/**
 * utils/inventarioUtil.js
 * Piezas compartidas del inventario:
 *   - asegurarInventarioPro(): columnas y tablas nuevas (aditivas, opcionales)
 *   - descontar(): salida de stock usando primero el lote que vence antes (FEFO)
 *   - avisarBajoStock(): aviso a la clínica cuando un producto baja del mínimo
 *   - revisarVencimientos(): revisión diaria de lotes por vencer y vencidos (cron)
 */
const pool = require("../db");

let listo = null;
function asegurarInventarioPro() {
  if (!listo) {
    listo = (async () => {
      await require("../routes/inventario").asegurarLotes();
      const [cols] = await pool.query("SHOW COLUMNS FROM inventario_items");
      const tiene = (c) => cols.some((x) => x.Field === c);
      const nuevas = [
        ["precio_venta", "DECIMAL(10,2) NULL"],
        ["presentacion", "VARCHAR(100) NULL"],
        ["ubicacion", "VARCHAR(100) NULL"],
        ["foto_url", "VARCHAR(500) NULL"],
        ["foto_public_id", "VARCHAR(200) NULL"],
      ];
      for (const [c, def] of nuevas) if (!tiene(c)) await pool.query(`ALTER TABLE inventario_items ADD COLUMN ${c} ${def}`);

      const [mcols] = await pool.query("SHOW COLUMNS FROM inventario_movimientos");
      const mt = (c) => mcols.some((x) => x.Field === c);
      if (!mt("paciente_id")) await pool.query("ALTER TABLE inventario_movimientos ADD COLUMN paciente_id INT UNSIGNED NULL");
      if (!mt("historia_id")) await pool.query("ALTER TABLE inventario_movimientos ADD COLUMN historia_id INT UNSIGNED NULL");

      // Lo usado en cada consulta (quién, qué, cuánto, de qué lote)
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inventario_consumos (
          id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          clinica_id  INT UNSIGNED NOT NULL,
          paciente_id INT UNSIGNED NOT NULL,
          historia_id INT UNSIGNED NULL,
          cita_id     INT UNSIGNED NULL,
          item_id     INT UNSIGNED NOT NULL,
          lote_id     INT UNSIGNED NULL,
          kit_id      INT UNSIGNED NULL,
          cantidad    DECIMAL(10,2) NOT NULL,
          usuario_id  INT UNSIGNED NOT NULL,
          creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_cons_hist (clinica_id, historia_id),
          INDEX idx_cons_cita (clinica_id, cita_id),
          INDEX idx_cons_pac  (clinica_id, paciente_id),
          INDEX idx_cons_lote (lote_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

      // Kits por procedimiento (varios productos que se descuentan juntos)
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inventario_kits (
          id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          clinica_id  INT UNSIGNED NOT NULL,
          nombre      VARCHAR(150) NOT NULL,
          descripcion VARCHAR(300) NULL,
          activo      TINYINT(1) DEFAULT 1,
          creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_kit_clinica (clinica_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inventario_kit_items (
          id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          kit_id   INT UNSIGNED NOT NULL,
          item_id  INT UNSIGNED NOT NULL,
          cantidad DECIMAL(10,2) NOT NULL DEFAULT 1,
          INDEX idx_kiti_kit (kit_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

      // Avisos ya enviados (para no repetir el de un mismo lote)
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inventario_avisos (
          id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          clinica_id INT UNSIGNED NOT NULL,
          lote_id    INT UNSIGNED NOT NULL,
          tipo       VARCHAR(20) NOT NULL,
          creado_en  DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_aviso (lote_id, tipo)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    })().catch((e) => { listo = null; throw e; });
  }
  return listo;
}

const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * Saca `cantidad` de un producto dentro de una transacción ya abierta (conn).
 * Si se indica lote, sale de ese lote; si no, de los lotes vigentes que vencen primero.
 * Los lotes vencidos solo se usan si no queda otra cosa, y se informan en vencidosUsados.
 * Lo que no alcanza a cubrirse con lotes sale "sin lote". Deja un movimiento por cada parte.
 * permitirNegativo: en la consulta el producto ya se usó, así que se registra aunque falte stock.
 * Devuelve { item, antes, despues, partes: [{ lote_id, cantidad, mov_id }] }.
 */
async function descontar(conn, { cid, itemId, cantidad, loteId = null, usuarioId, motivo, referencia = null,
  pacienteId = null, historiaId = null, permitirNegativo = false, sinVencidos = false }) {
  const cant = r2(cantidad);
  const [[item]] = await conn.query(
    "SELECT id, nombre, unidad_medida, stock_actual, stock_minimo FROM inventario_items WHERE id = ? AND clinica_id = ? FOR UPDATE",
    [itemId, cid]);
  if (!item) { const e = new Error("Producto no encontrado"); e.status = 404; throw e; }
  const antesTotal = Number(item.stock_actual);
  if (!permitirNegativo && antesTotal < cant) {
    const e = new Error(`Stock insuficiente: quedan ${antesTotal} ${item.unidad_medida}`); e.status = 409; throw e;
  }

  // Reparto entre lotes. Orden: lotes vigentes (el que vence antes primero), luego lo que no tiene
  // lote y, solo si no queda otra cosa, los lotes ya vencidos (con aviso).
  const partes = [];
  const vencidosUsados = [];
  let resta = cant;
  if (loteId) {
    const [[l]] = await conn.query(
      `SELECT id, lote, DATE_FORMAT(vence,'%Y-%m-%d') AS vence, (vence IS NOT NULL AND vence < CURDATE()) AS vencido, cantidad
       FROM inventario_lotes WHERE id = ? AND item_id = ? AND clinica_id = ? FOR UPDATE`, [loteId, item.id, cid]);
    if (l) {
      partes.push({ lote_id: l.id, cantidad: resta });
      if (Number(l.vencido)) vencidosUsados.push({ lote: l.lote, vence: l.vence });
      resta = 0;
    }
  } else {
    const [lotes] = await conn.query(
      `SELECT id, lote, DATE_FORMAT(vence,'%Y-%m-%d') AS vence, (vence IS NOT NULL AND vence < CURDATE()) AS vencido, cantidad
       FROM inventario_lotes WHERE item_id = ? AND clinica_id = ? AND cantidad > 0
       ORDER BY vence IS NULL, vence, id FOR UPDATE`, [item.id, cid]);
    const tomar = (l) => {
      if (resta <= 0) return;
      const toma = Math.min(resta, Number(l.cantidad));
      if (toma <= 0) return;
      partes.push({ lote_id: l.id, cantidad: r2(toma) });
      if (Number(l.vencido)) vencidosUsados.push({ lote: l.lote, vence: l.vence });
      resta = r2(resta - toma);
    };
    lotes.filter((l) => !Number(l.vencido)).forEach(tomar);
    // Unidades del producto que no están en ningún lote
    const enLotes = lotes.reduce((a, l) => a + Number(l.cantidad), 0);
    const sinLote = r2(Math.max(antesTotal - enLotes, 0));
    if (resta > 0 && sinLote > 0) {
      const toma = Math.min(resta, sinLote);
      partes.push({ lote_id: null, cantidad: r2(toma) });
      resta = r2(resta - toma);
    }
    if (!sinVencidos) lotes.filter((l) => Number(l.vencido)).forEach(tomar);
  }
  if (resta > 0) partes.push({ lote_id: null, cantidad: resta });

  let stock = antesTotal;
  for (const p of partes) {
    const antes = stock;
    stock = r2(stock - p.cantidad);
    if (p.lote_id) {
      await conn.query("UPDATE inventario_lotes SET cantidad = GREATEST(cantidad - ?, 0) WHERE id = ?", [p.cantidad, p.lote_id]);
    }
    const [mv] = await conn.query(
      `INSERT INTO inventario_movimientos
         (clinica_id, item_id, usuario_id, tipo, cantidad, stock_antes, stock_despues, motivo, referencia, lote_id, paciente_id, historia_id)
       VALUES (?,?,?,'SALIDA',?,?,?,?,?,?,?,?)`,
      [cid, item.id, usuarioId, p.cantidad, antes, stock, motivo ? String(motivo).slice(0, 300) : null,
       referencia ? String(referencia).slice(0, 150) : null, p.lote_id, pacienteId, historiaId]);
    p.mov_id = mv.insertId;
  }
  await conn.query("UPDATE inventario_items SET stock_actual = ? WHERE id = ?", [stock, item.id]);
  return { item, antes: antesTotal, despues: stock, partes, vencidosUsados };
}

/** Devuelve al stock (y a su lote) lo que se había sacado. */
async function devolver(conn, { cid, itemId, cantidad, loteId = null, usuarioId, motivo, referencia = null, pacienteId = null, historiaId = null }) {
  const cant = r2(cantidad);
  const [[item]] = await conn.query(
    "SELECT id, stock_actual FROM inventario_items WHERE id = ? AND clinica_id = ? FOR UPDATE", [itemId, cid]);
  if (!item) return null;
  const antes = Number(item.stock_actual);
  const despues = r2(antes + cant);
  if (loteId) await conn.query("UPDATE inventario_lotes SET cantidad = cantidad + ? WHERE id = ? AND item_id = ?", [cant, loteId, item.id]);
  await conn.query("UPDATE inventario_items SET stock_actual = ? WHERE id = ?", [despues, item.id]);
  await conn.query(
    `INSERT INTO inventario_movimientos
       (clinica_id, item_id, usuario_id, tipo, cantidad, stock_antes, stock_despues, motivo, referencia, lote_id, paciente_id, historia_id)
     VALUES (?,?,?,'ENTRADA',?,?,?,?,?,?,?,?)`,
    [cid, item.id, usuarioId, cant, antes, despues, motivo ? String(motivo).slice(0, 300) : null,
     referencia ? String(referencia).slice(0, 150) : null, loteId, pacienteId, historiaId]);
  return { antes, despues };
}

/** Quiénes reciben los avisos del inventario: administradores y médicos de la clínica. */
async function destinatarios(cid) {
  const [u] = await pool.query(
    "SELECT id, email, nombres FROM usuarios WHERE clinica_id = ? AND activo = 1 AND tipo IN ('ADMIN','MEDICO')", [cid]);
  return u;
}

async function notificar(cid, { tipo, titulo, mensaje, correo = false, tag, enlace = "/inventario" }) {
  const usuarios = await destinatarios(cid);
  if (!usuarios.length) return 0;
  const sse = require("./sseManager");
  const webPush = require("./webPush");
  // «enlace» lleva al producto desde la campanita (si la columna aún no existe, se guarda sin él)
  await pool.query(
    "INSERT INTO notificaciones_usuario (usuario_id, clinica_id, tipo, mensaje, enlace) VALUES ?",
    [usuarios.map((u) => [u.id, cid, tipo, mensaje.slice(0, 300), enlace])])
    .catch(() => pool.query(
      "INSERT INTO notificaciones_usuario (usuario_id, clinica_id, tipo, mensaje) VALUES ?",
      [usuarios.map((u) => [u.id, cid, tipo, mensaje.slice(0, 300)])]))
    .catch((e) => console.warn("[inventario] notificación:", e.message));
  for (const u of usuarios) sse.notifyUser(u.id, "notificacion_portal", { tipo, mensaje, enlace });
  await webPush.sendToUsers(pool, usuarios.map((u) => u.id), {
    title: titulo, body: mensaje, tag: tag || tipo, data: { tipo, url: enlace },
  }).catch(() => {});
  if (correo) {
    const { enviarEmail } = require("./mailer");
    const { urlPublica } = require("./urlPublica");
    const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    for (const u of usuarios.filter((x) => x.email)) {
      await enviarEmail({
        to: u.email,
        subject: titulo,
        html: `<p>Hola ${esc(u.nombres)},</p><p>${esc(mensaje).replace(/\n/g, "<br>")}</p>
               <p><a href="${urlPublica()}${enlace}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Abrir inventario</a></p>`,
      }).catch((e) => console.warn("[inventario] correo:", e.message));
    }
  }
  return usuarios.length;
}

/**
 * Aviso cuando un producto cruza el stock mínimo (o se agota) con un movimiento.
 * Solo avisa al cruzar la línea, así no se repite con cada salida.
 */
async function avisarBajoStock(cid, item, antes, despues) {
  try {
    const min = Number(item.stock_minimo) || 0;
    const agotado = despues <= 0 && antes > 0;
    const bajo = min > 0 && despues <= min && antes > min;
    if (!agotado && !bajo) return;
    const nombre = item.nombre;
    const unidad = item.unidad_medida || "unidad";
    const mensaje = agotado
      ? `Se agotó «${nombre}» en el inventario. Conviene reponerlo.`
      : `«${nombre}» está en bajo stock: quedan ${despues} ${unidad} (mínimo ${min}).`;
    await notificar(cid, {
      tipo: "INVENTARIO_STOCK",
      titulo: agotado ? "Producto agotado" : "Producto en bajo stock",
      mensaje, tag: `inv_stock_${item.id}`,
      enlace: `/inventario?item=${item.id}&accion=entrada`,
    });
  } catch (e) {
    console.warn("[inventario] aviso de stock:", e.message);
  }
}

/** Revisión diaria: lotes con existencia que vencen en 30 días o ya vencieron (un aviso por lote). */
async function revisarVencimientos() {
  try {
    await asegurarInventarioPro();
  } catch (e) {
    console.error("[inventario] revisión:", e.message);
    return;
  }
  const [clinicas] = await pool.query(
    `SELECT DISTINCT l.clinica_id FROM inventario_lotes l JOIN clinicas c ON c.id = l.clinica_id
     WHERE c.activo = 1 AND l.cantidad > 0 AND l.vence IS NOT NULL AND l.vence <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`);
  for (const { clinica_id: cid } of clinicas) {
    try {
      const [lotes] = await pool.query(
        `SELECT l.id, l.item_id, l.lote, DATE_FORMAT(l.vence,'%d/%m/%Y') AS vence, l.cantidad, DATEDIFF(l.vence, CURDATE()) AS dias,
                i.nombre, i.unidad_medida
         FROM inventario_lotes l JOIN inventario_items i ON i.id = l.item_id
         WHERE l.clinica_id = ? AND l.cantidad > 0 AND l.vence IS NOT NULL AND l.vence <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
         ORDER BY l.vence`, [cid]);
      const nuevos = [];
      for (const l of lotes) {
        const tipo = l.dias < 0 ? "VENCIDO" : "VENCE30";
        const [r] = await pool.query("INSERT IGNORE INTO inventario_avisos (clinica_id, lote_id, tipo) VALUES (?,?,?)", [cid, l.id, tipo]);
        if (r.affectedRows) nuevos.push({ ...l, tipo });
      }
      if (!nuevos.length) continue;
      const vencidos = nuevos.filter((l) => l.tipo === "VENCIDO");
      const porVencer = nuevos.filter((l) => l.tipo === "VENCE30");
      const linea = (l) => `• ${l.nombre} — lote ${l.lote}, ${Number(l.cantidad)} ${l.unidad_medida}, ${l.dias < 0 ? `venció el ${l.vence}` : `vence el ${l.vence} (${l.dias} día${l.dias === 1 ? "" : "s"})`}`;
      const partes = [];
      if (vencidos.length) partes.push(`${vencidos.length} lote${vencidos.length === 1 ? "" : "s"} vencido${vencidos.length === 1 ? "" : "s"}`);
      if (porVencer.length) partes.push(`${porVencer.length} por vencer en los próximos 30 días`);
      const resumen = `Inventario: ${partes.join(" y ")}. ${nuevos.slice(0, 3).map((l) => `${l.nombre} (lote ${l.lote})`).join(", ")}${nuevos.length > 3 ? "…" : ""}`;
      await notificar(cid, {
        tipo: "INVENTARIO_VENCE",
        titulo: vencidos.length ? "Hay productos vencidos en el inventario" : "Productos por vencer en el inventario",
        mensaje: resumen,
        tag: `inv_vence_${cid}`,
        // Un solo producto: abre sus lotes. Varios: abre la lista de vencimientos.
        enlace: new Set(nuevos.map((l) => l.item_id)).size === 1
          ? `/inventario?item=${nuevos[0].item_id}&accion=lotes`
          : "/inventario?vencimientos=1",
      });
      // El correo lleva la lista completa
      const { enviarEmail } = require("./mailer");
      const usuarios = (await destinatarios(cid)).filter((u) => u.email);
      if (usuarios.length) {
        const { urlPublica } = require("./urlPublica");
        const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
        for (const u of usuarios) {
          await enviarEmail({
            to: u.email,
            subject: vencidos.length ? "Productos vencidos en su inventario" : "Productos por vencer en su inventario",
            html: `<p>Hola ${esc(u.nombres)},</p><p>Estos lotes de su inventario necesitan atención:</p>
                   <p>${nuevos.map((l) => esc(linea(l))).join("<br>")}</p>
                   <p>Úselos primero o retírelos si ya vencieron.</p>
                   <p><a href="${urlPublica()}/inventario?vencimientos=1" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Abrir inventario</a></p>`,
          }).catch((e) => console.warn("[inventario] correo vencimientos:", e.message));
        }
      }
      console.log(`📦 [inventario] aviso de vencimientos — clínica ${cid}: ${nuevos.length} lote(s)`);
    } catch (e) {
      console.error(`[inventario] vencimientos clínica ${cid}:`, e.message);
    }
  }
}

module.exports = { asegurarInventarioPro, descontar, devolver, avisarBajoStock, revisarVencimientos, r2 };
