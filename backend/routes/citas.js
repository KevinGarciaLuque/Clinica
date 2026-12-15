const router = require("express").Router();
const pool = require("../db");
const { DIA_SQL, RANGO_SQL } = require("../utils/rangoDias");
const auth = require("../middlewares/auth");
const { restringido, negarSiNoPuede } = require("../utils/accesoPacientes");
const { marcarVideo, citasConVideo } = require("./videoconsultas");
const gcal = require("../utils/googleCalendar");
const { ausenciasEnFecha, ausenteTodoElDia, turnoBloqueado } = require("../utils/ausencias");
const { filtroSucursal, contextoSucursal, sucursalParaGuardar, sucursalPorHorario, nombrarPrincipal } = require("../utils/sucursales");

async function obtenerTZ(clinicaId) {
  const [[tzRow]] = await pool.query(
    "SELECT valor FROM clinica_config WHERE clinica_id=? AND clave='zona_horaria'",
    [clinicaId]
  );
  return tzRow?.valor || "America/Tegucigalpa";
}

// Garantiza usuarios.nombre_display (migración 067) — se auto-aplica en caliente.
let nombreDisplayColReady = false;
async function ensureNombreDisplayColumn() {
  if (nombreDisplayColReady) return;
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM usuarios LIKE 'nombre_display'");
    if (!cols.length) await pool.query("ALTER TABLE usuarios ADD COLUMN nombre_display VARCHAR(150) NULL AFTER apellidos");
    nombreDisplayColReady = true;
  } catch (e) { console.error("ensureNombreDisplayColumn:", e.message); }
}

