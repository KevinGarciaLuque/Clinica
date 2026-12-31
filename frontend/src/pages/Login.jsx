import { useState, useEffect, useRef } from "react";
import NieveNavidad from "../components/NieveNavidad";
import MusicaNavidad from "../components/MusicaNavidad";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useConfigSistema } from "../context/ConfigSistemaContext";
import { mensajeError } from "../utils/mensajeError";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function darken(hex, pct) {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = Math.max(0, (num >> 16) - Math.round(2.55 * pct));
  const g = Math.max(0, ((num >> 8) & 0xff) - Math.round(2.55 * pct));
  const b = Math.max(0, (num & 0xff) - Math.round(2.55 * pct));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

// Partículas decorativas detrás del glass-card (mismo lenguaje visual que el hero
// de la landing): posición %, rotación, escala y retraso de animación.
const LOGIN_SHARDS = [
  [12, 18, 18, 1.0, 0], [82, 12, -22, 0.8, -1.4], [90, 70, 60, 0.65, -3.1],
  [8, 78, -35, 0.9, -0.6], [48, 8, 12, 0.6, -2.3], [60, 88, -18, 0.75, -4.2],
  [30, 55, 45, 0.55, -1.8], [72, 42, -60, 0.7, -3.6],
];

export default function Login() {
  const { login, verificar2FA, loginConGoogle } = useAuth();
  const navigate  = useNavigate();
  const cfg = useConfigSistema();
  const color     = cfg.landing_color_primario || cfg.color_primario || "#0E1F3C";
  const colorDark = darken(color, 25);

  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [msg,      setMsg]      = useState("");
  const [loading,  setLoading]  = useState(false);
  const googleBtnRef = useRef(null);

  // Paso 2FA: si el login responde requiere_2fa, se guarda el pre_token y se
  // muestra un segundo formulario para el código de 6 dígitos enviado al correo.
  const [paso2FA,   setPaso2FA]   = useState(false);
  const [preToken,  setPreToken]  = useState(null);
  const [emailAviso, setEmailAviso] = useState("");
  const [codigo2FA, setCodigo2FA] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    setLoading(true);
    try {
      const resultado = await login(email, password);
      if (resultado?.requiere_2fa) {
        setPreToken(resultado.pre_token);
        setEmailAviso(resultado.email || email);
        setPaso2FA(true);
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setMsg(mensajeError(err, "Credenciales incorrectas"));
    } finally {
      setLoading(false);
    }
  };

  const submitCodigo2FA = async (e) => {
    e.preventDefault();
    setMsg("");
    setLoading(true);
    try {
      await verificar2FA(preToken, codigo2FA.trim());
      navigate("/dashboard");
    } catch (err) {
      setMsg(mensajeError(err, "Código incorrecto"));
    } finally {
      setLoading(false);
    }
  };

  // Reenviar código: simplemente se repite el login (genera y envía uno nuevo)
  const reenviarCodigo = async () => {
    setMsg("");
    setLoading(true);
    try {
      const resultado = await login(email, password);
      if (resultado?.requiere_2fa) {
        setPreToken(resultado.pre_token);
        setMsg("");
        setCodigo2FA("");
      }
    } catch (err) {
      setMsg(mensajeError(err, "No se pudo reenviar el código"));
    } finally {
      setLoading(false);
    }
  };

  // Iniciar sesión con Google (Google Identity Services, gratuito)
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const handleCredential = async (response) => {
      setMsg("");
      setLoading(true);
      try {
        await loginConGoogle(response.credential);
        navigate("/dashboard");
      } catch (err) {
        setMsg(mensajeError(err, "No se pudo iniciar sesión con Google"));
      } finally {
        setLoading(false);
      }
    };

    const initGoogle = () => {
      if (!window.google || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "filled_black", size: "large", width: 340, text: "signin_with",
      });
    };

    if (window.google) {
      initGoogle();
    } else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = initGoogle;
      document.body.appendChild(script);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <NieveNavidad />
      <MusicaNavidad />
      <style>{`
        .login-bg {
          min-height: 100vh;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: flex-start;
          background-image: url('${cfg.fondoUrl}');
          background-size: cover;
          background-position: center;
          background-attachment: fixed;
          padding: 1.5rem 1.5rem 1.5rem 6vw;
        }
        .login-bg::before {
          content: '';
          position: fixed;
          inset: 0;
          background:
            radial-gradient(ellipse 70% 55% at 22% 35%, ${color}66 0%, transparent 62%),
            linear-gradient(135deg, ${color}b8 0%, ${colorDark}c2 55%, #05070fcc 100%);
          z-index: 0;
        }
        /* Capa de ambiente sobre la foto: glow + partículas, mismo lenguaje visual que el hero */
        .login-fx {
          position: fixed;
          inset: 0;
          z-index: 0;
          overflow: hidden;
          pointer-events: none;
        }
        .login-fx__glow {
          position: absolute;
          border-radius: 50%;
          filter: blur(70px);
          animation: login-drift 16s ease-in-out infinite;
        }
        .login-fx__glow--a {
          width: 46vw; height: 46vw; max-width: 480px; max-height: 480px;
          top: -12%; left: -10%;
          background: radial-gradient(circle, ${color}59 0%, transparent 70%);
        }
        .login-fx__glow--b {
          width: 36vw; height: 36vw; max-width: 380px; max-height: 380px;
          bottom: -14%; right: -8%;
          background: radial-gradient(circle, #9fd0ff40 0%, transparent 70%);
          animation-delay: -8s;
        }
        .login-fx__shard {
          position: absolute;
          width: 15px;
          height: 24px;
          clip-path: polygon(50% 0, 100% 38%, 64% 100%, 12% 72%);
          background: linear-gradient(140deg, rgba(255,255,255,.6), rgba(159,208,255,.16) 55%, ${color}88);
          opacity: .55;
          animation: login-float 9s ease-in-out infinite;
        }
        @keyframes login-drift {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50%      { transform: translate(3%, -4%) scale(1.08); }
        }
        @keyframes login-float {
          0%, 100% { transform: translateY(0) rotate(var(--r, 0deg)); }
          50%      { transform: translateY(-16px) rotate(calc(var(--r, 0deg) + 10deg)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .login-fx__glow, .login-fx__shard { animation: none !important; }
        }
        .glass-card {
          position: relative;
          z-index: 1;
          width: 100%;
          max-width: 420px;
          background: rgba(255,255,255,0.10);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          border: 1px solid rgba(255,255,255,0.22);
          border-radius: 1.5rem;
          padding: 2.5rem 2rem;
          box-shadow: 0 8px 40px rgba(0,0,0,0.35);
          color: #fff;
        }
        .glass-card .form-control {
          background: rgba(255,255,255,0.12);
          border: 1px solid rgba(255,255,255,0.25);
          color: #fff;
          border-radius: 0.6rem;
        }
        .glass-card .form-control::placeholder { color: rgba(255,255,255,0.5); }
        .glass-card .form-control:focus {
          background: rgba(255,255,255,0.18);
          border-color: rgba(255,255,255,0.55);
          box-shadow: 0 0 0 3px rgba(255,255,255,0.12);
          color: #fff;
        }
        .glass-card .form-label { color: rgba(255,255,255,0.85); font-size: 0.875rem; font-weight: 500; }
        .glass-card .input-group-text {
          background: rgba(255,255,255,0.12);
          border: 1px solid rgba(255,255,255,0.25);
          color: rgba(255,255,255,0.7);
          cursor: pointer;
        }
        .btn-glass-primary {
          background: linear-gradient(135deg, ${color}, ${colorDark});
          border: none;
          border-radius: 0.6rem;
          color: #fff;
          font-weight: 600;
          letter-spacing: 0.03em;
          padding: 0.65rem;
          transition: opacity .2s, transform .15s;
        }
        .btn-glass-primary:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); color: #fff; }
        .btn-glass-primary:disabled { opacity: 0.6; color: #fff; }
        .login-logo { font-size: 2.2rem; color: ${color}; }
        .divider-line {
          border-top: 1px solid rgba(255,255,255,0.15);
          margin: 1.5rem 0;
        }
        .btn-back-home {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          background: rgba(255,255,255,0.10);
          border: 1px solid rgba(255,255,255,0.28);
          border-radius: 2rem;
          color: rgba(255,255,255,0.85);
          font-size: 0.82rem;
          font-weight: 500;
          padding: 0.42rem 1rem;
          text-decoration: none;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          transition: background .2s, border-color .2s, transform .15s, color .2s;
          cursor: pointer;
          position: absolute;
          top: 1.2rem;
          left: 50%;
          transform: translateX(-50%);
          white-space: nowrap;
          z-index: 2;
        }
        .btn-back-home:hover {
          background: rgba(255,255,255,0.20);
          border-color: rgba(255,255,255,0.55);
          color: #fff;
          transform: translateX(-50%) translateY(-1px);
        }
        .btn-back-home i { font-size: 0.9rem; }
      `}</style>

      <div className="login-bg">
        <div className="login-fx" aria-hidden="true">
          <span className="login-fx__glow login-fx__glow--a" />
          <span className="login-fx__glow login-fx__glow--b" />
          {LOGIN_SHARDS.map(([x, y, r, s, delay], i) => (
            <span
              key={i}
              className="login-fx__shard"
              style={{ top: `${y}%`, left: `${x}%`, "--r": `${r}deg`, scale: s, animationDelay: `${delay}s` }}
            />
          ))}
        </div>

        <button
          type="button"
          className="btn-back-home"
          onClick={() => navigate("/")}
        >
          <i className="bi bi-arrow-left-circle" />
          Volver al inicio
        </button>

        <div className="glass-card">

          {/* Logo / encabezado */}
          <div className="text-center mb-4">
            <div className="login-logo mb-2">
              {cfg.logoUrl
                ? <img src={cfg.logoUrl} alt={cfg.nombre_sistema}
                       style={{ width: 150, height: 150, objectFit: "contain", borderRadius: 12 }} />
                : <i className={`bi ${cfg.icono_bootstrap}`} />
              }
            </div>
            <h4 className="fw-bold mb-0" style={{ letterSpacing: ".02em" }}>
              <LoginBrandName name={cfg.nombre_sistema} c1={cfg.color_nombre1} c2={cfg.color_nombre2} />
            </h4>
            <p className="mb-0" style={{ color: "rgba(255,255,255,.55)", fontSize: ".85rem" }}>
              {cfg.subtitulo}
            </p>
          </div>

          <hr className="divider-line" />

          {msg && (
            <div className="alert py-2 mb-3 text-center"
              style={{ background: "rgba(239,68,68,.25)", border: "1px solid rgba(239,68,68,.45)",
                       color: "#fca5a5", borderRadius: ".6rem", fontSize: ".875rem" }}>
              <i className="bi bi-exclamation-circle me-2" />{msg}
            </div>
          )}

          {paso2FA ? (
            <form onSubmit={submitCodigo2FA}>
              <p className="text-center mb-3" style={{ color: "rgba(255,255,255,.75)", fontSize: ".85rem" }}>
                <i className="bi bi-envelope-check me-2" />
                Enviamos un código a <strong>{emailAviso}</strong>
              </p>
              <div className="mb-4">
                <label className="form-label">Código de verificación</label>
                <input
                  className="form-control text-center"
                  style={{ fontSize: "1.4rem", letterSpacing: "0.4em", fontWeight: 700 }}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={codigo2FA}
                  onChange={(e) => setCodigo2FA(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  autoFocus
                />
              </div>

              <button className="btn btn-glass-primary w-100" type="submit" disabled={loading || codigo2FA.length !== 6}>
                {loading
                  ? <><span className="spinner-border spinner-border-sm me-2" />Verificando...</>
                  : <><i className="bi bi-shield-check me-2" />Verificar y entrar</>
                }
              </button>

              <div className="d-flex justify-content-between mt-3">
                <button type="button" className="btn btn-link p-0" disabled={loading}
                  style={{ color: "rgba(255,255,255,.65)", fontSize: ".8rem", textDecoration: "none" }}
                  onClick={() => { setPaso2FA(false); setCodigo2FA(""); setMsg(""); }}>
                  <i className="bi bi-arrow-left me-1" />Volver
                </button>
                <button type="button" className="btn btn-link p-0" disabled={loading}
                  style={{ color: "rgba(255,255,255,.65)", fontSize: ".8rem", textDecoration: "none" }}
                  onClick={reenviarCodigo}>
                  Reenviar código
                </button>
              </div>
            </form>
          ) : (
            <>
              <form onSubmit={submit}>
                <div className="mb-3">
                  <label className="form-label">Correo electrónico</label>
                  <div className="input-group">
                    <span className="input-group-text"><i className="bi bi-envelope" /></span>
                    <input
                      className="form-control"
                      type="email"
                      placeholder="usuario@clinica.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="mb-2">
                  <label className="form-label">Contraseña</label>
                  <div className="input-group">
                    <span className="input-group-text"><i className="bi bi-lock" /></span>
                    <input
                      className="form-control"
                      type={showPass ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                    />
                    <span className="input-group-text" onClick={() => setShowPass(s => !s)}>
                      <i className={`bi ${showPass ? "bi-eye-slash" : "bi-eye"}`} />
                    </span>
                  </div>
                </div>

                <div className="text-end mb-4">
                  <a href="/olvide-password" onClick={(e) => { e.preventDefault(); navigate("/olvide-password"); }}
                    style={{ color: "rgba(255,255,255,.6)", fontSize: ".8rem", textDecoration: "none" }}>
                    ¿Olvidaste tu contraseña?
                  </a>
                </div>

                <button className="btn btn-glass-primary w-100" type="submit" disabled={loading}>
                  {loading
                    ? <><span className="spinner-border spinner-border-sm me-2" />Verificando...</>
                    : <><i className="bi bi-box-arrow-in-right me-2" />Iniciar sesión</>
                  }
                </button>
              </form>

              {GOOGLE_CLIENT_ID && (
                <>
                  <div className="d-flex align-items-center my-3" style={{ gap: ".75rem" }}>
                    <hr className="flex-grow-1" style={{ borderColor: "rgba(255,255,255,0.15)", margin: 0 }} />
                    <span style={{ color: "rgba(255,255,255,.5)", fontSize: ".78rem" }}>o</span>
                    <hr className="flex-grow-1" style={{ borderColor: "rgba(255,255,255,0.15)", margin: 0 }} />
                  </div>
                  <div ref={googleBtnRef} className="d-flex justify-content-center" />
                </>
              )}
            </>
          )}

          <p className="text-center mt-4 mb-0">
            <a href="/portal" onClick={(e) => { e.preventDefault(); navigate("/portal"); }}
              style={{ color: "rgba(255,255,255,.75)", fontSize: ".82rem", textDecoration: "none" }}>
              <i className="bi bi-person-heart me-1" />¿Eres paciente? Entra a tu aplicación
            </a>
          </p>

          <p className="text-center mt-3 mb-0" style={{ color: "rgba(255,255,255,.35)", fontSize: ".75rem" }}>
            © {new Date().getFullYear()} {cfg.copyright_texto}
          </p>
          <p className="text-center mt-1 mb-0">
            <a href="/privacidad" style={{ color: "rgba(255,255,255,.35)", fontSize: ".72rem", textDecoration: "none" }}>
              Política de Privacidad
            </a>
          </p>
        </div>
      </div>
    </>
  );
}

function LoginBrandName({ name = "", c1 = "#ffffff", c2 = "#2D6BE8" }) {
  const idx = name.indexOf("-");
  if (idx === -1) return <span style={{ color: c2 }}>{name}</span>;
  return (
    <>
      <span style={{ color: c1 }}>{name.slice(0, idx + 1)}</span>
      <span style={{ color: c2 }}>{name.slice(idx + 1)}</span>
    </>
  );
}
