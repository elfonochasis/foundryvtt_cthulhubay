import { ACCIONES_PREGUNTA, AMBITOS, ID, MODOS, RECURSOS, RESULTADOS, RUTA, TABLAS, icono } from "./config.mjs";
import { nombreRecurso } from "./documentos.mjs";
import { abrirChequeo, abrirRecuperacion, dialogo, usarPregunta } from "./chequeo.mjs";
import { prepararPJ } from "./creacion.mjs";
import { DJ, comoDJ, leer, nota } from "./mesa.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";

import { delFormulario, enFila } from "./guardado.mjs";
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const enriquecer = (t, doc) => foundry.applications.ux.TextEditor.implementation.enrichHTML(t ?? "", { relativeTo: doc, secrets: doc.isOwner });
const esc = t => foundry.utils.escapeHTML(String(t ?? ""));
const confirmar = async (titulo, texto) => foundry.applications.api.DialogV2.confirm({ classes: [ID, "cb-dialogo"], window: { title: titulo }, content: `<p>${esc(texto)}</p>`, rejectClose: false });

/** Lo común a todas las hojas: listas de system que se editan campo a campo, objetos incrustados y permiso de edición. */
const Comun = Base => class extends HandlebarsApplicationMixin(Base) {
  /** Lo que el esquema rechazaría se ajusta o se queda como estaba: un solo valor malo no puede dejar la hoja sin guardar. */
  _processFormData(ev, form, fd) { return delFormulario(this, super._processFormData(ev, form, fd)); }
  static DEFAULT_OPTIONS = {
    classes: [ID, "cb-hoja"], window: { resizable: true }, form: { submitOnChange: true, closeOnSubmit: false },
    actions: { abrirItem: Comun.abrirItem, borrarItem: Comun.borrarItem }
  };
  async _prepareContext(o) {
    const c = await super._prepareContext(o);
    return Object.assign(c, { source: this.document._source, system: this.document.system, editable: this.isEditable, esDJ: game.user.isGM });
  }
  _onRender(c, o) {
    super._onRender(c, o);
    if (this.element.dataset.cb) return;
    this.element.dataset.cb = "1";
    this.element.addEventListener("change", ev => {
      const { lista, i, clave, pregunta } = ev.target.dataset, valor = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value;
      if (pregunta !== undefined) enFila(this.document, () => this.document.cambiarEnLista("system.preguntas", Number(pregunta), { respuesta: valor }));
      else if (lista) this.cambiarLista(lista, Number(i), clave ? { [clave]: valor } : valor);
    });
  }
  /** En fila y leyendo dentro: dos cambios seguidos en la misma lista (o un cambio y un «añadir») no se pisan. */
  cambiarLista(ruta, i, dato) {
    return enFila(this.document, () => {
      const l = foundry.utils.deepClone(foundry.utils.getProperty(this.document._source, ruta)); if (i >= l.length) return;
      l[i] = typeof dato === "object" ? { ...l[i], ...dato } : dato;
      return this.document.update({ [ruta]: l });
    });
  }
  async _onDropActor() {} // Un actor soltado aquí solo le interesa a la Historia.
};
Comun.itemDe = (hoja, el) => hoja.document.items.get(el.closest("[data-item-id]").dataset.itemId);
Comun.abrirItem = function (_ev, el) { Comun.itemDe(this, el)?.sheet.render({ force: true }); };
Comun.borrarItem = async function (_ev, el) {
  const i = Comun.itemDe(this, el);
  if (i && await confirmar(tr("cthulhubay.UI.BorrarName", { name: i.name }), tr("cthulhubay.UI.NoSePuedeDeshacer"))) await i.delete();
};

/* ---------- Investigador ---------- */

