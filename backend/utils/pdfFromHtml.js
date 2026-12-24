/**
 * utils/pdfFromHtml.js
 * Motor compartido de generación de PDF a partir de HTML (puppeteer-core).
 * Extraído de routes/documentosPdf.js para que otros módulos (ej. facturación)
 * puedan generar PDFs sin duplicar el manejo del navegador headless.
 */
const fs = require("fs");

const WINDOWS_BROWSER_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

// Chromium instalado por el sistema (Railway/Docker). Se prioriza sobre
// @sparticuz/chromium porque a partir de v119 ese paquete YA NO trae el
// binario y `executablePath()` devuelve una ruta inexistente.
const LINUX_BROWSER_PATHS = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  process.env.CHROME_BIN,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
].filter(Boolean);

let browserPromise = null;

// En Ubuntu, /usr/bin/chromium-browser (y a veces /usr/bin/chromium) es solo un aviso de
// «instale el snap» que nunca arranca: esos se ignoran. Si otro falla al arrancar, se usa el respaldo.
function esNavegadorReal(p) {
  try {
    const real = fs.realpathSync(p);
    const st = fs.statSync(real);
    if (!st.isFile()) return false;
    if (st.size > 1024 * 1024) return true;
    const inicio = fs.readFileSync(real, "utf8").slice(0, 8000);
    return !/snap/i.test(inicio);
  } catch { return false; }
}

const ARGS_LOCAL = ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"];

async function opcionesRespaldo() {
  const { default: chromium } = await import("@sparticuz/chromium");
  return { args: chromium.args, executablePath: await chromium.executablePath(), headless: true };
}

async function lanzar() {
  const { default: puppeteer } = await import("puppeteer-core");
  const local = process.platform === "win32"
    ? WINDOWS_BROWSER_PATHS.find((p) => fs.existsSync(p))
    : LINUX_BROWSER_PATHS.find(esNavegadorReal);
  if (local) {
    try {
      return await puppeteer.launch({ executablePath: local, headless: true, args: ARGS_LOCAL });
    } catch (e) {
      console.warn(`[pdf] el navegador ${local} no arrancó; se usa el de respaldo:`, e.message.split("\n")[0]);
    }
  }
  // Respaldo: el navegador que trae el paquete @sparticuz/chromium (no depende del servidor)
  return puppeteer.launch(await opcionesRespaldo());
}

async function getBrowser() {
  if (browserPromise) {
    const cached = await browserPromise.catch(() => null);
    if (!cached || !cached.connected) browserPromise = null;
  }
  if (!browserPromise) {
    browserPromise = lanzar().catch((e) => { browserPromise = null; throw e; });
  }
  return browserPromise;
}

const PAPER_SIZES = {
  LETTER:      { w: 8.5,  h: 11 },
  HALF_LETTER: { w: 5.5,  h: 8.5 },
  LEGAL:       { w: 8.5,  h: 14 },
  A4:          { w: 8.27, h: 11.69 },
};

function getPaperInches(size, orientacion) {
  const p = PAPER_SIZES[String(size || "LETTER").toUpperCase()] || PAPER_SIZES.LETTER;
  const landscape = orientacion === "landscape";
  return {
    width:  `${landscape ? p.h : p.w}in`,
    height: `${landscape ? p.w : p.h}in`,
  };
}

/** Cierra el navegador guardado para que el próximo PDF abra uno nuevo */
async function reiniciarNavegador() {
  const b = browserPromise ? await browserPromise.catch(() => null) : null;
  browserPromise = null;
  if (b) {
    const proc = b.process?.();
    await Promise.race([b.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    try { proc?.kill("SIGKILL"); } catch { /* ya cerrado */ }
  }
}

const conTiempo = (promesa, ms, paso) => Promise.race([
  promesa,
  new Promise((_, rej) => setTimeout(() => rej(new Error(`PDF: tiempo agotado (${paso})`)), ms)),
]);

async function intentarPdf(html, width, height) {
  const browser = await conTiempo(getBrowser(), 30000, "abrir navegador");
  const page = await conTiempo(browser.newPage(), 10000, "nueva página");
  try {
    await page.setJavaScriptEnabled(false);
    // Si alguna imagen (logo) no carga, no se espera más de 12 s por ella
    await page.setContent(html, { waitUntil: "networkidle0", timeout: 12000 })
      .catch((e) => { if (!/timeout/i.test(e.message)) throw e; });
    const pdfBuffer = await conTiempo(page.pdf({
      width, height,
      printBackground: true,
      margin: { top: "0in", bottom: "0in", left: "0in", right: "0in" },
    }), 25000, "generar");
    return Buffer.from(pdfBuffer);
  } finally {
    page.close().catch(() => {});
  }
}

/**
 * Si el navegador interno se trabó o se cerró, se reinicia y se intenta una vez más.
 * @returns {Promise<Buffer>} buffer del PDF generado
 */
async function generarPdfDesdeHtml(html, { paper_size, orientacion } = {}) {
  const { width, height } = getPaperInches(paper_size, orientacion);
  try {
    return await intentarPdf(html, width, height);
  } catch (e) {
    console.warn("[pdf] primer intento falló, se reinicia el navegador:", e.message);
    await reiniciarNavegador();
    try {
      return await intentarPdf(html, width, height);
    } catch (e2) {
      console.error("[pdf] no se pudo generar el PDF:", e2.message);
      await reiniciarNavegador();
      throw e2;
    }
  }
}

module.exports = { getBrowser, getPaperInches, generarPdfDesdeHtml, reiniciarNavegador };