// ──────────────────────────────────────────────
// GET /api/citas/slots?medico_id=X&fecha=YYYY-MM-DD
// Slots libres de un médico en un día (usa horarios_medico)
// ──────────────────────────────────────────────
router.get("/slots", auth(), async (req, res) => {
  try {
    const clinicaId = req.user.clinica_id;
    const { medico_id, fecha } = req.query;
    if (!medico_id || !fecha) {
      return res.status(400).json({ ok: false, msg: "medico_id y fecha son obligatorios" });
    }

    // Leer zona horaria de la clínica (o defecto: Honduras)
    const [[tzRow]] = await pool.query(
      "SELECT valor FROM clinica_config WHERE clinica_id=? AND clave='zona_horaria'",
      [clinicaId]
    );
    const tz = tzRow?.valor || "America/Tegucigalpa";

    // Determinar día de semana en la zona horaria de la clínica (sin depender del servidor)
    // Usamos T12:00:00Z para que noon-UTC sea siempre el mismo día en cualquier TZ de ±11h
    const nombreDia = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" })
      .format(new Date(fecha + "T12:00:00Z"));
    const WD_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const diaJS    = WD_MAP[nombreDia];           // 0=Dom, 1=Lun, ... 6=Sab
    const diaLunes = diaJS === 0 ? 6 : diaJS - 1; // 0=Lun, ..., 6=Dom

    // Con sucursales: solo los bloques de la sucursal elegida (o los de "todas las sucursales")
    const ctxSuc = await contextoSucursal(req);
    const sucSlots = ctxSuc.multiple ? (Number(req.query.sucursal_id) || ctxSuc.unica) : null;
    const [horarios] = await pool.query(
      `SELECT hora_inicio, hora_fin, slot_minutos, sucursal_id FROM horarios_medico
       WHERE medico_id=? AND clinica_id=? AND dia_semana=? AND activo=1
       ${sucSlots ? "AND (sucursal_id IS NULL OR sucursal_id = ?)" : ""}`,
      sucSlots ? [medico_id, clinicaId, diaLunes, sucSlots] : [medico_id, clinicaId, diaLunes]
    );
    if (!horarios.length) return res.json({ ok: true, data: [] });

    // Ausencias del médico ese día (vacaciones / permiso / incapacidad…)
    const ausencias = await ausenciasEnFecha(medico_id, clinicaId, fecha);
    if (ausenteTodoElDia(ausencias)) return res.json({ ok: true, data: [] });

    const [ocupadasDb] = await pool.query(
      `SELECT inicio, fin FROM citas
       WHERE clinica_id=? AND medico_id=? AND ${DIA_SQL("inicio")}
         AND estado IN ('PENDIENTE','CONFIRMADA','EN_ESPERA','EN_ATENCION')`,
      [clinicaId, medico_id, fecha, fecha]
    );

    // Bloques ocupados por reuniones/eventos en el Google Calendar del médico (si está conectado)
    let ocupadasGoogle = [];
    try {
      const freebusy = await gcal.consultarFreeBusy(
        medico_id, `${fecha}T00:00:00`, `${fecha}T23:59:59`, tz
      );
      ocupadasGoogle = freebusy.map(b => ({ inicio: b.inicio, fin: b.fin }));
    } catch (e) {
      console.error("[citas/slots] error consultando Google freebusy:", e.message);
    }
    const ocupadas = [...ocupadasDb, ...ocupadasGoogle];

    // Formatea Date como ISO local (sin 'Z') para que el frontend lo trate como hora local
    const toLocalISO = d => {
      const p = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    };

    const slots = [];
    for (const h of horarios) {
      let cursor = new Date(`${fecha}T${h.hora_inicio}`);
      const fin  = new Date(`${fecha}T${h.hora_fin}`);
      while (cursor < fin) {
        const slotFin = new Date(cursor.getTime() + h.slot_minutos * 60000);
        const hhmmIni = cursor.toTimeString().slice(0, 5);
        const hhmmFin = slotFin.toTimeString().slice(0, 5);
        const ocup = ocupadas.some(
          c => new Date(c.inicio) < slotFin && new Date(c.fin) > cursor
        );
        if (!ocup && !turnoBloqueado(ausencias, hhmmIni, hhmmFin)) {
          slots.push({
            inicio: toLocalISO(cursor),
            fin:    toLocalISO(slotFin),
            label:  `${hhmmIni} - ${hhmmFin}`,
            sucursal_id: h.sucursal_id || null,
          });
        }
        cursor = slotFin;
      }
    }
    res.json({ ok: true, data: slots });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// GET /api/citas/google-externos?desde=&hasta=&medico_id=
// Eventos del Google Calendar de los médicos que NO son citas de Medic-KG,
// para mostrarlos en la agenda como bloques externos (solo lectura).
// ──────────────────────────────────────────────
router.get("/google-externos", auth("ADMIN", "MEDICO", "PSICOLOGO", "RECEPCIONISTA", "ENFERMERA", "SUPER_ADMIN"), async (req, res) => {
  try {
    const clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId) return res.json({ ok: true, data: [] });
    const { desde, hasta, medico_id } = req.query;
    if (!desde || !hasta) return res.status(400).json({ ok: false, msg: "desde y hasta obligatorios" });

    let medicos;
    if (medico_id) {
      medicos = [{ id: Number(medico_id) }];
    } else {
      const [rows] = await pool.query(
        "SELECT id FROM usuarios WHERE clinica_id=? AND tipo IN ('MEDICO','PSICOLOGO') AND activo=1",
        [clinicaId]
      );
      medicos = rows;
    }

    // IDs de eventos que YA son citas nuestras → no duplicarlos
    const [propias] = await pool.query(
      `SELECT google_event_id FROM citas
       WHERE clinica_id=? AND google_event_id IS NOT NULL
         AND ${RANGO_SQL("inicio")}`,
      [clinicaId, desde, hasta]
    );
    const setPropias = new Set(propias.map(p => p.google_event_id));

    const [nombresRows] = await pool.query(
      "SELECT id, nombres, apellidos FROM usuarios WHERE clinica_id=?",
      [clinicaId]
    );
    const nombreDe = new Map(nombresRows.map(r => [r.id, `${r.nombres} ${r.apellidos}`.trim()]));

    const out = [];
    for (const m of medicos) {
      let evs = [];
      try {
        evs = await gcal.listarEventos(m.id, `${desde}T00:00:00Z`, `${hasta}T23:59:59Z`);
      } catch (e) {
        console.error(`[google-externos] médico ${m.id}:`, e.message);
      }
      for (const e of evs) {
        if (setPropias.has(e.id)) continue;
        out.push({ ...e, medico_id: m.id, medico_nombre: nombreDe.get(m.id) || "" });
      }
    }
    res.json({ ok: true, data: out });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// GET /api/citas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD&medico_id=
// ──────────────────────────────────────────────
router.get("/", auth("ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA","SUPER_ADMIN"), async (req, res) => {
  try {
    const clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId) return res.status(400).json({ ok: false, msg: "Falta clinica_id" });
    await ensureNombreDisplayColumn();
    await contextoSucursal(req); // garantiza la tabla de sucursales

    const { desde, hasta, medico_id, paciente_id, estado } = req.query;
    let sql = `SELECT c.id,
                      DATE_FORMAT(c.inicio, '%Y-%m-%dT%H:%i:%s') AS inicio,
                      DATE_FORMAT(c.fin,    '%Y-%m-%dT%H:%i:%s') AS fin,
                      c.estado, c.tipo_consulta, c.motivo, c.canal,
                      c.paciente_id, c.medico_id,
                      p.nombres AS paciente_nombres, p.apellidos AS paciente_apellidos,
                      p.telefono AS paciente_tel, p.dni AS paciente_dni, p.email AS paciente_email,
                      p.fecha_nacimiento AS paciente_fecha_nac,
                      p.ciudad AS paciente_ciudad,
                      p.departamento AS paciente_departamento,
                      p.foto_perfil AS paciente_foto_perfil,
                      u.nombres AS medico_nombres, u.apellidos AS medico_apellidos,
                      u.nombre_display AS medico_nombre_display, u.sexo AS medico_sexo,
                      e.nombre AS especialidad,
                      c.sucursal_id, s.nombre AS sucursal_nombre
               FROM citas c
               JOIN pacientes p ON p.id = c.paciente_id
               JOIN usuarios  u ON u.id = c.medico_id
               LEFT JOIN especialidades e ON e.id = u.especialidad_id
               LEFT JOIN sucursales s ON s.id = c.sucursal_id
               WHERE c.clinica_id = ?`;
    const params = [clinicaId];
    // Sucursal elegida arriba (sin efecto si la clínica tiene una sola sede).
    // Con paciente_id se muestran todas: es el historial del paciente.
    if (!paciente_id) {
      const fs = await filtroSucursal(req, "c.sucursal_id");
      sql += fs.sql; params.push(...fs.params);
    }

    if (desde)      { sql += " AND c.inicio >= ?";      params.push(desde); }
    if (hasta)      { sql += " AND c.inicio <= ?";      params.push(hasta + " 23:59:59"); }
    if (medico_id)  { sql += " AND c.medico_id = ?";   params.push(medico_id); }
    if (paciente_id){ sql += " AND c.paciente_id = ?"; params.push(paciente_id); }
    // Modo «Cada médico sus pacientes»: el médico ve su propia agenda; el historial
    // de citas de un paciente suyo se ve completo.
    if (await restringido(req)) {
      if (paciente_id) { if (await negarSiNoPuede(req, res, paciente_id)) return; }
      else { sql += " AND c.medico_id = ?"; params.push(req.user.id); }
    }
    if (estado)     { sql += " AND c.estado = ?";      params.push(estado); }

    // El calendario siempre pide un rango de fechas acotado (día/mes) — ahí el
    // límite solo es una red de seguridad y puede ser alto. Sin rango (llamada
    // sin acotar) se mantiene un límite bajo para no traer la tabla completa.
    const limite = (desde && hasta) ? 2000 : 500;
    sql += ` ORDER BY c.inicio ASC LIMIT ${limite}`;
    const [rows] = await pool.query(sql, params);
    // Videoconsultas (tabla aparte): se marca cada cita con es_video
    const conVideo = await citasConVideo(rows.map((r) => r.id));
    for (const r of rows) r.es_video = conVideo.has(r.id) ? 1 : 0;
    await nombrarPrincipal(req, rows);
    res.json({ ok: true, data: rows });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// PATCH /api/citas/:id/estado
// ──────────────────────────────────────────────
router.patch("/:id/estado", auth("ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA","SUPER_ADMIN"), async (req, res) => {
  try {
    let clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId && req.user.super) {
      const [[row]] = await pool.query("SELECT clinica_id FROM citas WHERE id=?", [req.params.id]);
      clinicaId = row?.clinica_id;
    }
    const { estado } = req.body;
    const estadosValidos = ["PENDIENTE","CONFIRMADA","EN_ESPERA","EN_ATENCION","COMPLETADA","CANCELADA","NO_ASISTIO"];
    if (!estadosValidos.includes(estado)) {
      return res.status(400).json({ ok: false, msg: "Estado inválido" });
    }
    const [upd] = await pool.query(
      "UPDATE citas SET estado=? WHERE id=? AND clinica_id=?",
      [estado, req.params.id, clinicaId]
    );
    // Espacio liberado: se ofrece a la lista de espera (en segundo plano)
    if (estado === "CANCELADA" && upd.affectedRows) {
      require("../utils/listaEspera").ofrecerEspacio(Number(req.params.id));
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// PUT /api/citas/:id   → reprogramar (drag & drop)
// ──────────────────────────────────────────────
router.put("/:id", auth("ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA","SUPER_ADMIN"), async (req, res) => {
  try {
    let clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    // SUPER_ADMIN sin tenant: obtener clinica_id de la propia cita
    if (!clinicaId && req.user.super) {
      const [[row]] = await pool.query("SELECT clinica_id FROM citas WHERE id=?", [req.params.id]);
      clinicaId = row?.clinica_id;
    }
    const { inicio, fin, medico_id, tipo_consulta, motivo, canal, notas_internas } = req.body;

    // Anti-solapamiento (excluye la cita actual)
    if (inicio && fin) {
      const mId = medico_id || (await pool.query(
        "SELECT medico_id FROM citas WHERE id=? AND clinica_id=?",
        [req.params.id, clinicaId]
      ))[0][0]?.medico_id;

      const [solap] = await pool.query(
        `SELECT id FROM citas
         WHERE clinica_id=? AND medico_id=? AND id!=?
           AND estado IN ('PENDIENTE','CONFIRMADA','EN_ESPERA','EN_ATENCION')
           AND NOT (fin <= ? OR inicio >= ?)
         LIMIT 1`,
        [clinicaId, mId, req.params.id, inicio, fin]
      );
      if (solap.length) {
        return res.status(409).json({ ok: false, msg: "Horario no disponible (solapamiento)" });
      }
    }

    if (req.body.sucursal_id !== undefined) {
      const suc = await sucursalParaGuardar(req, req.body.sucursal_id);
      if (suc) await pool.query("UPDATE citas SET sucursal_id=? WHERE id=? AND clinica_id=?", [suc, req.params.id, clinicaId]);
    }

    await pool.query(
      `UPDATE citas SET
         inicio=COALESCE(?,inicio), fin=COALESCE(?,fin),
         medico_id=COALESCE(?,medico_id),
         tipo_consulta=COALESCE(?,tipo_consulta),
         motivo=COALESCE(?,motivo),
         canal=COALESCE(?,canal),
         notas_internas=COALESCE(?,notas_internas)
       WHERE id=? AND clinica_id=?`,
      [inicio||null, fin||null, medico_id||null,
       tipo_consulta||null, motivo||null, canal||null, notas_internas||null,
       req.params.id, clinicaId]
    );

    // Reflejar el cambio en el Google Calendar del médico (si la cita tiene evento sincronizado)
    if (inicio || fin) {
      try {
        const [[citaActualizada]] = await pool.query(
          `SELECT c.medico_id, c.google_event_id, c.motivo,
                  DATE_FORMAT(c.inicio, '%Y-%m-%dT%H:%i:%s') AS inicio,
                  DATE_FORMAT(c.fin,    '%Y-%m-%dT%H:%i:%s') AS fin,
                  p.nombres, p.apellidos
           FROM citas c JOIN pacientes p ON p.id = c.paciente_id
           WHERE c.id=? AND c.clinica_id=?`,
          [req.params.id, clinicaId]
        );
        if (citaActualizada?.google_event_id) {
          const tz = await obtenerTZ(clinicaId);
          await gcal.actualizarEvento(citaActualizada.medico_id, citaActualizada.google_event_id, {
            paciente_nombre: `${citaActualizada.nombres} ${citaActualizada.apellidos}`,
            motivo: citaActualizada.motivo,
            inicio: citaActualizada.inicio,
            fin: citaActualizada.fin,
          }, tz);
        }
      } catch (e) {
        console.error("[citas] error actualizando evento de Google Calendar:", e.message);
      }
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// POST /api/citas
// ──────────────────────────────────────────────
router.post("/", auth("ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA","SUPER_ADMIN"), async (req, res) => {
  try {
    const clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId) return res.status(400).json({ ok: false, msg: "Falta clinica_id" });

    const { paciente_id, medico_id, inicio, fin, tipo_consulta, motivo, canal, servicio_id } = req.body;

    if (!paciente_id || !medico_id || !inicio || !fin) {
      return res.status(400).json({ ok: false, msg: "paciente_id, medico_id, inicio, fin son obligatorios" });
    }

    // Validación: evitar solapamientos con citas activas.
    // Con «Atender ahora» (atender_ahora) no se aplica: el paciente ya está ahí y el médico
    // puede atender a dos a la vez (uno en observación, esperando exámenes, etc.).
    const [solap] = req.body.atender_ahora === true ? [[]] : await pool.query(
      `SELECT id FROM citas
       WHERE clinica_id=? AND medico_id=?
         AND estado IN ('PENDIENTE','CONFIRMADA','EN_ESPERA','EN_ATENCION')
         AND NOT (fin <= ? OR inicio >= ?)
       LIMIT 1`,
      [clinicaId, medico_id, inicio, fin]
    );
    if (solap.length > 0) {
      return res.status(409).json({ ok: false, msg: "Horario no disponible (solapamiento)" });
    }

    const [r] = await pool.query(
      `INSERT INTO citas (clinica_id, paciente_id, medico_id, inicio, fin, tipo_consulta, motivo, canal, servicio_id)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [clinicaId, paciente_id, medico_id, inicio, fin,
       tipo_consulta || "CONTROL", motivo || null, canal || "RECEPCION", servicio_id || null]
    );

    // Sucursal: la elegida en el formulario, si no la del horario del médico, si no la activa
    const sucursalId = await sucursalParaGuardar(
      req, req.body.sucursal_id || await sucursalPorHorario(clinicaId, medico_id, inicio)
    );
    if (sucursalId) await pool.query("UPDATE citas SET sucursal_id=? WHERE id=?", [sucursalId, r.insertId]);

    if (req.body.videoconsulta) {
      try { await marcarVideo(r.insertId, clinicaId, req.user.id); }
      catch (e) { console.error("[citas] no se pudo marcar como videoconsulta:", e.message); }
    }

    // Sincronizar con Google Calendar del médico (si está conectado) — no debe bloquear la creación de la cita
    try {
      const [[paciente]] = await pool.query(
        "SELECT nombres, apellidos FROM pacientes WHERE id=?", [paciente_id]
      );
      const tz = await obtenerTZ(clinicaId);
      const googleEventId = await gcal.crearEvento(medico_id, {
        paciente_nombre: paciente ? `${paciente.nombres} ${paciente.apellidos}` : "Paciente",
        motivo, inicio, fin,
      }, tz);
      if (googleEventId) {
        await pool.query("UPDATE citas SET google_event_id=? WHERE id=?", [googleEventId, r.insertId]);
      }
    } catch (e) {
      console.error("[citas] error sincronizando con Google Calendar:", e.message);
    }

    res.json({ ok: true, id: r.insertId });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// DELETE /api/citas/:id/permanente  → eliminar registro completo
// ⚠️ DEBE IR ANTES de /:id para que Express lo capture correctamente
// ──────────────────────────────────────────────
router.delete("/:id/permanente", auth("ADMIN","MEDICO","PSICOLOGO","SUPER_ADMIN"), async (req, res) => {
  try {
    let clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId && req.user.super) {
      const [[row]] = await pool.query("SELECT clinica_id FROM citas WHERE id=?", [req.params.id]);
      clinicaId = row?.clinica_id;
    }
    const [[citaBorrar]] = await pool.query(
      "SELECT medico_id, google_event_id FROM citas WHERE id=? AND clinica_id=?",
      [req.params.id, clinicaId]
    );

    await pool.query(
      "DELETE FROM citas WHERE id=? AND clinica_id=?",
      [req.params.id, clinicaId]
    );

    if (citaBorrar?.google_event_id) {
      gcal.borrarEvento(citaBorrar.medico_id, citaBorrar.google_event_id)
        .catch(e => console.error("[citas] error borrando evento de Google Calendar:", e.message));
    }

    res.json({ ok: true, msg: "Cita eliminada permanentemente" });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// DELETE /api/citas/:id  → cancelar
// ──────────────────────────────────────────────
router.delete("/:id", auth("ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA","SUPER_ADMIN"), async (req, res) => {
  try {
    let clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId && req.user.super) {
      const [[row]] = await pool.query("SELECT clinica_id FROM citas WHERE id=?", [req.params.id]);
      clinicaId = row?.clinica_id;
    }
    const [[citaCancelar]] = await pool.query(
      "SELECT medico_id, google_event_id FROM citas WHERE id=? AND clinica_id=?",
      [req.params.id, clinicaId]
    );

    const [upd] = await pool.query(
      "UPDATE citas SET estado='CANCELADA' WHERE id=? AND clinica_id=?",
      [req.params.id, clinicaId]
    );
    if (upd.affectedRows) require("../utils/listaEspera").ofrecerEspacio(Number(req.params.id));

    if (citaCancelar?.google_event_id) {
      gcal.borrarEvento(citaCancelar.medico_id, citaCancelar.google_event_id)
        .catch(e => console.error("[citas] error borrando evento de Google Calendar:", e.message));
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

// ──────────────────────────────────────────────
// GET /api/citas/:id/pendientes
// Devuelve el plan de la última consulta + estudios pendientes del paciente
// (para mostrar en la vista Agenda de la siguiente cita)
// ──────────────────────────────────────────────
router.get("/:id/pendientes", auth("ADMIN","MEDICO","PSICOLOGO","ENFERMERA","RECEPCIONISTA","SUPER_ADMIN"), async (req, res) => {
  try {
    let clinicaId = req.user.super ? req.tenant?.clinica_id : req.user.clinica_id;
    if (!clinicaId && req.user.super) {
      const [[row]] = await pool.query("SELECT clinica_id FROM citas WHERE id=?", [req.params.id]);
      clinicaId = row?.clinica_id;
    }

    // Obtener el paciente de esta cita
    const [[cita]] = await pool.query(
      "SELECT paciente_id FROM citas WHERE id=? AND clinica_id=?",
      [req.params.id, clinicaId]
    );
    if (!cita) return res.status(404).json({ ok: false, msg: "Cita no encontrada" });

    const pacienteId = cita.paciente_id;

    // Última historia clínica con plan/indicaciones
    const [[historia]] = await pool.query(
      `SELECT hc.id, hc.plan, hc.creado_en, hc.diagnostico_cie,
              d.descripcion AS diagnostico_desc
       FROM historias_clinicas hc
       LEFT JOIN cie10 d ON d.codigo = hc.diagnostico_cie
       WHERE hc.paciente_id = ? AND hc.clinica_id = ?
       ORDER BY hc.creado_en DESC LIMIT 1`,
      [pacienteId, clinicaId]
    );

    // Estudios pendientes (SOLICITADO) del paciente
    const [estudios] = await pool.query(
      `SELECT es.id, es.tipo, es.descripcion, es.urgente, es.creado_en
       FROM estudios_solicitudes es
       WHERE es.paciente_id = ? AND es.clinica_id = ? AND es.estado = 'SOLICITADO'
       ORDER BY es.urgente DESC, es.creado_en DESC`,
      [pacienteId, clinicaId]
    );

    const hayPendientes = (historia?.plan && historia.plan.trim()) || estudios.length > 0;

    res.json({
      ok: true,
      data: {
        plan:            historia?.plan?.trim() || null,
        diagnostico_cie: historia?.diagnostico_cie || null,
        diagnostico_desc: historia?.diagnostico_desc || null,
        ultima_consulta: historia?.creado_en || null,
        estudios,
        total: (historia?.plan?.trim() ? 1 : 0) + estudios.length,
        hay_pendientes: !!hayPendientes,
      }
    });
  } catch (e) {
    res.status(500).json({ ok: false, msg: e.message });
  }
});

module.exports = router;


