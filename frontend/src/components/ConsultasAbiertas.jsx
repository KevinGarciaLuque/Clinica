import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { leerConsultas, quitarConsulta, suscribirConsultas, rutaConsulta, colorPaciente } from "../utils/consultasAbiertas";

/** Pestañas (como las del navegador), una por cada paciente en consulta */
export default function ConsultasAbiertas({ margenIzquierdo = 0 }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [, refrescar] = useState(0);
  useEffect(() => suscribirConsultas(() => refrescar((n) => n + 1)), []);

  const lista = user?.id ? leerConsultas(user.id) : [];
  if (!lista.length) return null;

  const q = new URLSearchParams(search);
  const enPantalla = (c) => pathname === "/consulta-medica" && (
    c.citaId && q.get("cita_id") ? String(c.citaId) === q.get("cita_id")
      : c.hid && q.get("historia_id") ? String(c.hid) === q.get("historia_id")
        : String(c.pacId) === q.get("paciente_id"));

  const minimizar = () => navigate("/citas");
  const boton = { border: "none", background: "transparent", color: "inherit", cursor: "pointer", padding: "0 8px", alignSelf: "stretch", flexShrink: 0 };

  return (
    <div className="d-print-none pestanas-consulta" data-consultas-abiertas="1" role="tablist" aria-label="Pacientes en consulta"
      style={{ flexShrink: 0, marginLeft: margenIzquierdo, transition: "margin-left 0.25s ease", display: "flex", alignItems: "flex-end", gap: 3, padding: "6px 10px 0", background: "#1e293b", overflowX: "auto", overflowY: "hidden" }}>
      {lista.map((c) => {
        const activa = enPantalla(c);
        const color = colorPaciente(c.pacId);
        return (
          <div key={c.k} style={{ display: "flex", alignItems: "center", flex: "0 1 230px", minWidth: 150, height: 36, borderRadius: "10px 10px 0 0", borderTop: `3px solid ${color}`, background: activa ? "#f1f5f9" : "#334155", color: activa ? "#0f172a" : "#e2e8f0" }}>
            <button type="button" role="tab" aria-selected={activa}
              style={{ ...boton, flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 7, fontSize: "0.82rem", fontWeight: 700, textAlign: "left" }}
              title={activa ? c.nombre : `Abrir la consulta de ${c.nombre}`}
              onClick={() => { if (!activa) navigate(rutaConsulta(c)); }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: color, flexShrink: 0 }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.nombre}</span>
            </button>
            {activa && (
              <button type="button" style={boton} title="Minimizar" aria-label={`Minimizar la consulta de ${c.nombre}`} onClick={minimizar}>
                <i className="bi bi-dash-lg" />
              </button>
            )}
            <button type="button" style={{ ...boton, opacity: 0.65 }} title="Cerrar pestaña (lo guardado no se borra)" aria-label={`Cerrar la pestaña de ${c.nombre}`}
              onClick={() => { if (activa) minimizar(); quitarConsulta(user.id, c.k); }}>
              <i className="bi bi-x-lg" />
            </button>
          </div>
        );
      })}
      <button type="button" title="Abrir otro paciente" aria-label="Abrir otro paciente" onClick={() => navigate("/pacientes")}
        style={{ ...boton, alignSelf: "center", height: 30, color: "#e2e8f0", fontSize: "1.1rem" }}>
        <i className="bi bi-plus-lg" />
      </button>
    </div>
  );
}
