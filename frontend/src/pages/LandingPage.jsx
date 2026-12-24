import { lazy, Suspense, useEffect, useRef, useState } from "react";
import NieveNavidad from "../components/NieveNavidad";
import MusicaNavidad from "../components/MusicaNavidad";
import { esTemporadaNavidad } from "../utils/temporada";
import { useNavigate } from "react-router-dom";
import { motion, MotionConfig, useMotionValue, useSpring, useInView, animate } from "framer-motion";
import { SIMBOLO_MONEDA } from "../utils/monedas";
import MarketingShowcase from "../components/MarketingShowcase";
import EspecialidadesFlip from "../components/EspecialidadesFlip";
import FuncionesPorPlan from "../components/FuncionesPorPlan";
import DoctoresCarrusel from "../components/DoctoresCarrusel";
import EspecialidadesCinta from "../components/EspecialidadesCinta";
import { construirItems } from "../utils/marketingItems";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// Hero 3D en su propio chunk: sólo lo descarga la variante /inicio-3d
const MedicKGHero = lazy(() => import("../components/hero3d/MedicKGHero"));

// Revela el contenido al hacer scroll hasta él; respeta prefers-reduced-motion vía MotionConfig del padre.
function Reveal({ children, delay = 0, y = 16, ...rest }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.45, delay, ease: "easeOut" }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

// Anima el título palabra por palabra al cargar (mantén los textos cortos: uso pensado para un h1).
function StaggerHeadline({ text, style }) {
  const words = text.split(" ");
  return (
    <h1 style={{ ...style, overflow: "hidden" }}>
      {words.map((w, i) => (
        <motion.span
          key={`${w}-${i}`}
          style={{ display: "inline-block" }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 + i * 0.06, ease: "easeOut" }}
        >
          {w}{i < words.length - 1 ? " " : ""}
        </motion.span>
      ))}
    </h1>
  );
}

// Cuenta hacia arriba el número inicial de un texto (ej. "100%" -> anima 0→100 y conserva el "%").
function StatValue({ value, style }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const match = /^(\d+)(.*)$/.exec(value);
    if (!inView || !match) return;
    const target = Number(match[1]);
    const controls = animate(0, target, {
      duration: 1.1,
      ease: "easeOut",
      onUpdate: v => setDisplay(`${Math.round(v)}${match[2]}`),
    });
    return () => controls.stop();
  }, [inView, value]);

  return <div ref={ref} style={style}>{display}</div>;
}

// Botón que "sigue" ligeramente el cursor (efecto magnético). Úsalo en 1 elemento focal, no en varios.
function MagneticButton({ children, className, style, strength = 0.3, ...rest }) {
  const ref = useRef(null);
  const x = useSpring(useMotionValue(0), { stiffness: 200, damping: 15, mass: 0.4 });
  const y = useSpring(useMotionValue(0), { stiffness: 200, damping: 15, mass: 0.4 });

  const handleMove = e => {
    const r = ref.current.getBoundingClientRect();
    x.set((e.clientX - r.left - r.width / 2) * strength);
    y.set((e.clientY - r.top - r.height / 2) * strength);
  };
  const handleLeave = () => { x.set(0); y.set(0); };

  return (
    <motion.a
      ref={ref}
      className={className}
      style={{ ...style, x, y }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...rest}
    >
      {children}
    </motion.a>
  );
}

// Los ids de tarjeta de la landing (trial/semestral/anual) son solo slots visuales;
// el precio real de cada uno vive en config_pagos bajo estos niveles.
const NIVEL_POR_PLAN = { trial: "basico", semestral: "avanzado", anual: "empresarial" };

function hexToRgb(hex) {
  const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return r ? `${parseInt(r[1],16)},${parseInt(r[2],16)},${parseInt(r[3],16)}` : "59,130,246";
}

const FEATURES = [
  { icon: "bi-calendar2-check-fill", label: "Agenda de Citas",      desc: "Calendario completo con vista diaria, semanal y mensual." },
  { icon: "bi-people-fill",          label: "Gestión de Pacientes",  desc: "Expedientes digitales con historial, documentos y más." },
  { icon: "bi-file-medical-fill",    label: "Historia Clínica",      desc: "Registro clínico estructurado por especialidad." },
  { icon: "bi-capsule-pill",         label: "Prescripciones",        desc: "Recetas digitales con QR verificable." },
  { icon: "bi-graph-up-arrow",       label: "Reportes y Dashboard",  desc: "Estadísticas en tiempo real del desempeño de tu clínica." },
  { icon: "bi-bell-fill",            label: "Recordatorios",         desc: "Notificaciones automáticas por WhatsApp y correo." },
  { icon: "bi-shield-lock-fill",     label: "Seguridad",             desc: "Acceso por roles, cifrado y auditoría de sesiones." },
  { icon: "bi-phone-fill",           label: "Portal Público",        desc: "Página de citas online para tus pacientes." },
];

const ESPECIALIDADES = [
  { icon: "bi-heart-pulse-fill",       label: "Medicina General",        desc: "Consultas SOAP, signos vitales, diagnósticos CIE-10 y evolución clínica.",           color: "#3b82f6" },
  { icon: "bi-balloon-heart-fill",     label: "Pediatría",               desc: "Curva de crecimiento, carnet de vacunas y seguimiento desde el nacimiento.",          color: "#f59e0b" },
  { icon: "bi-emoji-smile-fill",       label: "Odontología",             desc: "Odontograma 2D/3D, historial dental por pieza y tratamientos detallados.",            color: "#06b6d4" },
  { icon: "bi-chat-heart-fill",        label: "Psicología",              desc: "Escalas psicológicas, análisis de bienestar y seguimiento terapéutico.",              color: "#8b5cf6" },
  { icon: "bi-stars",                  label: "Cirugía Estética",        desc: "Galería de resultados, presupuestos, consentimientos y seguimiento postoperatorio.",  color: "#ec4899" },
  { icon: "bi-gender-female",          label: "Ginecología",             desc: "Control prenatal, consultas ginecológicas y seguimiento obstétrico.",                 color: "#f43f5e" },
  { icon: "bi-heart-fill",             label: "Cardiología",             desc: "Historial cardiovascular, ECG adjunto y control de factores de riesgo.",              color: "#ef4444" },
  { icon: "bi-droplet-fill",           label: "Dermatología",            desc: "Registro de lesiones, seguimiento fotográfico y tratamientos dermatológicos.",        color: "#fb923c" },
  { icon: "bi-bandaid-fill",           label: "Traumatología y Ortopedia", desc: "Manejo de lesiones, imágenes adjuntas y seguimiento de recuperación.",              color: "#84cc16" },
  { icon: "bi-lightning-charge-fill",  label: "Neurología",              desc: "Evaluaciones neurológicas, escala de síntomas y seguimiento clínico.",               color: "#a855f7" },
  { icon: "bi-eye-fill",               label: "Oftalmología",            desc: "Agudeza visual, historial ocular y control de patologías refractivas.",              color: "#14b8a6" },
  { icon: "bi-ear-fill",               label: "Otorrinolaringología",    desc: "Evaluación auditiva, nasal y laríngea con historial completo.",                       color: "#f97316" },
  { icon: "bi-apple",                  label: "Nutrición",               desc: "Seguimiento nutricional, planes alimentarios y control de peso corporal.",           color: "#22c55e" },
  { icon: "bi-person-walking",         label: "Fisioterapia",            desc: "Plan de rehabilitación, sesiones de tratamiento y seguimiento funcional.",           color: "#0ea5e9" },
  { icon: "bi-clipboard2-pulse-fill",  label: "Medicina Interna",        desc: "Manejo integral del paciente adulto con múltiples patologías crónicas.",             color: "#6366f1" },
  { icon: "bi-flask-fill",             label: "Endocrinología",          desc: "Control hormonal, diabetes, tiroides y seguimiento metabólico.",                     color: "#d946ef" },
  { icon: "bi-activity",               label: "Gastroenterología",       desc: "Historial digestivo, adjuntos de endoscopía y seguimiento de patologías.",           color: "#78716c" },
  { icon: "bi-droplet-half",           label: "Urología",                desc: "Consultas urológicas, estudios adjuntos y manejo de patologías del tracto.",         color: "#2563eb" },
  { icon: "bi-bicycle",                label: "Medicina Deportiva",      desc: "Evaluación de rendimiento, lesiones deportivas y plan de retorno al deporte.",       color: "#10b981" },
  { icon: "bi-plus-circle-fill",       label: "Y más especialidades",    desc: "El sistema se adapta a cualquier área médica según las necesidades de tu clínica.",  color: "#64748b" },
];

