const plano = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** true si cada palabra escrita está en el nombre, identidad o teléfono (sin importar tildes) */
export default function coincidePaciente(p, texto) {
  const datos = plano(`${p.nombres} ${p.apellidos} ${p.dni || ""} ${p.telefono || ""}`);
  return plano(texto).split(/\s+/).filter(Boolean).every((palabra) => datos.includes(palabra));
}
