// Historia Clínica Perinatal CLAP/SMR – OPS/OMS: definición de campos, cálculos y alertas.
// La pantalla, las alertas amarillas y la impresión salen de esta misma definición.
//
// Tipos de campo:  sn (sí/no) · op (opciones) · num · txt · area · fecha · hora
// `alerta`: valor u opciones que en la hoja van en amarillo (riesgo). En num puede ser una función.

const SN = "sn";

export const SECCIONES = [
  {
    id: "identificacion", titulo: "Identificación", icono: "bi-person-vcard",
    grupos: [{
      titulo: "Datos de la gestante",
      campos: [
        { k: "etnia", l: "Etnia", t: "op", op: ["Blanca", "Mestiza", "Indígena", "Negra", "Otra"] },
        { k: "alfabeta", l: "Lee y escribe", t: SN, alerta: "no" },
        { k: "estudios", l: "Estudios", t: "op", op: ["Ninguno", "Primaria", "Secundaria", "Universitaria"], alerta: ["Ninguno"] },
        { k: "anios_estudio", l: "Años en el mayor nivel", t: "num" },
        { k: "estado_civil", l: "Estado civil", t: "op", op: ["Casada", "Unión estable", "Soltera", "Otro"], alerta: ["Soltera"] },
        { k: "vive_sola", l: "Vive sola", t: SN, alerta: "si" },
        { k: "control_en", l: "Control prenatal en", t: "txt" },
        { k: "parto_en", l: "Parto en", t: "txt" },
        { k: "regimen", l: "Régimen / aseguradora", t: "txt" },
      ],
    }],
  },
  {
    id: "antecedentes", titulo: "Antecedentes", icono: "bi-journal-medical",
    grupos: [
      {
        titulo: "Familiares",
        campos: [
          { k: "f_tbc", l: "TBC", t: SN, alerta: "si" },
          { k: "f_diabetes", l: "Diabetes", t: SN, alerta: "si" },
          { k: "f_hipertension", l: "Hipertensión", t: SN, alerta: "si" },
          { k: "f_preeclampsia", l: "Preeclampsia", t: SN, alerta: "si" },
          { k: "f_eclampsia", l: "Eclampsia", t: SN, alerta: "si" },
          { k: "f_otra", l: "Otra condición médica grave", t: SN, alerta: "si" },
        ],
      },
      {
        titulo: "Personales",
        campos: [
          { k: "p_tbc", l: "TBC", t: SN, alerta: "si" },
          { k: "p_diabetes", l: "Diabetes", t: "op", op: ["No", "Tipo I", "Tipo II", "Gestacional"], alerta: ["Tipo I", "Tipo II", "Gestacional"] },
          { k: "p_hipertension", l: "Hipertensión", t: SN, alerta: "si" },
          { k: "p_preeclampsia", l: "Preeclampsia", t: SN, alerta: "si" },
          { k: "p_eclampsia", l: "Eclampsia", t: SN, alerta: "si" },
          { k: "p_otra", l: "Otra condición médica grave", t: SN, alerta: "si" },
          { k: "p_cirugia_pelvica", l: "Cirugía genito-urinaria", t: SN, alerta: "si" },
          { k: "p_infertilidad", l: "Infertilidad", t: SN, alerta: "si" },
          { k: "p_cardiopatia", l: "Cardiopatía", t: SN, alerta: "si" },
          { k: "p_nefropatia", l: "Nefropatía", t: SN, alerta: "si" },
          { k: "p_violencia", l: "Violencia", t: SN, alerta: "si" },
          { k: "p_vih", l: "VIH+", t: SN, alerta: "si" },
        ],
      },
      {
        titulo: "Obstétricos",
        campos: [
          { k: "gestas", l: "Gestas previas", t: "num" },
          { k: "abortos", l: "Abortos", t: "num" },
          { k: "tres_espont", l: "3 espont. consecutivos", t: SN, alerta: "si" },
          { k: "partos", l: "Partos", t: "num" },
          { k: "vaginales", l: "Vaginales", t: "num" },
          { k: "cesareas", l: "Cesáreas", t: "num", alerta: (v) => Number(v) > 0 },
          { k: "ectopicos", l: "Ectópicos", t: "num", alerta: (v) => Number(v) > 0 },
          { k: "nacidos_vivos", l: "Nacidos vivos", t: "num" },
          { k: "nacidos_muertos", l: "Nacidos muertos", t: "num", alerta: (v) => Number(v) > 0 },
          { k: "viven", l: "Viven", t: "num" },
          { k: "muertos_1sem", l: "Muertos 1.ª semana", t: "num", alerta: (v) => Number(v) > 0 },
          { k: "muertos_despues", l: "Muertos después de 1.ª sem.", t: "num", alerta: (v) => Number(v) > 0 },
          { k: "ultimo_previo", l: "Peso del último previo", t: "op", op: ["N/C", "Normal", "< 2500 g", "> 4000 g"], alerta: ["< 2500 g", "> 4000 g"] },
          { k: "gemelares", l: "Antecedente de gemelares", t: SN, alerta: "si" },
          { k: "fin_anterior", l: "Fin del embarazo anterior", t: "fecha" },
          { k: "planeado", l: "Embarazo planeado", t: SN, alerta: "no" },
          { k: "fracaso_metodo", l: "Fracaso de método anticonceptivo", t: "op", op: ["No usaba", "Barrera", "DIU", "Hormonal", "Emergencia", "Natural", "Ligadura", "No aplica"] },
        ],
      },
    ],
  },
  {
    id: "gestacion", titulo: "Gestación actual", icono: "bi-calendar-heart",
    grupos: [
      {
        titulo: "Peso, talla y edad gestacional",
        campos: [
          { k: "peso_anterior", l: "Peso anterior (kg)", t: "num" },
          { k: "talla", l: "Talla (cm)", t: "num" },
          { k: "fum", l: "FUM (fecha de última menstruación)", t: "fecha", superior: true },
          { k: "eg_fum", l: "EG confiable por FUM", t: SN },
          { k: "eco_fecha", l: "Ecografía < 20 sem. — fecha", t: "fecha" },
          { k: "eco_sem", l: "Eco: semanas", t: "num" },
          { k: "eco_dias", l: "Eco: días", t: "num" },
        ],
      },
      {
        titulo: "Vacunas y examen",
        campos: [
          { k: "antitetanica", l: "Antitetánica vigente", t: SN, alerta: "no" },
          { k: "antitetanica_d1", l: "1.ª dosis (mes de gestación)", t: "num" },
          { k: "antitetanica_d2", l: "2.ª dosis (mes de gestación)", t: "num" },
          { k: "ex_odont", l: "Examen odontológico normal", t: SN, alerta: "no" },
          { k: "ex_mamas", l: "Examen de mamas normal", t: SN, alerta: "no" },
          { k: "cervix", l: "Cérvix (inspección visual)", t: "op", op: ["Normal", "Anormal", "No se hizo"], alerta: ["Anormal"] },
          { k: "citologia", l: "Citología (PAP)", t: "op", op: ["Normal", "Anormal", "No se hizo"], alerta: ["Anormal"] },
          { k: "colposcopia", l: "Colposcopía", t: "op", op: ["Normal", "Anormal", "No se hizo"], alerta: ["Anormal"] },
        ],
      },
      {
        titulo: "Hábitos",
        campos: [
          { k: "fuma_activa", l: "Fuma (activa)", t: SN, alerta: "si" },
          { k: "fuma_pasiva", l: "Fuma (pasiva)", t: SN, alerta: "si" },
          { k: "cigarrillos_dia", l: "Cigarrillos por día", t: "num", alerta: (v) => Number(v) > 0 },
          { k: "alcohol", l: "Alcohol", t: SN, alerta: "si" },
          { k: "drogas", l: "Drogas", t: SN, alerta: "si" },
          { k: "drogas_cuales", l: "¿Cuáles?", t: "txt" },
          { k: "violencia", l: "Violencia", t: SN, alerta: "si" },
        ],
      },
      {
        titulo: "Laboratorio",
        campos: [
          { k: "grupo", l: "Grupo sanguíneo", t: "op", op: ["A", "B", "AB", "O"] },
          { k: "rh", l: "Rh", t: "op", op: ["+", "-"], alerta: ["-"] },
          { k: "inmunizada", l: "Inmunizada (Rh)", t: SN, alerta: "si" },
          { k: "gamma_antid", l: "γ-globulina anti-D", t: "op", op: ["Sí", "No", "N/C"] },
          { k: "toxo_m20", l: "Toxoplasmosis < 20 sem", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "toxo_20", l: "Toxoplasmosis ≥ 20 sem", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "vih_m20", l: "VIH < 20 sem", t: "op", op: ["-", "+", "S/D", "No se hizo"], alerta: ["+"] },
          { k: "vih_20", l: "VIH ≥ 20 sem", t: "op", op: ["-", "+", "S/D", "No se hizo"], alerta: ["+"] },
          { k: "hb_m20", l: "Hb < 20 sem (g/dl)", t: "num", alerta: (v) => v !== "" && Number(v) < 11 },
          { k: "hb_20", l: "Hb ≥ 20 sem (g/dl)", t: "num", alerta: (v) => v !== "" && Number(v) < 11 },
          { k: "hierro_folico", l: "Fe / folatos indicados", t: SN, alerta: "no" },
          { k: "vdrl_m20", l: "Sífilis (VDRL/RPR) < 20 sem", t: "op", op: ["-", "+", "S/D", "No se hizo"], alerta: ["+"] },
          { k: "vdrl_20", l: "Sífilis (VDRL/RPR) ≥ 20 sem", t: "op", op: ["-", "+", "S/D", "No se hizo"], alerta: ["+"] },
          { k: "sifilis_tratamiento", l: "Tratamiento de sífilis", t: "op", op: ["No", "Sí", "N/C", "S/D"] },
          { k: "agshb", l: "AgSHB (hepatitis B)", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "glucemia_ayunas", l: "Glucemia en ayunas (mg/dl)", t: "num", alerta: (v) => v !== "" && Number(v) >= 105 },
          { k: "osullivan", l: "Test de O'Sullivan (mg/dl)", t: "num", alerta: (v) => v !== "" && Number(v) >= 140 },
          { k: "urocultivo", l: "Urocultivo / bacteriuria", t: "op", op: ["Normal", "Anormal", "No se hizo"], alerta: ["Anormal"] },
          { k: "flujo_vaginal", l: "Flujo vaginal", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "estrepto_b", l: "Estreptococo B (35-37 sem)", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "prep_parto", l: "Preparación para el parto", t: SN },
          { k: "consejeria_lactancia", l: "Consejería en lactancia", t: SN },
        ],
      },
    ],
  },
  {
    id: "parto", titulo: "Parto / Aborto", icono: "bi-hospital",
    grupos: [
      {
        titulo: "Ingreso",
        campos: [
          { k: "tipo", l: "Terminó en", t: "op", op: ["Parto", "Aborto"], alerta: ["Aborto"] },
          { k: "fecha_ingreso", l: "Fecha de ingreso", t: "fecha" },
          { k: "carne", l: "Trae carné perinatal", t: SN, alerta: "no" },
          { k: "hospitalizacion", l: "Hospitalización en el embarazo", t: SN, alerta: "si" },
          { k: "hospitalizacion_dias", l: "Días de hospitalización", t: "num" },
          { k: "corticoides", l: "Corticoides antenatales", t: "op", op: ["Completo", "Incompleto", "Ninguno", "N/C"], alerta: ["Incompleto", "Ninguno"] },
          { k: "corticoides_semana", l: "Semana de inicio", t: "num" },
        ],
      },
      {
        titulo: "Trabajo de parto",
        campos: [
          { k: "inicio", l: "Inicio", t: "op", op: ["Espontáneo", "Inducido", "Cesárea electiva"], alerta: ["Inducido", "Cesárea electiva"] },
          { k: "ruptura", l: "Ruptura de membranas anteparto", t: SN, alerta: "si" },
          { k: "ruptura_fecha", l: "Fecha de ruptura", t: "fecha" },
          { k: "ruptura_hora", l: "Hora de ruptura", t: "hora" },
          { k: "ruptura_m37", l: "Ruptura < 37 sem", t: SN, alerta: "si" },
          { k: "ruptura_12h", l: "Ruptura ≥ 12 horas", t: SN, alerta: "si" },
          { k: "ruptura_temp", l: "Temp. ≥ 38 °C", t: SN, alerta: "si" },
          { k: "eg_parto_sem", l: "Edad gest. al parto (semanas)", t: "num", alerta: (v) => v !== "" && (Number(v) < 37 || Number(v) > 41) },
          { k: "eg_parto_dias", l: "Días", t: "num" },
          { k: "eg_parto_por", l: "EG calculada por", t: "op", op: ["FUM", "Eco"] },
          { k: "presentacion", l: "Presentación / situación", c: "Present.", t: "op", op: ["Cefálica", "Pelviana", "Transversa"], alerta: ["Pelviana", "Transversa"] },
          { k: "acompanante", l: "Acompañante en TDP / parto", t: "op", op: ["Pareja", "Familiar", "Otro", "Ninguno"] },
          { k: "partograma", l: "Se hizo partograma", t: SN, alerta: "no" },
        ],
      },
      {
        titulo: "Nacimiento",
        campos: [
          { k: "nacimiento", l: "Nacimiento", t: "op", op: ["Vivo", "Muerto anteparto", "Muerto en parto", "Muerto ignora momento"], alerta: ["Muerto anteparto", "Muerto en parto", "Muerto ignora momento"] },
          { k: "fecha_nac", l: "Fecha", t: "fecha" },
          { k: "hora_nac", l: "Hora", t: "hora" },
          { k: "multiple", l: "Nacimiento múltiple", t: SN, alerta: "si" },
          { k: "multiple_orden", l: "Orden", t: "num" },
          { k: "terminacion", l: "Terminación", t: "op", op: ["Espontánea", "Cesárea", "Fórceps", "Vacuum", "Otra"], alerta: ["Cesárea", "Fórceps", "Vacuum", "Otra"] },
          { k: "indicacion", l: "Indicación de inducción o parto operatorio", t: "txt" },
          { k: "posicion", l: "Posición del parto", t: "op", op: ["Sentada", "Acostada", "Cuclillas"] },
          { k: "episiotomia", l: "Episiotomía", t: SN },
          { k: "desgarros", l: "Desgarros (grado)", t: "op", op: ["No", "1", "2", "3", "4"], alerta: ["3", "4"] },
          { k: "oxitocicos_alumbr", l: "Oxitócicos en alumbramiento", t: SN, alerta: "no" },
          { k: "placenta_completa", l: "Placenta completa", t: SN, alerta: "no" },
          { k: "placenta_retenida", l: "Placenta retenida", t: SN, alerta: "si" },
          { k: "ligadura", l: "Ligadura del cordón", t: "op", op: ["Precoz (< 1 min)", "Tardía (1-3 min)"] },
        ],
      },
      {
        titulo: "Medicación recibida",
        campos: [
          { k: "med_oxitocicos_tdp", l: "Oxitócicos en TDP", t: SN },
          { k: "med_antibioticos", l: "Antibióticos", t: SN },
          { k: "med_analgesia", l: "Analgesia epidural", t: SN },
          { k: "med_anest_regional", l: "Anestesia regional", t: SN },
          { k: "med_anest_general", l: "Anestesia general", t: SN },
          { k: "med_transfusion", l: "Transfusión", t: SN, alerta: "si" },
          { k: "med_sulfato_mg", l: "Sulfato de magnesio", t: SN, alerta: "si" },
          { k: "med_otros", l: "Otros", t: "txt" },
        ],
      },
      {
        titulo: "Enfermedades durante el embarazo",
        campos: [
          { k: "e_hta_cronica", l: "HTA crónica", t: SN, alerta: "si" },
          { k: "e_hta_gestacional", l: "HTA gestacional", t: SN, alerta: "si" },
          { k: "e_preeclampsia", l: "Preeclampsia", t: SN, alerta: "si" },
          { k: "e_eclampsia", l: "Eclampsia", t: SN, alerta: "si" },
          { k: "e_cardiopatia", l: "Cardiopatía", t: SN, alerta: "si" },
          { k: "e_nefropatia", l: "Nefropatía", t: SN, alerta: "si" },
          { k: "e_diabetes", l: "Diabetes", t: "op", op: ["No", "Tipo I", "Tipo II", "Gestacional"], alerta: ["Tipo I", "Tipo II", "Gestacional"] },
          { k: "e_infeccion_urinaria", l: "Infección urinaria", t: SN, alerta: "si" },
          { k: "e_amenaza_pretermino", l: "Amenaza de parto pretérmino", t: SN, alerta: "si" },
          { k: "e_rciu", l: "R.C.I.U.", t: SN, alerta: "si" },
          { k: "e_rpm", l: "Ruptura prematura de membranas", t: SN, alerta: "si" },
          { k: "e_corioamnionitis", l: "Corioamnionitis", t: SN, alerta: "si" },
          { k: "e_anemia", l: "Anemia", t: SN, alerta: "si" },
          { k: "e_otra", l: "Otra condición grave", t: SN, alerta: "si" },
          { k: "h_1trim", l: "Hemorragia 1.er trimestre", t: SN, alerta: "si" },
          { k: "h_2trim", l: "Hemorragia 2.º trimestre", t: SN, alerta: "si" },
          { k: "h_3trim", l: "Hemorragia 3.er trimestre", t: SN, alerta: "si" },
          { k: "h_postparto", l: "Hemorragia postparto", t: SN, alerta: "si" },
          { k: "infeccion_puerperal", l: "Infección puerperal", t: SN, alerta: "si" },
        ],
      },
      {
        titulo: "Atención y notas",
        campos: [
          { k: "atendio_parto", l: "Atendió el parto", t: "op", op: ["Médico", "Obstetra", "Enfermera", "Auxiliar", "Estudiante", "Empírica", "Otro"] },
          { k: "atendio_parto_nombre", l: "Nombre (parto)", t: "txt" },
          { k: "atendio_neonato", l: "Atendió al neonato", t: "op", op: ["Médico", "Obstetra", "Enfermera", "Auxiliar", "Estudiante", "Empírica", "Otro"] },
          { k: "atendio_neonato_nombre", l: "Nombre (neonato)", t: "txt" },
          { k: "notas", l: "Notas", c: "Observaciones", t: "area" },
        ],
      },
    ],
  },
  {
    id: "recien_nacido", titulo: "Recién nacido", icono: "bi-balloon-heart",
    grupos: [
      {
        titulo: "Datos al nacer",
        campos: [
          { k: "sexo", l: "Sexo", t: "op", op: ["Femenino", "Masculino", "No definido"], alerta: ["No definido"] },
          { k: "peso", l: "Peso al nacer (g)", c: "Peso", t: "num", alerta: (v) => v !== "" && (Number(v) < 2500 || Number(v) > 4000) },
          { k: "perimetro_cefalico", l: "Perímetro cefálico (cm)", t: "num" },
          { k: "talla", l: "Talla (cm)", t: "num" },
          { k: "eg_sem", l: "Edad gest. (semanas)", t: "num", alerta: (v) => v !== "" && Number(v) < 37 },
          { k: "eg_dias", l: "Días", t: "num" },
          { k: "eg_por", l: "EG por", t: "op", op: ["FUM", "Eco", "Estimada"] },
          { k: "peso_eg", l: "Peso para la EG", t: "op", op: ["Adecuado", "Pequeño", "Grande"], alerta: ["Pequeño", "Grande"] },
          { k: "apgar1", l: "Apgar 1.er minuto", t: "num", alerta: (v) => v !== "" && Number(v) < 7 },
          { k: "apgar5", l: "Apgar 5.º minuto", t: "num", alerta: (v) => v !== "" && Number(v) < 7 },
        ],
      },
      {
        titulo: "Reanimación y destino",
        campos: [
          { k: "reanimacion", l: "Reanimación", t: "op", op: ["Ninguna", "Estimulación", "Aspiración", "Máscara", "Oxígeno", "Masaje cardíaco", "Tubo", "Adrenalina"], alerta: ["Máscara", "Oxígeno", "Masaje cardíaco", "Tubo", "Adrenalina"] },
          { k: "fallece_sala", l: "Fallece en sala de parto", t: SN, alerta: "si" },
          { k: "referido", l: "Referido a", t: "op", op: ["Alojamiento conjunto", "Neonatología", "Otro hospital"], alerta: ["Neonatología", "Otro hospital"] },
          { k: "defectos", l: "Defectos congénitos", t: "op", op: ["No", "Menor", "Mayor"], alerta: ["Menor", "Mayor"] },
          { k: "defectos_codigo", l: "Código / descripción", t: "txt" },
          { k: "enfermedades", l: "Enfermedades", t: "op", op: ["Ninguna", "1 o más"], alerta: ["1 o más"] },
          { k: "enfermedades_desc", l: "¿Cuáles?", t: "txt" },
        ],
      },
      {
        titulo: "Tamizaje y cuidados",
        campos: [
          { k: "vih_rn", l: "VIH en RN", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "vdrl_rn", l: "VDRL en RN", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
          { k: "tsh", l: "TSH", t: "op", op: ["Normal", "Anormal", "No se hizo"], alerta: ["Anormal"] },
          { k: "hiperbilirrubinemia", l: "Hiperbilirrubinemia", t: SN, alerta: "si" },
          { k: "meconio", l: "Meconio 1.er día", t: SN, alerta: "no" },
          { k: "vitamina_k", l: "Vitamina K", t: SN, alerta: "no" },
          { k: "profilaxis_oftalmica", l: "Profilaxis oftálmica", t: SN, alerta: "no" },
          { k: "grupo", l: "Grupo", t: "op", op: ["A", "B", "AB", "O"] },
          { k: "rh", l: "Rh", t: "op", op: ["+", "-"] },
          { k: "coombs", l: "Coombs directo", t: "op", op: ["-", "+", "No se hizo"], alerta: ["+"] },
        ],
      },
    ],
  },
  {
    id: "egreso", titulo: "Egreso", icono: "bi-door-open",
    grupos: [
      {
        titulo: "Egreso del recién nacido",
        campos: [
          { k: "rn_estado", l: "Estado", t: "op", op: ["Vivo", "Fallece", "Traslado"], alerta: ["Fallece", "Traslado"] },
          { k: "rn_fecha", l: "Fecha de egreso", t: "fecha" },
          { k: "rn_edad_dias", l: "Edad (días completos)", t: "num" },
          { k: "rn_lactancia", l: "Alimentación", t: "op", op: ["Lactancia exclusiva", "Parcial", "Artificial"], alerta: ["Parcial", "Artificial"] },
          { k: "rn_boca_arriba", l: "Acostado boca arriba", t: SN, alerta: "no" },
          { k: "rn_bcg", l: "BCG", t: SN, alerta: "no" },
          { k: "rn_hep_b", l: "Hepatitis B", t: SN, alerta: "no" },
          { k: "rn_polio", l: "Polio", t: SN },
          { k: "rn_peso_egreso", l: "Peso al egreso (g)", t: "num" },
          { k: "rn_responsable", l: "Profesional", t: "txt" },
        ],
      },
      {
        titulo: "Egreso materno",
        campos: [
          { k: "m_estado", l: "Estado", t: "op", op: ["Viva", "Fallece", "Traslado"], alerta: ["Fallece", "Traslado"] },
          { k: "m_fecha", l: "Fecha de egreso", t: "fecha" },
          { k: "m_dias", l: "Días completos desde el parto", t: "num" },
          { k: "m_antirubeola", l: "Antirubéola postparto", t: "op", op: ["Sí", "No", "N/C"], alerta: ["No"] },
          { k: "m_gamma_antid", l: "γ-globulina anti-D", t: "op", op: ["Sí", "No", "N/C"] },
          { k: "m_consejeria", l: "Consejería anticonceptiva", t: SN, alerta: "no" },
          { k: "m_anticoncepcion", l: "Método elegido", t: "op", op: ["Ninguno", "DIU", "Barrera", "Hormonal", "Ligadura tubárica", "Natural", "Otro"] },
          { k: "m_referida", l: "Referida postparto", t: SN },
          { k: "m_responsable", l: "Profesional", t: "txt" },
        ],
      },
    ],
  },
];

/** Campos de cada control prenatal (filas de la hoja) */
export const CAMPOS_CONTROL = [
  { k: "peso", l: "Peso (kg)", c: "Peso", t: "num" },
  { k: "pa_s", l: "P.A. sistólica", t: "num", alerta: (v) => v !== "" && Number(v) >= 140 },
  { k: "pa_d", l: "P.A. diastólica", t: "num", alerta: (v) => v !== "" && Number(v) >= 90 },
  { k: "altura_uterina", l: "Altura uterina (cm)", c: "AU (cm)", t: "num" },
  { k: "presentacion", l: "Presentación", c: "Present.", t: "op", op: ["Cefálica", "Pelviana", "Transversa"] },
  { k: "fcf", l: "FCF (lpm)", c: "FCF", t: "num", alerta: (v) => v !== "" && (Number(v) < 110 || Number(v) > 160) },
  { k: "movimientos", l: "Movimientos fetales", c: "Mov. fetales", t: "op", op: ["+", "-"], alerta: ["-"] },
  { k: "edemas", l: "Edemas", t: SN, alerta: "si" },
  { k: "hierro", l: "Hierro", t: SN },
  { k: "acido_folico", l: "Ácido fólico", c: "Ác. fólico", t: SN },
  { k: "calcio", l: "Calcio", t: SN },
  { k: "signos", l: "Signos de alarma, exámenes, tratamientos", c: "Signos de alarma / tratamientos", t: "area" },
  { k: "profesional", l: "Profesional", c: "Profesional", t: "txt" },
  { k: "proxima_cita", l: "Próxima cita", c: "Próx. cita", t: "fecha" },
];

/** Controles del puerperio */
export const CAMPOS_PUERPERIO = [
  { k: "hora", l: "Hora", t: "hora" },
  { k: "temp", l: "T °C", t: "num", alerta: (v) => v !== "" && Number(v) >= 38 },
  { k: "pulso", l: "Pulso", t: "num", alerta: (v) => v !== "" && Number(v) > 100 },
  { k: "pa_s", l: "P.A. sistólica", t: "num", alerta: (v) => v !== "" && Number(v) >= 140 },
  { k: "pa_d", l: "P.A. diastólica", t: "num", alerta: (v) => v !== "" && Number(v) >= 90 },
  { k: "involucion", l: "Involución uterina", c: "Involución", t: "op", op: ["Contraído", "Flácido"], alerta: ["Flácido"] },
  { k: "loquios", l: "Loquios", t: "op", op: ["Normales", "Abundantes", "Fétidos"], alerta: ["Abundantes", "Fétidos"] },
  { k: "notas", l: "Observaciones", c: "Observaciones", t: "txt" },
];

// ── Cálculos ────────────────────────────────────────────────────────────
const aFecha = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d); };
const esFecha = (v) => /^\d{4}-\d{2}-\d{2}/.test(v || "");
const isoUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

