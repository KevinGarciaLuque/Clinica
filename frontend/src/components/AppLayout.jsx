import { useState, useRef, useEffect } from "react";
import { Outlet, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { esLimitado, rutaPermitida } from "../utils/accesoLimitado";
import NavbarApp from "./NavbarApp";
import Sidebar from "./Sidebar";
import AvisoRenovacion from "./AvisoRenovacion";
import AvisoNuevaVersion from "./AvisoNuevaVersion";
import IdentidadClinica from "./IdentidadClinica";
import LicenciaVencidaModal from "./LicenciaVencidaModal";
import DictadoVoz from "./DictadoVoz";
import AvisoReloj from "./AvisoReloj";
import AvisoAlmacenamiento from "./AvisoAlmacenamiento";
import ConsultasAbiertas from "./ConsultasAbiertas";
import useClinicaActiva from "../utils/useClinicaActiva";
import { limpiarClinicaActiva } from "../utils/clinicaActiva";

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed,  setCollapsed]  = useState(false);
  const mainRef = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const clinicaActiva = useClinicaActiva();
  const { user } = useAuth();
  const bloqueada = esLimitado(user) && !rutaPermitida(pathname);

  const salirClinicaActiva = () => {
    limpiarClinicaActiva();
    navigate("/superadmin/clinicas");
  };

  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [pathname]);

  const W = collapsed ? 64 : 240;

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden", background: "#0d1b2e" }}>

      {/* Modal bloqueante de licencia vencida */}
      <LicenciaVencidaModal />
      {/* Aviso de renovación a los 10, 5, 4, 3, 2 y 1 días */}
      <AvisoRenovacion />
      {/* Aviso «Hay una nueva versión» con botón Actualizar */}
      <AvisoNuevaVersion />

      {/* 🎤 Dictado por voz en los campos de texto grandes */}
      <DictadoVoz />

      {/* ── Navbar fija arriba ── */}
      <NavbarApp onMenuClick={() => setMobileOpen(o => !o)} />
      <div className="d-xl-none" style={{ flexShrink: 0 }}><IdentidadClinica modo="franja" /></div>

      {/* ── Línea animada sobre el borde ── */}
      <div className="navline-bar" style={{
        height: 2,
        flexShrink: 0,
        marginLeft: W,
        position: "relative",
        overflow: "hidden",
        background: "linear-gradient(90deg, #1e40af, #3b82f6, #818cf8, #3b82f6, #1e40af)",
        boxShadow: "0 0 8px 1px rgba(96,165,250,.6), 0 0 20px 3px rgba(129,140,248,.3)",
        transition: "margin-left 0.25s ease",
      }}>
        <div style={{
          position: "absolute", top: 0, left: 0,
          width: "35%", height: "100%",
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,.95), transparent)",
          animation: "navline-shine 5s ease-in-out infinite",
        }} />
      </div>

      {/* ── Aviso: SUPER_ADMIN viendo una clínica puntual ── */}
      {clinicaActiva && (
        <div style={{
          marginLeft: W, flexShrink: 0, transition: "margin-left 0.25s ease",
          background: "#78350f", color: "#fde68a",
          padding: "7px 20px", fontSize: 13, fontWeight: 600,
          display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
        }}>
          <i className="bi bi-eye-fill" />
          Viendo como: <strong>{clinicaActiva.nombre}</strong>
          <button
            onClick={salirClinicaActiva}
            style={{
              marginLeft: 8, background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.25)",
              color: "#fde68a", borderRadius: 6, padding: "2px 10px", fontSize: 12, fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Salir
          </button>
        </div>
      )}

      {/* Pestañas de los pacientes en consulta */}
      <ConsultasAbiertas margenIzquierdo={W} />

      {/* ── Cuerpo debajo del navbar ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>

        {/* Overlay móvil */}
        {mobileOpen && (
          <div
            onClick={() => setMobileOpen(false)}
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(0,0,0,.45)",
              zIndex: 1040,
            }}
          />
        )}

        {/* ── Sidebar ── */}
        <aside
          style={{
            width: W,
            minWidth: W,
            flexShrink: 0,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            background: "#0d1b2e",
            borderRight: "1px solid rgba(255,255,255,0.07)",
            transition: "width 0.25s ease, min-width 0.25s ease, transform 0.28s ease",
            overflow: "hidden",
            zIndex: 1045,
          }}
          className="sidebar-aside"
        >
          <Sidebar
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed(c => !c)}
            onNavigate={() => setMobileOpen(false)}
          />
        </aside>

        {/* ── Botón flotante colapsar sidebar ── */}
        <button
          onClick={() => setCollapsed(c => !c)}
          title={collapsed ? "Expandir menú" : "Colapsar menú"}
          className="d-none d-lg-flex"
          style={{
            position: "absolute",
            left: W - 14,
            top: collapsed ? 28 : 70,
            zIndex: 1050,
            width: 28,
            height: 28,
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.15)",
            background: "#1a3356",
            color: "rgba(148,163,184,0.9)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 2px 8px rgba(0,0,0,0.45)",
            transition: "left 0.25s ease, top 0.25s ease, background 0.15s, color 0.15s",
            padding: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = "#2196f3"; e.currentTarget.style.color = "#fff"; e.currentTarget.style.borderColor = "#2196f3"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "#1a3356"; e.currentTarget.style.color = "rgba(148,163,184,0.9)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)"; }}
        >
          <i
            className={`bi ${collapsed ? "bi-chevron-double-right" : "bi-chevron-double-left"}`}
            style={{ fontSize: "0.7rem" }}
          />
        </button>

        {/* Estilos responsivos */}
        <style>{`
          @keyframes navline-shine {
            0%   { transform: translateX(-150%); }
            100% { transform: translateX(450%); }
          }
          @media (max-width: 991.98px) {
            .sidebar-aside {
              position: absolute !important;
              top: 0 !important;
              left: 0 !important;
              width: 240px !important;
              min-width: 240px !important;
              transform: ${mobileOpen ? "translateX(0)" : "translateX(-100%)"};
              box-shadow: ${mobileOpen ? "4px 0 24px rgba(0,0,0,.45)" : "none"};
            }
            .navline-bar, .pestanas-consulta {
              margin-left: 0 !important;
            }
          }
          /* En el teléfono el relleno del contenido es 1rem (no 1.5rem): los fondos
             de página a todo lo ancho se ajustan para no salirse de la pantalla */
          @media (max-width: 767.98px) {
            .app-main [style*="calc(100% + 3rem)"], .app-main .cat-root, .app-main .inv-root {
              margin: -1rem !important;
              width: calc(100% + 2rem) !important;
            }
          }
        `}</style>

        {/* ── Contenido principal ── */}
        <main
          ref={mainRef}
          className={pathname.startsWith("/psicologia") ? "app-main flex-grow-1" : "app-main flex-grow-1 p-3 p-md-4"}
          style={{
            overflowY: "auto",
            overflowX: "hidden", // la página nunca se desliza hacia los lados
            background: pathname.startsWith("/psicologia") ? "#f1f5f9" : "#f1f5f9",
            minWidth: 0,
            height: "100%",
            padding: pathname.startsWith("/psicologia") ? 0 : undefined,
          }}
        >
          <div
            key={pathname}
            className="route-fade-enter"
            style={pathname.startsWith("/psicologia") ? { height: "100%" } : {}}
          >
            {!pathname.startsWith("/psicologia") && <AvisoReloj />}
            {!pathname.startsWith("/psicologia") && <AvisoAlmacenamiento />}
            {bloqueada ? <Navigate to="/pacientes" replace /> : <Outlet />}
          </div>
        </main>
      </div>
    </div>
  );
}
