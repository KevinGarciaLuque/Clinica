import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/api";

/**
 * Lista de pacientes para elegir en una pantalla. Empieza con los 200 más recientes y va
 * sumando los que se buscan (contra todos los de la clínica) y los que la pantalla
 * necesita por su número (el de la dirección, el elegido, los que ya tienen registros).
 */
export default function usePacientes(busqueda = "", ids = []) {
  const [pacientes, setPacientes] = useState([]);
  const [cargado, setCargado] = useState(false);
  const [buscado, setBuscado] = useState("");
  const pedidos = useRef(new Set());

  const agregar = useCallback((nuevos) => setPacientes((actual) => {
    const ya = new Set(actual.map((p) => p.id));
    const faltan = nuevos.filter((p) => !ya.has(p.id));
    return faltan.length ? [...actual, ...faltan] : actual;
  }), []);

  useEffect(() => {
    api.get("/pacientes")
      .then((r) => agregar(r.data.data || []))
      .catch(() => {})
      .finally(() => setCargado(true));
  }, [agregar]);

  const texto = busqueda.trim();
  useEffect(() => {
    if (texto.length < 2) return undefined;
    let vivo = true;
    const t = setTimeout(() => {
      api.get("/pacientes", { params: { q: texto } })
        .then((r) => { if (vivo) agregar(r.data.data || []); })
        .catch(() => {})
        .finally(() => { if (vivo) setBuscado(texto); });
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [texto, agregar]);

  const clave = [...new Set(ids.map(Number).filter((n) => n > 0))].join(",");
  useEffect(() => {
    if (!cargado || !clave) return;
    const ya = new Set(pacientes.map((p) => p.id));
    const faltan = clave.split(",").map(Number).filter((id) => !ya.has(id) && !pedidos.current.has(id));
    for (let i = 0; i < faltan.length; i += 200) {
      const grupo = faltan.slice(i, i + 200);
      grupo.forEach((id) => pedidos.current.add(id));
      api.get("/pacientes", { params: { ids: grupo.join(",") } })
        .then((r) => agregar(r.data.data || []))
        .catch(() => grupo.forEach((id) => pedidos.current.delete(id)));
    }
  }, [clave, cargado, pacientes, agregar]);

  return { pacientes, buscando: texto.length >= 2 && buscado !== texto };
}