/** FUM usada para los cálculos: la anotada o, si falta, la que resulta de la ecografía */
export function fumEfectiva(emb) {
  if (esFecha(emb?.fum)) return emb.fum.slice(0, 10);
  const g = emb?.datos?.gestacion || {};
  if (esFecha(g.eco_fecha) && g.eco_sem !== undefined && g.eco_sem !== "") {
    const dias = Number(g.eco_sem) * 7 + (Number(g.eco_dias) || 0);
    return isoUTC(aFecha(g.eco_fecha) - dias * 86400000);
  }
  return null;
}

export const fppDe = (fum) => (esFecha(fum) ? isoUTC(aFecha(fum) + 280 * 86400000) : null);

/** Edad gestacional en una fecha: { sem, dias, texto } */
export function edadGestacional(fum, fecha) {
  if (!esFecha(fum) || !esFecha(fecha)) return null;
  const total = Math.round((aFecha(fecha) - aFecha(fum)) / 86400000);
  if (total < 0 || total > 315) return null;
  return { sem: Math.floor(total / 7), dias: total % 7, totalDias: total, texto: `${Math.floor(total / 7)} sem ${total % 7} d` };
}

export const trimestre = (sem) => (sem == null ? null : sem < 14 ? 1 : sem < 28 ? 2 : 3);

