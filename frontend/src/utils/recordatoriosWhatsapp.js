// Lógica compartida de Recordatorios por WhatsApp (ventana de Citas y panel del menú)
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/api";
import { hoyClinica } from "./zonaClinica";

export const sumarDias = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  const f = new Date(y, m - 1, d + n);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
};
export const horaCorta = (v) => {
  try { return new Date(v).toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" }); } catch { return ""; }
};

/** Lógica compartida por la ventana (Citas/Recepción) y el panel del menú */
export function useRecordatoriosWhatsapp() {
  const hoy = hoyClinica();
  const [fecha, setFecha] = useState(() => sumarDias(hoy, 1));
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState(null); // cita con el mensaje desplegado

  const cargar = useCallback(() => {
    api.get("/recordatorios-whatsapp", { params: { fecha } })
      .then((r) => { setError(""); setDatos(r.data); })
      .catch((e) => { setDatos({ data: [] }); setError(e.response?.data?.msg || "No se pudieron cargar las citas."); });
  }, [fecha]);
  useEffect(() => { cargar(); }, [cargar]);
  const cambiarFecha = (f) => { if (f && f !== fecha) { setDatos(null); setFecha(f); } };

  // Al volver a la pestaña (después de enviar en WhatsApp) se actualizan las respuestas
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible") cargar(); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [cargar]);

  const todas = useMemo(() => datos?.data || [], [datos]);
  // Filtro «Solo mis citas»: los médicos empiezan con él puesto; se recuerda la elección
  const [eleccion, setEleccion] = useState(() => localStorage.getItem("wa_recordatorios_solo_mias"));
  const hayFiltro = !!datos?.soy_medico || todas.some((c) => c.mia);
  const soloMias = hayFiltro && (eleccion === null ? !!datos?.soy_medico : eleccion === "1");
  const elegir = (mias) => {
    const v = mias ? "1" : "0";
    localStorage.setItem("wa_recordatorios_solo_mias", v);
    setEleccion(v);
  };
  const lista = soloMias ? todas.filter((c) => c.mia) : todas;
  const pendientes = lista.filter((c) => c.whatsapp && !c.enviado_en && c.respuesta !== "CONFIRMADA" && c.respuesta !== "CANCELADA");
  const resumen = {
    total: lista.length,
    enviados: lista.filter((c) => c.enviado_en).length,
    confirmaron: lista.filter((c) => c.respuesta === "CONFIRMADA").length,
    sinTelefono: lista.filter((c) => !c.whatsapp).length,
  };

  const enviar = (c) => {
    // Se abre WhatsApp dentro del clic (si no, el navegador lo bloquea)
    window.open(c.whatsapp, "_blank", "noopener");
    setDatos((d) => ({ ...d, data: d.data.map((x) => (x.cita_id === c.cita_id ? { ...x, enviado_en: new Date().toISOString(), veces: (x.veces || 0) + 1 } : x)) }));
    api.post(`/recordatorios-whatsapp/${c.cita_id}/enviado`)
      .catch(() => {})
      .finally(() => window.dispatchEvent(new Event("wa-recordatorios-cambio"))); // actualiza el contador del menú
  };

  const [copiado, setCopiado] = useState(null);
  const copiar = async (c) => {
    try {
      await navigator.clipboard.writeText(c.mensaje);
      setCopiado(c.cita_id);
      setTimeout(() => setCopiado(null), 2000);
    } catch { /* sin portapapeles */ }
  };

  return {
    hoy, fecha, cambiarFecha, datos, error, cargar, abierto, setAbierto, todas, hayFiltro, soloMias, elegir,
    lista, pendientes, resumen, enviar, copiado, copiar,
  };
}

