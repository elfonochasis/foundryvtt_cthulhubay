// Pinta las plantillas reales con datos de los compendios y hace las capturas de docs/capturas/.
// Uso: node tools/capturas.mjs [carpeta]   (necesita Playwright con Chromium; rutas opcionales en PLAYWRIGHT, CHROMIUM y FA (Font Awesome))
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";
import { cargar, jugador, leerPack, pintar, simulador as sim } from "../tests/simulador.mjs";

const raiz = path.resolve(new URL("..", import.meta.url).pathname), salida = path.resolve(process.argv[2] ?? `${raiz}/docs/capturas`);
fs.mkdirSync(salida, { recursive: true });
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)("playwright");
const B = await cargar();

const historia = new B.CBActor(leerPack("historias").find(h => h.name === "El Monasterio"));
for (const p of leerPack("pnjs")) { const a = new B.CBActor(p); const u = `Compendium.cthulhubay.pnjs.Actor.${p._id}`; const f = globalThis.fromUuid; globalThis.fromUuid = async x => (x === u ? a : f(x)); }
await B.DJ.empezar(historia);
const pj = async (rol, nombre, d, objeto, r) => {
  const a = new B.CBActor({ name: nombre, type: "investigador" });
  await a.ponerRol(historia.items.find(i => i.name === rol));
  await a.update({ "system.jugador": r[2], "system.objeto.nombre": a.system.objeto.opciones[objeto], "system.preguntas": a.system.toObject().preguntas.map((q, i) => ({ ...q, respuesta: r[i] })),
    "system.recursos": Object.fromEntries(Object.entries(d).map(([k, [value, max]]) => [k, { value, max }])) });
  a.dueno = jugador; return a;
};
const guido = await pj("El exorcista", "Fray Guido de Spoleto", { linternas: [6, 6], voz: [8, 8], fisico: [4, 6], autocontrol: [4, 4] }, 0, ["Una niña recitó mi nombre en una lengua que no se habla desde Babel.", "Las velas del coro se inclinan hacia la celda de Ignacio.", "Marta"]);
const lucia = await pj("El amanuense", "Anselmo", { linternas: [8, 8], voz: [4, 4], fisico: [6, 6], autocontrol: [0, 6] }, 1, ["Con Settimio.", "", "Pau"]);
await pj("El inquisidor", "Bernat de Vic", { linternas: [4, 6], voz: [6, 6], fisico: [8, 8], autocontrol: [4, 4] }, 1, ["", "", "Irene"]);
await guido.update({ "system.rol.marcado": true });
await guido.anadirEfecto({ nombre: "Fobia a las ratas", ambito: "todos", origen: "Tabla de conmoción" });
const P = B.pistasPorDescubrir(historia);
for (const [i, o] of [[6, 2], [0, 0], [4, 1], [17, 2], [12, 0], [7, 2]]) await B.DJ.apuntarPista({ ref: P[i].id, nombre: P[i].name, texto: P[i].system.opciones[o], de: i % 2 ? guido.id : lucia.id });
let m = B.leer(); await B.DJ.ajustar({ pr: 4, reloj: 2, pistas: m.pistas.map((p, i) => ({ ...p, usada: i < 4, tachada: i === 4 })), conclusiones: ["El propio Ignacio bebió la poción y dejó de ser él.", "", ""] });

