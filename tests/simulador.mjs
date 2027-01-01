// Imitación mínima de Foundry para ejecutar el sistema fuera del navegador. Solo lo que usa Cthulhu Bay.
import fs from "node:fs";
import Handlebars from "handlebars";
import { i18n, localize } from "./i18n-simulado.mjs";

const raiz = new URL("..", import.meta.url).pathname;
const get = (o, r) => r.split(".").reduce((a, k) => a?.[k], o);
const set = (o, r, v) => { const p = r.split("."), u = p.pop(); let a = o; for (const k of p) a = a[k] ??= {}; a[u] = v; };
const esObj = v => v && typeof v === "object" && !Array.isArray(v);
const mezclar = (a, b) => { for (const [k, v] of Object.entries(b)) { if (k.includes(".")) { const e = {}; set(e, k, v); mezclar(a, e); } else if (esObj(v) && esObj(a[k])) mezclar(a[k], v); else a[k] = v; } return a; };
const clon = v => structuredClone(v);

class Campo { constructor(o = {}) { this.o = o; } inicial() { return clon(this.o.initial); } limpia(v) { return v === undefined ? this.inicial() : v; } }
class Numero extends Campo {
  limpia(v) {
    v ??= this.inicial();
    if (typeof v !== "number" || Number.isNaN(v)) throw new Error(`no es un número: ${v}`);
    if (v < (this.o.min ?? -Infinity) || (this.o.integer && !Number.isInteger(v)) || (this.o.choices && !this.o.choices.includes(v))) throw new Error(`valor no admitido: ${v}`);
    return v;
  }
}
class Texto extends Campo { limpia(v) { v ??= this.inicial(); if (typeof v !== "string") throw new Error(`no es texto: ${v}`); const c = this.o.choices?.(); if (c && !c.includes(v)) throw new Error(`opción no válida: ${v}`); return v; } }
class Si extends Campo { limpia(v) { v ??= this.inicial(); if (typeof v !== "boolean") throw new Error(`no es sí o no: ${v}`); return v; } }
class Esquema extends Campo { constructor(c) { super(); this.fields = c; } limpia(v = {}) { for (const k of Object.keys(v)) if (!(k in this.fields)) throw new Error(`campo desconocido: ${k}`); return Object.fromEntries(Object.entries(this.fields).map(([k, f]) => { try { return [k, f.limpia(v[k])]; } catch (e) { throw new Error(`${k}: ${e.message}`); } })); } }
class Lista extends Campo { constructor(c) { super(); this.c = c; } limpia(v = []) { if (!Array.isArray(v)) throw new Error("no es una lista"); return v.map(x => this.c.limpia(x)); } }
class TypeDataModel { static get schema() { return new Esquema(this.defineSchema()); } toObject() { return clon(this.parent._source.system); } }
class Coleccion extends Map {
  filter(f) { return [...this.values()].filter(f); } find(f) { return this.filter(f)[0]; } map(f) { return [...this.values()].map(f); } some(f) { return this.filter(f).length > 0; }
  get contents() { return [...this.values()]; } [Symbol.iterator]() { return this.values(); }
}