export default function LandingPage({ hero3d = false }) {
  const navigate = useNavigate();
  const [cfg, setCfg] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [navScrolled, setNavScrolled] = useState(false);
  const [resenas, setResenas] = useState([]);
  const [marketing, setMarketing] = useState({ posts: [], videos: [], planes: [] });
  const [pagos, setPagos] = useState(null);
  const [periodo, setPeriodo] = useState("anual"); // "semestral" | "anual"

  useEffect(() => {
    fetch(`${API_URL}/api/config-sistema`)
      .then(r => r.json())
      .then(d => setCfg(d.data || {}))
      .catch(() => setCfg({}));
    fetch(`${API_URL}/api/resenas/publicas`)
      .then(r => r.json())
      .then(d => setResenas(d.data || []))
      .catch(() => {});
    fetch(`${API_URL}/api/marketing-medico`)
      .then(r => r.json())
      .then(d => setMarketing(d.data || { posts: [], videos: [], planes: [] }))
      .catch(() => {});
    fetch(`${API_URL}/api/config-sistema/pagos`)
      .then(r => r.json())
      .then(d => setPagos(d.data || {}))
      .catch(() => setPagos({}));
  }, []);

  // Navbar más compacta y con fondo sólido tras el primer scroll
  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // El menú móvil bloquea el scroll del fondo mientras está abierto
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [menuOpen]);

  if (!cfg) return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "#0f172a" }}>
      <div style={{ width: 40, height: 40, border: "4px solid rgba(255,255,255,.15)", borderTopColor: "#3b82f6", borderRadius: "50%", animation: "spin .7s linear infinite" }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  if (cfg.landing_activo === "0") return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "#f1f5f9", flexDirection: "column", gap: 12 }}>
      <i className="bi bi-tools" style={{ fontSize: 48, color: "#94a3b8" }} />
      <p style={{ color: "#64748b", fontWeight: 600 }}>Página en mantenimiento</p>
    </div>
  );

  const color    = cfg.landing_color_primario || cfg.color_primario || "#0E1F3C";
  const colorRgb = hexToRgb(color);
  const nombre   = cfg.nombre_sistema || "Medic-KG";
  const logoUrl  = cfg.logo_url
    ? (cfg.logo_url.startsWith("http") || cfg.logo_url.startsWith("data:")
        ? cfg.logo_url
        : `${API_URL}${cfg.logo_url}`)
    : "/logo.png";

  const simbolo = SIMBOLO_MONEDA[pagos?.moneda] || pagos?.moneda || "L.";
  const formatearPrecio = (n) => `${simbolo} ${Number(n).toLocaleString("es-HN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

  const precioPlan = (planId) => {
    const nivel = NIVEL_POR_PLAN[planId];
    // Empresarial a la medida: en vez del precio se invita a cotizar
    if (nivel === "empresarial" && pagos?.empresarial_cotizar) {
      return { cotizar: true, precio: "A tu medida", duracion: "", ahorroPct: null };
    }
    const semestral = pagos?.[`precio_${nivel}_semestral`];
    const anual = pagos?.[`precio_${nivel}_anual`];
    const total = periodo === "anual" ? anual : semestral;
    if (total == null || total === "") {
      return { precio: "Consultar", duracion: "", ahorroPct: null };
    }
    const meses = periodo === "anual" ? 12 : 6;
    const porMes = Number(total) / meses;
    let ahorroPct = null;
    let antes = null;
    if (periodo === "anual" && semestral != null && semestral !== "") {
      const porMesSemestral = Number(semestral) / 6;
      if (porMesSemestral > 0) ahorroPct = Math.round((1 - porMes / porMesSemestral) * 100);
      if (ahorroPct > 0) antes = `${formatearPrecio(porMesSemestral)}/mes`;
    }
    return {
      precio: `${formatearPrecio(porMes)}/mes`,
      antes,
      duracion: periodo === "anual" ? "Total anual" : "Total semestral",
      total: formatearPrecio(total),
      detallePeriodo: periodo === "anual" ? "un pago por 12 meses" : "un pago por 6 meses",
      ahorroPct: ahorroPct > 0 ? ahorroPct : null,
    };
  };

  // Mayor ahorro del plan anual frente al semestral (para el aviso y la etiqueta del selector)
  const ahorroMax = Object.values(NIVEL_POR_PLAN).reduce((max, nivel) => {
    const s = Number(pagos?.[`precio_${nivel}_semestral`]);
    const a = Number(pagos?.[`precio_${nivel}_anual`]);
    if (!(s > 0) || !(a > 0)) return max;
    return Math.max(max, Math.round((1 - (a / 12) / (s / 6)) * 100));
  }, 0);
  const navidad = esTemporadaNavidad() && ahorroMax > 0;

  const parsePlanes = () => [
    {
      id: "trial",
      label: "Básico",
      badge: null,
      subtitulo: "Ideal para médico independiente o consultorio pequeño",
      ...precioPlan("trial"),
      features: tryParse(cfg.landing_plan_trial_features),
      icon: "bi-person-badge-fill",
      color: "#3b82f6",
      highlight: false,
    },
    {
      id: "semestral",
      label: "Avanzado",
      badge: "Popular",
      subtitulo: "Ideal para clínicas pequeñas con mayor flujo de pacientes",
      ...precioPlan("semestral"),
      features: tryParse(cfg.landing_plan_semestral_features),
      icon: "bi-building-fill",
      color,
      highlight: true,
    },
    {
      id: "anual",
      label: "Empresarial",
      badge: "Completo",
      subtitulo: "Ideal para clínicas, centros médicos y consultorios multi-área",
      ...precioPlan("anual"),
      features: tryParse(cfg.landing_plan_anual_features),
      icon: "bi-buildings-fill",
      color: "#10b981",
      highlight: false,
    },
  ];

  const whatsapp = cfg.landing_whatsapp?.replace(/\D/g, "");
  const planes   = parsePlanes();

  const scrollTo = (id) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <MotionConfig reducedMotion="user">
      <NieveNavidad />
      <MusicaNavidad />
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
        @keyframes spin  { to { transform: rotate(360deg); } }
        .promo-navidad { position: relative; overflow: hidden; display: flex; align-items: center; gap: 14px; max-width: 620px; margin: 22px auto 0; padding: 14px 18px; border-radius: 18px; color: #fff; background: linear-gradient(120deg, #991b1b 0%, #dc2626 55%, #b91c1c 100%); border-bottom: 4px solid #16a34a; box-shadow: 0 12px 30px rgba(185,28,28,.28); }
        .promo-navidad::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.25) 50%, transparent 70%); transform: translateX(-100%); animation: promoBrillo 3.2s ease-in-out infinite; pointer-events: none; }
        @keyframes promoBrillo { 0%, 35% { transform: translateX(-100%); } 75%, 100% { transform: translateX(100%); } }
        .promo-navidad-ico { width: 46px; height: 46px; flex-shrink: 0; border-radius: 14px; background: rgba(255,255,255,.18); display: flex; align-items: center; justify-content: center; font-size: 1.4rem; animation: promoSalto 2.4s ease-in-out infinite; }
        @keyframes promoSalto { 0%, 100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-3px) rotate(-6deg); } }
        .promo-navidad-cuerpo { flex: 1 1 0; min-width: 0; text-align: left; }
        .promo-navidad-tit { font-size: 12px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; opacity: .92; }
        .promo-navidad-txt { font-size: 16px; line-height: 1.35; }
        .promo-navidad-btn { margin-left: auto; flex-shrink: 0; border: none; border-radius: 999px; padding: 9px 16px; background: #fff; color: #b91c1c; font-weight: 800; font-size: 13px; cursor: pointer; position: relative; z-index: 1; }
        @media (max-width: 560px) { .promo-navidad { flex-wrap: wrap; } .promo-navidad-btn { margin-left: 60px; } .promo-navidad-txt { font-size: 14.5px; } }
        @media (prefers-reduced-motion: reduce) { .promo-navidad::after, .promo-navidad-ico { animation: none; } }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .lp-btn-primary {
          background: ${color}; color: #fff; border: none;
          padding: 14px 32px; border-radius: 14px; font-size: 15px; font-weight: 700;
          cursor: pointer; transition: transform .18s, box-shadow .18s;
          box-shadow: 0 6px 24px rgba(${colorRgb},.35);
        }
        .lp-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 12px 32px rgba(${colorRgb},.45); }
        .lp-btn-outline {
          background: transparent; color: ${color};
          border: 2px solid ${color}; padding: 13px 30px;
          border-radius: 14px; font-size: 15px; font-weight: 700;
          cursor: pointer; transition: background .18s, color .18s;
        }
        .lp-btn-outline:hover { background: ${color}; color: #fff; }
        .feature-card:hover { transform: translateY(-4px); box-shadow: 0 12px 36px rgba(0,0,0,.1) !important; }
        .mkt-chip { transition: transform .2s ease, background .2s ease, border-color .2s ease; }
        .mkt-chip:hover { transform: translateY(-2px); background: rgba(255,255,255,.16) !important; border-color: rgba(255,255,255,.35) !important; }
        .plan-card { transition: transform .2s, box-shadow .2s; }
        .plan-card:hover { transform: translateY(-6px); box-shadow: 0 20px 48px rgba(0,0,0,.12) !important; }
        .nav-link-lp {
          position: relative; background: none; border: none; color: rgba(255,255,255,.82);
          font-size: 13.5px; font-weight: 600; letter-spacing: .01em; cursor: pointer;
          padding: 8px 2px; margin: 0 10px; transition: color .15s;
        }
        .nav-link-lp::after {
          content: ""; position: absolute; left: 2px; right: 2px; bottom: 3px; height: 2px;
          background: #fff; border-radius: 2px; transform: scaleX(0); transform-origin: left;
          transition: transform .2s ease;
        }
        .nav-link-lp:hover { color: #fff; }
        .nav-link-lp:hover::after { transform: scaleX(1); }
        .nav-cta-lp {
          display: inline-flex; align-items: center; gap: 7px;
          background: rgba(255,255,255,.14); border: 1.5px solid rgba(255,255,255,.4);
          color: #fff; font-size: 13.5px; font-weight: 700; letter-spacing: .01em;
          padding: 8px 16px; border-radius: 999px; cursor: pointer; white-space: nowrap;
          transition: background .15s, border-color .15s, transform .15s;
        }
        .nav-cta-lp:hover { background: rgba(255,255,255,.24); border-color: rgba(255,255,255,.6); transform: translateY(-1px); }
        .nav-login-btn {
          background: transparent; border: 1.5px solid rgba(255,255,255,.3); color: #fff;
          border-radius: 999px; padding: 7px 18px; font-size: 13px; font-weight: 700;
          cursor: pointer; transition: background .15s, border-color .15s; white-space: nowrap;
        }
        .nav-login-btn:hover { background: rgba(255,255,255,.14); border-color: rgba(255,255,255,.5); }
        .nav-divider-lp { width: 1px; height: 22px; background: rgba(255,255,255,.2); margin: 0 6px; }
        .mobile-link-lp {
          display: flex; align-items: center; gap: 12px; width: 100%; text-align: left;
          background: none; border: none; color: rgba(255,255,255,.88); font-size: 15px; font-weight: 600;
          padding: 14px 20px; cursor: pointer; min-height: 48px; border-radius: 12px;
          transition: background .15s;
        }
        .mobile-link-lp:hover, .mobile-link-lp:active { background: rgba(255,255,255,.08); }
        .mobile-link-lp i { font-size: 17px; width: 20px; text-align: center; color: rgba(255,255,255,.6); flex-shrink: 0; }
        @media (max-width: 640px) {
          .hero-btns { flex-direction: column; }
          .planes-grid { grid-template-columns: 1fr !important; }
          .features-grid { grid-template-columns: 1fr 1fr !important; }
          .mkt-grid { grid-template-columns: 1fr !important; gap: 28px !important; }
        }
        @media (max-width: 640px) {
          .nos-stats { grid-template-columns: 1fr 1fr !important; }
          .nos-stats > :last-child:nth-child(odd) { grid-column: 1 / -1; }
        }
        @media (max-width: 900px) {
          .mkt-grid { grid-template-columns: 1fr !important; gap: 32px !important; }
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
        }
        @keyframes waPulse {
          0%   { box-shadow: 0 0 0 0 rgba(37,211,102,.6), 0 6px 24px rgba(37,211,102,.4); }
          60%  { box-shadow: 0 0 0 16px rgba(37,211,102,0), 0 6px 24px rgba(37,211,102,.4); }
          100% { box-shadow: 0 0 0 0 rgba(37,211,102,0), 0 6px 24px rgba(37,211,102,.4); }
        }
        @keyframes waRing {
          0%,100% { transform: rotate(0deg); }
          10%      { transform: rotate(-12deg); }
          20%      { transform: rotate(12deg); }
          30%      { transform: rotate(-10deg); }
          40%      { transform: rotate(10deg); }
          50%      { transform: rotate(-6deg); }
          60%      { transform: rotate(6deg); }
          70%      { transform: rotate(0deg); }
        }
        .wa-float-btn {
          position: fixed;
          bottom: 28px;
          right: 28px;
          z-index: 9999;
          width: 60px;
          height: 60px;
          border-radius: 50%;
          background: linear-gradient(135deg, #25d366 0%, #128c7e 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          text-decoration: none;
          animation: waPulse 2.2s ease-in-out infinite;
          transition: transform .2s, width .3s, border-radius .3s, padding .3s;
          overflow: hidden;
        }
        .wa-float-btn i {
          font-size: 30px;
          color: #fff;
          animation: waRing 3.5s ease-in-out infinite;
          flex-shrink: 0;
        }
        .wa-float-label {
          color: #fff;
          font-size: 14px;
          font-weight: 700;
          white-space: nowrap;
          max-width: 0;
          overflow: hidden;
          opacity: 0;
          transition: max-width .3s ease, opacity .25s ease, margin-left .3s ease;
          margin-left: 0;
        }
        .wa-float-btn:hover {
          width: auto;
          border-radius: 30px;
          padding: 0 20px;
          transform: translateY(-3px);
          animation: none;
          box-shadow: 0 10px 32px rgba(37,211,102,.5);
        }
        .wa-float-btn:hover .wa-float-label {
          max-width: 160px;
          opacity: 1;
          margin-left: 10px;
        }
        .wa-float-btn:hover i { animation: none; }
      `}</style>

      {/* ── NAVBAR ── */}
      <nav style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 1000,
        background: navScrolled
          ? `linear-gradient(90deg, ${darken(color, 6)} 0%, ${darken(color, 30)} 100%)`
          : `linear-gradient(90deg, ${color} 0%, ${darken(color, 25)} 100%)`,
        backdropFilter: navScrolled ? "blur(10px)" : "none",
        boxShadow: navScrolled ? "0 4px 24px rgba(0,0,0,.35)" : "0 2px 20px rgba(0,0,0,.2)",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 24px", height: navScrolled ? 56 : 64,
        transition: "height .25s ease, box-shadow .25s ease, background .25s ease",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <img src={logoUrl} alt={nombre} style={{ height: navScrolled ? 40 : 48, objectFit: "contain", transition: "height .25s ease" }} />
          <span style={{ color: "#fff", fontWeight: 800, fontSize: 17, letterSpacing: "-.3px", whiteSpace: "nowrap" }}>{nombre}</span>
        </div>
        <div style={{ display: "flex", gap: 0, alignItems: "center" }}>
          <div className="d-none d-lg-flex" style={{ alignItems: "center" }}>
            <button className="nav-link-lp" onClick={() => scrollTo("especialidades")}>Especialidades</button>
            <button className="nav-link-lp" onClick={() => scrollTo("caracteristicas")}>Características</button>
            {cfg.marketing_activo !== "0" && (
              <button className="nav-link-lp" onClick={() => navigate("/marketing-medico")}>Marketing Médico</button>
            )}
            <button className="nav-link-lp" onClick={() => scrollTo("planes")}>Planes</button>
            <button className="nav-link-lp" onClick={() => scrollTo("resenas")}>Reseñas</button>
            <button className="nav-link-lp" onClick={() => scrollTo("nosotros")}>Nosotros</button>
            <button className="nav-link-lp" onClick={() => scrollTo("contacto")}>Contacto</button>
          </div>
          <span className="d-none d-lg-block nav-divider-lp" />
          <button className="nav-cta-lp d-none d-lg-inline-flex" onClick={() => navigate("/agenda-tu-consulta")}>
            <i className="bi bi-calendar2-heart" />Agenda tu consulta
          </button>
          <button className="nav-login-btn d-none d-lg-inline-flex" style={{ marginLeft: 10 }} onClick={() => navigate("/login")}>
            <i className="bi bi-box-arrow-in-right me-1" />Iniciar sesión
          </button>
          {/* Mobile menu button */}
          <button
            className="d-lg-none"
            onClick={() => setMenuOpen(v => !v)}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={menuOpen}
            style={{ background: "none", border: "none", color: "#fff", fontSize: 22, cursor: "pointer", padding: 11, display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <i className={`bi ${menuOpen ? "bi-x-lg" : "bi-list"}`} aria-hidden="true" />
          </button>
        </div>
      </nav>

      {/* Menú móvil: panel con overlay, cierra tocando fuera */}
      {menuOpen && (
        <>
          <div
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
            style={{ position: "fixed", inset: 0, top: 64, zIndex: 998, background: "rgba(0,0,0,.5)", animation: "fadeUp .2s ease both" }}
          />
          <div
            role="dialog" aria-modal="true" aria-label="Menú de navegación"
            style={{
              position: "fixed", top: 64, left: 0, right: 0, zIndex: 999, maxHeight: "calc(100vh - 64px)", overflowY: "auto",
              background: `linear-gradient(180deg, ${darken(color, 15)} 0%, ${darken(color, 28)} 100%)`,
              borderTop: "1px solid rgba(255,255,255,.1)", boxShadow: "0 16px 40px rgba(0,0,0,.4)",
              padding: "18px 14px calc(env(safe-area-inset-bottom, 0px) + 18px)",
              display: "flex", flexDirection: "column", gap: 4,
              animation: "fadeUp .22s ease both",
            }}
          >
            <button
              className="nav-cta-lp"
              style={{ justifyContent: "center", padding: "13px 18px", fontSize: 15, marginBottom: 10, background: "rgba(255,255,255,.16)" }}
              onClick={() => { setMenuOpen(false); navigate("/agenda-tu-consulta"); }}
            >
              <i className="bi bi-calendar2-heart" />Agenda tu consulta médica
            </button>

            {[
              ["bi-heart-pulse-fill", "Especialidades", "especialidades"],
              ["bi-grid-1x2-fill", "Características", "caracteristicas"],
              ...(cfg.marketing_activo !== "0" ? [["bi-megaphone-fill", "Marketing Médico", null]] : []),
              ["bi-credit-card-fill", "Planes", "planes"],
              ["bi-star-fill", "Reseñas", "resenas"],
              ["bi-building-fill-check", "Nosotros", "nosotros"],
              ["bi-envelope-heart-fill", "Contacto", "contacto"],
            ].map(([icon, label, id]) => (
              <button key={label} className="mobile-link-lp"
                onClick={() => { if (id) scrollTo(id); else { setMenuOpen(false); navigate("/marketing-medico"); } }}>
                <i className={`bi ${icon}`} aria-hidden="true" />{label}
              </button>
            ))}

            <div style={{ borderTop: "1px solid rgba(255,255,255,.12)", margin: "10px 4px 4px" }} />
            <button className="mobile-link-lp" onClick={() => { setMenuOpen(false); navigate("/login"); }}>
              <i className="bi bi-box-arrow-in-right" aria-hidden="true" />Iniciar sesión
            </button>
          </div>
        </>
      )}

      {/* ── HERO 3D (vista previa: /inicio-3d) ── */}
      {hero3d && (
        <Suspense fallback={<section style={{ minHeight: "100vh", background: "#02060f" }} />}>
        <MedicKGHero
          eyebrow="Sistema de gestión clínica"
          titleLead="Medic-KG:"
          titleAccent="digitaliza tu clínica"
          subtitle="Gestiona tus pacientes, citas y expedientes clínicos desde una sola plataforma"
          actions={[
            whatsapp
              ? {
                  label: "Solicitar demostración", icon: "bi-play-circle-fill", variant: "primary", external: true,
                  href: `https://wa.me/${whatsapp}?text=Hola, quiero solicitar una demostración de ${nombre}`,
                }
              : { label: "Solicitar demostración", icon: "bi-play-circle-fill", variant: "primary", onClick: () => scrollTo("contacto") },
            { label: "Conocer funcionalidades", icon: "bi-grid-1x2-fill", variant: "ghost", onClick: () => scrollTo("caracteristicas") },
          ]}
          features={[
            { icon: "bi-building-check", label: "Multi-clínica", desc: "Soporte para varias sedes" },
            { icon: "bi-shield-lock-fill", label: "Seguro", desc: "Datos cifrados y protegidos" },
            { icon: "bi-lightning-charge-fill", label: "Rápido", desc: "Acceso desde cualquier dispositivo" },
          ]}
        />
        </Suspense>
      )}

      {/* ── HERO ── */}
      {!hero3d && <section style={{
        minHeight: "100vh", paddingTop: 60,
        background: `linear-gradient(145deg, ${color} 0%, ${darken(color, 35)} 55%, #0f172a 100%)`,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        textAlign: "center", padding: "100px 24px 80px", position: "relative", overflow: "hidden",
      }}>
        {/* Decoración fondo */}
        <div style={{ position: "absolute", top: -80, right: -80, width: 420, height: 420, borderRadius: "50%", background: "rgba(255,255,255,.04)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: -100, left: -100, width: 340, height: 340, borderRadius: "50%", background: "rgba(255,255,255,.03)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 720, animation: "fadeUp .6s ease both", position: "relative" }}>
          <div style={{ marginBottom: 24 }}>
            <img src={logoUrl} alt={nombre} style={{ height: 210, objectFit: "contain", filter: "drop-shadow(0 6px 24px rgba(0,0,0,.4))" }} />
          </div>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 7,
            background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.2)",
            borderRadius: 100, padding: "6px 16px", marginBottom: 20,
            color: "rgba(255,255,255,.9)", fontSize: 13, fontWeight: 600,
          }}>
            <i className="bi bi-stars" />
            Sistema de gestión clínica
          </div>
          <StaggerHeadline
            text={cfg.landing_tagline || nombre}
            style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)", fontWeight: 900, color: "#fff", lineHeight: 1.15, marginBottom: 20, letterSpacing: "-.5px" }}
          />
          {cfg.landing_descripcion && (
            <p style={{ fontSize: "clamp(1rem, 2vw, 1.2rem)", color: "rgba(255,255,255,.78)", lineHeight: 1.7, marginBottom: 36, maxWidth: 580, margin: "0 auto 36px" }}>
              {cfg.landing_descripcion}
            </p>
          )}
          <div className="hero-btns" style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap" }}>
            <button className="lp-btn-primary" onClick={() => scrollTo("planes")}>
              <i className="bi bi-rocket-takeoff-fill me-2" />Ver planes
            </button>
            <button
              className="lp-btn-outline"
              onClick={() => navigate("/agenda-tu-consulta")}
              style={{ background: "rgba(255,255,255,.12)", border: "2px solid rgba(255,255,255,.4)", color: "#fff" }}
            >
              <i className="bi bi-calendar2-heart me-2" />Agenda tu consulta médica
            </button>
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp}?text=Hola, quiero información sobre ${nombre}`}
                target="_blank" rel="noopener noreferrer"
                className="lp-btn-outline"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8,
                  background: "rgba(255,255,255,.12)", border: "2px solid rgba(255,255,255,.4)", color: "#fff" }}
              >
                <i className="bi bi-whatsapp" />Contáctanos
              </a>
            )}
          </div>
        </div>

        {/* Stats rápidos */}
        <div style={{ marginTop: 64, display: "flex", gap: 32, flexWrap: "wrap", justifyContent: "center" }}>
          {[
            { icon: "bi-building-check", val: "Multi-clínica", desc: "Soporte para varias sedes" },
            { icon: "bi-shield-check-fill", val: "Seguro", desc: "Datos cifrados y protegidos" },
            { icon: "bi-lightning-charge-fill", val: "Rápido", desc: "Acceso desde cualquier dispositivo" },
          ].map((s, i) => (
            <Reveal key={s.val} delay={0.4 + i * 0.08} style={{ textAlign: "center", color: "rgba(255,255,255,.85)" }}>
              <i className={`bi ${s.icon}`} style={{ fontSize: 26, color: "rgba(255,255,255,.7)", display: "block", marginBottom: 6 }} />
              <div style={{ fontWeight: 800, fontSize: 15 }}>{s.val}</div>
              <div style={{ fontSize: 12, opacity: .7, marginTop: 2 }}>{s.desc}</div>
            </Reveal>
          ))}
        </div>
      </section>}

      {/* ── ESPECIALIDADES ── */}
      <section id="especialidades" style={{ background: "#fff", padding: "80px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "1px" }}>
              Especialidades
            </span>
            <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>
              Diseñado para cada área médica
            </h2>
            <p style={{ fontSize: 16, color: "#64748b", marginTop: 12, maxWidth: 560, margin: "12px auto 0" }}>
              Un solo sistema para todas tus especialidades. Pediatría, adultos y más.
            </p>
            <p style={{ fontSize: 13, color: "#94a3b8", marginTop: 10, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i className="bi bi-hand-index" /> Pasa el mouse o toca una especialidad para ver qué incluye
            </p>
          </div>
          <EspecialidadesFlip items={ESPECIALIDADES} onVerQueIncluye={() => scrollTo("caracteristicas")} />
        </div>
      </section>

      {/* ── CARACTERÍSTICAS ── */}
      <section id="caracteristicas" style={{ background: "#f8fafc", padding: "80px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <span style={{ fontSize: 16, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "1px" }}>
              ¿Qué incluye?
            </span>
            <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>
              Todo lo que tu clínica necesita
            </h2>
            {planes.some(p => p.features?.length) && (
              <p style={{ fontSize: 16, color: "#64748b", maxWidth: 560, margin: "12px auto 0" }}>
                Elige un plan y descubre todo lo que incluye.
              </p>
            )}
          </div>
          {planes.some(p => p.features?.length) ? (
            <FuncionesPorPlan planes={planes} onVerPrecio={() => scrollTo("planes")} />
          ) : (
            <div className="features-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 18 }}>
              {FEATURES.map((f, i) => (
                <Reveal
                  key={i}
                  delay={i * 0.05}
                  className="feature-card"
                  style={{
                    background: "#fff", borderRadius: 16, padding: "22px 20px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 2px 12px rgba(0,0,0,.05)",
                    transition: "transform .2s, box-shadow .2s",
                  }}
                >
                  <div style={{
                    width: 44, height: 44, borderRadius: 12, marginBottom: 14,
                    background: `rgba(${colorRgb},.1)`, border: `1px solid rgba(${colorRgb},.2)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <i className={`bi ${f.icon}`} style={{ fontSize: 20, color }} />
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a", marginBottom: 6 }}>{f.label}</div>
                  <div style={{ fontSize: 13, color: "#64748b", lineHeight: 1.55 }}>{f.desc}</div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── AGENDA TU CONSULTA: médicos del directorio en carrusel ── */}
      <DoctoresCarrusel
        id="medicos"
        style={{ background: "#fff", padding: "80px 0 72px", overflow: "hidden" }}
        cardColor={(cfg.directorio_color_tarjetas || "#213665").trim()}
        bandColor={(cfg.directorio_color_franja || "#eef2f7").trim()}
        onSelect={(slug) => navigate(`/p/${slug}`)}
        encabezado={
          <div style={{ textAlign: "center", marginBottom: 26, padding: "0 24px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "1px" }}>
              <i className="bi bi-calendar2-heart" />{cfg.directorio_badge_texto || "Directorio médico"}
            </span>
            <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>
              {cfg.directorio_titulo || "Agenda tu consulta médica"}
            </h2>
            <p style={{ fontSize: 16, color: "#64748b", maxWidth: 560, margin: "12px auto 0" }}>
              {cfg.directorio_subtitulo || "Los mejores médicos y especialistas los encuentras aquí. Compara perfiles y agenda tu cita en línea, sin llamadas ni esperas."}
            </p>
          </div>
        }
        pie={
          <div style={{ textAlign: "center", marginTop: 10, padding: "0 24px" }}>
            <button className="lp-btn-primary" onClick={() => navigate("/agenda-tu-consulta")}>
              <i className="bi bi-search me-2" />Ver todos los médicos
            </button>
          </div>
        }
      />

      {/* ── MARKETING MÉDICO ── */}
      {cfg.marketing_activo !== "0" && (() => {
        const hayPreview = construirItems(marketing.posts, marketing.videos).length > 0;
        const go = () => navigate("/marketing-medico");

        return (
        <section id="marketing" style={{ background: `linear-gradient(135deg, ${color} 0%, ${darken(color, 32)} 100%)`, padding: "92px 24px", color: "#fff", position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -160, right: -120, width: 420, height: 420, borderRadius: "50%", background: "rgba(255,255,255,.045)" }} />
          <div style={{ position: "absolute", bottom: -180, left: -140, width: 380, height: 380, borderRadius: "50%", background: "rgba(255,255,255,.03)" }} />
          <div style={{ maxWidth: 1080, margin: "0 auto", position: "relative", display: "grid", gridTemplateColumns: "1fr 1.05fr", gap: 56, alignItems: "center" }} className="mkt-grid">

            <Reveal>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "1.2px", color: "#fff", background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.2)", padding: "6px 14px", borderRadius: 999 }}>
                <i className="bi bi-megaphone-fill" />{cfg.marketing_home_badge || "Marketing Médico"}
              </span>
              <h2 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.7rem)", fontWeight: 800, marginTop: 18, marginBottom: 16, lineHeight: 1.15 }}>
                {cfg.marketing_home_titulo || "Haz crecer tu consulta"}
              </h2>
              <p style={{ fontSize: 16, color: "rgba(255,255,255,.82)", lineHeight: 1.75, marginBottom: 22 }}>
                {cfg.marketing_home_texto}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 30 }}>
                {["Redes sociales", "Reels y video", "Identidad visual", "Pauta digital"].map(t => (
                  <span key={t} className="mkt-chip" style={{ fontSize: 12.5, fontWeight: 600, color: "rgba(255,255,255,.9)", background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.14)", padding: "5px 12px", borderRadius: 8 }}>{t}</span>
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
                <button className="lp-btn-primary" style={{ background: "#fff", color }} onClick={go}>
                  Conocer más <i className="bi bi-arrow-right ms-1" />
                </button>
                {marketing.planes?.length > 0 && (
                  <button onClick={go} style={{ background: "none", border: "none", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 4 }}>
                    Ver planes
                  </button>
                )}
              </div>
            </Reveal>

            {hayPreview ? (
              <Reveal delay={0.15} style={{ minWidth: 0 }}>
                <MarketingShowcase posts={marketing.posts} videos={marketing.videos} color={color} onGallery={go} />
              </Reveal>
            ) : (
              <div style={{ display: "grid", gap: 14 }}>
                {[
                  { icon: "bi-images", t: "Contenido", d: "Publicaciones y piezas gráficas con identidad profesional." },
                  { icon: "bi-play-btn-fill", t: "Video", d: "Testimonios y reels que transmiten cercanía y confianza." },
                  { icon: "bi-graph-up-arrow", t: "Estrategia", d: "Planes de acompañamiento para atraer más pacientes." },
                ].map((c, i) => (
                  <div key={i} style={{ display: "flex", gap: 14, alignItems: "flex-start", background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.14)", borderRadius: 14, padding: "16px 18px" }}>
                    <i className={`bi ${c.icon}`} style={{ fontSize: 22, color: "#fff", flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{c.t}</div>
                      <div style={{ fontSize: 13, color: "rgba(255,255,255,.72)", lineHeight: 1.55 }}>{c.d}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        );
      })()}

      {/* ── PLANES ── */}
      <section id="planes" style={{ background: "#f8fafc", padding: "80px 24px" }}>
        <div style={{ maxWidth: 1000, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "1px" }}>
              Precios
            </span>
            <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>
              Planes para cada etapa
            </h2>
            {navidad && (
              <div className="promo-navidad">
                <div className="promo-navidad-ico"><i className="bi bi-gift-fill" /></div>
                <div className="promo-navidad-cuerpo">
                  <div className="promo-navidad-tit">
                    <i className="bi bi-snow2 me-1" />Descuento navideño
                  </div>
                  <div className="promo-navidad-txt">
                    Hasta <strong>{ahorroMax}% de descuento</strong> si contratas el <strong>plan Anual</strong>
                  </div>
                </div>
                {periodo !== "anual" && (
                  <button type="button" className="promo-navidad-btn" onClick={() => setPeriodo("anual")}>
                    Ver precios <i className="bi bi-arrow-right" />
                  </button>
                )}
              </div>
            )}
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "#e2e8f0", borderRadius: 999, padding: 4, marginTop: 28 }}>
              {["semestral", "anual"].map(p => (
                <button
                  key={p}
                  onClick={() => setPeriodo(p)}
                  style={{
                    display: "flex", alignItems: "center", gap: 8,
                    border: "none", borderRadius: 999, padding: "9px 20px",
                    fontSize: 13.5, fontWeight: 700, cursor: "pointer",
                    background: periodo === p ? "#fff" : "transparent",
                    color: periodo === p ? "#0f172a" : "#64748b",
                    boxShadow: periodo === p ? "0 2px 10px rgba(0,0,0,.08)" : "none",
                    transition: "background .15s, color .15s",
                  }}
                >
                  {p === "semestral" ? "Semestral" : "Anual"}
                  {p === "anual" && (
                    ahorroMax > 0 && (
                    <span style={{ background: navidad ? "#dc2626" : "#10b981", color: "#fff", fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px" }}>
                      {navidad ? <><i className="bi bi-gift-fill me-1" />-{ahorroMax}%</> : `Ahorra hasta ${ahorroMax}%`}
                    </span>
                  ))}
                </button>
              ))}
            </div>
          </div>
          <div className="planes-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }}>
            {planes.map((plan, i) => (
              <Reveal
                key={plan.id}
                delay={i * 0.1}
                className="plan-card"
                style={{
                  borderRadius: 20, padding: "32px 28px",
                  border: plan.highlight ? `2px solid ${plan.color}` : "1px solid #e2e8f0",
                  background: plan.highlight ? `linear-gradient(145deg, ${plan.color}08, #fff)` : "#fff",
                  boxShadow: plan.highlight ? `0 8px 40px rgba(${hexToRgb(plan.color)},.18)` : "0 2px 16px rgba(0,0,0,.06)",
                  position: "relative", overflow: "hidden",
                }}
              >
                {navidad && plan.id === "semestral" && (
                  <>
                    {/* Moño navideño de regalo sobre el plan Avanzado */}
                    <div aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, background: "linear-gradient(180deg,#ef4444,#b91c1c)" }} />
                    <svg aria-hidden="true" className="mono-navidad" viewBox="0 0 120 84" width="124" height="87"
                      style={{ position: "absolute", top: -4, left: "50%", marginLeft: -62, zIndex: 2, filter: "drop-shadow(0 6px 8px rgba(153,27,27,.35))" }}>
                      <defs>
                        <linearGradient id="monoRojo" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0" stopColor="#f87171" /><stop offset=".5" stopColor="#dc2626" /><stop offset="1" stopColor="#991b1b" />
                        </linearGradient>
                      </defs>
                      <path d="M56 40 L40 80 L48 74 L54 82 L60 44 Z" fill="url(#monoRojo)" />
                      <path d="M64 40 L80 80 L72 74 L66 82 L60 44 Z" fill="url(#monoRojo)" />
                      <path d="M58 36 C40 6 8 8 10 30 C12 50 42 46 58 40 Z" fill="url(#monoRojo)" />
                      <path d="M62 36 C80 6 112 8 110 30 C108 50 78 46 62 40 Z" fill="url(#monoRojo)" />
                      <path d="M52 34 C40 20 22 18 20 28" stroke="#7f1d1d" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".55" />
                      <path d="M68 34 C80 20 98 18 100 28" stroke="#7f1d1d" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".55" />
                      <path d="M24 22 C30 16 40 16 46 22" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".45" />
                      <path d="M74 22 C80 16 90 16 96 22" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".45" />
                      <rect x="50" y="28" width="20" height="18" rx="7" fill="url(#monoRojo)" stroke="#991b1b" strokeWidth="1.5" />
                      <ellipse cx="57" cy="33" rx="4" ry="2" fill="#fff" opacity=".5" />
                    </svg>
                  </>
                )}
                {plan.badge && (
                  <div style={{
                    position: "absolute", top: 16, right: -28,
                    background: plan.color, color: "#fff",
                    fontSize: 11, fontWeight: 700, padding: "4px 36px",
                    transform: "rotate(45deg)", transformOrigin: "center",
                  }}>
                    {plan.badge}
                  </div>
                )}
                <div style={{
                  width: 48, height: 48, borderRadius: 14, marginBottom: 18,
                  background: `${plan.color}18`, border: `1px solid ${plan.color}40`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <i className={`bi ${plan.icon}`} style={{ fontSize: 22, color: plan.color }} />
                </div>
                <div style={{ fontSize: "clamp(15px, 1.6vw, 17px)", fontWeight: 800, color: plan.color, textTransform: "uppercase", letterSpacing: ".5px", marginBottom: 4 }}>
                  Plan {plan.label}
                </div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", fontWeight: 900, color: "#0f172a", lineHeight: 1 }}>
                    {plan.precio}
                  </div>
                  {plan.ahorroPct && (
                    navidad ? (
                      <span style={{ background: "linear-gradient(135deg,#dc2626,#b91c1c)", color: "#fff", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "3px 10px", boxShadow: "0 4px 12px rgba(220,38,38,.3)" }}>
                        <i className="bi bi-gift-fill me-1" />-{plan.ahorroPct}% navideño
                      </span>
                    ) : (
                      <span style={{ background: "#10b98118", color: "#10b981", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "3px 9px" }}>
                        Ahorras {plan.ahorroPct}%
                      </span>
                    )
                  )}
                </div>
                {navidad && plan.antes && (
                  <div style={{ fontSize: 13, color: "#94a3b8", marginTop: 6 }}>
                    Antes <span style={{ textDecoration: "line-through" }}>{plan.antes}</span>
                  </div>
                )}
                {plan.cotizar ? (
                  <div style={{
                    marginTop: 10, marginBottom: 12, padding: "10px 12px", borderRadius: 12,
                    background: `${plan.color}14`, border: `1.5px solid ${plan.color}55`,
                    display: "flex", alignItems: "center", gap: 10,
                  }}>
                    <i className="bi bi-chat-square-text-fill" style={{ fontSize: 20, color: plan.color, flexShrink: 0 }} />
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a", lineHeight: 1.35 }}>
                      Cotiza tu centro médico o consultorio
                      <div style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>Precio según usuarios, sucursales y módulos</div>
                    </div>
                  </div>
                ) : plan.total ? (
                  <div style={{
                    marginTop: 10, marginBottom: 12, padding: "9px 12px", borderRadius: 12,
                    background: `${plan.color}14`, border: `1.5px solid ${plan.color}55`,
                    display: "flex", alignItems: "center", gap: 10,
                  }}>
                    <i className="bi bi-calendar-check-fill" style={{ fontSize: 22, color: plan.color, flexShrink: 0 }} />
                    <div style={{ lineHeight: 1.25 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: plan.color, textTransform: "uppercase", letterSpacing: ".4px" }}>{plan.duracion}</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: "#0f172a" }}>{plan.total}</div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "#64748b" }}>{plan.detallePeriodo}</div>
                    </div>
                  </div>
                ) : <div style={{ marginBottom: 8 }} />}
                {plan.subtitulo && (
                  <div style={{ fontSize: 12, color: "#64748b", marginBottom: 18, lineHeight: 1.5, background: `${plan.color}0d`, borderRadius: 8, padding: "6px 10px" }}>
                    {plan.subtitulo}
                  </div>
                )}
                <ul style={{ listStyle: "none", padding: 0, margin: "0 0 28px", display: "flex", flexDirection: "column", gap: 10 }}>
                  {plan.features.map((f, i) => (
                    <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 14, color: "#475569" }}>
                      <i className="bi bi-check-circle-fill" style={{ color: plan.color, fontSize: 15, flexShrink: 0, marginTop: 1 }} />
                      {f}
                    </li>
                  ))}
                </ul>
                {plan.cotizar ? (
                  whatsapp ? (
                    <a
                      href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, quiero cotizar el plan ${plan.label} de ${nombre} para mi centro médico / consultorio`)}`}
                      target="_blank" rel="noopener noreferrer"
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        textDecoration: "none", background: plan.color, color: "#fff",
                        border: `2px solid ${plan.color}`, borderRadius: 12, padding: "13px 0",
                        fontWeight: 700, fontSize: 14.5,
                        boxShadow: `0 8px 22px -8px rgba(${hexToRgb(plan.color)},.6)`,
                      }}
                    >
                      <i className="bi bi-whatsapp" />Cotizar ahora
                    </a>
                  ) : (
                    <button
                      onClick={() => scrollTo("contacto")}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        background: plan.color, color: "#fff", border: `2px solid ${plan.color}`,
                        borderRadius: 12, padding: "13px 0", fontWeight: 700, fontSize: 14.5, cursor: "pointer",
                      }}
                    >
                      <i className="bi bi-chat-dots-fill" />Cotizar ahora
                    </button>
                  )
                ) : plan.precio !== "Consultar" ? (
                  <>
                    {/* CTA primario: compra autoservicio */}
                    <a
                      href={`/solicitar-plan?nivel=${NIVEL_POR_PLAN[plan.id] || "basico"}&plan=${periodo}`}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        textAlign: "center", textDecoration: "none",
                        background: plan.color, color: "#fff",
                        border: `2px solid ${plan.color}`,
                        borderRadius: 12, padding: "13px 0", fontWeight: 700, fontSize: 14.5,
                        boxShadow: `0 8px 22px -8px rgba(${hexToRgb(plan.color)},.6)`,
                        transition: "transform .16s, box-shadow .16s, filter .16s",
                      }}
                      onMouseOver={e => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.filter = "brightness(1.06)"; e.currentTarget.style.boxShadow = `0 12px 26px -8px rgba(${hexToRgb(plan.color)},.7)`; }}
                      onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.filter = "none"; e.currentTarget.style.boxShadow = `0 8px 22px -8px rgba(${hexToRgb(plan.color)},.6)`; }}
                    >
                      <i className="bi bi-credit-card-fill" />Comprar ahora
                    </a>

                    {plan.id === "trial" && (
                      <a
                        href="/solicitar-plan?nivel=basico&plan=trial"
                        style={{ display: "block", textAlign: "center", textDecoration: "none", color: plan.color, fontSize: 13, fontWeight: 600, marginTop: 10 }}
                      >
                        o empieza con la prueba gratis de 14 días
                      </a>
                    )}

                    {/* Ayuda secundaria: WhatsApp */}
                    {whatsapp && (
                      <a
                        href={`https://wa.me/${whatsapp}?text=Hola, tengo una duda sobre el plan ${plan.label} de ${nombre}`}
                        target="_blank" rel="noopener noreferrer"
                        style={{
                          display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                          textDecoration: "none", color: "#64748b", fontSize: 12.5, fontWeight: 600,
                          marginTop: plan.id === "trial" ? 8 : 14, transition: "color .15s",
                        }}
                        onMouseOver={e => { e.currentTarget.style.color = "#25D366"; }}
                        onMouseOut={e  => { e.currentTarget.style.color = "#64748b"; }}
                      >
                        <i className="bi bi-whatsapp" />¿Tienes dudas? Escríbenos
                      </a>
                    )}
                  </>
                ) : (
                  /* Sin precio configurado → contacto directo */
                  whatsapp ? (
                    <a
                      href={`https://wa.me/${whatsapp}?text=Hola, me interesa el plan ${plan.label} de ${nombre}`}
                      target="_blank" rel="noopener noreferrer"
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        textDecoration: "none", background: plan.color, color: "#fff",
                        border: `2px solid ${plan.color}`, borderRadius: 12, padding: "13px 0",
                        fontWeight: 700, fontSize: 14.5,
                      }}
                    >
                      <i className="bi bi-whatsapp" />Consultar por WhatsApp
                    </a>
                  ) : (
                    <button
                      onClick={() => navigate("/login")}
                      style={{
                        width: "100%", background: plan.color, color: "#fff",
                        border: `2px solid ${plan.color}`, borderRadius: 12, padding: "13px 0",
                        fontWeight: 700, fontSize: 14.5, cursor: "pointer",
                      }}
                    >
                      Comenzar
                    </button>
                  )
                )}
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── RESEÑAS ── */}
      {resenas.length > 0 && (
        <section id="resenas" style={{ background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)", padding: "96px 24px" }}>
          <div style={{ maxWidth: 1160, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: 60 }}>
              <div style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                background: `rgba(${colorRgb},.07)`, border: `1px solid rgba(${colorRgb},.16)`,
                borderRadius: 100, padding: "6px 18px", marginBottom: 18,
              }}>
                <i className="bi bi-patch-check-fill" style={{ color, fontSize: 14 }} />
                <span style={{ fontSize: 12, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "1.5px" }}>
                  Testimonios
                </span>
              </div>
              <h2 style={{ fontSize: "clamp(1.7rem, 3vw, 2.5rem)", fontWeight: 900, color: "#0f172a", marginTop: 4, lineHeight: 1.2 }}>
                Médicos que ya confían en nosotros
              </h2>
              <p style={{ fontSize: 16.5, color: "#64748b", lineHeight: 1.7, maxWidth: 580, margin: "14px auto 0" }}>
                Esto es lo que opinan los profesionales que ya usan el sistema en su día a día.
              </p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 24 }}>
              {resenas.map((r, i) => {
                const inicial = r.nombre_medico?.trim()?.[0]?.toUpperCase() || "M";
                return (
                  <motion.figure
                    key={i}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: Math.min(i * 0.08, 0.4), ease: "easeOut" }}
                    whileHover={{
                      y: -8,
                      boxShadow: `0 1px 2px rgba(15,23,42,.04), 0 28px 50px -16px rgba(${colorRgb},.28)`,
                      borderColor: `rgba(${colorRgb},.28)`,
                      transition: { duration: 0.28 },
                    }}
                    style={{
                      margin: 0,
                      background: "#fff",
                      borderRadius: 24,
                      padding: "34px 30px 28px",
                      border: "1px solid #eef1f6",
                      boxShadow: "0 1px 2px rgba(15,23,42,.04), 0 12px 32px -12px rgba(15,23,42,.12)",
                      position: "relative",
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    {/* Acento superior */}
                    <span style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: `linear-gradient(90deg, ${color}, rgba(${colorRgb},.35))` }} />
                    {/* Comilla marca de agua */}
                    <i className="bi bi-quote" style={{
                      position: "absolute", top: 6, right: 14, fontSize: 88, lineHeight: 1,
                      color: `rgba(${colorRgb},.06)`, pointerEvents: "none",
                    }} />

                    <div style={{ display: "flex", gap: 3, marginBottom: 16, position: "relative" }}>
                      {Array.from({ length: 5 }).map((_, s) => (
                        <i key={s} className={`bi ${s < r.estrellas ? "bi-star-fill" : "bi-star"}`}
                           style={{ color: s < r.estrellas ? "#f59e0b" : "#e2e8f0", fontSize: 15 }} />
                      ))}
                    </div>

                    <blockquote style={{
                      margin: 0, flex: 1,
                      fontSize: 16, color: "#334155", lineHeight: 1.72, fontWeight: 450,
                      letterSpacing: ".1px",
                    }}>
                      “{r.opinion}”
                    </blockquote>

                    <figcaption style={{
                      display: "flex", alignItems: "center", gap: 14,
                      marginTop: 26, paddingTop: 20, borderTop: "1px solid #f1f5f9",
                    }}>
                      <div style={{ position: "relative", width: 54, height: 54, flexShrink: 0 }}>
                        <div style={{
                          width: 54, height: 54, borderRadius: "50%",
                          background: `linear-gradient(135deg, ${color}, ${color}aa)`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          color: "#fff", fontWeight: 800, fontSize: 19,
                          boxShadow: `0 0 0 3px #fff, 0 4px 14px rgba(${colorRgb},.3)`,
                        }}>
                          {inicial}
                        </div>
                        {r.foto_url && (
                          <img
                            src={r.foto_url}
                            alt={r.nombre_medico || "Médico"}
                            loading="lazy"
                            onError={e => { e.currentTarget.style.display = "none"; }}
                            style={{
                              position: "absolute", inset: 0, width: "100%", height: "100%",
                              borderRadius: "50%", objectFit: "cover",
                              boxShadow: `0 0 0 3px #fff, 0 4px 14px rgba(${colorRgb},.3)`,
                            }}
                          />
                        )}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 14.5, color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {r.nombre_medico}
                        </div>
                        <div style={{ fontSize: 12.5, color: "#94a3b8", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {[r.especialidad, r.lugar].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                    </figcaption>
                  </motion.figure>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── NOSOTROS ── */}
      <section id="nosotros" style={{ background: "#0f172a", padding: "96px 24px", position: "relative", overflow: "hidden", "--acento": `color-mix(in srgb, ${color} 35%, #93c5fd)` }}>
        {/* Decoración de fondo */}
        <div style={{ position: "absolute", top: -120, right: -120, width: 500, height: 500, borderRadius: "50%", background: `radial-gradient(circle, ${color}22 0%, transparent 70%)`, pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: -80, left: -80, width: 360, height: 360, borderRadius: "50%", background: `radial-gradient(circle, ${color}15 0%, transparent 70%)`, pointerEvents: "none" }} />

        <div style={{ maxWidth: 1100, margin: "0 auto", position: "relative" }}>

          {/* Encabezado */}
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 8,
              background: `${color}22`, border: `1px solid ${color}44`,
              borderRadius: 100, padding: "6px 18px", marginBottom: 20,
            }}>
              <i className="bi bi-building-fill-check" style={{ color: "var(--acento)", fontSize: 14 }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--acento)", textTransform: "uppercase", letterSpacing: "1.5px" }}>Sobre nosotros</span>
            </div>
            <h2 style={{ fontSize: "clamp(1.8rem, 3.5vw, 2.8rem)", fontWeight: 900, color: "#fff", lineHeight: 1.2, marginBottom: 20 }}>
              Tecnología al servicio<br />
              <span style={{ color: "var(--acento)" }}>de la salud</span>
            </h2>
            <p style={{ fontSize: 17, color: "rgba(255,255,255,.65)", lineHeight: 1.8, maxWidth: 620, margin: "0 auto" }}>
              {cfg.landing_nosotros_texto ||
                `${nombre} nació con la misión de digitalizar y simplificar la gestión clínica. Creemos que los médicos deben enfocarse en sus pacientes, no en el papeleo.`}
            </p>
          </div>

          {/* Stats */}
          <div className="nos-stats" style={{
            display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 1, background: "rgba(255,255,255,.06)", borderRadius: 20,
            border: "1px solid rgba(255,255,255,.08)", overflow: "hidden", marginBottom: 36,
          }}>
            {[
              { val: "10+",   label: "Años de experiencia en el flujo de pacientes", icon: "bi-award-fill" },
              // Se cuenta de la lista de especialidades de la landing (sin "Y más especialidades")
              { val: `${ESPECIALIDADES.filter(e => !e.label.startsWith("Y más")).length}+`, label: "Especialidades médicas", icon: "bi-heart-pulse-fill" },
              { val: "100%",  label: "En la nube",              icon: "bi-cloud-check-fill" },
              { val: "24/7",  label: "Acceso disponible",       icon: "bi-clock-fill" },
              { val: "Multi", label: "Clínica y sedes",         icon: "bi-building-fill" },
            ].map((s, i, arr) => (
              <Reveal key={i} delay={i * 0.08} style={{
                padding: "32px 24px", textAlign: "center",
                background: i % 2 === 0 ? "rgba(255,255,255,.03)" : "transparent",
                borderRight: i < arr.length - 1 ? "1px solid rgba(255,255,255,.06)" : "none",
              }}>
                <i className={`bi ${s.icon}`} style={{ fontSize: 24, color: "var(--acento)", display: "block", marginBottom: 12 }} />
                <StatValue value={s.val} style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", fontWeight: 900, color: "#fff", lineHeight: 1 }} />
                <div style={{ fontSize: 13, color: "rgba(255,255,255,.5)", marginTop: 8, lineHeight: 1.4 }}>{s.label}</div>
              </Reveal>
            ))}
          </div>

          {/* Adaptado a cada especialidad */}
          <Reveal style={{ marginBottom: 64 }}>
            <div style={{ textAlign: "center", marginBottom: 14, fontSize: 14, fontWeight: 700, color: "rgba(255,255,255,.8)" }}>
              <i className="bi bi-sliders me-2" style={{ color: "var(--acento)" }} />
              Adaptado a cada especialidad
            </div>
            <EspecialidadesCinta items={ESPECIALIDADES.filter(e => !e.label.startsWith("Y más"))} />
          </Reveal>

          {/* Valores / pilares */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 20 }}>
            {[
              {
                icon: "bi-person-heart",
                title: "Centrado en el paciente",
                desc: "Cada funcionalidad está pensada para mejorar la experiencia del médico y del paciente.",
              },
              {
                icon: "bi-lock-fill",
                title: "Seguridad y privacidad",
                desc: "Datos cifrados, acceso por roles y auditoría de sesiones para proteger la información médica.",
              },
              {
                icon: "bi-lightning-charge-fill",
                title: "Fácil de usar",
                desc: "Interfaz intuitiva que no requiere capacitación extensa. Comienza a usarlo desde el primer día.",
              },
              {
                icon: "bi-headset",
                title: "Soporte dedicado",
                desc: "Acompañamiento en la configuración y soporte por WhatsApp para resolver cualquier duda.",
              },
            ].map((v, i) => (
              <Reveal
                key={i}
                delay={i * 0.08}
                whileHover={{ background: "rgba(255,255,255,.08)", borderColor: `${color}44`, transition: { duration: 0.2 } }}
                style={{
                  background: "rgba(255,255,255,.04)",
                  border: "1px solid rgba(255,255,255,.08)",
                  borderRadius: 16, padding: "28px 24px",
                }}
              >
                <div style={{
                  width: 46, height: 46, borderRadius: 12, marginBottom: 18,
                  background: `${color}20`, border: `1px solid ${color}40`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <i className={`bi ${v.icon}`} style={{ fontSize: 20, color: "var(--acento)" }} />
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#fff", marginBottom: 10 }}>{v.title}</div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,.55)", lineHeight: 1.7 }}>{v.desc}</div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── CONTACTO ── */}
      <section id="contacto" style={{ background: "#f8fafc", padding: "96px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>

          {/* Encabezado */}
          <div style={{ textAlign: "center", marginBottom: 56 }}>
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 8,
              background: `${color}15`, border: `1px solid ${color}30`,
              borderRadius: 100, padding: "6px 18px", marginBottom: 16,
            }}>
              <i className="bi bi-envelope-heart-fill" style={{ color, fontSize: 13 }} />
              <span style={{ fontSize: 12, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "1.5px" }}>Contacto</span>
            </div>
            <h2 style={{ fontSize: "clamp(1.8rem, 3.5vw, 2.6rem)", fontWeight: 900, color: "#0f172a", marginBottom: 14 }}>
              Estamos aquí para ayudarte
            </h2>
            <p style={{ fontSize: 16, color: "#64748b", maxWidth: 520, margin: "0 auto" }}>
              Escríbenos por WhatsApp o redes sociales. Te respondemos rápido y te ayudamos a configurar tu clínica.
            </p>
          </div>

          {/* Tarjetas de contacto principal */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20, marginBottom: 40 }}>
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp}?text=Hola, quiero información sobre ${nombre}`}
                target="_blank" rel="noopener noreferrer"
                style={{ textDecoration: "none" }}
              >
                <div style={{
                  background: "#fff", borderRadius: 20, padding: "28px 24px",
                  border: "1px solid #dcfce7", boxShadow: "0 4px 24px rgba(37,211,102,.1)",
                  display: "flex", alignItems: "center", gap: 18,
                  transition: "transform .2s, box-shadow .2s",
                }}
                onMouseOver={e => { e.currentTarget.style.transform = "translateY(-4px)"; e.currentTarget.style.boxShadow = "0 12px 36px rgba(37,211,102,.18)"; }}
                onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 24px rgba(37,211,102,.1)"; }}
                >
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: "#25d366", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <i className="bi bi-whatsapp" style={{ fontSize: 26, color: "#fff" }} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 16, color: "#0f172a", marginBottom: 4 }}>WhatsApp</div>
                    <div style={{ fontSize: 13, color: "#64748b" }}>Respuesta rápida</div>
                    <div style={{ fontSize: 13, color: "#25d366", fontWeight: 600, marginTop: 2 }}>{cfg.landing_whatsapp || "Contáctanos"}</div>
                  </div>
                  <i className="bi bi-arrow-right" style={{ marginLeft: "auto", color: "#25d366", fontSize: 18 }} />
                </div>
              </a>
            )}

            {cfg.landing_email_contacto && (
              <a href={`mailto:${cfg.landing_email_contacto}`} style={{ textDecoration: "none" }}>
                <div style={{
                  background: "#fff", borderRadius: 20, padding: "28px 24px",
                  border: "1px solid #fee2e2", boxShadow: "0 4px 24px rgba(239,68,68,.08)",
                  display: "flex", alignItems: "center", gap: 18,
                  transition: "transform .2s, box-shadow .2s",
                }}
                onMouseOver={e => { e.currentTarget.style.transform = "translateY(-4px)"; e.currentTarget.style.boxShadow = "0 12px 36px rgba(239,68,68,.14)"; }}
                onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 24px rgba(239,68,68,.08)"; }}
                >
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: "#ef4444", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <i className="bi bi-envelope-fill" style={{ fontSize: 24, color: "#fff" }} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 16, color: "#0f172a", marginBottom: 4 }}>Correo</div>
                    <div style={{ fontSize: 13, color: "#64748b" }}>Escríbenos por email</div>
                    <div style={{ fontSize: 13, color: "#ef4444", fontWeight: 600, marginTop: 2 }}>{cfg.landing_email_contacto}</div>
                  </div>
                  <i className="bi bi-arrow-right" style={{ marginLeft: "auto", color: "#ef4444", fontSize: 18 }} />
                </div>
              </a>
            )}
          </div>

          {/* Redes sociales */}
          {(cfg.landing_instagram || cfg.landing_facebook || cfg.landing_tiktok || cfg.landing_youtube || cfg.landing_linkedin) && (
            <div style={{
              background: "#fff", borderRadius: 24, padding: "32px 36px",
              border: "1px solid #e2e8f0", boxShadow: "0 2px 16px rgba(0,0,0,.05)",
            }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "1px", marginBottom: 20 }}>
                Síguenos en redes
              </p>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {cfg.landing_instagram && (
                  <a
                    href={cfg.landing_instagram.startsWith("http") ? cfg.landing_instagram : `https://instagram.com/${cfg.landing_instagram.replace("@","")}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 10,
                      background: "linear-gradient(135deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)",
                      color: "#fff", borderRadius: 14, padding: "12px 20px",
                      fontWeight: 700, fontSize: 14, transition: "transform .18s, box-shadow .18s",
                      boxShadow: "0 4px 16px rgba(220,39,67,.25)",
                    }}
                    onMouseOver={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(220,39,67,.35)"; }}
                    onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 16px rgba(220,39,67,.25)"; }}
                    >
                      <i className="bi bi-instagram" style={{ fontSize: 18 }} />
                      Instagram
                    </div>
                  </a>
                )}
                {cfg.landing_facebook && (
                  <a
                    href={cfg.landing_facebook.startsWith("http") ? cfg.landing_facebook : `https://facebook.com/${cfg.landing_facebook}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 10,
                      background: "#1877f2", color: "#fff", borderRadius: 14, padding: "12px 20px",
                      fontWeight: 700, fontSize: 14, transition: "transform .18s, box-shadow .18s",
                      boxShadow: "0 4px 16px rgba(24,119,242,.3)",
                    }}
                    onMouseOver={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(24,119,242,.4)"; }}
                    onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 16px rgba(24,119,242,.3)"; }}
                    >
                      <i className="bi bi-facebook" style={{ fontSize: 18 }} />
                      Facebook
                    </div>
                  </a>
                )}
                {cfg.landing_tiktok && (
                  <a
                    href={cfg.landing_tiktok.startsWith("http") ? cfg.landing_tiktok : `https://tiktok.com/@${cfg.landing_tiktok.replace("@","")}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 10,
                      background: "#010101", color: "#fff", borderRadius: 14, padding: "12px 20px",
                      fontWeight: 700, fontSize: 14, transition: "transform .18s, box-shadow .18s",
                      boxShadow: "0 4px 16px rgba(0,0,0,.2)",
                    }}
                    onMouseOver={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,.3)"; }}
                    onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,.2)"; }}
                    >
                      <i className="bi bi-tiktok" style={{ fontSize: 18 }} />
                      TikTok
                    </div>
                  </a>
                )}
                {cfg.landing_youtube && (
                  <a
                    href={cfg.landing_youtube.startsWith("http") ? cfg.landing_youtube : `https://youtube.com/${cfg.landing_youtube}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 10,
                      background: "#ff0000", color: "#fff", borderRadius: 14, padding: "12px 20px",
                      fontWeight: 700, fontSize: 14, transition: "transform .18s, box-shadow .18s",
                      boxShadow: "0 4px 16px rgba(255,0,0,.3)",
                    }}
                    onMouseOver={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(255,0,0,.4)"; }}
                    onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 16px rgba(255,0,0,.3)"; }}
                    >
                      <i className="bi bi-youtube" style={{ fontSize: 18 }} />
                      YouTube
                    </div>
                  </a>
                )}
                {cfg.landing_linkedin && (
                  <a
                    href={cfg.landing_linkedin.startsWith("http") ? cfg.landing_linkedin : `https://linkedin.com/${cfg.landing_linkedin}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 10,
                      background: "#0a66c2", color: "#fff", borderRadius: 14, padding: "12px 20px",
                      fontWeight: 700, fontSize: 14, transition: "transform .18s, box-shadow .18s",
                      boxShadow: "0 4px 16px rgba(10,102,194,.3)",
                    }}
                    onMouseOver={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(10,102,194,.4)"; }}
                    onMouseOut={e  => { e.currentTarget.style.transform = "translateY(0)";    e.currentTarget.style.boxShadow = "0 4px 16px rgba(10,102,194,.3)"; }}
                    >
                      <i className="bi bi-linkedin" style={{ fontSize: 18 }} />
                      LinkedIn
                    </div>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* CTA final */}
          <div style={{
            marginTop: 40, borderRadius: 24,
            background: `linear-gradient(135deg, ${color} 0%, ${darken(color, 28)} 100%)`,
            padding: "40px 36px", display: "flex", alignItems: "center", justifyContent: "space-between",
            flexWrap: "wrap", gap: 20,
          }}>
            <div>
              <h3 style={{ color: "#fff", fontWeight: 900, fontSize: "clamp(1.2rem, 2.5vw, 1.6rem)", margin: "0 0 8px" }}>
                ¿Listo para digitalizar tu clínica?
              </h3>
              <p style={{ color: "rgba(255,255,255,.75)", margin: 0, fontSize: 15 }}>
                Empieza hoy. Sin complicaciones, sin papeleo.
              </p>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {whatsapp && (
                <a
                  href={`https://wa.me/${whatsapp}?text=Hola, quiero comenzar con ${nombre}`}
                  target="_blank" rel="noopener noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 8,
                    background: "#25d366", color: "#fff", textDecoration: "none",
                    padding: "13px 24px", borderRadius: 12, fontWeight: 700, fontSize: 14,
                    boxShadow: "0 4px 16px rgba(0,0,0,.2)", transition: "transform .18s",
                  }}
                  onMouseOver={e => e.currentTarget.style.transform = "translateY(-2px)"}
                  onMouseOut={e  => e.currentTarget.style.transform = "translateY(0)"}
                >
                  <i className="bi bi-whatsapp" style={{ fontSize: 17 }} />Comenzar ahora
                </a>
              )}
              <button
                onClick={() => navigate("/login")}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 8,
                  background: "rgba(255,255,255,.15)", border: "2px solid rgba(255,255,255,.4)",
                  color: "#fff", padding: "13px 24px", borderRadius: 12,
                  fontWeight: 700, fontSize: 14, cursor: "pointer",
                  transition: "background .18s",
                }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,.25)"}
                onMouseOut={e  => e.currentTarget.style.background = "rgba(255,255,255,.15)"}
              >
                <i className="bi bi-box-arrow-in-right" style={{ fontSize: 16 }} />Iniciar sesión
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── BOTÓN FLOTANTE WHATSAPP ── */}
      {whatsapp && (
        <MagneticButton
          href={`https://wa.me/${whatsapp}?text=Hola, quiero información sobre ${nombre}`}
          target="_blank"
          rel="noopener noreferrer"
          className="wa-float-btn"
          title="Escríbenos por WhatsApp"
          strength={0.25}
        >
          <i className="bi bi-whatsapp" />
          <span className="wa-float-label">¡Escríbenos!</span>
        </MagneticButton>
      )}

      {/* ── FOOTER ── */}
      <footer style={{ background: "#0f172a", padding: "28px 24px", textAlign: "center" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 10 }}>
          <img src={logoUrl} alt={nombre} style={{ height: 24, objectFit: "contain", opacity: .8 }} />
          <span style={{ color: "#475569", fontWeight: 700, fontSize: 15 }}>{nombre}</span>
        </div>
        <p style={{ color: "#94a3b8", fontSize: 13, margin: 0 }}>
          {cfg.copyright_texto || `© ${new Date().getFullYear()} ${nombre} · Todos los derechos reservados`}
        </p>
        <p style={{ margin: "8px 0 0" }}>
          <a href="/privacidad" style={{ color: "#cbd5e1", fontSize: 12, textDecoration: "underline" }}>
            Política de Privacidad
          </a>
        </p>
      </footer>
    </MotionConfig>
  );
}

function tryParse(str) {
  try { return JSON.parse(str || "[]"); } catch { return []; }
}

function darken(hex, pct) {
  const num = parseInt(hex.replace("#",""), 16);
  const r = Math.max(0, (num >> 16) - Math.round(2.55 * pct));
  const g = Math.max(0, ((num >> 8) & 0xff) - Math.round(2.55 * pct));
  const b = Math.max(0, (num & 0xff) - Math.round(2.55 * pct));
  return `#${((r<<16)|(g<<8)|b).toString(16).padStart(6,"0")}`;
}