// Tarjetas
const T = [];
const ultimo = () => game.messages.contents.at(-1);
sim.dados.push(2, 5); await B.abrirChequeo(guido, "voz", { ventaja: true, motivo: "Interrogo al hermano Tancredi sobre los gritos", rapido: true }); T.push(ultimo());
sim.respuestas.push({ id: P[2].id, actor: guido.id, propia: "" }); await B.entregarPista(guido.id); T.push(ultimo());
const r = historia.items.filter(i => i.type === "reaccion")[2]; sim.respuestas.push({ id: r.id, propia: "", actor: guido.id, mecanica: "", recurso: "fisico" }); await B.activarReaccion(guido.id); T.push(ultimo());
sim.dados.push(1); await B.abrirChequeo(guido, "fisico", { rapido: true }); T.push(ultimo());
await B.DJ.relojPorReaccion(); T.push(ultimo());
await B.crearTarjeta("desentranar", { total: 3, vi: 8, exito: true, texto: "Vuestras suposiciones son correctas." }, {}); T.push(ultimo());
sim.dados.push(3); await B.abrirChequeo(lucia, "linternas", { rapido: true }); T.push(ultimo());
await guido.update({ "system.recursos.fisico.value": 4 }); await B.DJ.ajustar({ pr: 4, reloj: 2 });

const nucleo = `*{box-sizing:border-box} body{margin:0;background:#26302d;font:14px Signika,sans-serif;color:#eee}
button{display:flex;align-items:center;justify-content:center;gap:4px;height:32px;width:100%;padding:0 8px;background:#333;color:#eee;border:1px solid #777;border-radius:4px;font-size:14px;line-height:1}
input[type=text],input[type=number],select{height:32px;width:100%;padding:0 8px;background:rgba(0,0,0,.2);color:#eee;border:1px solid #777;border-radius:4px}
h1,h2,h3{margin:0 0 .5rem;font-weight:bold;border-bottom:1px solid #999} ul,ol{margin:.5em 0;padding-left:20px} li{margin-bottom:.5em} p{margin:.5em 0} img{border:1px solid #000;max-width:100%} fieldset{border:1px solid #999;border-radius:4px;padding:8px}
.application{display:flex;flex-direction:column;position:relative;border-radius:6px} .window-header{display:flex;align-items:center;height:36px;padding:0 8px;flex:none} .window-title{flex:1} .window-content{flex:1;display:flex;flex-direction:column;padding:16px;overflow:hidden;min-height:0} .form-footer{display:flex;gap:8px}
.chat{display:grid;gap:10px;align-content:start} .chat-message{padding:8px;border:2px solid #888} prose-mirror{display:block} [hidden]{display:none!important} .message-header{display:flex;justify-content:space-between;margin-bottom:6px}`;
const pagina = c => `<!DOCTYPE html><meta charset="utf-8"><base href="/"><style>@layer core{${nucleo}}</style><link rel="stylesheet" href="/fa/css/all.min.css"><style>@import url("/systems/cthulhubay/styles/cthulhubay.css") layer(system);</style>${c}`;
const ventana = (clases, titulo, w, h, cuerpo) => `<form class="application cthulhubay ${clases}" style="width:${w}px;${h ? `height:${h}px` : ""}"><header class="window-header"><span class="window-title">${titulo}</span></header><section class="window-content">${cuerpo}</section></form>`;
const hoja = async (C, doc, t, op = {}) => { const h = new C(doc); Object.assign(h, op); return `<div data-application-part="hoja">${pintar(`templates/${t}.hbs`, await h._prepareContext({}))}</div>`; };
const chat = (l, w = 300) => `<div class="chat" style="width:${w}px">${l.map(x => `<li class="chat-message message cb-mensaje" style="list-style:none"><header class="message-header"><h4 class="message-sender" style="margin:0">${x._source.speaker?.alias ?? ""}</h4><time>hace 1 min</time></header><div class="message-content">${x.content}</div></li>`).join("")}</div>`;
const dlg = async (f, w, resp) => { sim.respuestas.push(resp); await f(); const o = sim.ultimoDialogo; return ventana("cb-dialogo", o.window.title, w, 0, `<div class="dialog-form"><div class="dialog-content">${o.content}</div><footer class="form-footer">${o.buttons.map(b => `<button type="button"><i class="${b.icon}"></i>${b.label}</button>`).join("")}</footer></div>`); };
const inv = (a, w, h, op) => hoja(B.HojaInvestigador, a, "investigador", op).then(c => ventana("cb-hoja cb-investigador", a.name, w, h, c));