export class HojaInvestigador extends Comun(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["cb-investigador"], position: { width: 780, height: 860 }, window: { icon: "fa-solid fa-magnifying-glass" },
    actions: {
      preparar() { prepararPJ(this.document); },
      tirar(ev, el) { abrirChequeo(this.document, el.dataset.recurso, { rapido: ev.shiftKey }); },
      fijar(_ev, el) {
        const v = Number(el.dataset.v), r = el.dataset.recurso, max = Math.max(v, this.document.system.recursos[r].max);
        this.document.update({ [`system.recursos.${r}`]: { value: v, max } });
      },
      marcar(_ev, el) { const k = `system.${el.dataset.que}.marcado`; this.document.update({ [k]: !foundry.utils.getProperty(this.document, k) }); },
      elegirObjeto(_ev, el) { this.document.update({ "system.objeto.nombre": this.document.system.objeto.opciones[Number(el.dataset.i)] }); },
      perderObjeto() { this.document.update({ "system.objeto.perdido": !this.document.system.objeto.perdido }); },
      usarPregunta(ev, el) { usarPregunta(this.document, Number(el.dataset.i), { rapido: ev.shiftKey }); },
      reponerPregunta(_ev, el) { this.document.cambiarEnLista("system.preguntas", Number(el.dataset.i), { usada: false }); },
      recuperacion() { abrirRecuperacion(this.document); },
      mesa() { game.cthulhubay.abrirMesa(); },
      editar() { this.editando = !this.editando; this.render(); }
    }
  };
  static PARTS = { hoja: { template: `${RUTA}/templates/investigador.hbs`, scrollable: [".cb-pagina"] } };
  editando = false;

  async _prepareContext(o) {
    const c = await super._prepareContext(o), a = this.document, s = a.system;
    const rotulo = q => ({ pista: tr("cthulhubay.UI.ChequeoDeP", { p: nombreRecurso(q.ambito).toLowerCase() }), perder: tr("cthulhubay.UI.EncontrarUnaPista"), sanar: tr("cthulhubay.UI.CurarAOtroPj"), recuperar: tr("cthulhubay.UI.EscenaDeRecuperacion"), sabotaje: tr("cthulhubay.UI.DarDesventaja"), conmocion: tr("cthulhubay.UI.TirarEnLaTabla") }[q.accion] ?? "");
    return Object.assign(c, {
      actor: a, editando: this.editando && this.isEditable, mesa: leer(), efectos: a.efectos,
      elegirObjeto: this.isEditable && !s.objeto.nombre && s.objeto.opciones.length > 0,
      rolDescripcion: await enriquecer(s.rol.descripcion, a), apuntesHTML: await enriquecer(s.apuntes, a),
      preguntas: s.preguntas.map((q, i) => ({ ...q, i, n: i + 1, rotulo: rotulo(q) })),
      recursos: Object.entries(RECURSOS).map(([k, r]) => {
        const { value, max } = s.recursos[k];
        return { k, nombre: r.nombre, lema: r.lema, valor: value, bloqueado: r.investiga && !!s.bloqueo && value > 0, escala: [8, 6, 4, 0].map(v => ({ v, actual: s.creado && v === value, perdido: v > value && v <= max })) };
      })
    });
  }
  /** El agua sube o baja a la vista: cada anuncio se pinta como estaba y pasa a su nivel nuevo. */
  _onRender(c, o) {
    super._onRender(c, o);
    for (const { k, valor } of c.recursos) {
      const antes = this.niveles?.[k];
      if (antes === undefined || antes === valor) continue;
      const el = this.element.querySelector(`.cb-anuncio.cb-t-${k}`);
      el.classList.replace(`n${valor}`, `n${antes}`);
      void el.offsetHeight;
      el.classList.replace(`n${antes}`, `n${valor}`);
    }
    this.niveles = Object.fromEntries(c.recursos.map(r => [r.k, r.valor]));
  }
  /** Soltar un rol lo aplica; un Objeto pasa a ser el Objeto del PJ; solo los efectos se guardan en la ficha. */
  async _onDropItem(ev, item) {
    if (!this.isEditable) return;
    if (item.type === "rol") {
      if (this.document.system.rol.nombre && !await confirmar(tr("cthulhubay.UI.CambiarElRolAName", { name: item.name }), tr("cthulhubay.UI.SeSustituyenElObjetoLasPreguntas"))) return;
      return this.document.ponerRol(item);
    }
    if (item.type === "objeto") return this.document.update({ "system.objeto": { nombre: item.name, marcado: false, perdido: false } });
    if (item.type === "efecto") return super._onDropItem(ev, item);
    ui.notifications.warn(tr("cthulhubay.UI.LasPistasReaccionesYLocalizacionesVan"));
  }
}

