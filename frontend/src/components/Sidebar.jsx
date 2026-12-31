import { NavLink, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import { useNovedades, abrirPanelNovedades } from "../utils/novedades";
import { useAuth } from "../auth/AuthContext";
import { esLimitado } from "../utils/accesoLimitado";
import api from "../api/api";

/* ─── Paleta ─────────────────────────────────────────────────────── */
const C = {
  bg:          "#0d1b2e",
  bgLight:     "#112240",
  divider:     "rgba(255,255,255,0.07)",
  textMuted:   "rgba(148,163,184,0.75)",
  textNormal:  "rgba(203,213,225,0.9)",
  textActive:  "#ffffff",
  accent:      "#2196f3",
  accentGlow:  "rgba(33,150,243,0.18)",
  accentBadge: "rgba(33,150,243,0.25)",
  hover:       "rgba(255,255,255,0.06)",
  avatarBg:    "linear-gradient(135deg,#2196f3,#0d47a1)",
};

/* ─── Módulos base de reserva (si aún no se cargaron del API) ─────── */
const BASE_FALLBACK = [
  { to: "/dashboard", label: "Dashboard",        icon: "bi-speedometer2" },
  { to: "/pacientes", label: "Pacientes",         icon: "bi-people-fill" },
  { to: "/citas",     label: "Citas",             icon: "bi-calendar-check-fill" },
  { to: "/historia",  label: "Historia Clínica",  icon: "bi-journal-medical" },
  { to: "/chat-ia",   label: "Asistente IA",      icon: "bi-robot" },
];

const adminItems = [
  { to: "/admin/usuarios",   label: "Usuarios",          icon: "bi-person-badge-fill" },
  { to: "/admin/horarios",   label: "Horarios médicos",   icon: "bi-clock-fill" },
  { to: "/admin/servicios",  label: "Servicios",          icon: "bi-tag-fill" },
  { to: "/admin/plantillas", label: "Plantillas",         icon: "bi-file-earmark-text-fill" },
  { to: "/documentos-clinicos", label: "Documentos Clínicos", icon: "bi-file-earmark-richtext-fill" },
  { to: "/catalogos",        label: "Catálogos",          icon: "bi-journal-bookmark-fill" },
  { to: "/admin/config",     label: "Configuración",      icon: "bi-gear-fill" },
];

const medicoItems = [
  { to: "/admin/horarios",   label: "Horarios médicos",   icon: "bi-clock-fill" },
  { to: "/admin/servicios",  label: "Servicios",          icon: "bi-tag-fill" },
  { to: "/admin/plantillas", label: "Plantillas",         icon: "bi-file-earmark-text-fill" },
  { to: "/documentos-clinicos", label: "Documentos Clínicos", icon: "bi-file-earmark-richtext-fill" },
  { to: "/catalogos",        label: "Catálogos",          icon: "bi-journal-bookmark-fill" },
  { to: "/admin/config",     label: "Configuración",      icon: "bi-gear-fill" },
];

// Rutas que pertenecen a la sección "Administración". Desde la migración 065
// también llegan en la lista dinámica de módulos (/clinicas/modulos), así que hay
// que quitarlas de la sección "Clínica" para que no aparezcan duplicadas.
const ADMIN_ROUTES = new Set([
  "/admin/usuarios", "/admin/horarios", "/admin/servicios", "/admin/plantillas",
  "/documentos-clinicos", "/catalogos", "/admin/config",
]);

// Sección "Gestión": lo administrativo del día a día (estadísticas, cobros, caja, inventario,
// recordatorios y cumpleañeros) sale de "Clínica" para que ahí quede solo lo clínico.
const GESTION_ORDEN = ["/estadisticas", "/facturacion", "/caja", "/finanzas", "/inventario", "/recordatorios", "/recordatorios-whatsapp", "/cumpleaneros"];

const superItems = [
  { to: "/superadmin/clinicas",        label: "Clínicas",        icon: "bi-building-fill" },
  { to: "/superadmin/solicitudes-plan", label: "Solicitudes de Plan", icon: "bi-credit-card-fill" },
  { to: "/superadmin/cobranza",        label: "Cobranza",        icon: "bi-cash-coin" },
  { to: "/superadmin/resenas",         label: "Reseñas",          icon: "bi-star-fill" },
  { to: "/superadmin/reportes",        label: "Reportes",         icon: "bi-bar-chart-line-fill" },
  { to: "/superadmin/almacenamiento",  label: "Almacenamiento",   icon: "bi-hdd-stack-fill" },
  { to: "/superadmin/database",        label: "Base de Datos",   icon: "bi-database-fill-gear" },
  { to: "/superadmin/personalizacion", label: "Personalización", icon: "bi-palette-fill" },
  { to: "/superadmin/landing",         label: "Página Pública",  icon: "bi-globe2" },
  { to: "/superadmin/marketing-medico", label: "Marketing Médico", icon: "bi-megaphone-fill" },
  { to: "/superadmin/novedades",       label: "Novedades",       icon: "bi-stars" },
];

// Recepción con acceso limitado (pre-clínica)
const ITEM_WHATSAPP = { to: "/recordatorios-whatsapp", label: "Recordatorios WhatsApp", icon: "bi-whatsapp", contador: "whatsapp" };

/** Citas de mañana que faltan por recordar. Se actualiza cada 5 min, al volver a la pestaña y al enviar. */
function useContadorWhatsapp(activo) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const cargar = () => api.get("/recordatorios-whatsapp/pendientes")
      .then((r) => { if (vivo) setN(Number(r.data?.pendientes) || 0); })
      .catch(() => {});
    cargar();
    const t = setInterval(cargar, 5 * 60 * 1000);
    const alVolver = () => { if (document.visibilityState === "visible") cargar(); };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("wa-recordatorios-cambio", cargar);
    return () => {
      vivo = false; clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("wa-recordatorios-cambio", cargar);
    };
  }, [activo]);
  return activo ? n : 0;
}

