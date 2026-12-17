import { useState } from "react";
import coincidePaciente from "../utils/coincidePaciente";

/** Elegir un paciente escribiendo su nombre, identidad o teléfono */
export default function BuscadorPaciente({ pacientes, buscando, texto, onTexto, value, onChange, style, required = false }) {
  const [abierto, setAbierto] = useState(false);
  const elegido = pacientes.find((p) => String(p.id) === String(value));
  const resultados = pacientes.filter((p) => coincidePaciente(p, texto)).slice(0, 50);

  return (
    <div style={{ position: "relative" }}>
      <input
        style={{ width: "100%", ...style }}
        value={abierto ? texto : elegido ? `${elegido.nombres} ${elegido.apellidos}` : ""}
        placeholder={abierto && elegido ? `${elegido.nombres} ${elegido.apellidos}` : "Buscar por nombre o identidad…"}
        required={required && !elegido}
        autoComplete="off"
        onFocus={() => { onTexto(""); setAbierto(true); }}
        onBlur={() => setAbierto(false)}
        onChange={(e) => { onTexto(e.target.value); setAbierto(true); if (value) onChange(""); }}
      />
      {abierto && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 30, maxHeight: 240, overflowY: "auto", background: "#fff", color: "#1e293b", border: "1px solid #e2e8f0", borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.14)" }}
        >
          {resultados.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={(e) => { onChange(String(p.id)); setAbierto(false); e.currentTarget.closest("div").parentElement.querySelector("input").blur(); }}
              style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: "1px solid #f1f5f9", padding: "8px 12px", fontSize: 14 }}
            >
              <span style={{ display: "block", fontWeight: 600 }}>{p.nombres} {p.apellidos}</span>
              {p.dni && <span style={{ fontSize: 12, color: "#64748b" }}>{p.dni}</span>}
            </button>
          ))}
          {!resultados.length && (
            <div style={{ padding: "12px", fontSize: 13, color: "#64748b" }}>{buscando ? "Buscando…" : "No se encontraron pacientes."}</div>
          )}
        </div>
      )}
    </div>
  );
}