/* ---------- PNJ ---------- */

export class HojaPNJ extends Comun(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["cb-pnj"], position: { width: 560, height: 640 }, window: { icon: "fa-solid fa-user" },
    actions: { decirCita() { ChatMessage.implementation.create({ speaker: ChatMessage.implementation.getSpeaker({ actor: this.document }), content: `<p>${esc(this.document.system.cita)}</p>` }); } }
  };
  static PARTS = { hoja: { template: `${RUTA}/templates/pnj.hbs`, scrollable: [""] } };
  async _prepareContext(o) {
    const c = await super._prepareContext(o), s = this.document.system;
    return Object.assign(c, { actor: this.document, html: { descripcion: await enriquecer(s.descripcion, this.document), apuntes: await enriquecer(s.apuntes, this.document) } });
  }
}

/* ---------- Historia ---------- */

const GRUPOS = { rol: "PJs", pista: "Pistas", reaccion: "Reacciones", localizacion: "Localizaciones" };
const NUEVO = { rol: "Nuevo rol", pista: "Nueva Pista", reaccion: "Nueva Reacción", localizacion: "Nueva localización" };
const lista = l => `<ol>${l.map(x => `<li>${esc(x)}</li>`).join("")}</ol>`;

export class HojaHistoria extends Comun(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["cb-historia"], position: { width: 780, height: 860 }, window: { icon: "fa-solid fa-book-open" },
    actions: {
      irA(_ev, el) { this.element.querySelector(`section[data-seccion="${el.dataset.seccion}"]`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); },
      empezar: HojaHistoria.#empezar,
      leer(_ev, el) {
        const s = this.document.system, k = el.dataset.k;
        const titulo = { advertencias: tr("cthulhubay.UI.AdvertenciasDeContenido"), porque: tr("cthulhubay.UI.PorQueEstasAqui"), trasfondo: tr("cthulhubay.UI.Trasfondo"), primeraEscena: tr("cthulhubay.UI.PrimeraEscena") }[k];
        if (["trasfondo", "primeraEscena"].includes(k)) nota(titulo, "", { cuerpo: s[k], detalle: k === "primeraEscena" ? tr("cthulhubay.UI.QueHaceis") : "" });
        else nota(titulo, s[k]);
      },
      leerLocalizacion(_ev, el) { const i = Comun.itemDe(this, el); nota(i.name, "", { cuerpo: i.system.descripcion }); },
      crearPJ: HojaHistoria.#crearPJ,
      nuevoItem(_ev, el) {
        const t = el.dataset.tipo, historia = this.document.name;
        const system = { historia, ...(t === "pista" ? { opciones: ["", "", ""] } : t === "rol" ? { objetos: ["", ""], preguntas: [{}, {}] } : {}) };
        this.document.createEmbeddedDocuments("Item", [{ name: NUEVO[t], type: t, system }], { renderSheet: true });
      },
      nuevaPregunta() { return enFila(this.document, () => this.document.update({ "system.preguntas": [...this.document._source.system.preguntas, ""] })); },
      quitarPregunta(_ev, el) { const n = Number(el.dataset.i); return enFila(this.document, () => this.document.update({ "system.preguntas": this.document._source.system.preguntas.filter((_, i) => i !== n) })); },
      async abrirPNJ(_ev, el) { (await fromUuid(el.dataset.uuid))?.sheet.render({ force: true }); },
      quitarPNJ(_ev, el) { this.document.update({ "system.pnjs": this.document.system.pnjs.filter((_, i) => i !== Number(el.dataset.i)) }); },
      alternarTabla(_ev, el) {
        const t = el.dataset.tipo, hay = this.document.system.tablas[t].length;
        this.document.update({ [`system.tablas.${t}`]: hay ? [] : foundry.utils.deepClone(TABLAS[t].filas) });
      }
    }
  };
  static PARTS = { hoja: { template: `${RUTA}/templates/historia.hbs`, scrollable: [""] } };

  async _prepareContext(o) {
    const c = await super._prepareContext(o), a = this.document, s = a.system, m = leer(), activa = m.historia === a.id;
    const html = Object.fromEntries(await Promise.all(["trasfondo", "primeraEscena", "contexto", "apuntes"].map(async k => [k, await enriquecer(s[k], a)])));
    const cuerpo = {
      pista: i => `${i.system.pregunta ? `<p><b>${esc(i.system.pregunta)}</b></p>` : ""}${lista(i.system.opciones)}${i.system.restriccion ? `<p class="cb-pie">${esc(i.system.restriccion)}</p>` : ""}`,
      reaccion: i => `<p>${esc(i.system.texto)}</p>`,
      rol: i => `${i.system.descripcion}${lista(i.system.preguntas.map(q => `${q.texto} (${q.efecto})`))}<p>${tr("cthulhubay.UI.ObjetosP", { p: esc(i.system.objetos.join("; ")) })}</p>`,
      localizacion: i => i.system.descripcion
    };
    const accion = { rol: ["crearPJ", tr("cthulhubay.UI.CrearEstePj")], localizacion: ["leerLocalizacion", tr("cthulhubay.UI.LeerEnElChat")] };
    const hecho = i => (!activa ? "" : i.type === "pista" ? (m.pistas.some(p => p.ref === i.id) ? "Descubierta" : m.borradas.includes(i.id) ? "Eliminada" : "") : i.type === "reaccion" && m.reacciones.includes(i.id) ? "Usada" : "");
    const pnjs = await Promise.all(s.pnjs.map(async (uuid, i) => { const p = await fromUuid(uuid).catch(() => null); return { uuid, i, nombre: p?.name ?? tr("cthulhubay.UI.NoEncontrado"), img: p?.img ?? icono("act-pnj") }; }));
    const grupos = Object.entries(GRUPOS).map(([tipo, nombre]) => ({
      tipo, nombre, nota: tipo === "pista" ? s.notaPistas : "",
      items: a.items.filter(i => i.type === tipo).sort((x, y) => x.sort - y.sort).map(i => ({ id: i.id, name: i.name, img: i.img, cuerpo: cuerpo[tipo](i), hecho: hecho(i), accion: game.user.isGM ? accion[tipo]?.[0] : "", accionTexto: accion[tipo]?.[1] }))
    }));
    return Object.assign(c, {
      actor: a, html, grupos, pnjs, activa, resultados: RESULTADOS, tablas: ["heridas", "conmocion"].map(tipo => ({ tipo, nombre: TABLAS[tipo].nombre, filas: s.tablas[tipo] })),
      indice: [["jugadores", "Jugadores"], ["rol", "PJs"], ["pista", "Pistas"], ["reaccion", "Reacciones"], ["localizacion", "Localizaciones"], ["dj", tr("cthulhubay.UI.PrimeraEscena")], ["pnjs", "PNJs"], ["contexto", "Contexto"], ["tablas", "Tablas"], ["notas", "Notas"]].map(([id, nombre]) => ({ id, nombre }))
    });
  }
  _onRender(c, o) {
    super._onRender(c, o);
    // Los PNJs se arrastran a la escena y las entradas, a otra Historia.
    for (const el of this.element.querySelectorAll("[data-uuid][draggable], .cb-entrada[draggable]")) {
      el.addEventListener("dragstart", ev => {
        ev.stopPropagation();
        const datos = el.dataset.uuid ? { type: "Actor", uuid: el.dataset.uuid } : { type: "Item", uuid: this.document.items.get(el.dataset.itemId)?.uuid };
        ev.dataTransfer.setData("text/plain", JSON.stringify(datos));
      });
    }
  }
  async _onDropItem(ev, item) {
    if (!(item.type in GRUPOS)) return ui.notifications.warn(tr("cthulhubay.UI.EnUnaHistoriaCabenRolesPistas"));
    return super._onDropItem(ev, item);
  }
  async _onDropActor(_ev, actor) {
    if (!this.isEditable || actor.type !== "pnj" || this.document.system.pnjs.includes(actor.uuid)) return;
    return this.document.update({ "system.pnjs": [...this.document.system.pnjs, actor.uuid] });
  }

  static async #empezar() {
    if (this.document.pack) return ui.notifications.warn(tr("cthulhubay.UI.AntesImportaLaHistoriaAlMundo"));
    const r = await dialogo(tr("cthulhubay.UI.ActivarName", { name: this.document.name }), `<p>${tr("cthulhubay.UI.ElRelojDelAbismoLosPr")}</p><label class="cb-check"><input type="checkbox" name="limpiar" checked><span>${tr("cthulhubay.UI.DesmarcarElRolElObjetoY")}</span></label>`,
      [{ action: "si", label: tr("cthulhubay.UI.Activar"), icon: "fa-solid fa-play", default: true, callback: (_e, b) => ({ limpiar: b.form.elements.limpiar.checked }) }], { icon: "fa-solid fa-book-open" });
    if (r) await comoDJ(() => DJ.empezar(this.document, { limpiarPJs: r.limpiar }));
  }
  static async #crearPJ(_ev, el) {
    const rol = Comun.itemDe(this, el), a = await Actor.implementation.create({ name: rol.name, type: "investigador" });
    await a.ponerRol(rol);
    a.sheet.render({ force: true });
  }
}

