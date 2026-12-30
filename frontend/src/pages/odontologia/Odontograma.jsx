import { useState, useCallback, useId, useMemo, useRef, useEffect, Fragment } from "react";
import {
  CONDITIONS, UPPER_TEETH, LOWER_TEETH, UPPER_TEMPORAL_ROW, LOWER_TEMPORAL_ROW, TEMPORAL_TEETH,
  esTemporal, toothType, DX_RAPIDOS,
} from "./constantes_odontologia";
import {
  SUPERFICIES, SUPERFICIE_CORTA, CONDICIONES_PIEZA, ESTADOS, RAICES, ICDAS, nombreDiente, esSuperior,
  ladoDerecho, estadoDe, tieneCond, raizDe, tieneHallazgos, resumenSuperficies, indicesCaries,
} from "./odontogramaDatos";

import supIncisivo from "../../assets/odontograma/sup-incisivo.webp";
import supCanino from "../../assets/odontograma/sup-canino.webp";
import supPremolar from "../../assets/odontograma/sup-premolar.webp";
import supMolar from "../../assets/odontograma/sup-molar.webp";
import infIncisivo from "../../assets/odontograma/inf-incisivo.webp";
import infCanino from "../../assets/odontograma/inf-canino.webp";
import infPremolar from "../../assets/odontograma/inf-premolar.webp";
import infMolar from "../../assets/odontograma/inf-molar.webp";
import oclIncisivo from "../../assets/odontograma/ocl-incisivo.webp";
import oclCanino from "../../assets/odontograma/ocl-canino.webp";
import oclPremolar from "../../assets/odontograma/ocl-premolar.webp";
import oclMolar from "../../assets/odontograma/ocl-molar.webp";
import linSupIncisivo from "../../assets/odontograma/lin-sup-incisivo.webp";
import linSupCanino from "../../assets/odontograma/lin-sup-canino.webp";
import linSupPremolar from "../../assets/odontograma/lin-sup-premolar.webp";
import linSupMolar from "../../assets/odontograma/lin-sup-molar.webp";
import linInfIncisivo from "../../assets/odontograma/lin-inf-incisivo.webp";
import linInfCanino from "../../assets/odontograma/lin-inf-canino.webp";
import linInfPremolar from "../../assets/odontograma/lin-inf-premolar.webp";
import linInfMolar from "../../assets/odontograma/lin-inf-molar.webp";
import proxSupIncisivo from "../../assets/odontograma/prox-sup-incisivo.webp";
import proxSupCanino from "../../assets/odontograma/prox-sup-canino.webp";
import proxSupPremolar from "../../assets/odontograma/prox-sup-premolar.webp";
import proxSupMolar from "../../assets/odontograma/prox-sup-molar.webp";
import proxInfIncisivo from "../../assets/odontograma/prox-inf-incisivo.webp";
import proxInfCanino from "../../assets/odontograma/prox-inf-canino.webp";
import proxInfPremolar from "../../assets/odontograma/prox-inf-premolar.webp";
import proxInfMolar from "../../assets/odontograma/prox-inf-molar.webp";

// ─── Ilustraciones (vista vestibular y oclusal) ───────────────────────────────
const IMG = {
  sup: { incisor: supIncisivo, canine: supCanino, premolar: supPremolar, molar: supMolar },
  inf: { incisor: infIncisivo, canine: infCanino, premolar: infPremolar, molar: infMolar },
  ocl: { incisor: oclIncisivo, canine: oclCanino, premolar: oclPremolar, molar: oclMolar },
};
// Cara lingual / palatina (la de atrás), para cuando se gira la arcada 3D
const IMG_LINGUAL = {
  sup: { incisor: linSupIncisivo, canine: linSupCanino, premolar: linSupPremolar, molar: linSupMolar },
  inf: { incisor: linInfIncisivo, canine: linInfCanino, premolar: linInfPremolar, molar: linInfMolar },
};
// Proporción ancho/alto de cada ilustración
const IMG_PROX = {
  sup: { incisivo: proxSupIncisivo, canino: proxSupCanino, premolar: proxSupPremolar, molar: proxSupMolar },
  inf: { incisivo: proxInfIncisivo, canino: proxInfCanino, premolar: proxInfPremolar, molar: proxInfMolar },
};
const ASP_PROX = {
  sup: { incisivo: 103 / 300, canino: 106 / 300, premolar: 130 / 300, molar: 162 / 300 },
  inf: { incisivo: 87 / 300, canino: 97 / 300, premolar: 109 / 300, molar: 163 / 300 },
};
const ASP = {
  sup: { incisor: 118 / 300, canine: 101 / 300, premolar: 116 / 300, molar: 165 / 300 },
  inf: { incisor: 103 / 300, canine: 102 / 300, premolar: 111 / 300, molar: 163 / 300 },
};
// Altura de la corona dentro de la ilustración (desde el borde incisal/oclusal)
const CORONA = { sup: 0.43, inf: 0.40 };

const ACENTO = "#ea7a0b";
const INK = "#0f172a";
const MUTED = "#64748b";
const LINEA = "#e2e8f0";

const BH = 112;       // alto de un diente permanente en vista vestibular
const OCL = 40;       // tamaño máximo de la vista oclusal
const GAP = 3;        // espacio entre dientes
const MID = 14;       // espacio extra en la línea media
const PADX = 14;

function initTooth() {
  return { v: "sano", p: "sano", m: "sano", d: "sano", o: "sano", ausente: false, nota: "" };
}

function factorAncho(num) {
  const p = Number(num) % 10;
  if (esTemporal(num)) return p === 2 ? 0.9 : p === 4 ? 0.84 : 1;
  if (p === 2) return 0.88;
  if (p === 8) return 0.9;
  if (p === 7) return 0.95;
  return 1;
}
const anchoImg = (num, arco, h) => h * ASP[arco][toothType(num)] * factorAncho(num);

// ─── Geometría de las 5 superficies dentro de un cuadro s×s ───────────────────
function poligonos(s) {
  const a = s * 0.3, b = s * 0.7;
  return {
    top: `0,0 ${s},0 ${b},${a} ${a},${a}`,
    bottom: `0,${s} ${s},${s} ${b},${b} ${a},${b}`,
    left: `0,0 ${a},${a} ${a},${b} 0,${s}`,
    right: `${s},0 ${b},${a} ${b},${b} ${s},${s}`,
    center: `${a},${a} ${b},${a} ${b},${b} ${a},${b}`,
  };
}
function mapaSuperficies(num) {
  const sup = esSuperior(num), der = ladoDerecho(num);
  return { top: sup ? "v" : "p", bottom: sup ? "p" : "v", left: der ? "d" : "m", right: der ? "m" : "d", center: "o" };
}

// ─── Vista oclusal con superficies clicables ──────────────────────────────────
function Oclusal({ num, x, y, s, t, uid, tool, readOnly, onSurface, onSelect }) {
  const [hov, setHov] = useState(null);
  const tipo = toothType(num);
  const est = estadoDe(t);
  const ausente = est === "ausente";
  const mapa = mapaSuperficies(num);
  const pol = poligonos(s);
  const clip = `${uid}-c${num}-${Math.round(s)}`;
  const flipX = !ladoDerecho(num), flipY = !esSuperior(num);
  const tf = `translate(${flipX ? s : 0},${flipY ? s : 0}) scale(${flipX ? -1 : 1},${flipY ? -1 : 1})`;
  const pintar = !readOnly && !ausente && tool && tool !== "ver";
  return (
    <g transform={`translate(${x},${y})`}>
      <defs><clipPath id={clip}><circle cx={s / 2} cy={s / 2} r={s / 2 - 0.5} /></clipPath></defs>
      <g transform={tf} opacity={ausente ? 0.18 : est === "incluido" || est === "sin_erupcionar" ? 0.5 : 1}>
        <image href={IMG.ocl[tipo]} x={0} y={0} width={s} height={s} preserveAspectRatio="xMidYMid meet" />
      </g>
      <g clipPath={`url(#${clip})`}>
        {Object.entries(pol).map(([pos, pts]) => {
          const sk = mapa[pos];
          const cond = t?.[sk] || "sano";
          const c = CONDITIONS[cond] || CONDITIONS.sano;
          const marcado = cond !== "sano" && !ausente;
          const enHover = hov === pos && pintar;
          return (
            <polygon key={pos} points={pts}
              fill={marcado ? c.fill : enHover ? CONDITIONS[tool]?.fill || ACENTO : "#ffffff"}
              fillOpacity={marcado ? 0.8 : enHover ? 0.35 : 0.001}
              stroke="#64748b" strokeOpacity={0.4} strokeWidth={0.6}
              style={{ cursor: readOnly ? "default" : "pointer" }}
              onMouseEnter={() => setHov(pos)} onMouseLeave={() => setHov(null)}
              onClick={(e) => { e.stopPropagation(); if (pintar) onSurface(num, sk); onSelect(num, true); }}>
              <title>{`${num} · ${SUPERFICIE_CORTA[sk]}: ${c.label}${cond === "caries" && t?.icdas?.[sk] != null ? ` (ICDAS ${t.icdas[sk]})` : ""}`}</title>
            </polygon>
          );
        })}
      </g>
      <circle cx={s / 2} cy={s / 2} r={s / 2 - 0.5} fill="none" stroke="#94a3b8" strokeOpacity={0.55} strokeWidth={0.7} pointerEvents="none" />
      {ausente && <path d={`M${s * 0.2},${s * 0.2} L${s * 0.8},${s * 0.8} M${s * 0.8},${s * 0.2} L${s * 0.2},${s * 0.8}`} stroke="#475569" strokeWidth={1.6} strokeLinecap="round" pointerEvents="none" />}
    </g>
  );
}