export function imc(pesoKg, tallaCm) {
  const p = Number(pesoKg), t = Number(tallaCm) / 100;
  if (!(p > 0) || !(t > 0.5)) return null;
  return Math.round((p / (t * t)) * 10) / 10;
}

export function edadEn(fechaNac, fecha) {
  if (!esFecha(fechaNac)) return null;
  const n = new Date(aFecha(fechaNac)), f = new Date(esFecha(fecha) ? aFecha(fecha) : Date.now());
  let e = f.getUTCFullYear() - n.getUTCFullYear();
  if (f.getUTCMonth() < n.getUTCMonth() || (f.getUTCMonth() === n.getUTCMonth() && f.getUTCDate() < n.getUTCDate())) e--;
  return e;
}

// Curvas de Atalah (1997): límites de IMC por semana de gestación, leídos de la gráfica de la hoja.
// [semana, límite enflaquecida/normal, normal/sobrepeso, sobrepeso/obesidad]
export const ATALAH = [
  [10, 20.6, 25.3, 30.0], [15, 21.1, 25.7, 30.5], [20, 21.6, 26.1, 31.0], [25, 22.5, 26.9, 31.5],
  [30, 23.6, 27.6, 32.0], [35, 24.4, 28.4, 32.4], [40, 25.0, 29.0, 32.9],
];
export function limitesAtalah(sem) {
  const s = Math.min(40, Math.max(10, sem));
  for (let i = 0; i < ATALAH.length - 1; i++) {
    const [a, ...la] = ATALAH[i], [b, ...lb] = ATALAH[i + 1];
    if (s >= a && s <= b) { const f = (s - a) / (b - a); return la.map((v, j) => Math.round((v + (lb[j] - v) * f) * 10) / 10); }
  }
  return ATALAH[ATALAH.length - 1].slice(1);
}
export function estadoNutricional(valorImc, sem) {
  if (valorImc == null || sem == null) return null;
  const [e, n, s] = limitesAtalah(sem);
  if (valorImc < e) return { clave: "E", texto: "Enflaquecida", color: "#dc2626" };
  if (valorImc < n) return { clave: "N", texto: "Normal", color: "#16a34a" };
  if (valorImc < s) return { clave: "S", texto: "Sobrepeso", color: "#d97706" };
  return { clave: "O", texto: "Obesidad", color: "#dc2626" };
}