let cuenta = 0;
const id = () => `id${String(++cuenta).padStart(14, "0")}`;
const registro = new Map();
class Documento {
  constructor(datos, padre = null) {
    this.id = datos._id ?? id(); this.parent = padre;
    this._source = clon(datos); this._source.flags ??= {}; this._source.system ??= {};
    this._source.img ??= this.constructor.getDefaultArtwork?.(datos).img;
    this.preparar(); registro.set(this.uuid, this);
  }
  get uuid() { return `${this.parent ? `${this.parent.uuid}.` : ""}${this.documentName}.${this.id}`; }
  get name() { return this._source.name; } get type() { return this._source.type; } get img() { return this._source.img; } get flags() { return this._source.flags; } get sort() { return this._source.sort ?? 0; }
  get isOwner() { return game.user.isGM || this.dueno === game.user || !!this.parent?.isOwner; }
  get hasPlayerOwner() { return !!this.dueno; }
  testUserPermission(u) { return u.isGM || this.dueno === u; }
  preparar() {
    const M = CONFIG[this.documentName]?.dataModels?.[this.type]; if (!M) return;
    this._source.system = M.schema.limpia(this._source.system);
    this.system = Object.assign(new M(), clon(this._source.system)); this.system.parent = this;
    this.system.prepareDerivedData?.();
  }
  updateSource(d) { mezclar(this._source, clon(d)); this.preparar(); }
  async update(d) {
    if (!this.isOwner) throw new Error(`${game.user.name} no puede modificar ${this.name}`);
    const c = mezclar({}, clon(d)); mezclar(this._source, clon(d)); this.preparar(); this._onUpdate?.(c, {}, game.userId); return this;
  }
}
class Item extends Documento { get documentName() { return "Item"; } _onUpdate() {} }
class Actor extends Documento {
  constructor(d) { super({ ...d, items: undefined }); this.items = new Coleccion(); this.statuses = new Set(); for (const i of d.items ?? []) this.#mete(i); game.actors.set(this.id, this); }
  get documentName() { return "Actor"; }
  #mete(i) { const x = new CONFIG.Item.documentClass(i, this); this.items.set(x.id, x); return x; }
  async createEmbeddedDocuments(_, l) { return l.map(i => this.#mete(i)); }
  async deleteEmbeddedDocuments(_, l) { for (const i of l) if (!this.items.delete(i)) throw new Error("no existe"); }
  async toggleStatusEffect(s, { active }) { active ? this.statuses.add(s) : this.statuses.delete(s); }
  _onUpdate() {} async _preCreate() {}
}
class ChatMessage extends Documento {
  constructor(d) { super({ ...d, rolls: undefined }); this.author = game.user; this.rolls = d.rolls ?? []; }
  get documentName() { return "ChatMessage"; } get content() { return this._source.content; }
  get isOwner() { return game.user.isGM || this.author === game.user; }
  static get implementation() { return ChatMessage; }
  static getSpeaker({ actor } = {}) { return { alias: actor?.name }; }
  static async create(d) { JSON.stringify(d.flags); const m = new ChatMessage(d); game.messages.set(m.id, m); return m; }
}

const comoUsuario = async (u, f) => { const a = game.user; game.user = u; game.userId = u.id; try { return await f(); } finally { game.user = a; game.userId = a.id; } };
export const simulador = { dados: [], respuestas: [], avisos: [] };
class Roll {
  constructor(f) { this.formula = f; const [, n, c, k] = f.match(/(\d+)d(\d+)(kh|kl)?/); Object.assign(this, { n: +n, c: +c, k }); }
  async evaluate() {
    const v = Array.from({ length: this.n }, () => simulador.dados.shift() ?? 1 + Math.floor(Math.random() * this.c));
    this.total = this.k === "kh" ? Math.max(...v) : this.k === "kl" ? Math.min(...v) : v.reduce((a, b) => a + b);
    const queda = v.indexOf(this.total);
    this.dice = [{ results: v.map((result, i) => ({ result, discarded: !!this.k && i !== queda })) }];
    return this;
  }
}
export const director = { id: "gm", name: "Director", isGM: true, character: null, query: (_n, d) => { const quien = game.user; return comoUsuario(director, () => CONFIG.queries["cthulhubay.mesa"](d, { user: quien })); } };
export const jugador = { id: "pj", name: "Marta", isGM: false, character: null };

class Hoja { constructor(d = {}) { this.document = d; this.isEditable = true; } async _prepareContext() { return {}; } _onRender() {} render() {} }
const ajustes = new Map();
Object.assign(globalThis, {
  Item, Actor, ChatMessage, Roll, Handlebars: Handlebars.create(), Hooks: { on() {}, once: (n, f) => { if (n === "init") simulador.init = f; } }, canvas: { tokens: { controlled: [] } },
  ui: { notifications: { warn: t => simulador.avisos.push(t), info: t => simulador.avisos.push(t) } }, fromUuid: async u => registro.get(u) ?? null,
  CONFIG: { Actor: { dataModels: {} }, Item: { dataModels: {} }, sounds: {}, queries: {}, statusEffects: [] },
  game: {
    user: director, userId: "gm", actors: new Coleccion(), messages: new Coleccion(), packs: new Map(), i18n, users: { activeGM: director }, keybindings: { register() {} },
    settings: { get: (_a, k) => clon(ajustes.get(k)), set: async (_a, k, v) => { if (!game.user.isGM) throw new Error("solo el DJ escribe ajustes de mundo"); ajustes.set(k, clon(v)); }, register: (_a, k, o) => ajustes.set(k, o.default), registerMenu() {} }
  },
  foundry: {
    abstract: { TypeDataModel }, data: { fields: { NumberField: Numero, StringField: Texto, BooleanField: Si, HTMLField: Texto, SchemaField: Esquema, ArrayField: Lista } },
    utils: { deepClone: v => v == null ? v : clon(v), getProperty: get, hasProperty: (o, r) => get(o, r) !== undefined, randomID: id, escapeHTML: s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])) },
    applications: {
      api: { DialogV2: { wait: async o => { simulador.ultimoDialogo = o; const r = simulador.respuestas.shift(); return typeof r === "function" ? r(o) : r; }, confirm: async () => true }, ApplicationV2: Hoja, HandlebarsApplicationMixin: B => B },
      sheets: { ActorSheetV2: Hoja, ItemSheetV2: Hoja }, ux: { TextEditor: { implementation: { enrichHTML: async v => v } } }, apps: { DocumentSheetConfig: { registerSheet() {} } }, instances: new Map(),
      handlebars: { loadTemplates: async () => {}, renderTemplate: async (r, d) => pintar(r.replace(/^systems\/cthulhubay\//, ""), d) }
    }
  }
});
const H = globalThis.Handlebars, SS = H.SafeString;
H.registerHelper({ localize, eq: (a, b) => a === b, not: v => !v, and: (...a) => a.slice(0, -1).every(Boolean), or: (...a) => a.slice(0, -1).some(Boolean), checked: v => (v ? "checked" : ""), disabled: v => (v ? "disabled" : ""), selectOptions: (o, { hash }) => new SS(Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === hash.selected ? "selected" : ""}>${v}</option>`).join("")) });
H.registerPartial("systems/cthulhubay/templates/botones.hbs", fs.readFileSync(`${raiz}templates/botones.hbs`, "utf8"));
const cache = new Map();
export function pintar(ruta, datos) {
  if (!cache.has(ruta)) cache.set(ruta, H.compile(fs.readFileSync(raiz + ruta, "utf8")));
  return cache.get(ruta)(datos, { allowProtoPropertiesByDefault: true, allowProtoMethodsByDefault: true });
}
export async function cargar() {
  await import("../cthulhubay.mjs");
  await simulador.init();
  const mod = n => import(`../module/${n}.mjs`);
  return Object.assign({}, await mod("config"), await mod("documentos"), await mod("mesa"), await mod("chequeo"), await mod("hojas"), await mod("panel"), await mod("creacion"));
}
export const leerPack = p => fs.readdirSync(`${raiz}packs-src/${p}`).map(f => JSON.parse(fs.readFileSync(`${raiz}packs-src/${p}/${f}`, "utf8")));
export const como = comoUsuario;

/** Pulsa un botón de una tarjeta con el usuario actual, por la misma función que prepara el chat. */
export async function pulsar(preparar, mensaje, cb, datos = {}) {
  const re = new RegExp(`<button[^>]*data-cb="${cb}"`);
  if (!re.test(mensaje.content)) throw new Error(`La tarjeta no tiene el botón ${cb}`);
  let oyente, quitado = false;
  const b = { dataset: { cb, ...datos }, disabled: false, isConnected: true, remove() { quitado = true; }, addEventListener: (_, f) => { oyente = f; } };
  globalThis.HTMLElement ??= class {};
  const raizHTML = Object.assign(new HTMLElement(), { classList: { add() {} }, querySelectorAll: q => (q === "[data-cb]" ? [b] : []) });
  preparar(mensaje, raizHTML);
  if (quitado || b.disabled || !oyente) return false;
  await oyente({ preventDefault() {}, shiftKey: true });
  return true;
}
