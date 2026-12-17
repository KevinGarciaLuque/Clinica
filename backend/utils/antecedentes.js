/**
 * Los antecedentes por secciones (ahf, apnp, app, ago, perinatal) se guardan como JSON.
 * Aquí se convierten en texto legible para resúmenes, impresiones y Excel.
 */
const SECCIONES = {
  app: "Patológicos", ahf: "Familiares", perinatal: "Nacimiento y desarrollo",
  ago: "Gineco-obstétricos", apnp: "No patológicos",
};

const CAMPOS = {
  familiares: "Familiares", otros: "Otros", descripcion: "Gineco-obstétricos",
  eruptivos: "Eruptivos", tumorales: "Tumorales", infecciosos: "Infecciosos", enfermedades: "Enfermedades",
  quirurgicos: "Quirúrgicos", hospitalarios: "Hospitalarios", transfusionales: "Transfusionales",
  traumaticos: "Traumáticos", alergicos: "Alérgicos",
  controles_prenatales: "Controles prenatales", numero_controles: "Número de controles",
  ultrasonido: "Ultrasonido prenatal", ultrasonido_detalle: "Hallazgos del ultrasonido",
  edad_gestacional: "Edad gestacional", peso_nacer: "Peso al nacer", tipo_parto: "Tipo de parto",
  anestesia_madre: "Anestesia de la madre", apgar_1: "APGAR 1 min", apgar_5: "APGAR 5 min",
  alimentacion: "Alimentación", complicaciones: "Complicaciones", ingreso: "Ingreso hospitalario",
  ingreso_detalle: "Detalle del ingreso", esfinter_urinario: "Control urinario",
  esfinter_intestinal: "Control intestinal",
  lugar_origen: "Lugar de origen", estado_civil: "Estado civil", religion: "Religión",
  escolaridad: "Escolaridad", nacionalidad: "Nacionalidad", lugar_residencia: "Residencia",
  ocupacion: "Ocupación", alcoholismo: "Alcoholismo", tabaquismo: "Tabaquismo", drogas: "Drogas",
  actividad_fisica: "Actividad física", habitacion_adecuada: "Habitación adecuada",
  higiene_adecuada: "Higiene adecuada", alimentacion_adecuada: "Alimentación adecuada",
  inmunizaciones: "Inmunizaciones",
};

// Datos personales: no aportan en un resumen clínico
const SOLO_FICHA = new Set(["lugar_origen", "estado_civil", "religion", "escolaridad", "nacionalidad", "lugar_residencia", "ocupacion"]);

/**
 * Devuelve [{ tipo, descripcion }] con un elemento por cada dato lleno.
 * Las anotaciones de texto libre pasan igual. Con `resumen` se omiten los datos personales.
 */
function expandirAntecedentes(filas, { resumen = false } = {}) {
  const orden = Object.keys(SECCIONES);
  const peso = (f) => (orden.includes(f.tipo) ? orden.indexOf(f.tipo) : -1);
  return [...filas].sort((a, b) => peso(a) - peso(b)).flatMap((fila) => {
    if (!SECCIONES[fila.tipo]) return [fila];
    let datos;
    try { datos = JSON.parse(fila.descripcion); } catch { return [fila]; }
    if (!datos || typeof datos !== "object") return [fila];
    return Object.entries(datos)
      .filter(([k, v]) => String(v ?? "").trim() && !(resumen && SOLO_FICHA.has(k)))
      .map(([k, v]) => ({ ...fila, tipo: SECCIONES[fila.tipo], descripcion: `${CAMPOS[k] || k}: ${String(v).trim()}` }));
  });
}

module.exports = { expandirAntecedentes };