// ── Alertas (el amarillo de la hoja) ────────────────────────────────────
export function enAlerta(campo, v) {
  if (v === undefined || v === null || v === "") return false;
  const a = campo.alerta;
  if (!a) return false;
  if (typeof a === "function") return !!a(v);
  if (Array.isArray(a)) return a.includes(v);
  return a === v;
}

/** Lista de alertas del embarazo: [{ texto, seccion }] */
export function alertasEmbarazo(emb, paciente, hoyIso) {
  const out = [];
  const datos = emb?.datos || {};
  const fum = fumEfectiva(emb);
  const edad = edadEn(paciente?.fecha_nacimiento, fum || hoyIso);
  if (edad != null && (edad < 20 || edad > 35)) out.push({ texto: `Edad ${edad} años (${edad < 20 ? "menor de 20" : "mayor de 35"})`, seccion: "identificacion" });
  for (const sec of SECCIONES) {
    const d = datos[sec.id] || {};
    for (const g of sec.grupos) for (const c of g.campos) {
      if (enAlerta(c, d[c.k])) {
        const v = d[c.k];
        const valor = c.t === "sn" ? (v === "si" ? "Sí" : "No") : v;
        out.push({ texto: `${c.l}: ${valor}`, seccion: sec.id });
      }
    }
  }
  const fin = datos.antecedentes?.fin_anterior;
  if (esFecha(fin) && fum) {
    const anios = (aFecha(fum) - aFecha(fin)) / (365.25 * 86400000);
    if (anios < 1 || anios > 5) out.push({ texto: `Intervalo intergenésico ${anios < 1 ? "menor de 1 año" : "mayor de 5 años"}`, seccion: "antecedentes" });
  }
  const prenatales = (emb?.controles || []).filter((c) => c.tipo === "PRENATAL");
  for (const c of prenatales) {
    const malos = CAMPOS_CONTROL.filter((f) => enAlerta(f, c.datos?.[f.k])).map((f) => f.l);
    if (malos.length) out.push({ texto: `Control ${c.fecha.split("-").reverse().join("/")}: ${malos.join(", ")}`, seccion: "controles" });
  }
  const ultimo = prenatales[prenatales.length - 1];
  if (emb?.estado === "ACTIVO" && esFecha(ultimo?.datos?.proxima_cita) && esFecha(hoyIso) && ultimo.datos.proxima_cita < hoyIso) {
    out.push({ texto: `Control atrasado (cita era el ${ultimo.datos.proxima_cita.split("-").reverse().join("/")})`, seccion: "controles" });
  }
  return out;
}

export const textoValor = (campo, v) => {
  if (v === undefined || v === null || v === "") return "";
  if (campo.t === "sn") return v === "si" ? "Sí" : v === "no" ? "No" : v;
  if (campo.t === "fecha") return String(v).split("-").reverse().join("/");
  return String(v);
};