/* ---------- Objetos ---------- */

const TIPOS = { rol: "Rol", objeto: "Objeto", pista: "Pista", reaccion: "Reacción", localizacion: "Localización", efecto: "Efecto negativo" };
export class HojaObjeto extends Comun(ItemSheetV2) {
  static DEFAULT_OPTIONS = { classes: ["cb-objeto"], position: { width: 560, height: 620 }, window: { icon: "fa-solid fa-note-sticky" } };
  static PARTS = { hoja: { template: `${RUTA}/templates/objeto.hbs`, scrollable: [""] } };
  async _prepareContext(o) {
    const c = await super._prepareContext(o), i = this.document, s = i.system;
    const interruptores = { reaccion: { voluntario: tr("cthulhubay.UI.ElJugadorDecideSiHaceEl"), desventaja: tr("cthulhubay.UI.ElChequeoEsConDesventaja"), pierdeObjeto: tr("cthulhubay.UI.ElPjPierdeSuObjeto"), borraPista: tr("cthulhubay.UI.SeBorraUnaPistaSinDescubrir") }, efecto: { condicional: tr("cthulhubay.UI.SoloCuandoLaSituacionTengaQue"), siguiente: tr("cthulhubay.UI.DesapareceTrasElSiguienteChequeoAfectado") } }[i.type] ?? {};
    return Object.assign(c, {
      item: i, tipo: TIPOS[i.type], esEfecto: i.type === "efecto", tieneDescripcion: "descripcion" in s, descripcionHTML: await enriquecer(s.descripcion, i),
      opciones: i.type === "pista" ? s.opciones : s.objetos, preguntas: s.preguntas?.map((q, n) => ({ ...q, i: n, n: n + 1 })),
      chequeos: { "": "Ninguno", ...Object.fromEntries(Object.entries(RECURSOS).map(([k, r]) => [k, r.nombre])) }, ambitos: AMBITOS, modos: MODOS, acciones: ACCIONES_PREGUNTA,
      interruptores: Object.entries(interruptores).map(([k, t]) => ({ k, t, v: s[k] }))
    });
  }
}

registraDatos({ NUEVO, TIPOS });