// ─── Vista vestibular (corona + raíz) con los hallazgos dibujados encima ──────
function Vestibular({ num, cx, y, h, t, sel, onSelect }) {
  const sup = esSuperior(num);
  const arco = sup ? "sup" : "inf";
  const tipo = toothType(num);
  const w = anchoImg(num, arco, h);
  const x = cx - w / 2;
  const est = estadoDe(t);
  const flip = !ladoDerecho(num);
  // Los dientes sin erupcionar o incluidos se dibujan hundidos en el hueso
  const hundido = est === "incluido" ? h * 0.12 : est === "sin_erupcionar" ? h * 0.07 : 0;
  const dy = sup ? -hundido : hundido;
  const opac = est === "ausente" ? 0.13 : est === "incluido" ? 0.55 : est === "sin_erupcionar" ? 0.75 : 1;
  return (
    <g style={{ cursor: "pointer" }} onClick={() => onSelect(num)}>
      <title>{`${num} · ${nombreDiente(num)}${resumenSuperficies(t) ? ` — ${resumenSuperficies(t)}` : ""}`}</title>
      {sel && <rect x={cx - w / 2 - 4} y={y - 4} width={w + 8} height={h + 8} rx={10} fill={ACENTO} fillOpacity={0.1} stroke={ACENTO} strokeOpacity={0.55} strokeWidth={1.2} />}
      <rect x={cx - w / 2 - 3} y={y} width={w + 6} height={h} fill="#fff" fillOpacity={0.001} />
      <g transform={`translate(0,${dy})`} opacity={opac}>
        <g transform={flip ? `translate(${2 * cx},0) scale(-1,1)` : undefined}>
          <image href={IMG[arco][tipo]} x={x} y={y} width={w} height={h} preserveAspectRatio="none" />
        </g>
      </g>
    </g>
  );
}

// Dibujos de hallazgos sobre la vista vestibular (van encima de la encía)
function Hallazgos({ num, cx, y, h, t, cara = "vestibular" }) {
  if (!t) return null;
  const sup = esSuperior(num);
  const arco = sup ? "sup" : "inf";
  const tipo = toothType(num);
  const w = anchoImg(num, arco, h);
  const est = estadoDe(t);
  if (est === "ausente") {
    return <path d={`M${cx - w * 0.38},${y + h * 0.25} L${cx + w * 0.38},${y + h * 0.75} M${cx + w * 0.38},${y + h * 0.25} L${cx - w * 0.38},${y + h * 0.75}`}
      stroke="#475569" strokeWidth={2} strokeLinecap="round" opacity={0.75} pointerEvents="none" />;
  }
  const hundido = est === "incluido" ? h * 0.12 : est === "sin_erupcionar" ? h * 0.07 : 0;
  const dy = sup ? -hundido : hundido;
  const corH = h * CORONA[arco];
  const cy0 = (sup ? y + h - corH : y) + dy, cy1 = cy0 + corH;           // corona
  const ry0 = (sup ? y : y + corH) + dy, ry1 = ry0 + (h - corH);          // raíz
  const apice = sup ? ry0 + 5 : ry1 - 5;
  const cerv = sup ? ry1 : ry0;
  const raiz = raizDe(t);
  const multi = tipo === "molar" ? [-0.24, 0.24] : (tipo === "premolar" && sup && !esTemporal(num)) ? [-0.12, 0.12] : [0];
  const ccx = cx, ccy = (cy0 + cy1) / 2;
  const els = [];

  if (raiz === "implante") {
    const iw = Math.max(8, w * 0.32);
    const y0 = sup ? ry0 + 4 : cerv, y1 = sup ? cerv : ry1 - 4;
    els.push(<rect key="imp" x={cx - iw / 2} y={y0} width={iw} height={y1 - y0} rx={iw / 2.5} fill="#94a3b8" stroke="#334155" strokeWidth={0.9} />);
    for (let k = 1; k < 7; k++) {
      const yy = y0 + ((y1 - y0) * k) / 7;
      els.push(<line key={`th${k}`} x1={cx - iw / 2} y1={yy} x2={cx + iw / 2} y2={yy + 2} stroke="#334155" strokeWidth={0.7} />);
    }
  }
  if (raiz === "endodoncia") {
    multi.forEach((f, i) => {
      const xa = cx + f * w, xc = cx + f * w * 0.35;
      els.push(<path key={`endo${i}`} d={`M${xc},${sup ? cerv + 6 : cerv - 6} Q${(xa + xc) / 2},${(apice + cerv) / 2} ${xa},${apice}`}
        fill="none" stroke="#dc2626" strokeWidth={2.2} strokeLinecap="round" />);
    });
  }
  if (raiz === "lesion_periapical") {
    multi.forEach((f, i) => els.push(
      <circle key={`les${i}`} cx={cx + f * w} cy={apice + (sup ? -1 : 1)} r={Math.max(4, w * 0.15)} fill="#991b1b" fillOpacity={0.35} stroke="#991b1b" strokeWidth={1.2} />));
  }
  if (raiz === "reabsorcion") {
    els.push(<path key="reab" d={`M${cx - w * 0.2},${apice + (sup ? 6 : -6)} q${w * 0.1},${sup ? 6 : -6} ${w * 0.2},0 t${w * 0.2},0`} fill="none" stroke="#7c3aed" strokeWidth={1.8} />);
  }
  if (raiz === "resto_radicular") {
    els.push(<rect key="rr" x={cx - w / 2 - 1} y={cy0} width={w + 2} height={corH} fill="#f8fafc" fillOpacity={0.92} />);
    els.push(<path key="rr2" d={`M${cx - w * 0.4},${cerv} L${cx + w * 0.4},${cerv}`} stroke="#92400e" strokeWidth={2} strokeDasharray="3 2" />);
  }
  if (tieneCond(t, "corona")) {
    els.push(<rect key="cor" x={cx - w / 2 + 1} y={cy0 + (sup ? 2 : 0)} width={w - 2} height={corH - 2} rx={w * 0.28}
      fill="#fbbf24" fillOpacity={0.28} stroke="#b45309" strokeWidth={1.8} />);
  }
  if (tieneCond(t, "puente")) {
    const yb = sup ? cy1 - 4 : cy0 + 4;
    els.push(<line key="pte" x1={cx - w / 2 - 3} y1={yb} x2={cx + w / 2 + 3} y2={yb} stroke="#0e7490" strokeWidth={3.2} strokeLinecap="round" opacity={0.85} />);
  }
  const v = cara === "lingual" ? t.p : cara === "mesial" ? t.m : cara === "distal" ? t.d : t.v;
  if (v === "caries") {
    const icd = Number(t.icdas?.v ?? 3);
    const r = Math.max(2.5, w * (0.07 + icd * 0.025));
    els.push(<ellipse key="cv" cx={ccx} cy={ccy} rx={r} ry={r * 0.85} fill="#78350f" fillOpacity={0.55 + icd * 0.06} />);
  } else if (v === "obturacion") {
    els.push(<rect key="ov" x={ccx - w * 0.2} y={ccy - corH * 0.16} width={w * 0.4} height={corH * 0.32} rx={4} fill="#3b82f6" fillOpacity={0.75} stroke="#1d4ed8" strokeWidth={0.8} />);
  } else if (v === "sellante") {
    els.push(<rect key="sv" x={ccx - w * 0.2} y={ccy - corH * 0.12} width={w * 0.4} height={corH * 0.24} rx={4} fill="#10b981" fillOpacity={0.6} />);
  }
  if (tieneCond(t, "fractura")) {
    const a = sup ? cy1 - 3 : cy0 + 3, b = (cy0 + cy1) / 2;
    els.push(<path key="fr" d={`M${cx - w * 0.3},${a} L${cx - w * 0.05},${b} L${cx + w * 0.08},${(a + b) / 2} L${cx + w * 0.32},${sup ? cy0 + 4 : cy1 - 4}`}
      fill="none" stroke="#6d28d9" strokeWidth={1.8} strokeLinejoin="round" />);
  }
  if (tieneCond(t, "mal_posicion")) {
    const yy = sup ? cy1 + 2 : cy0 - 2;
    els.push(<path key="mp" d={`M${cx - w * 0.3},${yy} Q${cx},${yy + (sup ? 7 : -7)} ${cx + w * 0.3},${yy}`} fill="none" stroke="#a21caf" strokeWidth={1.6} markerEnd="" />);
  }
  if (est === "por_extraer" || tieneCond(t, "extraccion")) {
    els.push(<path key="x" d={`M${cx - w * 0.42},${y + h * 0.18} L${cx + w * 0.42},${y + h * 0.82} M${cx + w * 0.42},${y + h * 0.18} L${cx - w * 0.42},${y + h * 0.82}`}
      stroke="#dc2626" strokeWidth={2.4} strokeLinecap="round" />);
  }
  if (Number(t.movilidad) > 0) {
    els.push(<text key="mov" x={cx} y={sup ? y + 9 : y + h - 3} textAnchor="middle" fontSize={8} fontWeight={800} fill="#b45309">{`M${t.movilidad}`}</text>);
  }
  return <g pointerEvents="none">{els}</g>;
}