function Contador({ n, collapsed }) {
  if (!n) return null;
  const texto = n > 99 ? "99+" : n;
  return collapsed ? (
    <span style={{ position: "absolute", top: 3, right: 6, minWidth: 16, height: 16, borderRadius: 8, background: "#25d366", color: "#fff", fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>{texto}</span>
  ) : (
    <span title="Pacientes de mañana sin recordatorio" style={{ marginLeft: "auto", minWidth: 20, height: 20, borderRadius: 10, background: "#25d366", color: "#fff", fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "0 6px" }}>{texto}</span>
  );
}

const MENU_LIMITADO = [
  { to: "/pacientes",      label: "Pacientes",      icon: "bi-people-fill" },
  { to: "/signos-vitales", label: "Signos vitales", icon: "bi-heart-pulse-fill" },
  { to: "/citas",          label: "Citas",          icon: "bi-calendar-check-fill" },
];

/** Renderiza ícono: Bootstrap Icons (bi-*) o emoji/texto */
function SidebarIcon({ icon, style }) {
  if (!icon) return null;
  if (icon.startsWith("bi-")) return <i className={`bi ${icon}`} style={style} />;
  return <span style={{ lineHeight: 1, flexShrink: 0, ...style }}>{icon}</span>;
}

// Módulos que son funciones DENTRO de la consulta (pestañas), no ítems de menú.
const MODULOS_NO_MENU = new Set(["cardiologia_ecocardiograma", "nutricion_consulta", "escalas_paliativos", "whatsapp_recordatorios", "control_prenatal", "app_paciente"]);

/** Convierte respuesta del API de módulos a items del sidebar */
function modulosToItems(modulos) {
  return modulos
    .filter(m => !MODULOS_NO_MENU.has(m.clave))
    .map(m => ({
      to:    m.ruta,
      label: m.nombre,
      icon:  m.icono,
    }));
}

function getMenuSections(tipo, modulos) {
  const hasDynamic = modulos && modulos.length > 0;
  let mainItems = hasDynamic ? modulosToItems(modulos) : BASE_FALLBACK;

  // Los ítems de administración se renderizan solo en la sección "Administración"
  // (filtrados por permisos más abajo); no deben duplicarse en "Clínica".
  if (hasDynamic) mainItems = mainItems.filter(m => !ADMIN_ROUTES.has(m.to));

  // Ítems fijos de administración (Usuarios, Horarios médicos, Servicios,
  // Plantillas, Documentos Clínicos, Catálogos, Configuración): ahora también
  // pasan por el sistema de permisos por clínica/usuario. Si no hay datos
  // dinámicos (ej. aún cargando) se muestran todos, igual que antes.
  const rutasHabilitadas = hasDynamic ? new Set(modulos.map(m => m.ruta)) : null;
  const filtrarPorPermiso = (items) => rutasHabilitadas ? items.filter(i => rutasHabilitadas.has(i.to)) : items;

  // Clínica solo psicológica: ocultar Estudios e Imágenes
  const tienePsico       = mainItems.some(m => m.to === "/psicologia/consulta");
  const tieneOdonto      = mainItems.some(m => m.to === "/odontologia/consulta");
  const tieneConsulta    = mainItems.some(m => m.to === "/consulta");
  if (tienePsico && !tieneConsulta) {
    mainItems = mainItems.filter(m => m.to !== "/estudios");
  }
  // Clínica dental: la odontología se atiende dentro de "Consulta" (pestaña «Odontología»),
  // así que no se muestra un menú aparte. La pantalla sigue existiendo (enlaces del perfil).
  if (tieneOdonto && (tieneConsulta || tipo === "MEDICO" || tipo === "ADMIN")) {
    mainItems = mainItems.filter(m => m.to !== "/odontologia/consulta");
  }

  // MEDICO y ADMIN siempre deben ver Consulta (excepto en clínicas exclusivamente de psicología)
  if ((tipo === "MEDICO" || tipo === "ADMIN") && !tienePsico && !mainItems.some(m => m.to === "/consulta")) {
    const consulta = { to: "/consulta", label: "Consulta", icon: "bi-clipboard2-pulse-fill" };
    const citasIdx = mainItems.findIndex(m => m.to === "/citas");
    mainItems = citasIdx >= 0
      ? [...mainItems.slice(0, citasIdx + 1), consulta, ...mainItems.slice(citasIdx + 1)]
      : [...mainItems, consulta];
  }

  // RECEPCIONISTA y ADMIN ven "Recepción" (cola de recetas/estudios enviados desde consulta).
  // MEDICO no lo necesita: si la clínica no tiene recepcionista, el botón "Enviar a
  // recepción" ni siquiera aparece (ver tieneRecepcionista en AuthContext).
  if ((tipo === "RECEPCIONISTA" || tipo === "ADMIN") && !mainItems.some(m => m.to === "/recepcion")) {
    const recepcion = { to: "/recepcion", label: "Recepción", icon: "bi-inbox-fill" };
    const citasIdxRec = mainItems.findIndex(m => m.to === "/citas");
    mainItems = citasIdxRec >= 0
      ? [...mainItems.slice(0, citasIdxRec + 1), recepcion, ...mainItems.slice(citasIdxRec + 1)]
      : [...mainItems, recepcion];
  }

  // Recordatorios por WhatsApp (módulo de pago): solo si está activado, con contador
  if (hasDynamic && modulos.some(m => m.clave === "whatsapp_recordatorios")) {
    mainItems = [...mainItems, ITEM_WHATSAPP];
  }

  // Cumpleañeros — siempre visible para todos los roles, al final del menú
  if (!mainItems.some(m => m.to === "/cumpleaneros")) {
    mainItems = [...mainItems, { to: "/cumpleaneros", label: "Cumpleañeros", icon: "bi-cake2-fill" }];
  }

  // RECEPCIONISTA — orden pedido: Dashboard, Pacientes, Recepción, Citas,
  // Consulta → resto. Cumpleañeros se queda de último de todos modos.
  if (tipo === "RECEPCIONISTA") {
    const prioridad = ["/dashboard", "/pacientes", "/recepcion", "/citas", "/consulta", "/facturacion", "/caja", "/estadisticas", "/inventario"];
    const enPrioridad = prioridad
      .map(to => mainItems.find(m => m.to === to))
      .filter(Boolean);
    const resto = mainItems.filter(m => !prioridad.includes(m.to) && m.to !== "/cumpleaneros");
    const cumple = mainItems.find(m => m.to === "/cumpleaneros");
    mainItems = [...enPrioridad, ...resto, ...(cumple ? [cumple] : [])];
  }

  // Recordatorios es una pestaña de Configuración: quien tiene Configuración no la ve suelta en el menú
  const adminBase = tipo === "MEDICO" ? medicoItems : tipo === "ADMIN" || tipo === "SUPER_ADMIN" ? adminItems : [];
  if (filtrarPorPermiso(adminBase).some(i => i.to === "/admin/config")) {
    mainItems = mainItems.filter(m => m.to !== "/recordatorios");
  }

  const gestion = GESTION_ORDEN.map(to => mainItems.find(m => m.to === to)).filter(Boolean);
  mainItems = mainItems.filter(m => !GESTION_ORDEN.includes(m.to));

  if (tipo === "SUPER_ADMIN") return { super: superItems, main: mainItems, gestion, admin: filtrarPorPermiso(adminItems) };
  if (tipo === "ADMIN")       return { super: [],          main: mainItems, gestion, admin: filtrarPorPermiso(adminItems) };
  if (tipo === "MEDICO")      return { super: [],          main: mainItems, gestion, admin: filtrarPorPermiso(medicoItems) };
  return                              { super: [],          main: mainItems, gestion, admin: [] };
}

/* ─── Rutas estéticas que se anidan bajo Consulta ───────────────── */
const ESTETICA_ROUTES = [
  "/estetica/ficha",
  "/estetica/galeria",
  "/estetica/presupuestos",
  "/estetica/consentimientos",
  "/estetica/seguimiento",
  "/estetica/biopsias",
];

/* ─── Sub-menú expandible para Consulta (clínicas estética/derm.) ── */
function ConsultaExpandable({ collapsed, onNavigate, esteticaItems }) {
  const location = useLocation();
  const isActive =
    location.pathname === "/consulta" ||
    location.pathname.startsWith("/estetica/");
  const [open, setOpen] = useState(isActive);

  useEffect(() => { if (isActive) setOpen(true); }, [isActive]);

  const showSub = open && isActive && !collapsed;

  return (
    <li>
      <NavLink
        to="/consulta"
        end
        onClick={(e) => {
          if (isActive) { e.preventDefault(); setOpen(o => !o); }
        }}
        title={collapsed ? "Consulta" : undefined}
        className={`nav-link d-flex align-items-center gap-2 sidebar-link ${
          isActive && !showSub ? "active" : isActive && showSub ? "sidebar-link-open" : ""
        }`}
        style={{
          fontSize: "0.84rem",
          padding: collapsed ? "9px 0" : "7px 11px",
          justifyContent: collapsed ? "center" : "flex-start",
          whiteSpace: "nowrap",
          overflow: "hidden",
          borderRadius: 8,
          transition: "background 0.18s, color 0.18s, box-shadow 0.18s",
        }}
      >
        <i
          className="bi bi-clipboard2-pulse-fill"
          style={{ fontSize: "1.05rem", flexShrink: 0, width: collapsed ? "auto" : 18, textAlign: "center" }}
        />
        {!collapsed && (
          <>
            <span style={{ fontWeight: 500, flex: 1 }}>Consulta</span>
            {isActive && (
              <i
                className={`bi bi-chevron-${open ? "down" : "right"}`}
                style={{ fontSize: "0.65rem", opacity: 0.6 }}
              />
            )}
          </>
        )}
      </NavLink>

      {showSub && (
        <ul className="nav flex-column sidebar-submenu" style={{ padding: "2px 8px 4px 30px", gap: 1 }}>
          {/* Ítem fijo: Consulta Médica */}
          {(() => {
            const subIsActive = location.pathname === "/consulta";
            return (
              <li key="/consulta-item">
                <NavLink
                  to="/consulta"
                  onClick={onNavigate}
                  style={{
                    display: "flex", alignItems: "center", gap: 7,
                    padding: "5px 10px", fontSize: "0.79rem", borderRadius: 6,
                    textDecoration: "none",
                    fontWeight: subIsActive ? 600 : 400,
                    color: subIsActive ? "#fff" : "rgba(148,163,184,0.85)",
                    background: subIsActive ? "rgba(33,150,243,0.18)" : "transparent",
                    transition: "background 0.15s, color 0.15s",
                  }}
                >
                  <i
                    className="bi bi-clipboard2-pulse"
                    style={{ fontSize: "0.8rem", width: 14, textAlign: "center", color: subIsActive ? "#2196f3" : "inherit" }}
                  />
                  Consulta Médica
                </NavLink>
              </li>
            );
          })()}
          {/* Separador */}
          <li><div style={{ margin: "4px 10px", borderTop: "1px solid rgba(255,255,255,0.07)" }} /></li>
          {esteticaItems.map(sub => {
            const subIsActive = location.pathname === sub.to;
            return (
              <li key={sub.to}>
                <NavLink
                  to={sub.to}
                  onClick={onNavigate}
                  style={{
                    display: "flex", alignItems: "center", gap: 7,
                    padding: "5px 10px", fontSize: "0.79rem", borderRadius: 6,
                    textDecoration: "none",
                    fontWeight: subIsActive ? 600 : 400,
                    color: subIsActive ? "#fff" : "rgba(148,163,184,0.85)",
                    background: subIsActive ? "rgba(233,30,140,0.18)" : "transparent",
                    transition: "background 0.15s, color 0.15s",
                  }}
                >
                  <SidebarIcon icon={sub.icon} style={{ fontSize: "0.8rem", width: 14, textAlign: "center", color: subIsActive ? "#e91e8c" : "inherit" }} />
                  {sub.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/* ─── Sub-menú expandible para Citas ────────────────────────────── */
function CitasExpandable({ collapsed, onNavigate }) {
  const location = useLocation();
  const isActive = location.pathname === "/citas";
  const [open, setOpen] = useState(isActive);
  const activeSubTab = new URLSearchParams(location.search).get("tab") || "calendario";
  const activeView   = new URLSearchParams(location.search).get("view");

  // Al entrar a /citas desde otra ruta, abrir automáticamente
  useEffect(() => { if (isActive) setOpen(true); }, [isActive]);

  const subItems = [
    { to: "/citas",             label: "Programar",      icon: "bi-calendar-plus", key: "programar" },
    { to: "/citas?view=agenda", label: "Agenda",         icon: "bi-calendar3",     key: "agenda"    },
    { to: "/citas?tab=sala",    label: "Sala de Espera", icon: "bi-hospital",      key: "sala"      },
  ];

  const showSub = open && isActive && !collapsed;

  return (
    <li>
      {/* Item padre — navega al calendario mes, y si ya estamos toggle el sub-menú */}
      <NavLink
        to="/citas"
        end
        onClick={(e) => {
          if (isActive) { e.preventDefault(); setOpen(o => !o); }
          // Si no está activo: navega normalmente (NavLink), el useEffect abre el sub-menú
        }}
        title={collapsed ? "Citas" : undefined}
        className={`nav-link d-flex align-items-center gap-2 sidebar-link ${isActive && !showSub ? "active" : isActive && showSub ? "sidebar-link-open" : ""}`}
        style={{
          fontSize: "0.84rem",
          padding: collapsed ? "9px 0" : "7px 11px",
          justifyContent: collapsed ? "center" : "flex-start",
          whiteSpace: "nowrap",
          overflow: "hidden",
          borderRadius: 8,
          transition: "background 0.18s, color 0.18s, box-shadow 0.18s",
        }}
      >
        <i className="bi bi-calendar-check-fill" style={{ fontSize: "1.05rem", flexShrink: 0, width: collapsed ? "auto" : 18, textAlign: "center" }} />
        {!collapsed && (
          <>
            <span style={{ fontWeight: 500, flex: 1 }}>Citas</span>
            {isActive && <i className={`bi bi-chevron-${open ? "down" : "right"}`} style={{ fontSize: "0.65rem", opacity: 0.6 }} />}
          </>
        )}
      </NavLink>

      {/* Sub-items */}
      {showSub && (
        <ul className="nav flex-column sidebar-submenu" style={{ padding: "2px 8px 4px 30px", gap: 1 }}>
          {subItems.map(sub => {
            const subIsActive =
              sub.key === "sala"     ? activeSubTab === "sala" :
              sub.key === "agenda"   ? activeView === "agenda" :
              sub.key === "programar"? activeSubTab !== "sala" && activeView !== "agenda" : false;
            return (
              <li key={sub.key}>
                <NavLink
                  to={sub.to}
                  onClick={onNavigate}
                  style={{
                    display: "flex", alignItems: "center", gap: 7,
                    padding: "5px 10px", fontSize: "0.79rem", borderRadius: 6,
                    textDecoration: "none",
                    fontWeight: subIsActive ? 600 : 400,
                    color: subIsActive ? "#fff" : "rgba(148,163,184,0.85)",
                    background: subIsActive ? "rgba(33,150,243,0.18)" : "transparent",
                    transition: "background 0.15s, color 0.15s",
                  }}
                >
                  <SidebarIcon icon={sub.icon} style={{ fontSize: "0.8rem", width: 14, textAlign: "center", color: subIsActive ? "#2196f3" : "inherit" }} />
                  {sub.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/* ─── Sub-menú expandible para Pacientes ────────────────────────── */
function PacientesExpandable({ collapsed, onNavigate, allItems = [] }) {
  const location = useLocation();
  const isActive = location.pathname.startsWith("/pacientes") || location.pathname.startsWith("/historia") || location.pathname.startsWith("/estudios");
  const [open, setOpen] = useState(isActive);

  useEffect(() => { if (isActive) setOpen(true); }, [isActive]);

  const hasHistoria = allItems.some(m => m.to === "/historia");
  const hasEstudios = allItems.some(m => m.to === "/estudios");

  const subItems = [
    { to: "/pacientes",            label: "Buscar",              icon: "bi-search",           key: "buscar"   },
    { to: "/pacientes?nuevo=true", label: "Registrar",           icon: "bi-person-plus-fill", key: "nuevo"    },
    ...(hasHistoria ? [{ to: "/historia", label: "Historia Clínica",     icon: "bi-journal-medical", key: "historia" }] : []),
    ...(hasEstudios ? [{ to: "/estudios", label: "Estudios e Imágenes",  icon: "bi-film",            key: "estudios" }] : []),
  ];

  const showSub = open && isActive && !collapsed;

  return (
    <li>
      <NavLink
        to="/pacientes"
        end
        onClick={(e) => {
          if (isActive) { e.preventDefault(); setOpen(o => !o); }
          // Si no está activo: navega normalmente (NavLink), el useEffect abre el sub-menú
        }}
        title={collapsed ? "Pacientes" : undefined}
        className={`nav-link d-flex align-items-center gap-2 sidebar-link ${isActive && !showSub ? "active" : isActive && showSub ? "sidebar-link-open" : ""}`}
        style={{
          fontSize: "0.84rem",
          padding: collapsed ? "9px 0" : "7px 11px",
          justifyContent: collapsed ? "center" : "flex-start",
          whiteSpace: "nowrap", overflow: "hidden", borderRadius: 8,
          transition: "background 0.18s, color 0.18s, box-shadow 0.18s",
        }}
      >
        <i className="bi bi-people-fill" style={{ fontSize: "1.05rem", flexShrink: 0, width: collapsed ? "auto" : 18, textAlign: "center" }} />
        {!collapsed && (
          <>
            <span style={{ fontWeight: 500, flex: 1 }}>Pacientes</span>
            {isActive && <i className={`bi bi-chevron-${showSub ? "down" : "right"}`} style={{ fontSize: "0.65rem", opacity: 0.6 }} />}
          </>
        )}
      </NavLink>

      {showSub && (
        <ul className="nav flex-column sidebar-submenu" style={{ padding: "2px 8px 4px 30px", gap: 1 }}>
          {subItems.map(sub => {
            const subIsActive =
              sub.key === "buscar"   ? location.pathname === "/pacientes" && !new URLSearchParams(location.search).get("nuevo") :
              sub.key === "nuevo"    ? location.pathname === "/pacientes" && new URLSearchParams(location.search).get("nuevo") === "true" :
              sub.key === "historia" ? location.pathname.startsWith("/historia") :
              sub.key === "estudios" ? location.pathname.startsWith("/estudios") : false;
            return (
              <li key={sub.key}>
                <NavLink
                  to={sub.to}
                  onClick={onNavigate}
                  style={{
                    display: "flex", alignItems: "center", gap: 7,
                    padding: "5px 10px", fontSize: "0.79rem", borderRadius: 6,
                    textDecoration: "none",
                    fontWeight: subIsActive ? 600 : 400,
                    color: subIsActive ? "#fff" : "rgba(148,163,184,0.85)",
                    background: subIsActive ? "rgba(33,150,243,0.18)" : "transparent",
                    transition: "background 0.15s, color 0.15s",
                  }}
                >
                  <SidebarIcon icon={sub.icon} style={{ fontSize: "0.8rem", width: 14, textAlign: "center", color: subIsActive ? "#2196f3" : "inherit" }} />
                  {sub.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/* ─── Sección de menú ────────────────────────────────────────────── */
function SidebarSection({ title, items, collapsed, onNavigate, showDivider, contadores }) {
  if (!items.length) return null;

  // Items estéticos se mostrarán como sub-menú de Consulta, no como top-level
  const esteticaItems = items.filter(item => ESTETICA_ROUTES.includes(item.to));

  return (
    <div>
      {showDivider && (
        <div style={{ margin: "6px 14px", borderTop: `1px solid ${C.divider}` }} />
      )}
      {!collapsed && (
        <div style={{
          padding: "8px 16px 3px",
          fontSize: "0.575rem",
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: C.textMuted,
          whiteSpace: "nowrap",
        }}>
          {title}
        </div>
      )}

      <ul className="nav flex-column" style={{ padding: "0 8px", gap: 1 }}>
        {items
          .filter(item =>
            item.to !== "/historia" &&
            item.to !== "/estudios" &&
            !ESTETICA_ROUTES.includes(item.to)
          )
          .map((item) => (
          item.to === "/citas"
            ? <CitasExpandable key="/citas" collapsed={collapsed} onNavigate={onNavigate} />
            : item.to === "/pacientes"
            ? <PacientesExpandable key="/pacientes" collapsed={collapsed} onNavigate={onNavigate} allItems={items} />
            : item.to === "/consulta" && esteticaItems.length > 0
            ? <ConsultaExpandable key="/consulta" collapsed={collapsed} onNavigate={onNavigate} esteticaItems={esteticaItems} />
            : (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `nav-link d-flex align-items-center gap-2 sidebar-link ${isActive ? "active" : ""}`
              }
              style={{
                fontSize: "0.84rem",
                padding: collapsed ? "9px 0" : "7px 11px",
                justifyContent: collapsed ? "center" : "flex-start",
                whiteSpace: "nowrap",
                overflow: "hidden",
                borderRadius: 8,
                position: "relative",
                transition: "background 0.18s, color 0.18s, box-shadow 0.18s",
              }}
            >
              <SidebarIcon icon={item.icon} style={{
                fontSize: "1.05rem",
                flexShrink: 0,
                width: collapsed ? "auto" : 18,
                textAlign: "center",
              }} />
              {!collapsed && <span style={{ fontWeight: 500 }}>{item.label}</span>}
              {item.contador && <Contador n={contadores?.[item.contador]} collapsed={collapsed} />}
            </NavLink>
          </li>
          )
        ))}
      </ul>
    </div>
  );
}

/* ─── Sidebar principal ──────────────────────────────────────────── */
export default function Sidebar({ collapsed, onToggleCollapse, onNavigate }) {
  const novedades = useNovedades();
  const { user, modulos } = useAuth();
  const initials = `${user?.nombres?.[0] ?? ""}${user?.apellidos?.[0] ?? ""}`;
  const waActivo = !!modulos?.some(m => m.clave === "whatsapp_recordatorios");
  const { super: sItems, main, gestion, admin } = esLimitado(user)
    ? { super: [], main: waActivo ? [...MENU_LIMITADO, ITEM_WHATSAPP] : MENU_LIMITADO, gestion: [], admin: [] }
    : getMenuSections(user?.tipo, modulos);
  const contadores = { whatsapp: useContadorWhatsapp(waActivo) };
  const [showFotoModal, setShowFotoModal] = useState(false);

  return (
    <>
      <style>{`
        /* ── Links ── */
        .sidebar-link { color: ${C.textNormal}; }
        .sidebar-link:hover:not(.active) {
          background: ${C.hover} !important;
          color: #fff !important;
        }
        .sidebar-link.active {
          background: ${C.accentGlow} !important;
          color: ${C.textActive} !important;
          box-shadow: inset 3px 0 0 ${C.accent};
          font-weight: 600;
        }
        .sidebar-link.active i { color: ${C.accent}; }
        /* Padre expandido con sub-menú abierto: sutil, sin fondo fuerte */
        .sidebar-link-open {
          color: #fff !important;
          font-weight: 600;
          box-shadow: inset 3px 0 0 ${C.accent};
        }
        .sidebar-link-open i { color: ${C.accent}; }

        /* ── Sub-menú animación ── */
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .sidebar-submenu {
          animation: slideDown 0.18s ease;
        }

        /* ── Scrollbar ── */
        .sidebar-scroll::-webkit-scrollbar { width: 4px; }
        .sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
        .sidebar-scroll::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.12);
          border-radius: 4px;
        }
        .sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.22);
        }

        /* ── Botón colapsar ── */
        .btn-collapse-sidebar {
          border: none;
          background: rgba(255,255,255,0.06);
          color: ${C.textMuted};
          border-radius: 8px;
          width: 30px;
          height: 30px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s, color 0.15s;
          cursor: pointer;
          flex-shrink: 0;
        }
        .btn-collapse-sidebar:hover {
          background: ${C.accentGlow};
          color: ${C.accent};
        }

        /* ── Logo pill ── */
        .sidebar-logo-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 4px 8px 4px 4px;
          border-radius: 10px;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.08);
        }
      `}</style>

      <div style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: C.bg,
      }}>

        {/* ════════════ CABECERA USUARIO ════════════ */}
        <div style={{
          flexShrink: 0,
          padding: collapsed ? "10px 0 10px" : "12px 12px 14px",
          borderBottom: `1px solid ${C.divider}`,
          position: "relative",
          display: "flex",
          flexDirection: collapsed ? "row" : "column",
          alignItems: "center",
          justifyContent: "center",
        }}>
          {!collapsed && (
            <>
              {/* Foto grande centrada */}
              <div
                onClick={() => user?.foto_url && setShowFotoModal(true)}
                style={{
                  width: 72, height: 72, borderRadius: "50%", flexShrink: 0,
                  background: "linear-gradient(135deg, #3b82f6, #1d4ed8)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  overflow: "hidden",
                  border: "3px solid rgba(255,255,255,.18)",
                  boxShadow: "0 4px 16px rgba(0,0,0,.5)",
                  alignSelf: "center",
                  cursor: user?.foto_url ? "pointer" : "default",
                }}
              >
                {user?.foto_url
                  ? <img src={user.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <span style={{ color: "#fff", fontWeight: 700, fontSize: "1.5rem" }}>{initials}</span>
                }
              </div>
              {/* Nombre y rol debajo */}
              <div style={{ textAlign: "center", marginTop: 10, width: "100%" }}>
                <div style={{
                  color: "#fff", fontSize: "0.85rem", fontWeight: 700,
                  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  padding: "0 8px",
                }}>
                  {user?.nombre_display || `${user?.nombres ?? ""} ${user?.apellidos ?? ""}`}
                </div>
                <div style={{
                  color: C.textMuted, fontSize: "0.68rem", marginTop: 2,
                  letterSpacing: "0.04em",
                }}>
                  {user?.tipo ?? "Usuario"}
                </div>
              </div>
              {/* Línea divisora decorativa */}
              <div style={{
                width: 40, height: 2, borderRadius: 2, marginTop: 12,
                background: "linear-gradient(90deg, transparent, #3b82f6, transparent)",
                alignSelf: "center",
              }} />
            </>
          )}

          {collapsed && (
            <div
              onClick={() => user?.foto_url && setShowFotoModal(true)}
              style={{
                width: 36, height: 36, borderRadius: "50%",
                background: "linear-gradient(135deg, #3b82f6, #1d4ed8)",
                display: "flex", alignItems: "center", justifyContent: "center",
                overflow: "hidden", border: "2px solid rgba(255,255,255,.15)",
                boxShadow: "0 2px 8px rgba(0,0,0,.4)",
                cursor: user?.foto_url ? "pointer" : "default",
              }}
            >
              {user?.foto_url
                ? <img src={user.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <span style={{ color: "#fff", fontWeight: 700, fontSize: "0.78rem" }}>{initials}</span>
              }
            </div>
          )}


        </div>

        {/* ════════════ MENÚ (scrollable) ════════════ */}
        <div
          className="sidebar-scroll"
          style={{ flex: 1, overflowY: "auto", overflowX: "hidden", paddingTop: 6, paddingBottom: 10 }}
        >
          <SidebarSection title="Super Admin"    items={sItems} collapsed={collapsed} onNavigate={onNavigate} showDivider={false} />
          <SidebarSection title="Clínica"        items={main}   collapsed={collapsed} onNavigate={onNavigate} showDivider={sItems.length > 0} contadores={contadores} />
          <SidebarSection title="Gestión"         items={gestion} collapsed={collapsed} onNavigate={onNavigate} showDivider={true} contadores={contadores} />
          <SidebarSection title="Administración" items={admin}  collapsed={collapsed} onNavigate={onNavigate} showDivider={true} />
        </div>

        {/* ════════════ PIE ════════════ */}
        {!collapsed && (
          <div style={{
            flexShrink: 0,
            padding: "8px 14px",
            borderTop: `1px solid ${C.divider}`,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}>
            <i className="bi bi-shield-fill-check" style={{ color: C.accent, fontSize: "0.75rem" }} />
            {/* Versión actual (sube con cada novedad publicada); al tocarla abre las novedades */}
            <button type="button" onClick={abrirPanelNovedades} title="Ver novedades"
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.textMuted, fontSize: "0.62rem", letterSpacing: "0.02em" }}>
              Medic-KG v{novedades?.version || "1.0"} · {new Date().getFullYear()}
              {novedades?.no_leidas > 0 && <span style={{ marginLeft: 6, color: "#fde68a", fontWeight: 700 }}>✨ nuevo</span>}
            </button>
          </div>
        )}
      </div>

      {/* ════════════ MODAL FOTO DE PERFIL ════════════ */}
      {showFotoModal && user?.foto_url && (
        <div
          onClick={() => setShowFotoModal(false)}
          style={{
            position: "fixed", inset: 0, zIndex: 2000,
            background: "rgba(0,0,0,.75)",
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "zoom-out",
            animation: "fadeInModal 0.15s ease",
          }}
        >
          <style>{`@keyframes fadeInModal { from { opacity: 0; } to { opacity: 1; } }`}</style>
          <button
            onClick={() => setShowFotoModal(false)}
            style={{
              position: "absolute", top: 20, right: 24,
              background: "rgba(255,255,255,.12)", border: "none", color: "#fff",
              width: 40, height: 40, borderRadius: "50%",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "1.3rem", cursor: "pointer",
            }}
          >
            <i className="bi bi-x-lg" />
          </button>
          <img
            src={user.foto_url}
            alt={`${user?.nombres ?? ""} ${user?.apellidos ?? ""}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "min(90vw, 480px)",
              maxHeight: "80vh",
              borderRadius: "50%",
              aspectRatio: "1 / 1",
              objectFit: "cover",
              boxShadow: "0 20px 60px rgba(0,0,0,.5)",
              border: "4px solid rgba(255,255,255,.15)",
              cursor: "default",
            }}
          />
        </div>
      )}
    </>
  );
}

