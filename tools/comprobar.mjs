// Comprueba que existe todo lo que citan el manifiesto, el código, el CSS y los compendios, y que cada acción tiene quien la atienda.
import fs from "node:fs";
import Handlebars from "handlebars";
const m = JSON.parse(fs.readFileSync("system.json", "utf8"));
const faltan = [...m.esmodules, ...m.styles, ...m.languages.map(l => l.path), m.license, ...m.packs.map(p => p.path.replace("packs/", "packs-src/"))].filter(f => !fs.existsSync(f));
const texto = d => fs.readdirSync(d, { withFileTypes: true }).map(e => (e.isDirectory() ? texto(`${d}/${e.name}`) : fs.readFileSync(`${d}/${e.name}`, "utf8"))).join("\n");
const js = texto("module") + fs.readFileSync("cthulhubay.mjs", "utf8"), hbs = texto("templates"), packs = texto("packs-src");
for (const [, t] of (js + hbs).matchAll(/templates\/([\w-]+)\.hbs/g)) if (!fs.existsSync(`templates/${t}.hbs`)) faltan.push(`templates/${t}.hbs`);
for (const [, t] of js.matchAll(/pintar\("([\w-]+)"/g)) if (!fs.existsSync(`templates/${t}.hbs`)) faltan.push(`templates/${t}.hbs`);
for (const [, t] of js.matchAll(/(?:crearTarjeta|nota)\("(chequeo|pista|reaccion|desentranar|nota)"/g)) if (!fs.existsSync(`templates/chat-${t}.hbs`)) faltan.push(`chat-${t}`);
for (const [, a] of packs.matchAll(/systems\/cthulhubay\/(assets\/[\w./-]+)/g)) if (!fs.existsSync(a)) faltan.push(a);
for (const [, i] of js.matchAll(/icono\("([\w-]+)"\)/g)) if (!fs.existsSync(`assets/iconos/${i}.svg`)) faltan.push(`icono ${i}`);
for (const [, u] of fs.readFileSync("styles/cthulhubay.css", "utf8").matchAll(/url\("\.\.\/([^"]+)"\)/g)) if (!fs.existsSync(u)) faltan.push(u);
for (const t of fs.readdirSync("templates")) Handlebars.precompile(fs.readFileSync(`templates/${t}`, "utf8"));
for (const [, a] of (hbs + js).matchAll(/data-action="(\w+)"/g)) if (a !== "editImage" && !new RegExp(`\\b${a}\\b\\s*[:(]`).test(js)) faltan.push(`acción ${a}`);
for (const [, a] of hbs.matchAll(/data-cb="(\w+)"/g)) if (!new RegExp(`\\b${a}\\b\\s*[:(]`).test(js)) faltan.push(`botón ${a}`);
for (const [, a] of js.matchAll(/boton\("(\w+)"/g)) if (!new RegExp(`\\b${a}\\b\\s*[:(]`).test(js)) faltan.push(`botón ${a}`);
// Los PNJs que cita cada Historia están en su compendio.
const ids = new Set(fs.readdirSync("packs-src/pnjs").map(f => JSON.parse(fs.readFileSync(`packs-src/pnjs/${f}`, "utf8"))._id));
for (const [, id] of packs.matchAll(/Compendium\.cthulhubay\.pnjs\.Actor\.(\w+)/g)) if (!ids.has(id)) faltan.push(`PNJ ${id}`);
if (faltan.length) { console.error("Faltan:", [...new Set(faltan)].join(", ")); process.exit(1); }
console.log("Manifiesto, plantillas, imágenes, acciones y compendios en orden");
