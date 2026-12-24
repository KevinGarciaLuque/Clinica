import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import RecordatoriosWhatsapp from "../components/RecordatoriosWhatsapp";

/** Recordatorios por WhatsApp en pantalla completa (opción del menú). Solo con el módulo activado. */
export default function RecordatoriosWhatsappPagina() {
  const { modulos, user } = useAuth();
  const activo = user?.tipo === "SUPER_ADMIN" || modulos?.some((m) => m.clave === "whatsapp_recordatorios");
  if (modulos && modulos.length > 0 && !activo) return <Navigate to="/citas" replace />;
  return <RecordatoriosWhatsapp pagina />;
}