// Columnas de una arcada: cada diente ocupa el ancho de su ilustración
function geometria(sup, inf, sc) {
  const n = sup.length, h = BH * sc;
  const cols = [];
  let x = PADX;
  for (let i = 0; i < n; i++) {
    const a = sup[i] ? anchoImg(sup[i], "sup", h) : 0;
    const b = inf[i] ? anchoImg(inf[i], "inf", h) : 0;
    const w = Math.max(a, b, 20 * sc) + 6;
    if (i === n / 2) x += MID;
    cols.push({ x, w, cx: x + w / 2 });
    x += w + GAP;
  }
  return { cols, W: x - GAP + PADX };
}
const W_PERMANENTE = geometria(UPPER_TEETH, LOWER_TEETH, 1).W;

// ─── Una arcada completa (superior + inferior) ───────────────────────────────
function Arcada({ sup, inf, sc, titulo, value, selected, uid, tool, readOnly, onSurface, onSelect }) {
  const n = sup.length;
  const h = BH * sc;
  const ocl = OCL * sc;
  const geo = useMemo(() => geometria(sup, inf, sc), [sup, inf, sc]);

  const yTop = 26 + h * 0.12;
  const yS = yTop;                       // vestibular superior
  const yOS = yS + h + 8;                // oclusal superior
  const yNS = yOS + ocl + 13;            // números superiores
  const ySep = yNS + 8;
  const yNI = ySep + 15;                 // números inferiores
  const yOI = yNI + 6;                   // oclusal inferior
  const yI = yOI + ocl + 8;              // vestibular inferior
  const H = yI + h * 1.12 + 6;
  const { cols, W } = geo;

  const cejS = yS + h * (1 - CORONA.sup);
  const cejI = yI + h * CORONA.inf;
  const encia = (cej, superior) => {
    const x0 = cols[0].x - 6, x1 = cols[n - 1].x + cols[n - 1].w + 6;
    const pap = superior ? cej + 9 : cej - 9;
    const borde = superior ? cej - 26 * sc : cej + 26 * sc;
    let d = `M${x0},${borde} L${x0},${pap}`;
    cols.forEach((c, i) => {
      const ini = i === 0 ? x0 : c.x - GAP / 2 - (i === n / 2 ? MID / 2 : 0);
      const fin = i === n - 1 ? x1 : c.x + c.w + GAP / 2;
      const mid = superior ? cej - 5 : cej + 5;
      d += ` L${ini},${pap} Q${c.cx},${2 * mid - pap} ${fin},${pap}`;
    });
    d += ` L${x1},${borde} Z`;
    return d;
  };

  const tooth = (num) => value?.[num];
  const xMid = cols[n / 2].x - MID / 2 - GAP / 2;

  return (
    <div className="odg-arcada">
      <svg viewBox={`0 0 ${W} ${H}`} className="odg-svg" style={{ width: `${Math.min(100, (W / W_PERMANENTE) * 100)}%`, maxWidth: W * 1.55, minWidth: W * 0.74 }} role="img" aria-label={`Odontograma ${titulo}`}>
        <defs>
          <linearGradient id={`${uid}-encS`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6b8c0" stopOpacity="0.8" />
            <stop offset="1" stopColor="#e57f90" stopOpacity="0.97" />
          </linearGradient>
          <linearGradient id={`${uid}-encI`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#f6b8c0" stopOpacity="0.8" />
            <stop offset="1" stopColor="#e57f90" stopOpacity="0.97" />
          </linearGradient>
        </defs>
        <text x={PADX} y={14} fontSize={9} fontWeight={700} fill="#94a3b8" letterSpacing="1.2">R · DERECHA</text>
        <text x={W / 2} y={14} fontSize={9.5} fontWeight={800} fill="#475569" textAnchor="middle" letterSpacing="1.6">{titulo.toUpperCase()}</text>
        <text x={W - PADX} y={14} fontSize={9} fontWeight={700} fill="#94a3b8" textAnchor="end" letterSpacing="1.2">IZQUIERDA · L</text>
        <line x1={xMid} y1={20} x2={xMid} y2={H - 4} stroke="#cbd5e1" strokeDasharray="3 4" />
        <line x1={PADX} y1={ySep} x2={W - PADX} y2={ySep} stroke={LINEA} />

        {/* Dientes en vista vestibular */}
        {sup.map((num, i) => num && <Vestibular key={`vs${num}`} num={num} cx={cols[i].cx} y={yS} h={h} t={tooth(num)} sel={selected === num} onSelect={onSelect} />)}
        {inf.map((num, i) => num && <Vestibular key={`vi${num}`} num={num} cx={cols[i].cx} y={yI} h={h} t={tooth(num)} sel={selected === num} onSelect={onSelect} />)}

        {/* Encía */}
        <path d={encia(cejS, true)} fill={`url(#${uid}-encS)`} pointerEvents="none" />
        <path d={encia(cejI, false)} fill={`url(#${uid}-encI)`} pointerEvents="none" />

        {sup.map((num, i) => num && <Hallazgos key={`hs${num}`} num={num} cx={cols[i].cx} y={yS} h={h} t={tooth(num)} />)}
        {inf.map((num, i) => num && <Hallazgos key={`hi${num}`} num={num} cx={cols[i].cx} y={yI} h={h} t={tooth(num)} />)}

        {/* Vista oclusal + número */}
        {[[sup, yOS, yNS], [inf, yOI, yNI]].map(([fila, yo, yn], f) => fila.map((num, i) => {
          if (!num) return null;
          const c = cols[i];
          const tipo = toothType(num);
          const s = Math.max(18, Math.min(c.w - 8, ocl) * (tipo === "molar" ? 1 : tipo === "premolar" ? 0.88 : 0.8));
          const sel = selected === num;
          const marca = tieneHallazgos(tooth(num));
          return (
            <Fragment key={`o${f}${num}`}>
              <Oclusal num={num} x={c.cx - s / 2} y={yo + (ocl - s) / 2} s={s} t={tooth(num)} uid={uid}
                tool={tool} readOnly={readOnly} onSurface={onSurface} onSelect={onSelect} />
              <g style={{ cursor: "pointer" }} onClick={() => onSelect(num)}>
                {sel && <rect x={c.cx - 13} y={yn - 10} width={26} height={14} rx={7} fill={ACENTO} />}
                <text x={c.cx} y={yn} textAnchor="middle" fontSize={10} fontWeight={sel ? 800 : 600}
                  fill={sel ? "#fff" : marca ? INK : MUTED}>{num}</text>
                {marca && !sel && <circle cx={c.cx + 10} cy={yn - 7} r={2.2} fill={ACENTO} />}
              </g>
            </Fragment>
          );
        }))}
      </svg>
    </div>
  );
}

// ─── Arcada 3D: los mismos dientes ilustrados, acomodados en forma de herradura ───
// Se arma con transformaciones 3D del navegador (sin WebGL), así funciona en cualquier equipo.
function geoArco(nums, arco, h, ratio) {
  const ws = nums.map((n) => anchoImg(n, arco, h) + 4);
  const total = ws.reduce((a, b) => a + b, 0);
  const N = 400, lens = [0], ts = [-1];
  let L = 0, px = -1, pz = 0;
  for (let i = 1; i <= N; i++) {
    const t = -1 + (2 * i) / N, z = ratio * (1 - t * t);
    L += Math.hypot(t - px, z - pz); px = t; pz = z;
    lens.push(L); ts.push(t);
  }
  const A = total / L;
  let acc = 0;
  const dientes = nums.map((num, i) => {
    const w = ws[i];
    const s = ((acc + w / 2) / total) * L;
    acc += w;
    let k = 1; while (k < N && lens[k] < s) k++;
    const f = (s - lens[k - 1]) / (lens[k] - lens[k - 1] || 1);
    const t = ts[k - 1] + (ts[k] - ts[k - 1]) * f;
    const dx = 1, dz = -2 * ratio * t, m = Math.hypot(dx, dz);
    const ang = (Math.atan2(-dz / m, dx / m) * 180) / Math.PI;
    return { num, w, x: A * t, z: A * ratio * (1 - t * t), ang };
  });
  return { dientes, ancho: 2 * A, fondo: A * ratio };
}

const VISTAS_3D = [
  { id: "frente", label: "Frente", icon: "bi-emoji-smile", rx: -8, ry: 0 },
  { id: "arriba", label: "Oclusal inferior", icon: "bi-arrow-down-circle", rx: -70, ry: 0, solo: "inf" },
  { id: "abajo", label: "Oclusal superior", icon: "bi-arrow-up-circle", rx: 70, ry: 0, solo: "sup" },
  { id: "der", label: "Lado derecho", icon: "bi-arrow-left-circle", rx: -12, ry: 58 },
  { id: "izq", label: "Lado izquierdo", icon: "bi-arrow-right-circle", rx: -12, ry: -58 },
];

function encia1(W, h, sup) {
  const cej = sup ? h * (1 - CORONA.sup) : h * CORONA.inf;
  const pap = sup ? cej + 9 : cej - 9, mid = sup ? cej - 5 : cej + 5, borde = sup ? cej - 26 : cej + 26;
  return `M0,${borde} L0,${pap} Q${W / 2},${2 * mid - pap} ${W},${pap} L${W},${borde} Z`;
}

const CARA_SUP = { vestibular: "v", lingual: "p", mesial: "m", distal: "d" };

function Diente3D({ d, sup, h, t, sel, uid, tool, readOnly, onSurface, onSelect, mostrarOcl, ry, suave, fo = 0 }) {
  const { num, w: W, x, z, ang } = d;
  const arco = sup ? "sup" : "inf";
  const tipo = toothType(num);
  const yTop = sup ? -h - 7 : 7;
  const s = Math.max(16, Math.min(W - 6, OCL * (h / BH)) * (tipo === "molar" ? 1 : tipo === "premolar" ? 0.88 : 0.8));
  const est = estadoDe(t);
  const T = s; // grosor vestíbulo-lingual
  // Ángulo con el que se ve el diente (0 = de frente). Según el ángulo se muestra el dibujo
  // de frente, de lado o de atrás, siempre mirando hacia quien observa: así conserva su forma.
  const a = ((((ang + ry) % 360) + 540) % 360) - 180;
  const vista = Math.abs(a) <= 52 ? "frente" : Math.abs(a) >= 128 ? "atras" : "lado";
  const src = vista === "frente" ? IMG[arco][tipo] : vista === "atras" ? (IMG_LINGUAL[arco]?.[tipo] || IMG[arco][tipo]) : (IMG_PROX[arco]?.[tipo] || IMG[arco][tipo]);
  const iw = vista === "lado" ? h * (ASP_PROX[arco]?.[tipo] || ASP[arco][tipo]) * (esTemporal(num) ? 0.92 : 1) : anchoImg(num, arco, h);
  const SW = Math.max(W, iw + 6);
  const flip = vista === "lado" ? (a > 0) !== ladoDerecho(num) : !ladoDerecho(num);
  const cara = vista === "frente" ? "vestibular" : vista === "atras" ? "lingual" : ((a > 0) === ladoDerecho(num) ? "distal" : "mesial");
  const hundido = est === "incluido" ? h * 0.12 : est === "sin_erupcionar" ? h * 0.07 : 0;
  const dy = sup ? -hundido : hundido;
  const opac = est === "ausente" ? 0.13 : est === "incluido" ? 0.55 : est === "sin_erupcionar" ? 0.75 : 1;
  // La encía va un poco por delante del diente (si se cruzan, algunos navegadores pintan mal);
  // por eso es algo más ancha, para que las piezas vecinas se sigan uniendo.
  const GW = W * 1.06 + 3;
  const trans = suave ? "transform .55s cubic-bezier(.2,.7,.2,1)" : "none";
  return (
    <div className="odg3-diente" style={{ width: W, height: h, transform: `translate3d(${x - W / 2}px,${yTop}px,${z}px) rotateY(${ang}deg)` }}>
      {/* Vista oclusal, acostada en el centro del diente */}
      {mostrarOcl && est !== "ausente" && (
        <div className="odg3-ocl" style={{
          width: s, height: s,
          transform: `translate3d(${(W - s) / 2}px,${(sup ? h + 5 : -5) - s / 2}px,${-T / 2}px) rotateX(${sup ? -90 : 90}deg)`,
        }}>
          <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} style={{ display: "block", overflow: "visible" }}>
            <Oclusal num={num} x={0} y={0} s={s} t={t} uid={`${uid}-a3`} tool={tool} readOnly={readOnly} onSurface={onSurface} onSelect={onSelect} />
          </svg>
        </div>
      )}
      {/* Encía continua siguiendo la arcada: cara externa e interna */}
      <svg className="odg3-encia" width={GW} height={h} viewBox={`0 0 ${GW} ${h}`}
        style={{ left: (W - GW) / 2, opacity: 1 - fo * 0.85, transform: `translateZ(${T * 0.22}px)` }}>
        <path d={encia1(GW, h, sup)} fill={`url(#${uid}-g3${sup ? "S" : "I"})`} />
      </svg>
      {/* Dibujo del diente que siempre mira a la cámara */}
      <div className="odg3-sprite" style={{ width: SW, height: h, left: (W - SW) / 2, transform: `translateZ(${-T / 2}px) rotateY(${-(ang + ry)}deg)`, transition: trans,
        opacity: 1 - fo, pointerEvents: fo > 0.8 ? "none" : undefined }}
        onClick={() => (tool && tool !== "ver" && !readOnly ? onSurface(num, CARA_SUP[cara]) : onSelect(num))}>
        <svg width={SW} height={h} viewBox={`0 0 ${SW} ${h}`} style={{ display: "block", overflow: "visible" }}>
          <title>{`${num} · ${nombreDiente(num)}${resumenSuperficies(t) ? ` — ${resumenSuperficies(t)}` : ""}`}</title>
          {sel && <rect x={(SW - iw) / 2 - 4} y={-4} width={iw + 8} height={h + 8} rx={10} fill={ACENTO} fillOpacity={0.18} stroke={ACENTO} strokeWidth={1.4} />}
          <g transform={`translate(0,${dy})`} opacity={opac}>
            <g transform={flip ? `translate(${SW},0) scale(-1,1)` : undefined}>
              <image href={src} x={(SW - iw) / 2} y={0} width={iw} height={h} preserveAspectRatio="none" />
            </g>
          </g>
          <Hallazgos num={num} cx={SW / 2} y={0} h={h} t={t} cara={cara} />
        </svg>
      </div>
    </div>
  );
}

function Arcada3D({ modo, value, selected, uid, tool, readOnly, onSurface, onSelect }) {
  const [capa, setCapa] = useState("perm");
  const temporal = modo === "temporal" || (modo === "mixta" && capa === "temp");
  const sc = temporal ? 0.8 : 1;
  const h = BH * sc;
  const sup = temporal ? UPPER_TEMPORAL_ROW.filter(Boolean) : UPPER_TEETH;
  const inf = temporal ? LOWER_TEMPORAL_ROW.filter(Boolean) : LOWER_TEETH;
  const [rot, setRot] = useState({ rx: -24, ry: 0 });
  const [zoom, setZoom] = useState(1);
  const [ancho, setAncho] = useState(900);
  const [altoFull, setAltoFull] = useState(600);
  const [full, setFull] = useState(false);
  // Tamaño en pantalla: los dientes se dibujan a su tamaño real (no se estiran), así no se pixelan al acercar.
  const anchoBase = useMemo(() => geoArco(sup, "sup", h, 0.86).ancho, [sup, h]);
  const altoBase = ancho < 600 ? 340 : 560;
  const alto = full ? altoFull : altoBase;
  const fit = Math.min(1.35, (ancho - 30) / (anchoBase + 90), (alto - 30) / (h * 2 + 160));
  // Al agrandar se dibuja a tamaño real (nítido); al achicar se reduce todo junto (números y encía incluidos).
  const escalaTotal = fit * zoom;
  // Tope de tamaño real: más grande, algunos navegadores sin aceleración dejan pedazos sin pintar.
  const hz = Math.round(h * Math.min(1.7, Math.max(1, escalaTotal)) * 10) / 10;
  const escalaCss = escalaTotal / (hz / h);
  const gS = useMemo(() => geoArco(sup, "sup", hz, 0.86), [sup, hz]);
  const gI = useMemo(() => geoArco(inf, "inf", hz, 0.84), [inf, hz]);
  const [verSup, setVerSup] = useState(true);
  const [verInf, setVerInf] = useState(true);
  const [arrastrando, setArrastrando] = useState(false);
  const raiz = useRef(null), escena = useRef(null), drag = useRef(null), movido = useRef(false);

  useEffect(() => {
    const el = escena.current; if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Zoom con la rueda del mouse (sin mover la página)
  useEffect(() => {
    const el = escena.current; if (!el) return undefined;
    const rueda = (e) => { e.preventDefault(); setZoom((z) => Math.min(2.6, Math.max(0.5, z * (e.deltaY < 0 ? 1.08 : 0.93)))); };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, []);
  // Pantalla completa
  useEffect(() => {
    const salir = () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) setFull(false); };
    const esc = (e) => { if (e.key === "Escape") setFull(false); };
    document.addEventListener("fullscreenchange", salir);
    document.addEventListener("webkitfullscreenchange", salir);
    window.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("fullscreenchange", salir);
      document.removeEventListener("webkitfullscreenchange", salir);
      window.removeEventListener("keydown", esc, true);
    };
  }, []);
  useEffect(() => {
    if (!full) return undefined;
    const medir = () => setAltoFull(Math.max(320, Math.round(window.innerHeight - (escena.current?.getBoundingClientRect().top ?? 120) - 16)));
    medir();
    const t1 = setTimeout(medir, 150), t2 = setTimeout(medir, 500);
    window.addEventListener("resize", medir);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener("resize", medir); };
  }, [full]);
  const togglePantalla = () => {
    const el = raiz.current;
    const nativo = document.fullscreenElement || document.webkitFullscreenElement;
    if (full) { if (nativo) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); setFull(false); return; }
    const pedir = el?.requestFullscreen || el?.webkitRequestFullscreen;
    if (pedir) { try { const r = pedir.call(el); if (r?.catch) r.catch(() => {}); } catch { /* sin pantalla completa nativa */ } }
    setFull(true);
  };

  // Girar arrastrando (mouse o dedo)
  const onDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, rx: rot.rx, ry: rot.ry };
    movido.current = false;
    const mover = (ev) => {
      const dd = drag.current; if (!dd) return;
      const dx = ev.clientX - dd.x, dy = ev.clientY - dd.y;
      if (!movido.current && Math.hypot(dx, dy) > 5) { movido.current = true; setArrastrando(true); }
      if (movido.current) setRot({ ry: dd.ry + dx * 0.35, rx: Math.max(-85, Math.min(85, dd.rx - dy * 0.3)) });
    };
    const soltar = () => {
      drag.current = null; setArrastrando(false);
      window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", soltar);
  };
  const elegir = (num, keep) => { if (movido.current) return; onSelect(num, keep); };
  const surf = (num, sk) => { if (movido.current) return; onSurface(num, sk); };

  // Proyección a la pantalla (misma cuenta que hace el navegador) para dibujar los números encima de todo.
  const persp = 1700 * (hz / h);
  const proyectar = (px, py, pz) => {
    const ry = (rot.ry * Math.PI) / 180, rx = (rot.rx * Math.PI) / 180;
    const z0 = pz - centroZ;
    const x1 = px * Math.cos(ry) + z0 * Math.sin(ry), z1 = -px * Math.sin(ry) + z0 * Math.cos(ry);
    const y2 = py * Math.cos(rx) - z1 * Math.sin(rx), z2 = py * Math.sin(rx) + z1 * Math.cos(rx);
    const x3 = x1 * escalaCss, y3 = y2 * escalaCss;
    const k = persp / Math.max(40, persp - z2);
    return { x: x3 * k, y: y3 * k };
  };
  const centroZ = (gS.fondo + gI.fondo) / 4;
  // Desde arriba se ven las caras oclusales; de frente no hacen falta
  const mostrarOcl = Math.abs(rot.rx) > 10;
  // Vista desde arriba/abajo: los dibujos de frente quedan de canto; se desvanecen y queda la cara oclusal.
  const fArriba = Math.max(0, Math.min(1, (Math.abs(rot.rx) - 50) / 14));
  const fSup = rot.rx > 0 ? fArriba : 0, fInf = rot.rx < 0 ? fArriba : 0;

  return (
    <div ref={raiz} className={`odg3 ${full ? "full" : ""}`}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-g3S`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f3a9b5" /><stop offset="1" stopColor="#e07489" />
          </linearGradient>
          <linearGradient id={`${uid}-g3I`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#f3a9b5" /><stop offset="1" stopColor="#e07489" />
          </linearGradient>
        </defs>
      </svg>
      <div className="odg3-bar">
        {modo === "mixta" && (
          <div className="odg-denticion">
            <button type="button" className={!temporal ? "on" : ""} onClick={() => setCapa("perm")}>Permanentes</button>
            <button type="button" className={temporal ? "on" : ""} onClick={() => setCapa("temp")}>Temporales</button>
          </div>
        )}
        <div className="odg3-vistas">
          {VISTAS_3D.map((v) => (
            <button key={v.id} type="button" title={v.label} onClick={() => { setRot({ rx: v.rx, ry: v.ry }); setVerSup(v.solo !== "inf"); setVerInf(v.solo !== "sup"); }}><i className={`bi ${v.icon}`} /><span>{v.label}</span></button>
          ))}
        </div>
        <div className="odg3-vistas">
          <button type="button" className={verSup ? "on" : ""} onClick={() => setVerSup((x) => !x || !verInf)}>Superior</button>
          <button type="button" className={verInf ? "on" : ""} onClick={() => setVerInf((x) => !x || !verSup)}>Inferior</button>
        </div>
        <div className="odg3-vistas">
          <button type="button" title="Alejar" onClick={() => setZoom((z) => Math.max(0.5, z / 1.2))}><i className="bi bi-zoom-out" /></button>
          <button type="button" title="Acercar" onClick={() => setZoom((z) => Math.min(2.6, z * 1.2))}><i className="bi bi-zoom-in" /></button>
          <button type="button" title="Restablecer" onClick={() => { setRot({ rx: -24, ry: 0 }); setZoom(1); }}><i className="bi bi-arrow-counterclockwise" /></button>
        </div>
      </div>
      <div ref={escena} className="odg3-escena" style={{ height: alto, cursor: arrastrando ? "grabbing" : "grab", perspective: `${Math.round(persp)}px` }} onPointerDown={onDown}>
        <div className="odg3-stage" style={{
          transform: `scale(${escalaCss}) rotateX(${rot.rx}deg) rotateY(${rot.ry}deg) translateZ(${-centroZ}px)`,
          transition: arrastrando ? "none" : "transform .55s cubic-bezier(.2,.7,.2,1)",
        }}>
          {verSup && gS.dientes.map((d) => (
            <Diente3D key={d.num} d={d} sup h={hz} fo={fSup} t={value?.[d.num]} sel={selected === d.num} uid={uid} tool={tool} readOnly={readOnly}
              onSurface={surf} onSelect={elegir} mostrarOcl={mostrarOcl} ry={rot.ry} suave={!arrastrando} />
          ))}
          {verInf && gI.dientes.map((d) => (
            <Diente3D key={d.num} d={d} sup={false} h={hz} fo={fInf} t={value?.[d.num]} sel={selected === d.num} uid={uid} tool={tool} readOnly={readOnly}
              onSurface={surf} onSelect={elegir} mostrarOcl={mostrarOcl} ry={rot.ry} suave={!arrastrando} />
          ))}
        </div>
        <button type="button" className="odg3-full" onClick={togglePantalla} onPointerDown={(e) => e.stopPropagation()}
          title={full ? "Salir de pantalla completa (Esc)" : "Pantalla completa"} aria-label={full ? "Salir de pantalla completa" : "Pantalla completa"}>
          <i className={`bi ${full ? "bi-fullscreen-exit" : "bi-arrows-fullscreen"}`} />
        </button>
        <div className="odg3-etqs">
          {[[verSup, gS, true, fSup], [verInf, gI, false, fInf]].map(([ver, g, esSup, f]) => ver && f < 0.9 && g.dientes.map((d) => {
            const yy = esSup ? -hz - 7 - 11 : hz + 7 + 11;
            const q = proyectar(d.x, yy, d.z);
            const t = value?.[d.num];
            return (
              <div key={d.num} className={`odg3-num ${selected === d.num ? "on" : ""} ${tieneHallazgos(t) ? "marca" : ""}`}
                style={{ transform: `translate(${ancho / 2 + q.x}px,${alto / 2 + q.y}px) translate(-50%,-50%)`, opacity: 1 - f,
                  fontSize: Math.max(7, Math.min(10, 10 * escalaTotal)), padding: escalaTotal < 0.8 ? "0 2px" : undefined, transition: arrastrando ? "none" : "transform .55s cubic-bezier(.2,.7,.2,1)" }}
                onPointerDown={(e) => e.stopPropagation()} onClick={() => onSelect(d.num)}>{d.num}</div>
            );
          }))}
        </div>
        <div className="odg3-ayuda">Arrastre para girar · rueda o botones para acercar · toque un diente para ver su ficha</div>
      </div>
    </div>
  );
}

// ─── Panel de diagnóstico de la pieza seleccionada ───────────────────────────
function PanelDiente({ num, t, uid, tool, readOnly, onClose, upd, onSurface, onClear, onAll }) {
  const est = estadoDe(t);
  const raiz = raizDe(t);
  const sup = esSuperior(num);
  const arco = sup ? "sup" : "inf";
  const tipo = toothType(num);
  const dx = Array.isArray(t.dx) ? t.dx : [];
  const setSurf = (s, cond) => {
    const icdas = { ...(t.icdas || {}) };
    if (cond === "caries") { if (icdas[s] == null) icdas[s] = 3; } else delete icdas[s];
    upd(num, { [s]: cond, icdas });
  };
  const setIcdas = (s, v) => upd(num, { icdas: { ...(t.icdas || {}), [s]: Number(v) } });
  const num0 = (v) => (v === "" || v == null ? "" : Math.max(0, Math.min(15, Number(v))));
  const dis = readOnly;
  const iw = 66 * ASP[arco][tipo] / ASP[arco].molar;

  return (
    <div className="odg-panel" id={`${uid}-panel`}>
      <div className="odg-panel-head">
        <div className="odg-num">{num}</div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 800, color: INK, fontSize: 15, lineHeight: 1.2 }}>{nombreDiente(num)}</div>
          <div style={{ fontSize: 11.5, color: MUTED }}>{esTemporal(num) ? "Dentición temporal" : "Dentición permanente"} · FDI {num}</div>
        </div>
        <button type="button" className="odg-x" onClick={onClose} aria-label="Cerrar"><i className="bi bi-x-lg" /></button>
      </div>

      <div className="odg-panel-body"><div className="odg-col">
      <div className="odg-preview">
        <div className="odg-preview-img">
          <img src={IMG[arco][tipo]} alt="" style={{ height: 120, width: Math.max(40, iw * 1.8), objectFit: "contain", transform: ladoDerecho(num) ? undefined : "scaleX(-1)", opacity: est === "ausente" ? 0.25 : 1 }} />
        </div>
        <svg viewBox="0 0 120 120" width={118} height={118} aria-label="Superficies">
          <Oclusal num={num} x={2} y={2} s={116} t={t} uid={`${uid}-big`} tool={tool} readOnly={readOnly} onSurface={onSurface} onSelect={() => {}} />
          {(() => {
            const m = mapaSuperficies(num);
            return [["top", 60, 13], ["bottom", 60, 112], ["left", 10, 63], ["right", 110, 63], ["center", 60, 63]].map(([pos, x, y]) => (
              <text key={pos} x={x} y={y} textAnchor="middle" fontSize={10} fontWeight={800} fill="#334155" pointerEvents="none"
                style={{ paintOrder: "stroke", stroke: "#fff", strokeWidth: 3 }}>{m[pos].toUpperCase()}</text>
            ));
          })()}
        </svg>
      </div>
      {!readOnly && (
        <div style={{ fontSize: 11, color: MUTED, textAlign: "center", marginTop: -4, marginBottom: 10 }}>
          {tool && tool !== "ver" ? <>Toca una superficie para marcar <b style={{ color: CONDITIONS[tool]?.stroke }}>{CONDITIONS[tool]?.label}</b></> : "Elige el hallazgo de cada superficie abajo, o una herramienta arriba"}
        </div>
      )}

      <div className="odg-sec">Estado de la pieza</div>
      <div className="odg-chips">
        {ESTADOS.map((e) => (
          <button key={e.id} type="button" disabled={dis} className={`odg-chip ${est === e.id ? "on" : ""}`}
            style={est === e.id ? { borderColor: e.color, background: `${e.color}14`, color: e.color } : undefined}
            onClick={() => upd(num, { estado: e.id, ausente: e.id === "ausente" })}>
            <i className={`bi ${e.icon}`} /> {e.label}
          </button>
        ))}
      </div>

      {est !== "ausente" && (
        <>
          <div className="odg-sec">Superficies (corona)</div>
          <div className="odg-surfs">
            {SUPERFICIES.map((s) => {
              const cond = t[s] || "sano";
              const c = CONDITIONS[cond] || CONDITIONS.sano;
              return (
                <div key={s} className="odg-surf">
                  <span className="odg-sw" style={{ background: c.fill, borderColor: c.stroke }}>{s.toUpperCase()}</span>
                  <span className="odg-surf-lbl">{SUPERFICIE_CORTA[s]}</span>
                  <select className="form-select form-select-sm" value={cond} disabled={dis} onChange={(e) => setSurf(s, e.target.value)}>
                    {Object.entries(CONDITIONS).map(([k, cc]) => <option key={k} value={k}>{cc.label}</option>)}
                  </select>
                  {cond === "caries" && (
                    <select className="form-select form-select-sm odg-icdas" value={t.icdas?.[s] ?? 3} disabled={dis} onChange={(e) => setIcdas(s, e.target.value)} title="Código ICDAS">
                      {ICDAS.filter((i) => i.c > 0).map((i) => <option key={i.c} value={i.c}>ICDAS {i.c} · {i.d}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      </div><div className="odg-col">
      {est !== "ausente" && (
        <>
          <div className="odg-sec">Raíz</div>
          <div className="odg-chips">
            {RAICES.map((r) => (
              <button key={r.id} type="button" disabled={dis} className={`odg-chip ${raiz === r.id ? "on" : ""}`}
                style={raiz === r.id ? { borderColor: r.color, background: `${r.color}14`, color: r.color } : undefined}
                onClick={() => upd(num, { raiz: r.id })}>{r.label}</button>
            ))}
          </div>

          <div className="odg-sec">Periodonto</div>
          <div className="odg-perio">
            <div>
              <label>Movilidad</label>
              <div className="odg-seg">
                {[0, 1, 2, 3].map((m) => (
                  <button key={m} type="button" disabled={dis} className={Number(t.movilidad || 0) === m ? "on" : ""} onClick={() => upd(num, { movilidad: m })}>{m === 0 ? "No" : `G${m}`}</button>
                ))}
              </div>
            </div>
            <div>
              <label>Recesión (mm)</label>
              <input type="number" min={0} max={15} className="form-control form-control-sm" value={t.recesion ?? ""} disabled={dis} onChange={(e) => upd(num, { recesion: num0(e.target.value) })} />
            </div>
            <div>
              <label>Bolsa (mm)</label>
              <input type="number" min={0} max={15} className="form-control form-control-sm" value={t.bolsa ?? ""} disabled={dis} onChange={(e) => upd(num, { bolsa: num0(e.target.value) })} />
            </div>
            <label className="odg-check">
              <input type="checkbox" checked={!!t.sangrado} disabled={dis} onChange={(e) => upd(num, { sangrado: e.target.checked })} /> Sangrado al sondaje
            </label>
          </div>
        </>
      )}

      <div className="odg-sec">Diagnóstico (CIE-10)</div>
      {dx.length > 0 && (
        <div className="odg-chips" style={{ marginBottom: 6 }}>
          {dx.map((d) => (
            <span key={d.c} className="odg-dx">
              <b>{d.c}</b> {d.d}
              {!dis && <button type="button" onClick={() => upd(num, { dx: dx.filter((x) => x.c !== d.c) })} aria-label="Quitar"><i className="bi bi-x" /></button>}
            </span>
          ))}
        </div>
      )}
      {!dis && (
        <select className="form-select form-select-sm" value="" onChange={(e) => {
          const it = DX_RAPIDOS.flatMap((g) => g.items).find((i) => i.c === e.target.value);
          if (it && !dx.some((d) => d.c === it.c)) upd(num, { dx: [...dx, { c: it.c, d: it.d }] });
        }}>
          <option value="">+ Agregar diagnóstico…</option>
          {DX_RAPIDOS.map((g) => (
            <optgroup key={g.grupo} label={g.grupo}>
              {g.items.map((i) => <option key={i.c} value={i.c}>{i.c} · {i.d}</option>)}
            </optgroup>
          ))}
        </select>
      )}

      <div className="odg-sec">Nota</div>
      <textarea className="form-control form-control-sm" rows={2} value={t.nota || ""} readOnly={dis}
        placeholder="Observaciones, material usado, sensibilidad…" onChange={(e) => upd(num, { nota: e.target.value })} />

      {!readOnly && (
        <div className="odg-panel-foot">
          <button type="button" className="btn btn-sm btn-light border" onClick={() => onClear(num)}><i className="bi bi-eraser me-1" />Limpiar pieza</button>
          {tool && tool !== "ver" && est !== "ausente" && (
            <button type="button" className="btn btn-sm odg-btn-acento" onClick={() => onAll(num)}>
              <i className="bi bi-brush me-1" />{CONDITIONS[tool]?.label} en toda la pieza
            </button>
          )}
        </div>
      )}
      </div></div>
    </div>
  );
}

// ─── Odontograma principal ────────────────────────────────────────────────────
// Dentición mostrada por defecto según la edad; si ya hay datos de temporales, se muestran también
function modoInicial(value, edad) {
  const hayTemporales = TEMPORAL_TEETH.some((n) => tieneHallazgos(value?.[n]));
  if (edad != null && edad < 6) return "temporal";
  if ((edad != null && edad <= 12) || hayTemporales) return "mixta";
  return "permanente";
}

export default function Odontograma({ value = {}, onChange, readOnly = false, edad = null, vista = "plano" }) {
  const uid = useId().replace(/:/g, "");
  const [modo, setModo] = useState(() => modoInicial(value, edad));
  const [selected, setSelected] = useState(null);
  const [tool, setTool] = useState("ver");
  const panelRef = useRef(null);

  const getTooth = useCallback((num) => value?.[num] || initTooth(), [value]);
  const upd = useCallback((num, patch) => {
    if (readOnly) return;
    onChange({ ...value, [num]: { ...getTooth(num), ...patch } });
  }, [value, onChange, getTooth, readOnly]);

  const onSurface = useCallback((num, sk) => {
    if (readOnly || !tool || tool === "ver") return;
    const t = getTooth(num);
    const icdas = { ...(t.icdas || {}) };
    if (CONDICIONES_PIEZA.includes(tool)) {
      const todas = SUPERFICIES.every((s) => t[s] === tool);
      const patch = {};
      SUPERFICIES.forEach((s) => { patch[s] = todas ? "sano" : tool; delete icdas[s]; });
      onChange({ ...value, [num]: { ...t, ...patch, icdas } });
      return;
    }
    const nuevo = t[sk] === tool ? "sano" : tool;
    if (nuevo === "caries") { if (icdas[sk] == null) icdas[sk] = 3; } else delete icdas[sk];
    onChange({ ...value, [num]: { ...t, [sk]: nuevo, icdas } });
  }, [value, onChange, getTooth, tool, readOnly]);

  const onSelect = useCallback((num, keep) => {
    setSelected((prev) => (prev === num && !keep ? null : num));
    if (typeof window !== "undefined" && window.innerWidth < 1440) {
      setTimeout(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }, []);

  const onClear = (num) => { if (!readOnly) onChange({ ...value, [num]: initTooth() }); };
  const onAll = (num) => {
    if (readOnly || !tool || tool === "ver") return;
    const patch = {}; const icdas = {};
    SUPERFICIES.forEach((s) => { patch[s] = tool; if (tool === "caries") icdas[s] = 3; });
    upd(num, { ...patch, icdas });
  };

  const arcadas = [
    ...(modo !== "temporal" ? [{ key: "perm", titulo: "Permanente", sup: UPPER_TEETH, inf: LOWER_TEETH, sc: 1 }] : []),
    ...(modo !== "permanente" ? [{ key: "temp", titulo: "Temporal", sup: UPPER_TEMPORAL_ROW.filter(Boolean), inf: LOWER_TEMPORAL_ROW.filter(Boolean), sc: 0.8 }] : []),
  ];

  const hallazgos = useMemo(() => Object.entries(value || {})
    .filter(([, t]) => tieneHallazgos(t))
    .sort(([a], [b]) => Number(a) - Number(b)), [value]);
  const ind = useMemo(() => indicesCaries(value), [value]);
  const hayTemp = modo !== "permanente" || TEMPORAL_TEETH.some((n) => tieneHallazgos(value?.[n]));

  return (
    <div className="odg">
      <style>{CSS}</style>

      {/* ── Barra de herramientas ── */}
      <div className="odg-toolbar">
        <div className="odg-denticion" role="tablist" aria-label="Tipo de dentición">
          {[["permanente", "Permanente"], ["temporal", "Temporal"], ["mixta", "Mixta"]].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={modo === id} className={modo === id ? "on" : ""} onClick={() => setModo(id)}>{label}</button>
          ))}
        </div>
        {edad != null && <span className="odg-edad"><i className="bi bi-person me-1" />{edad} años</span>}
        <div className="odg-indices">
          <span title="Cariados · Perdidos · Obturados (permanentes)"><b>CPO-D</b> {ind.cpod}<small> (C{ind.C} P{ind.P} O{ind.O})</small></span>
          {hayTemp && <span title="cariados · extracción indicada · obturados (temporales)"><b>ceo-d</b> {ind.ceod}<small> (c{ind.c} e{ind.e} o{ind.o})</small></span>}
        </div>
      </div>

      {!readOnly && (
        <div className="odg-tools" aria-label="Herramienta">
          <button type="button" className={`odg-tool ${tool === "ver" ? "on" : ""}`} onClick={() => setTool("ver")}
            style={tool === "ver" ? { borderColor: INK, background: "#f1f5f9" } : undefined}>
            <i className="bi bi-hand-index" /> Seleccionar
          </button>
          {Object.entries(CONDITIONS).filter(([k]) => k !== "sano").map(([key, c]) => (
            <button key={key} type="button" className={`odg-tool ${tool === key ? "on" : ""}`} onClick={() => setTool(key)} title={CONDICIONES_PIEZA.includes(key) ? "Se aplica a toda la pieza" : "Se aplica a la superficie que toques"}
              style={tool === key ? { borderColor: c.stroke, background: `${c.fill}22`, color: c.stroke } : undefined}>
              <span className="odg-sw-mini" style={{ background: c.fill, borderColor: c.stroke }} />{c.label}
            </button>
          ))}
          <button type="button" className={`odg-tool ${tool === "sano" ? "on" : ""}`} onClick={() => setTool("sano")}
            style={tool === "sano" ? { borderColor: "#16a34a", background: "#f0fdf4", color: "#15803d" } : undefined}>
            <i className="bi bi-eraser" /> Borrar
          </button>
        </div>
      )}

      <div className={`odg-layout ${selected ? "con-panel" : ""}`}>
        <div className="odg-chart">
          {vista === "arcada" ? (
            <Arcada3D modo={modo} value={value} selected={selected} uid={uid} tool={tool} readOnly={readOnly} onSurface={onSurface} onSelect={onSelect} />
          ) : arcadas.map((a) => (
            <Arcada key={a.key} titulo={a.titulo} sup={a.sup} inf={a.inf} sc={a.sc} value={value} selected={selected} uid={uid} tool={tool} readOnly={readOnly} onSurface={onSurface} onSelect={onSelect} />
          ))}
          {vista !== "arcada" && <div className="odg-hint"><i className="bi bi-arrows-expand-vertical me-1" />En el teléfono puedes deslizar el odontograma de lado. Toca un diente para diagnosticarlo.</div>}
        </div>
        {selected && (
          <div ref={panelRef} className="odg-panel-wrap">
            <PanelDiente num={selected} t={getTooth(selected)} uid={uid} tool={tool} readOnly={readOnly}
              onClose={() => setSelected(null)} upd={upd} onSurface={onSurface} onClear={onClear} onAll={onAll} />
          </div>
        )}
      </div>

      {/* ── Leyenda ── */}
      <div className="odg-leyenda">
        {Object.entries(CONDITIONS).filter(([k]) => k !== "sano").map(([key, c]) => (
          <span key={key}><span className="odg-sw-mini" style={{ background: c.fill, borderColor: c.stroke }} />{c.label}</span>
        ))}
        <span><span style={{ color: "#dc2626", fontWeight: 900 }}>✕</span> Por extraer</span>
        <span><span style={{ color: "#475569", fontWeight: 900 }}>✕</span> Ausente</span>
        <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 99, background: "#991b1b55", border: "1.5px solid #991b1b" }} /> Lesión periapical</span>
      </div>

      {/* ── Hallazgos ── */}
      <div className="odg-hallazgos">
        <div className="odg-h-title"><i className="bi bi-clipboard2-pulse me-2" />Hallazgos por pieza <span>{hallazgos.length}</span></div>
        {hallazgos.length === 0 ? (
          <div className="odg-vacio">Sin hallazgos registrados. Toca un diente para empezar el diagnóstico.</div>
        ) : (
          <div className="odg-tabla-wrap">
            <table className="odg-tabla">
              <thead><tr><th>Pieza</th><th>Estado</th><th>Superficies</th><th>Raíz</th><th>Periodonto</th><th>Diagnóstico</th><th>Nota</th></tr></thead>
              <tbody>
                {hallazgos.map(([num, t]) => {
                  const est = ESTADOS.find((e) => e.id === estadoDe(t));
                  const rz = RAICES.find((r) => r.id === raizDe(t));
                  const perio = [Number(t.movilidad) > 0 && `Movilidad G${t.movilidad}`, Number(t.recesion) > 0 && `Recesión ${t.recesion} mm`,
                    t.bolsa !== "" && t.bolsa != null && Number(t.bolsa) > 0 && `Bolsa ${t.bolsa} mm`, t.sangrado && "Sangrado"].filter(Boolean).join(" · ");
                  return (
                    <tr key={num} className={String(selected) === String(num) ? "sel" : ""} onClick={() => onSelect(Number(num), true)}>
                      <td data-l="Pieza"><b>{num}</b><div className="odg-sub">{nombreDiente(num)}</div></td>
                      <td data-l="Estado"><span style={{ color: est?.color, fontWeight: 700 }}>{est?.label}</span></td>
                      <td data-l="Superficies">{resumenSuperficies(t) || "—"}</td>
                      <td data-l="Raíz">{rz && rz.id !== "sana" ? <span style={{ color: rz.color, fontWeight: 600 }}>{rz.label}</span> : "—"}</td>
                      <td data-l="Periodonto">{perio || "—"}</td>
                      <td data-l="Diagnóstico">{Array.isArray(t.dx) && t.dx.length ? t.dx.map((d) => `${d.c} ${d.d}`).join("; ") : "—"}</td>
                      <td data-l="Nota">{t.nota || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const CSS = `
.odg{--odg-acento:${ACENTO};color:${INK}}
.odg-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px}
.odg-denticion{display:inline-flex;background:#f1f5f9;border-radius:10px;padding:3px;gap:2px}
.odg-denticion button{border:0;background:transparent;padding:5px 14px;border-radius:8px;font-size:12.5px;font-weight:600;color:${MUTED};cursor:pointer}
.odg-denticion button.on{background:#fff;color:${INK};box-shadow:0 1px 3px rgba(15,23,42,.12)}
.odg-edad{font-size:12px;color:${MUTED}}
.odg-indices{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.odg-indices span{font-size:12px;background:#fff;border:1px solid ${LINEA};border-radius:999px;padding:4px 11px;color:#334155}
.odg-indices b{color:${INK};margin-right:3px}.odg-indices small{color:#94a3b8}
.odg-tools{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.odg-tool{display:inline-flex;align-items:center;gap:6px;border:1.5px solid ${LINEA};background:#fff;border-radius:999px;padding:4px 11px;font-size:12px;color:#475569;cursor:pointer;transition:all .15s}
.odg-tool:hover{border-color:#cbd5e1;background:#f8fafc}
.odg-tool.on{font-weight:700;box-shadow:0 0 0 3px rgba(15,23,42,.05)}
.odg-sw-mini{display:inline-block;width:11px;height:11px;border-radius:3px;border:1.5px solid;flex-shrink:0}
.odg-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
@media (min-width:1440px){.odg-layout.con-panel{grid-template-columns:minmax(0,1fr) 370px}}
.odg-chart{background:linear-gradient(180deg,#ffffff 0%,#f8fafc 100%);border:1px solid ${LINEA};border-radius:16px;padding:10px 6px 6px;min-width:0}
.odg-arcada{overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px}
.odg-arcada + .odg-arcada{border-top:1px dashed ${LINEA};margin-top:6px;padding-top:6px}
.odg-svg{display:block;width:100%;height:auto;margin:0 auto;user-select:none}
.odg-hint{font-size:11px;color:#94a3b8;text-align:center;padding:4px 6px 2px}
@media (min-width:900px){.odg-hint{display:none}}
.odg-panel-wrap{min-width:0;scroll-margin-top:80px}
@media (min-width:1440px){.odg-panel-wrap{position:sticky;top:12px}}
.odg-panel{background:#fff;border:1px solid ${LINEA};border-radius:16px;padding:14px 16px 16px;box-shadow:0 10px 30px -18px rgba(15,23,42,.35)}
.odg-panel-body{display:grid;grid-template-columns:minmax(0,1fr);column-gap:24px}
@media (min-width:900px) and (max-width:1439px){.odg-panel-body{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.odg-col+.odg-col>.odg-sec:first-child{margin-top:2px}}
.odg-panel-head{display:flex;align-items:center;gap:12px;margin-bottom:8px}
.odg-num{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#fb923c,${ACENTO});color:#fff;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 6px 14px -6px ${ACENTO}}
.odg-x{border:0;background:#f1f5f9;width:32px;height:32px;border-radius:9px;color:${MUTED};cursor:pointer;flex-shrink:0}
.odg-preview{display:flex;align-items:center;justify-content:center;gap:18px;background:#f8fafc;border-radius:12px;padding:8px;margin-bottom:8px}
.odg-preview-img{display:flex;align-items:center;justify-content:center;height:124px}
.odg-sec{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8;margin:12px 0 6px}
.odg-chips{display:flex;flex-wrap:wrap;gap:5px}
.odg-chip{border:1.5px solid ${LINEA};background:#fff;border-radius:999px;padding:3px 10px;font-size:12px;color:#475569;cursor:pointer}
.odg-chip.on{font-weight:700}
.odg-chip:disabled{cursor:default}
.odg-surfs{display:flex;flex-direction:column;gap:6px}
.odg-surf{display:grid;grid-template-columns:26px minmax(0,1fr) 128px;align-items:center;gap:8px}
.odg-surf .odg-icdas{grid-column:2 / 4}
.odg-sw{width:26px;height:22px;border-radius:6px;border:1.5px solid;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;color:#0f172a;background-clip:padding-box;text-shadow:0 0 3px #fff}
.odg-surf-lbl{font-size:12.5px;color:#334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.odg-perio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:end}
.odg-perio label{font-size:11px;color:${MUTED};display:block;margin-bottom:3px}
.odg-perio .odg-check{grid-column:1 / -1;display:flex;align-items:center;gap:7px;font-size:12.5px;color:#334155;margin:0}
.odg-seg{display:flex;border:1px solid ${LINEA};border-radius:8px;overflow:hidden}
.odg-seg button{flex:1;border:0;background:#fff;font-size:11.5px;padding:4px 0;color:${MUTED};cursor:pointer}
.odg-seg button+button{border-left:1px solid ${LINEA}}
.odg-seg button.on{background:#fff7ed;color:#c2410c;font-weight:800}
.odg-dx{display:inline-flex;align-items:center;gap:5px;background:#f1f5f9;border-radius:8px;padding:3px 4px 3px 8px;font-size:11.5px;color:#334155}
.odg-dx b{color:${INK}}
.odg-dx button{border:0;background:transparent;color:#94a3b8;padding:0 2px;cursor:pointer}
.odg-panel-foot{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:14px}
.odg-btn-acento{background:${ACENTO};color:#fff;border:0}
.odg-btn-acento:hover{background:#c2410c;color:#fff}
.odg-leyenda{display:flex;flex-wrap:wrap;gap:6px 14px;margin:12px 2px 4px;font-size:11.5px;color:#475569}
.odg-leyenda>span{display:inline-flex;align-items:center;gap:5px}
.odg-hallazgos{margin-top:16px;border:1px solid ${LINEA};border-radius:16px;background:#fff;overflow:hidden}
.odg-h-title{padding:12px 16px;font-weight:800;font-size:14px;color:${INK};border-bottom:1px solid ${LINEA};display:flex;align-items:center}
.odg-h-title span{margin-left:8px;background:#fff7ed;color:#c2410c;border-radius:999px;font-size:11.5px;padding:1px 9px}
.odg-vacio{padding:18px 16px;color:#94a3b8;font-size:13px}
.odg-tabla-wrap{overflow-x:auto}
.odg-tabla{width:100%;border-collapse:collapse;font-size:12.5px}
.odg-tabla th{text-align:left;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;font-weight:800;padding:8px 12px;background:#f8fafc;white-space:nowrap}
.odg-tabla td{padding:9px 12px;border-top:1px solid #f1f5f9;vertical-align:top;color:#334155}
.odg-tabla tr{cursor:pointer}
.odg-tabla tbody tr:hover{background:#fffbf5}
.odg-tabla tr.sel{background:#fff7ed}
.odg-sub{font-size:11px;color:#94a3b8}
@media (max-width:700px){
  .odg-indices{margin-left:0}
  .odg-tabla thead{display:none}
  .odg-tabla,.odg-tabla tbody,.odg-tabla tr,.odg-tabla td{display:block;width:100%}
  .odg-tabla tr{border-top:1px solid ${LINEA};padding:8px 4px}
  .odg-tabla td{border:0;padding:2px 12px;display:grid;grid-template-columns:96px minmax(0,1fr);gap:8px}
  .odg-tabla td::before{content:attr(data-l);font-size:10.5px;font-weight:800;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;padding-top:2px}
  .odg-surf{grid-template-columns:26px minmax(0,1fr) 118px}
}
.odg3{position:relative}
.odg3.full{position:fixed;inset:0;z-index:3000;background:#0b1a36;padding:10px 12px;overflow:auto}
.odg3-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:2px 4px 8px}
.odg3-vistas{display:inline-flex;background:#f1f5f9;border-radius:10px;padding:3px;gap:2px}
.odg3-vistas button{border:0;background:transparent;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:600;color:${MUTED};cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.odg3-vistas button:hover{background:#fff;color:${INK}}
.odg3-vistas button.on{background:#fff;color:${INK};box-shadow:0 1px 3px rgba(15,23,42,.12)}
@media (max-width:760px){.odg3-vistas button span{display:none}}
.odg3-escena{position:relative;overflow:hidden;border-radius:14px;perspective:1700px;perspective-origin:50% 45%;touch-action:none;user-select:none;
  background:radial-gradient(ellipse at 50% 38%,#1e3a6b 0%,#122a52 45%,#0b1a36 100%);border:1px solid #1e3a5f;box-shadow:inset 0 0 80px rgba(0,0,0,.35)}
.odg3-sprite{position:absolute;top:0;cursor:pointer}
.odg3-encia{position:absolute;top:0;pointer-events:none;overflow:visible}
.odg3-stage{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}
.odg3-diente{position:absolute;left:0;top:0;transform-style:preserve-3d;pointer-events:none}
.odg3-diente>*{pointer-events:auto}
.odg3-diente>.odg3-encia{pointer-events:none}
.odg3-etqs{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.odg3-etqs .odg3-num{pointer-events:auto;top:0;left:0;white-space:nowrap}
.odg3-ocl{position:absolute;left:0;top:0}
.odg3-num{position:absolute;left:50%;transform:translateX(-50%);font-size:10px;font-weight:700;color:#94a3b8;padding:0 5px;border-radius:7px;cursor:pointer;line-height:14px}
.odg3-num.marca{color:#fff}
.odg3-num.on{background:${ACENTO};color:#fff}
.odg3-full{position:absolute;top:10px;right:10px;width:38px;height:38px;border-radius:10px;border:1px solid ${LINEA};background:rgba(255,255,255,.9);color:${INK};font-size:16px;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,.12)}
.odg3-ayuda{position:absolute;bottom:8px;left:0;right:0;text-align:center;font-size:11px;color:rgba(203,213,225,.6);pointer-events:none}
`;