const Mesa = B.abrirMesa().constructor;
const mesa = async (w, h) => ventana("cb-hoja cb-mesa", "La mesa", w, h, `<div data-application-part="mesa">${pintar("templates/mesa.hbs", await new Mesa()._prepareContext())}</div>`);
const escenas = {
  hoja: [await inv(guido, 780, 1330), 780, 1330],
  agotado: [await inv(lucia, 780, 860), 780, 860],
  estrecha: [await inv(guido, 520, 1000), 520, 1000],
  mesa: [await mesa(720, 1500), 720, 1500],
  historia: [ventana("cb-hoja cb-historia", historia.name, 780, 980, await hoja(B.HojaHistoria, historia, "historia")), 780, 980],
  pnj: [ventana("cb-hoja cb-pnj", "PNJ", 560, 560, await hoja(B.HojaPNJ, game.actors.find(a => a.name.startsWith("El abad")), "pnj")), 560, 560],
  chat: [`<div style="display:flex;gap:16px;padding:16px;align-items:start">${chat([T[0], T[1]])}${chat([T[2], T[4], T[5]])}${chat([T[3]])}</div>`, 964, 900],
  dialogos: [`<div style="display:flex;gap:16px;padding:16px;align-items:start">${await dlg(() => B.abrirChequeo(guido, "linternas"), 440)}${await dlg(() => B.abrirRecuperacion(guido), 500)}${await dlg(() => B.entregarPista(guido.id), 540)}</div>`, 1560, 700],
  creacion: [await dlg(() => B.prepararPJ(new B.CBActor({ name: "Investigador", type: "investigador" })), 620), 620, 760]
};
{ const c = await inv(guido, 780, 900); escenas.portada = [`<div style="display:flex;gap:20px;padding:20px;align-items:start">${c}${chat([T[0], T[2], T[4]], 310)}</div>`, 1150, 940]; }

const MIME = { ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const servidor = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split("?")[0]);
  if (u.startsWith("/v/")) { s.setHeader("content-type", "text/html"); return s.end(pagina(escenas[u.slice(3)][0])); }
  const f = u.startsWith("/fa/") ? path.join(process.env.FA ?? "/nada", u.slice(4)) : path.join(raiz, u.replace("/systems/cthulhubay/", "/"));
  if (!fs.existsSync(f)) { s.statusCode = 404; if (!u.startsWith("/fa/") && !u.includes("favicon")) console.log("404", u); return s.end(); }
  s.setHeader("content-type", MIME[path.extname(f)] ?? "application/octet-stream"); s.end(fs.readFileSync(f));
}).listen(0);
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM }), p = await nav.newPage({ deviceScaleFactor: 1.5 });
for (const [n, [, width, height]] of Object.entries(escenas)) {
  await p.setViewportSize({ width, height });
  await p.goto(`http://127.0.0.1:${servidor.address().port}/v/${n}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1000);
  if (n === "creacion") await p.evaluate(() => { document.querySelector("[data-rol='1']").hidden = false; document.querySelector("[name=rol]").value = 1; });
  // Texto cortado o fuera de su caja.
  const mal = await p.evaluate(() => [...document.querySelectorAll("button,span,h1,h2,h3,b,p,input")].filter(e => e.offsetParent && !e.matches(".cb-oculto,.cb-agua,.cb-ilustracion,.cb-tirar") && getComputedStyle(e).display !== "inline" && e.scrollWidth > e.clientWidth + 2).map(e => `${e.className || e.tagName}: ${(e.value ?? e.textContent).trim().slice(0, 40)}`));
  if (mal.length) console.log(n, "cortado →", [...new Set(mal)].slice(0, 8));
  await p.screenshot({ path: `${salida}/${n}.jpg`, type: "jpeg", quality: 86, fullPage: ["chat", "dialogos", "creacion"].includes(n) });
}
await nav.close(); servidor.close();
console.log(`${Object.keys(escenas).length} capturas en ${salida}`);
process.exit(0);
