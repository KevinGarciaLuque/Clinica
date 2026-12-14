import { useSearchParams } from "react-router-dom";
import Consulta from "./ConsultaMedica/Consulta";

// Cada consulta empieza de cero al cambiar de paciente: así nunca se mezclan datos de dos expedientes
export default function ConsultaMedica() {
  const [p] = useSearchParams();
  return <Consulta key={["paciente_id", "cita_id", "historia_id"].map((k) => p.get(k)).join("|")} />;
}
