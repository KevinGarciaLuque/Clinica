import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import api from "../../api/api";
import NumeracionRecibos from "../../components/NumeracionRecibos";
import { DEPARTAMENTOS_HONDURAS, MUNICIPIOS_POR_DEPARTAMENTO } from "../../utils/departamentosHonduras";
import { useAuth } from "../../auth/AuthContext";
import { origenPublico } from "../../utils/origenPublico";
import { ZONAS_POR_PAIS, cargarZonaClinica, horaEnZona, fechaEnZona } from "../../utils/zonaClinica";
import SucursalesConfig from "../../components/SucursalesConfig";
import Recordatorios from "../Recordatorios";
import { cargarSucursales } from "../../utils/sucursalActiva";

/** Reloj en vivo de la zona elegida, para comprobar que es la hora correcta */
function RelojZona({ tz }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="d-flex align-items-center gap-2 mt-2 px-2 py-1 rounded-3" style={{ background: "#eef6ff", color: "#0b4a8b", fontSize: ".9rem" }}>
      <i className="bi bi-clock" />
      <span>Hora actual de la clínica: <strong>{horaEnZona(tz)}</strong> <span className="text-muted">({fechaEnZona(tz)})</span></span>
    </div>
  );
}

function pct(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export default function ConfigClinica() {
  const { user, modulos } = useAuth();
  const tieneRecordatorios = modulos.some((m) => m.ruta === "/recordatorios");
  const navigate = useNavigate();
  const clinicaId = user?.clinica_id || import.meta.env.VITE_CLINICA_ID;

  const [clinica, setClinica] = useState(null);
  const [form, setForm] = useState({});
  const [formPerfil, setFormPerfil] = useState({});
  const [servicios, setServicios] = useState([]);
  // ?tab=almacenamiento abre directamente esa pestaña (desde el aviso de espacio)
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get("tab") || "general");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [msg, setMsg] = useState({ tipo: "", texto: "" });

  const [formFactura, setFormFactura] = useState({});
  const [guardandoFactura, setGuardandoFactura] = useState(false);

  const [storage, setStorage] = useState(null);
  const [showEspacioModal, setShowEspacioModal] = useState(false);
  const [gbSolicitados, setGbSolicitados] = useState(10);
  const [solicitandoEspacio, setSolicitandoEspacio] = useState(false);
  const [puedeSucursales, setPuedeSucursales] = useState(false);
  useEffect(() => { cargarSucursales(api).then((d) => setPuedeSucursales(!!d.puede_administrar)); }, []);

  useEffect(() => {
    const cargar = async () => {
      if (!clinicaId) {
        setMsg({ tipo: "danger", texto: "No hay clinica seleccionada" });
        setCargando(false);
        return;
      }

      try {
        const [resClinica, resDetalles, resServicios] = await Promise.all([
          api.get(`/clinicas/${clinicaId}`),
          api.get(`/clinicas/${clinicaId}/detalles`),
          api.get("/catalogos-tipos-cita").catch(() => ({ data: { data: [] } })),
        ]);
        setServicios(resServicios.data?.data || []);

        const data = resClinica.data?.data || {};
        setClinica(data);
        setForm({
          nombre: data.nombre || "",
          email: data.email || "",
          telefono: data.telefono || "",
          direccion: data.direccion || "",
          ciudad: data.ciudad || "",
          pais: data.pais || "HN",
          ruc: data.ruc || "",
          logo_url: data.logo_url || "",
          timezone: data.timezone || "America/Tegucigalpa",
        });

        const cfgMap = {};
        (data.config || []).forEach(r => { cfgMap[r.clave] = r.valor; });
        setFormPerfil({
          perfil_nombre_doctor:   cfgMap.perfil_nombre_doctor   || "",
          perfil_titulo_doctor:   cfgMap.perfil_titulo_doctor   || "",
          perfil_descripcion:     cfgMap.perfil_descripcion     || "",
          perfil_whatsapp:        cfgMap.perfil_whatsapp        || "",
          perfil_instagram:       cfgMap.perfil_instagram       || "",
          perfil_tiktok:          cfgMap.perfil_tiktok          || "",
          perfil_facebook:        cfgMap.perfil_facebook        || "",
          perfil_google_maps:     cfgMap.perfil_google_maps     || "",
          perfil_foto_doctor:     cfgMap.perfil_foto_doctor     || "",
          perfil_color_primario:  cfgMap.perfil_color_primario  || "#213665",
          perfil_agendar_activo:  cfgMap.perfil_agendar_activo  !== undefined ? cfgMap.perfil_agendar_activo : "1",
          perfil_mostrar_directorio: cfgMap.perfil_mostrar_directorio || "0",
          perfil_departamento:    cfgMap.perfil_departamento    || "",
          perfil_municipio:       cfgMap.perfil_municipio       || "",
          whatsapp_cumpleanos_activo: cfgMap.whatsapp_cumpleanos_activo !== undefined ? cfgMap.whatsapp_cumpleanos_activo : "1",
        });

        setFormFactura({
          factura_rtn_clinica:        cfgMap.factura_rtn_clinica        || "",
          factura_cai:                cfgMap.factura_cai                || "",
          factura_establecimiento:    cfgMap.factura_establecimiento    || "001",
          factura_punto_emision:      cfgMap.factura_punto_emision      || "001",
          factura_tipo_documento:     cfgMap.factura_tipo_documento     || "01",
          factura_rango_inicio:       cfgMap.factura_rango_inicio       || "",
          factura_rango_fin:          cfgMap.factura_rango_fin          || "",
          factura_correlativo_actual: cfgMap.factura_correlativo_actual || "",
          factura_fecha_limite_emision: cfgMap.factura_fecha_limite_emision || "",
          factura_isv_porcentaje:     cfgMap.factura_isv_porcentaje     || "15",
          facturacion_medicos_ven_todo: cfgMap.facturacion_medicos_ven_todo || "0",
          recibo_correlativo_sistema: cfgMap.recibo_correlativo_sistema || "0",
          recibo_siguiente:           cfgMap.recibo_siguiente           || "",
        });

        setStorage(resDetalles.data?.data?.almacenamiento || null);
      } catch (e) {
        setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
      } finally {
        setCargando(false);
      }
    };

    cargar();
  }, [clinicaId]);

  const cargarStorage = async () => {
    if (!clinicaId) return;
    try {
      const r = await api.get(`/clinicas/${clinicaId}/detalles`);
      setStorage(r.data?.data?.almacenamiento || null);
    } catch {
      // no-op
    }
  };

  const guardarGeneral = async (e) => {
    e.preventDefault();
    setGuardando(true);
    setMsg({ tipo: "", texto: "" });
    try {
      await api.put(`/clinicas/${clinicaId}`, form);
      cargarZonaClinica(true);
      setMsg({ tipo: "success", texto: "Datos guardados correctamente" });
    } catch (e) {
      setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
    } finally {
      setGuardando(false);
    }
  };

  const subirLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setGuardando(true);
    setMsg({ tipo: "", texto: "" });
    try {
      const formData = new FormData();
      formData.append("logo", file);

      const res = await api.post(`/clinicas/${clinicaId}/upload-logo`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const baseURL = import.meta.env.VITE_API_URL || "http://localhost:5000";
      const logoUrl = `${baseURL}${res.data.logo_url}`;

      setForm((prev) => ({ ...prev, logo_url: logoUrl }));
      setMsg({ tipo: "success", texto: "Logo subido correctamente" });
    } catch (e) {
      setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
    } finally {
      setGuardando(false);
    }
  };

  const subirFotoDoctor = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setGuardandoPerfil(true);
    setMsg({ tipo: "", texto: "" });
    try {
      const formData = new FormData();
      formData.append("foto", file);

      const res = await api.post(`/clinicas/${clinicaId}/upload-foto-doctor`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setFormPerfil((prev) => ({ ...prev, perfil_foto_doctor: res.data.foto_url }));
      setMsg({ tipo: "success", texto: "Foto del doctor actualizada correctamente" });
    } catch (e) {
      setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
    } finally {
      setGuardandoPerfil(false);
    }
  };

  const solicitarMasEspacio = async () => {
    const gb = Number(gbSolicitados || 0);
    if (!Number.isFinite(gb) || gb <= 0) {
      setMsg({ tipo: "danger", texto: "Ingresa una cantidad valida de GB" });
      return;
    }

    setSolicitandoEspacio(true);
    setMsg({ tipo: "", texto: "" });

    const precioGb = Number(storage?.precio_por_gb_lps || 0);
    const total = gb * precioGb;

    try {
      await api.post("/soporte/reportar", {
        asunto: "Solicitud de espacio adicional",
        descripcion:
          `Clinica: ${clinica?.nombre || "N/A"}\n` +
          `Clinica ID: ${clinicaId}\n` +
          `GB solicitados: ${gb}\n` +
          `Precio por GB (LPS): ${precioGb.toFixed(2)}\n` +
          `Total estimado (LPS): ${total.toFixed(2)}\n` +
          `Uso actual: ${storage?.espacio_legible || "N/A"} de ${storage?.cuota_legible || "N/A"} (${Number(storage?.uso_pct || 0).toFixed(1)}%)`,
      });

      setShowEspacioModal(false);
      setMsg({ tipo: "success", texto: "Solicitud enviada correctamente" });
      await cargarStorage();
    } catch (e) {
      setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
    } finally {
      setSolicitandoEspacio(false);
    }
  };

  const guardarPerfil = async (e) => {
    e.preventDefault();
    setGuardandoPerfil(true);
    setMsg({ tipo: "", texto: "" });
    try {
      const config = {};
      Object.entries(formPerfil).forEach(([k, v]) => { config[k] = v || ""; });
      await api.put(`/clinicas/${clinicaId}/config`, { config });
      setMsg({ tipo: "success", texto: "Perfil público guardado correctamente" });
    } catch (e) {
      setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
    } finally {
      setGuardandoPerfil(false);
    }
  };

  const guardarFactura = async (e) => {
    e.preventDefault();
    setGuardandoFactura(true);
    setMsg({ tipo: "", texto: "" });
    try {
      const config = {};
      Object.entries(formFactura).forEach(([k, v]) => { config[k] = v || ""; });
      await api.put(`/clinicas/${clinicaId}/config`, { config });
      setMsg({ tipo: "success", texto: "Configuración de facturación guardada correctamente" });
    } catch (e) {
      setMsg({ tipo: "danger", texto: e.response?.data?.msg || e.message });
    } finally {
      setGuardandoFactura(false);
    }
  };

  const tabsVisibles = [
    { key: "general",       label: "Datos generales",  icon: "bi-building"       },
    { key: "perfil_publico", label: "Perfil público",   icon: "bi-link-45deg"     },
    { key: "facturacion",   label: "Facturación",      icon: "bi-receipt-cutoff" },
    { key: "almacenamiento", label: "Almacenamiento",   icon: "bi-hdd-stack"      },
    ...(tieneRecordatorios ? [{ key: "recordatorios", label: "Recordatorios", icon: "bi-bell" }] : []),
    ...(puedeSucursales ? [{ key: "sucursales", label: "Sucursales", icon: "bi-shop" }] : []),
  ];

  const usoPct = useMemo(() => pct(storage?.uso_pct), [storage]);
  const precioGb = Number(storage?.precio_por_gb_lps || 0);
  const totalEstimado = Number(gbSolicitados || 0) * precioGb;
  const cuotaGb = Number(storage?.cuota_gb || 0);
  const planBaseGb = Math.min(cuotaGb, Number(import.meta.env.VITE_STORAGE_BASE_GB || 25));
  const extraCompradoGb = Math.max(cuotaGb - planBaseGb, 0);
  const extraPctSobreTotal = cuotaGb > 0 ? (extraCompradoGb / cuotaGb) * 100 : 0;
  const usoGb = Number(storage?.espacio_kb || 0) / 1048576;
  const consumoBaseGb = Math.min(usoGb, planBaseGb);
  const consumoExtraGb = extraCompradoGb > 0 ? Math.min(Math.max(usoGb - planBaseGb, 0), extraCompradoGb) : 0;
  const baseUsoPct = planBaseGb > 0 ? pct((consumoBaseGb / planBaseGb) * 100) : 0;
  const extraUsoPct = extraCompradoGb > 0 ? pct((consumoExtraGb / extraCompradoGb) * 100) : 0;

  if (cargando) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border" />
      </div>
    );
  }

  return (
    <div style={{ background: "#f0f2f5", minHeight: "100vh", margin: "-1.5rem", width: "calc(100% + 3rem)" }}>
      <div
        style={{
          background: "linear-gradient(135deg, #1a2744 0%, #243b72 100%)",
          padding: "16px 24px 0",
          boxShadow: "0 2px 12px rgba(0,0,0,.18)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: "rgba(255,255,255,.12)",
              border: "1px solid rgba(255,255,255,.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <i className="bi bi-gear-fill" style={{ color: "#7dd3fc", fontSize: "1rem" }} />
          </div>
          <div>
            <div style={{ color: "#fff", fontWeight: 700, fontSize: "1.05rem" }}>Configuracion de la clinica</div>
            <div style={{ color: "rgba(255,255,255,.5)", fontSize: "0.73rem" }}>{clinica?.nombre}</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 4, overflowX: "auto", scrollbarWidth: "none", whiteSpace: "nowrap" }}>
          {tabsVisibles.map(({ key, label, icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              style={{
                padding: "7px 16px",
                fontSize: "0.82rem",
                fontWeight: 600,
                borderRadius: "8px 8px 0 0",
                border: "none",
                cursor: "pointer",
                background: tab === key ? "#fff" : "rgba(255,255,255,.1)",
                color: tab === key ? "#1a2744" : "rgba(255,255,255,.75)",
                transition: "background .15s",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <i className={`bi ${icon}`} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: "20px 24px" }}>
        {msg.texto && (
          <div
            style={{
              marginBottom: 16,
              padding: "10px 16px",
              borderRadius: 8,
              fontSize: "0.87rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: msg.tipo === "success" ? "#dcfce7" : "#fee2e2",
              color: msg.tipo === "success" ? "#166534" : "#991b1b",
              border: `1px solid ${msg.tipo === "success" ? "#bbf7d0" : "#fecaca"}`,
            }}
          >
            <span>
              <i className={`bi ${msg.tipo === "success" ? "bi-check-circle-fill" : "bi-x-circle-fill"} me-2`} />
              {msg.texto}
            </span>
            <button
              onClick={() => setMsg({ tipo: "", texto: "" })}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.1rem", color: "inherit" }}
            >
              x
            </button>
          </div>
        )}

        {/* Recordatorios trae sus propias tarjetas: va fuera de la tarjeta blanca */}
        {tab === "recordatorios" && tieneRecordatorios && <Recordatorios embebido />}

        <div style={{ background: "#fff", borderRadius: 12, boxShadow: "0 2px 8px rgba(0,0,0,.06)", padding: "24px", display: tab === "recordatorios" ? "none" : undefined }}>
          {tab === "general" && (
            <form onSubmit={guardarGeneral}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">Nombre de la clinica *</label>
                  <input
                    className="form-control"
                    value={form.nombre || ""}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">RUC / NIT / RFC</label>
                  <input className="form-control" value={form.ruc || ""} onChange={(e) => setForm({ ...form, ruc: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Email</label>
                  <input
                    className="form-control"
                    type="email"
                    value={form.email || ""}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Telefono</label>
                  <input
                    className="form-control"
                    value={form.telefono || ""}
                    onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label">Direccion</label>
                  <input
                    className="form-control"
                    value={form.direccion || ""}
                    onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Ciudad</label>
                  <input className="form-control" value={form.ciudad || ""} onChange={(e) => setForm({ ...form, ciudad: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Pais</label>
                  <select
                    className="form-select"
                    value={form.pais || "HN"}
                    onChange={(e) => {
                      const pais = e.target.value;
                      // Al cambiar el país se sugiere su zona horaria (se puede cambiar después)
                      setForm({ ...form, pais, ...(ZONAS_POR_PAIS[pais] ? { timezone: ZONAS_POR_PAIS[pais] } : {}) });
                    }}
                  >
                    {[
                      ["HN", "Honduras"],
                      ["PE", "Peru"],
                      ["CO", "Colombia"],
                      ["MX", "Mexico"],
                      ["EC", "Ecuador"],
                      ["AR", "Argentina"],
                      ["CL", "Chile"],
                      ["VE", "Venezuela"],
                    ].map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Zona horaria</label>
                  <select
                    className="form-select"
                    value={form.timezone || "America/Tegucigalpa"}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  >
                    {[
                      ["America/Tegucigalpa", "Honduras (Tegucigalpa)"],
                      ["America/Guatemala", "Guatemala"],
                      ["America/El_Salvador", "El Salvador"],
                      ["America/Managua", "Nicaragua"],
                      ["America/Costa_Rica", "Costa Rica"],
                      ["America/Panama", "Panama"],
                      ["America/Mexico_City", "Mexico (Ciudad de Mexico)"],
                      ["America/Bogota", "Colombia"],
                      ["America/Lima", "Peru"],
                      ["America/Guayaquil", "Ecuador"],
                      ["America/La_Paz", "Bolivia"],
                      ["America/Santiago", "Chile"],
                      ["America/Argentina/Buenos_Aires", "Argentina"],
                      ["America/Asuncion", "Paraguay"],
                      ["America/Montevideo", "Uruguay"],
                      ["America/Caracas", "Venezuela"],
                      ["America/Santo_Domingo", "Republica Dominicana"],
                      ["America/Sao_Paulo", "Brasil"],
                    ].map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                  <RelojZona tz={form.timezone || "America/Tegucigalpa"} />
                  <div className="form-text">
                    Se usa para calcular "hoy" en citas, recordatorios, cumpleaños, facturación y reportes.
                    Si la hora de arriba no es la correcta, elija otra zona.
                  </div>
                </div>

                <div className="col-12">
                  <label className="form-label">Logo de la clinica</label>
                  <div className="d-flex gap-2 align-items-start">
                    <div className="flex-grow-1">
                      <input
                        className="form-control"
                        placeholder="https://... o sube un archivo"
                        value={form.logo_url || ""}
                        onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                      />
                    </div>
                    <label className="btn btn-outline-primary mb-0" style={{ cursor: "pointer" }}>
                      <i className="bi bi-upload me-1" /> Subir
                      <input type="file" accept="image/*" onChange={subirLogo} style={{ display: "none" }} />
                    </label>
                  </div>
                </div>
              </div>

              <button type="submit" className="btn btn-primary mt-3" disabled={guardando}>
                {guardando ? "Guardando..." : "Guardar cambios"}
              </button>
            </form>
          )}

          {tab === "perfil_publico" && (
            <form onSubmit={guardarPerfil}>
              {/* Link compartible */}
              {clinica?.slug && (
                <div
                  style={{
                    background: "linear-gradient(135deg,#f5f3ff,#ede9fe)",
                    border: "1px solid #c4b5fd",
                    borderRadius: 12,
                    padding: "14px 16px",
                    marginBottom: 20,
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <i className="bi bi-link-45deg" style={{ fontSize: 22, color: "#7c3aed" }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#7c3aed", marginBottom: 2 }}>
                      LINK PÚBLICO DE TU CLÍNICA
                    </div>
                    <div style={{ fontFamily: "monospace", fontSize: 14, color: "#4c1d95", wordBreak: "break-all" }}>
                      {origenPublico()}/p/{clinica.slug}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ background: "#7c3aed", color: "#fff", borderRadius: 8 }}
                    onClick={() => {
                      navigator.clipboard.writeText(`${origenPublico()}/p/${clinica.slug}`);
                      setMsg({ tipo: "success", texto: "Link copiado al portapapeles" });
                    }}
                  >
                    <i className="bi bi-clipboard" /> Copiar
                  </button>
                </div>
              )}

              {/* Vista previa del color */}
              <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 20, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <label className="form-label" style={{ fontWeight: 700 }}>
                    <i className="bi bi-palette me-1" />Color principal de la página
                  </label>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                      type="color"
                      value={formPerfil.perfil_color_primario || "#213665"}
                      onChange={e => setFormPerfil({ ...formPerfil, perfil_color_primario: e.target.value })}
                      style={{ width: 44, height: 38, border: "none", borderRadius: 8, cursor: "pointer", padding: 2 }}
                    />
                    <input
                      className="form-control"
                      style={{ fontFamily: "monospace", maxWidth: 120 }}
                      value={formPerfil.perfil_color_primario || "#213665"}
                      onChange={e => setFormPerfil({ ...formPerfil, perfil_color_primario: e.target.value })}
                      placeholder="#213665"
                    />
                    <div style={{ display: "flex", gap: 6 }}>
                      {["#213665","#7c3aed","#0e7490","#be185d","#15803d","#b45309"].map(c => (
                        <button
                          key={c} type="button"
                          onClick={() => setFormPerfil({ ...formPerfil, perfil_color_primario: c })}
                          title={c}
                          style={{ width: 26, height: 26, borderRadius: 6, border: formPerfil.perfil_color_primario === c ? "3px solid #111" : "2px solid transparent", background: c, cursor: "pointer", flexShrink: 0 }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <div style={{
                  width: 120, height: 56, borderRadius: 12, flexShrink: 0,
                  background: `linear-gradient(135deg, ${formPerfil.perfil_color_primario || "#213665"}, #0a1a3a)`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <span style={{ color: "#fff", fontSize: 11, fontWeight: 700, opacity: .85 }}>Vista previa</span>
                </div>
              </div>

              {/* Switch: Agendar citas */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12,
                padding: "14px 18px", marginBottom: 20,
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <i className="bi bi-calendar2-check me-2" style={{ color: "#213665" }} />
                    Permitir agendar citas
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    Si está desactivado, el botón "Agendar una Cita" no aparecerá en tu perfil público.
                  </div>
                </div>
                {/* Toggle estilo iPhone */}
                <div
                  onClick={() => setFormPerfil({ ...formPerfil, perfil_agendar_activo: formPerfil.perfil_agendar_activo === "1" ? "0" : "1" })}
                  style={{
                    flexShrink: 0, marginLeft: 16,
                    width: 51, height: 31, borderRadius: 31,
                    background: formPerfil.perfil_agendar_activo === "1" ? "#34c759" : "#e5e7eb",
                    position: "relative", cursor: "pointer",
                    transition: "background .25s cubic-bezier(.4,0,.2,1)",
                    boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)",
                  }}
                >
                  <div style={{
                    position: "absolute",
                    top: 2, left: formPerfil.perfil_agendar_activo === "1" ? 22 : 2,
                    width: 27, height: 27, borderRadius: "50%",
                    background: "#fff",
                    boxShadow: "0 2px 6px rgba(0,0,0,.22)",
                    transition: "left .25s cubic-bezier(.4,0,.2,1)",
                  }} />
                </div>
              </div>

              {/* Switch: Mostrar en directorio medickg.com */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12,
                padding: "14px 18px", marginBottom: 20,
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <i className="bi bi-globe2 me-2" style={{ color: "#213665" }} />
                    Mostrar en medickg.com para agendar
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    Tu perfil aparecerá como card en el directorio público "Agenda tu consulta médica" para que nuevos pacientes te encuentren.
                  </div>
                </div>
                <div
                  onClick={() => setFormPerfil({ ...formPerfil, perfil_mostrar_directorio: formPerfil.perfil_mostrar_directorio === "1" ? "0" : "1" })}
                  style={{
                    flexShrink: 0, marginLeft: 16,
                    width: 51, height: 31, borderRadius: 31,
                    background: formPerfil.perfil_mostrar_directorio === "1" ? "#34c759" : "#e5e7eb",
                    position: "relative", cursor: "pointer",
                    transition: "background .25s cubic-bezier(.4,0,.2,1)",
                    boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)",
                  }}
                >
                  <div style={{
                    position: "absolute",
                    top: 2, left: formPerfil.perfil_mostrar_directorio === "1" ? 22 : 2,
                    width: 27, height: 27, borderRadius: "50%",
                    background: "#fff",
                    boxShadow: "0 2px 6px rgba(0,0,0,.22)",
                    transition: "left .25s cubic-bezier(.4,0,.2,1)",
                  }} />
                </div>
              </div>

              {/* Switch: Felicitaciones de cumpleaños por WhatsApp */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12,
                padding: "14px 18px", marginBottom: 20,
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <i className="bi bi-whatsapp me-2" style={{ color: "#25d366" }} />
                    Felicitaciones de cumpleaños por WhatsApp
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    Si está desactivado, el canal WhatsApp no estará disponible al enviar felicitaciones de cumpleaños a pacientes.
                  </div>
                </div>
                <div
                  onClick={() => setFormPerfil({ ...formPerfil, whatsapp_cumpleanos_activo: formPerfil.whatsapp_cumpleanos_activo === "1" ? "0" : "1" })}
                  style={{
                    flexShrink: 0, marginLeft: 16,
                    width: 51, height: 31, borderRadius: 31,
                    background: formPerfil.whatsapp_cumpleanos_activo === "1" ? "#34c759" : "#e5e7eb",
                    position: "relative", cursor: "pointer",
                    transition: "background .25s cubic-bezier(.4,0,.2,1)",
                    boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)",
                  }}
                >
                  <div style={{
                    position: "absolute",
                    top: 2, left: formPerfil.whatsapp_cumpleanos_activo === "1" ? 22 : 2,
                    width: 27, height: 27, borderRadius: "50%",
                    background: "#fff",
                    boxShadow: "0 2px 6px rgba(0,0,0,.22)",
                    transition: "left .25s cubic-bezier(.4,0,.2,1)",
                  }} />
                </div>
              </div>

              <div className="row g-3">
                {/* Foto del doctor */}
                <div className="col-12">
                  <label className="form-label" style={{ fontWeight: 700 }}>
                    <i className="bi bi-person-circle me-1" />Foto del doctor (pública)
                  </label>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <div style={{
                      width: 64, height: 64, borderRadius: "50%", flexShrink: 0,
                      background: "#f1f5f9", border: "2px solid #e2e8f0",
                      overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {formPerfil.perfil_foto_doctor ? (
                        <img src={formPerfil.perfil_foto_doctor.startsWith("http") ? formPerfil.perfil_foto_doctor : `${import.meta.env.VITE_API_URL || "http://localhost:5000"}${formPerfil.perfil_foto_doctor}`}
                          alt="foto" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          onError={e => { e.target.style.display = "none"; }}
                        />
                      ) : (
                        <i className="bi bi-person" style={{ fontSize: 26, color: "#94a3b8" }} />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className="d-flex gap-2 align-items-start">
                        <div className="flex-grow-1">
                          <input
                            className="form-control"
                            placeholder="URL de la foto o sube un archivo"
                            value={formPerfil.perfil_foto_doctor || ""}
                            onChange={e => setFormPerfil({ ...formPerfil, perfil_foto_doctor: e.target.value })}
                          />
                        </div>
                        <label className="btn btn-outline-primary mb-0" style={{ cursor: "pointer" }}>
                          <i className="bi bi-upload me-1" /> Subir
                          <input type="file" accept="image/*" onChange={subirFotoDoctor} style={{ display: "none" }} />
                        </label>
                      </div>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                        Esta foto es independiente de tu foto de perfil de usuario y se sube directamente para tu perfil público.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-md-6">
                  <label className="form-label">Nombre del doctor / médico</label>
                  <input
                    className="form-control"
                    placeholder="Dra. María García"
                    value={formPerfil.perfil_nombre_doctor || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_nombre_doctor: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Título / Especialidad</label>
                  <input
                    className="form-control"
                    placeholder="Pediatra • Clínica Ejemplo"
                    value={formPerfil.perfil_titulo_doctor || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_titulo_doctor: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Departamento</label>
                  <select
                    className="form-select"
                    value={formPerfil.perfil_departamento || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_departamento: e.target.value, perfil_municipio: "" })}
                  >
                    <option value="">Selecciona el departamento</option>
                    {DEPARTAMENTOS_HONDURAS.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                    Los pacientes pueden filtrar el directorio de medickg.com por departamento y municipio.
                  </div>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Municipio</label>
                  <select
                    className="form-select"
                    value={formPerfil.perfil_municipio || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_municipio: e.target.value })}
                    disabled={!formPerfil.perfil_departamento}
                  >
                    <option value="">
                      {formPerfil.perfil_departamento ? "Selecciona el municipio" : "Primero elige el departamento"}
                    </option>
                    {(MUNICIPIOS_POR_DEPARTAMENTO[formPerfil.perfil_departamento] || []).map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label">Descripción pública</label>
                  <textarea
                    className="form-control"
                    rows={4}
                    placeholder={"Texto corto que describe tu clínica o servicio...\nCada línea aparece separada en tu perfil público."}
                    value={formPerfil.perfil_descripcion || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_descripcion: e.target.value })}
                  />
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                    Cada línea que escribas aquí se muestra en su propia línea en tu perfil público (útil para listas).
                  </div>
                </div>

                <div className="col-12 mt-1">
                  <div style={{ fontWeight: 700, color: "#374151", fontSize: 14 }}>
                    <i className="bi bi-share me-2" />Redes sociales y contacto
                  </div>
                  <hr style={{ margin: "8px 0 4px" }} />
                </div>

                <div className="col-md-6">
                  <label className="form-label">
                    <i className="bi bi-whatsapp me-1" style={{ color: "#25D366" }} />
                    WhatsApp (con código de país)
                  </label>
                  <input
                    className="form-control"
                    placeholder="+50498765432"
                    value={formPerfil.perfil_whatsapp || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_whatsapp: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">
                    <i className="bi bi-instagram me-1" style={{ color: "#E1306C" }} />
                    Instagram (URL o @usuario)
                  </label>
                  <input
                    className="form-control"
                    placeholder="https://instagram.com/tuclinica"
                    value={formPerfil.perfil_instagram || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_instagram: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">
                    <i className="bi bi-tiktok me-1" />
                    TikTok (URL o @usuario)
                  </label>
                  <input
                    className="form-control"
                    placeholder="https://tiktok.com/@tuclinica"
                    value={formPerfil.perfil_tiktok || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_tiktok: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">
                    <i className="bi bi-facebook me-1" style={{ color: "#1877F2" }} />
                    Facebook (URL)
                  </label>
                  <input
                    className="form-control"
                    placeholder="https://facebook.com/tuclinica"
                    value={formPerfil.perfil_facebook || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_facebook: e.target.value })}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label">
                    <i className="bi bi-geo-alt-fill me-1" style={{ color: "#4285F4" }} />
                    Link de Google Maps
                  </label>
                  <input
                    className="form-control"
                    placeholder="https://maps.google.com/..."
                    value={formPerfil.perfil_google_maps || ""}
                    onChange={e => setFormPerfil({ ...formPerfil, perfil_google_maps: e.target.value })}
                  />
                </div>
              </div>

              {/* Servicios que ofreces */}
              <div style={{
                background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12,
                padding: "16px 18px", marginTop: 20,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: servicios.length ? 12 : 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <i className="bi bi-clipboard2-pulse me-2" style={{ color: "#213665" }} />
                    Servicios que ofreces
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => navigate("/catalogos?tab=tipos_cita")}
                  >
                    <i className="bi bi-pencil-square me-1" />
                    {servicios.length ? "Gestionar servicios" : "Agregar servicios"}
                  </button>
                </div>
                {servicios.length > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {servicios.map(s => (
                      <span key={s.id} style={{
                        background: "#fff", border: "1px solid #e2e8f0", borderRadius: 20,
                        padding: "5px 14px", fontSize: 12.5, fontWeight: 600, color: "#334155",
                      }}>
                        {s.nombre}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: "#64748b" }}>
                    Aún no has configurado servicios. Agrégalos para que los pacientes los vean en tu perfil público y al agendar una cita.
                  </div>
                )}
              </div>

              <div style={{ marginTop: 20, display: "flex", gap: 10, alignItems: "center" }}>
                <button type="submit" className="btn btn-primary" disabled={guardandoPerfil}>
                  {guardandoPerfil ? "Guardando..." : "Guardar perfil público"}
                </button>
                {clinica?.slug && (
                  <a
                    href={`/p/${clinica.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline-secondary"
                  >
                    <i className="bi bi-eye me-1" /> Ver página pública
                  </a>
                )}
              </div>
            </form>
          )}

          {tab === "facturacion" && (
            <form onSubmit={guardarFactura}>
              <div style={{
                background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10,
                padding: "10px 16px", marginBottom: 16, fontSize: "0.85rem", color: "#92400e",
                display: "flex", alignItems: "flex-start", gap: 8,
              }}>
                <i className="bi bi-info-circle-fill" style={{ fontSize: "1rem", flexShrink: 0, marginTop: 1 }} />
                <span>
                  Estos datos vienen del <strong>CAI (Código de Autorización de Impresión)</strong> que la SAR te asignó.
                  Mientras no los completes, el sistema seguirá emitiendo <strong>recibos internos</strong> (sin numeración fiscal)
                  sin bloquear el resto de la clínica. Solo es obligatorio para emitir facturas formales.
                </span>
              </div>

              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">RTN de la clínica</label>
                  <input className="form-control" placeholder="0801-1990-123456"
                    value={formFactura.factura_rtn_clinica || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_rtn_clinica: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">CAI</label>
                  <input className="form-control" placeholder="XXXXXX-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX"
                    value={formFactura.factura_cai || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_cai: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label">Establecimiento</label>
                  <input className="form-control" placeholder="001"
                    value={formFactura.factura_establecimiento || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_establecimiento: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label">Punto de emisión</label>
                  <input className="form-control" placeholder="001"
                    value={formFactura.factura_punto_emision || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_punto_emision: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label">Tipo de documento</label>
                  <input className="form-control" placeholder="01"
                    value={formFactura.factura_tipo_documento || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_tipo_documento: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label">ISV (%)</label>
                  <input className="form-control" type="number" min="0" max="100" step="0.01"
                    value={formFactura.factura_isv_porcentaje || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_isv_porcentaje: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label">Rango autorizado — Inicio</label>
                  <input className="form-control" placeholder="00000001"
                    value={formFactura.factura_rango_inicio || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_rango_inicio: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label">Rango autorizado — Fin</label>
                  <input className="form-control" placeholder="00050000"
                    value={formFactura.factura_rango_fin || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_rango_fin: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label">Correlativo actual</label>
                  <input className="form-control" placeholder="Se autoincrementa con cada factura"
                    value={formFactura.factura_correlativo_actual || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_correlativo_actual: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Fecha límite de emisión</label>
                  <input className="form-control" type="date"
                    value={formFactura.factura_fecha_limite_emision || ""}
                    onChange={(e) => setFormFactura({ ...formFactura, factura_fecha_limite_emision: e.target.value })} />
                </div>
              </div>

              <NumeracionRecibos valores={formFactura}
                onChange={(k, v) => setFormFactura((f) => ({ ...f, [k]: v }))} />

              <hr className="my-4" />

              <div className="form-check form-switch">
                <input
                  className="form-check-input" type="checkbox" role="switch" id="switchMedicosVenTodo"
                  checked={formFactura.facturacion_medicos_ven_todo === "1"}
                  onChange={(e) => setFormFactura({ ...formFactura, facturacion_medicos_ven_todo: e.target.checked ? "1" : "0" })}
                />
                <label className="form-check-label" htmlFor="switchMedicosVenTodo">
                  Los médicos pueden ver la facturación de otros médicos
                </label>
                <div className="form-text">
                  Apagado (por defecto): cada médico solo ve y cobra sus propias facturas/recibos, incluyendo
                  en el Estado de Cuenta de sus pacientes. Encendido: todos los médicos ven la facturación
                  completa de la clínica (solo lectura — registrar pagos o editar facturas ajenas sigue
                  reservado a quien las creó, Administración o Recepción).
                </div>
              </div>

              <button type="submit" className="btn btn-primary mt-3" disabled={guardandoFactura}>
                {guardandoFactura ? "Guardando..." : "Guardar configuración de facturación"}
              </button>
            </form>
          )}

          {tab === "sucursales" && puedeSucursales && <SucursalesConfig />}

          {tab === "almacenamiento" && (
            <div>
              <div
                style={{
                  border: "1px solid #dbe6ff",
                  background: "#f5f9ff",
                  borderRadius: 12,
                  padding: 16,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, color: "#3556a8", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".5px" }}>
                      Uso de almacenamiento
                    </div>
                    <div style={{ fontWeight: 800, color: "#102a56", fontSize: 28 }}>
                      {storage?.espacio_legible || "0 MB"} de {storage?.cuota_legible || "0 GB"}
                    </div>
                    <div style={{ color: "#51607e", fontSize: 13 }}>{usoPct.toFixed(1)}% usado</div>
                  </div>

                  <button className="btn btn-primary" onClick={() => setShowEspacioModal(true)}>
                    <i className="bi bi-plus-circle me-1" /> Solicitar espacio ahora
                  </button>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <div style={{ color: "#3556a8", fontWeight: 700, fontSize: 12 }}>Espacio base del plan</div>
                    <div style={{ color: "#51607e", fontSize: 12 }}>
                      {consumoBaseGb.toFixed(2)} GB / {planBaseGb.toFixed(2)} GB ({baseUsoPct.toFixed(1)}%)
                    </div>
                  </div>
                  <div style={{ height: 12, background: "#e4edff", borderRadius: 999, overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${baseUsoPct}%`,
                        background: baseUsoPct >= 90 ? "linear-gradient(90deg,#ef4444,#f97316)" : "linear-gradient(90deg,#2563eb,#3b82f6)",
                        transition: "width .2s ease",
                      }}
                    />
                  </div>
                </div>

                {extraCompradoGb > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <div style={{ color: "#3556a8", fontWeight: 700, fontSize: 12 }}>Espacio extra comprado</div>
                      <div style={{ color: "#51607e", fontSize: 12 }}>
                        {consumoExtraGb.toFixed(2)} GB / {extraCompradoGb.toFixed(2)} GB ({extraUsoPct.toFixed(1)}%)
                      </div>
                    </div>
                    <div style={{ height: 10, background: "#e8eafc", borderRadius: 999, overflow: "hidden" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${Math.max(0, extraUsoPct)}%`,
                          background: "linear-gradient(90deg,#7c3aed,#a78bfa)",
                          transition: "width .2s ease",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ color: "#4b5563", fontSize: 13 }}>
                El precio por GB adicional lo define el administrador del sistema.
              </div>
            </div>
          )}
        </div>
      </div>

      {showEspacioModal &&
        createPortal(
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(12, 23, 46, 0.45)",
              backdropFilter: "blur(4px)",
              zIndex: 9999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: 520,
                background: "#fff",
                borderRadius: 16,
                boxShadow: "0 22px 70px rgba(0,0,0,.28)",
                overflow: "hidden",
                position: "relative",
                zIndex: 10000,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ padding: "18px 18px 12px", borderBottom: "1px solid #e5e7eb" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                  <div>
                    <h5 style={{ margin: 0, fontWeight: 800, color: "#0f172a" }}>Solicitar espacio adicional</h5>
                    <div style={{ marginTop: 2, fontSize: 14, color: "#64748b" }}>Clinica: {clinica?.nombre || "-"}</div>
                  </div>
                  <button
                    onClick={() => setShowEspacioModal(false)}
                    style={{ border: "none", background: "transparent", fontSize: 24, lineHeight: 1, color: "#64748b" }}
                  >
                    x
                  </button>
                </div>
              </div>

              <div style={{ padding: 18 }}>
                <div style={{ background: "#f8fafc", border: "1px solid #dbe2ea", borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
                  Uso actual: <strong>{storage?.espacio_legible || "0 MB"}</strong> de <strong>{storage?.cuota_legible || "0 GB"}</strong> ({usoPct.toFixed(1)}%)
                </div>

                <label className="form-label" style={{ fontWeight: 700 }}>
                  GB adicionales
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className="form-control"
                  value={gbSolicitados}
                  onChange={(e) => setGbSolicitados(e.target.value)}
                />

                <div style={{ marginTop: 14, background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "10px 12px" }}>
                  <div style={{ color: "#1e3a8a" }}>
                    Precio por GB: <strong>L {precioGb.toFixed(2)}</strong>
                  </div>
                  <div style={{ color: "#1e3a8a" }}>
                    Modalidad: <strong>Pago unico</strong>
                  </div>
                  <div style={{ color: "#1e3a8a" }}>
                    Periodo: <strong>Cargo por ampliacion (no mensual)</strong>
                  </div>
                  <div style={{ color: "#1e3a8a", fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>
                    Total estimado (pago unico): L {Number.isFinite(totalEstimado) ? totalEstimado.toFixed(2) : "0.00"}
                  </div>
                </div>
              </div>

              <div style={{ padding: 14, borderTop: "1px solid #e5e7eb", display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button className="btn btn-light" onClick={() => setShowEspacioModal(false)} disabled={solicitandoEspacio}>
                  Cancelar
                </button>
                <button className="btn btn-primary" onClick={solicitarMasEspacio} disabled={solicitandoEspacio}>
                  {solicitandoEspacio ? "Enviando..." : "Confirmar solicitud"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
