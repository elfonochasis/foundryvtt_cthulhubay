/** La mesa: Hoja de Pistas, Reloj del Abismo, preguntas de la Historia y Epílogo. Y el reloj que queda a la vista en pantalla. */
import { ID, RECURSOS, RUTA } from "./config.mjs";
import { nombreRecurso, pjs } from "./documentos.mjs";
import { abrirChequeo, activarReaccion, borrarPista, entregarPista } from "./chequeo.mjs";
import { DJ, comoDJ, hayTension, historiaActiva, leer, pedir, puedeDesentranar, valorInvestigacion } from "./mesa.mjs";
import { t } from "./i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** El Reloj del Abismo dibujado: cuatro cuadrantes que se llenan de agua. */
export function reloj(n = 0) {
  const c = ["M50 50V8A42 42 0 0 1 92 50Z", "M50 50H92A42 42 0 0 1 50 92Z", "M50 50V92A42 42 0 0 1 8 50Z", "M50 50H8A42 42 0 0 1 50 8Z"];
  return `<svg class="cb-reloj" viewBox="0 0 100 100" role="img" aria-label="${t("cthulhubay.UI.RelojDelAbismoNDe4", { n })}">${c.map((d, i) => `<path d="${d}" class="${i < n ? "lleno" : ""}"/>`).join("")}<path class="cruz" d="M50 4 50.6 96M4 50.4 96 49.6"/><circle cx="50" cy="50" r="42.5"/><circle class="fino" cx="50" cy="50" r="46.5"/></svg>`;
}

class Mesa extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "cb-mesa", classes: [ID, "cb-hoja", "cb-mesa"], tag: "div", window: { title: "cthulhubay.UI.LaMesa", icon: "fa-solid fa-folder-open", resizable: true }, position: { width: 720, height: 780 },
    actions: {
      desentranar: () => pedir("desentranar"),
      usar(_e, el) { pedir("usarPista", { id: el.dataset.id, usada: el.getAttribute("aria-pressed") !== "true" }); },
      solo(_e, el) { const p = leer().pistas.find(p => p.id === el.dataset.id); pedir("soloPista", { id: p.id, actor: p.de }); },
      eliminar: (_e, el) => pedir("eliminarPista", { id: el.dataset.id }),
      pagar: (_e, el) => pedir("pagarFracaso", { actor: el.dataset.actor, recurso: el.dataset.r }),
      epilogo: (_e, el) => abrirChequeo(game.actors.get(el.dataset.actor), el.dataset.r, { epilogo: true }),
      abrirPJ: (_e, el) => game.actors.get(el.dataset.actor)?.sheet.render({ force: true }),
      // Director
      darPista: () => entregarPista(), reaccion: () => activarReaccion(), borrarPista: () => borrarPista(),
      quitar: (_e, el) => comoDJ(() => DJ.quitarPista(el.dataset.id)), tachar: (_e, el) => comoDJ(() => DJ.alternarTachada(el.dataset.id)),
      pr: (_e, el) => comoDJ(() => DJ.ajustar({ pr: Math.max(0, leer().pr + Number(el.dataset.n)) })),
      reloj: (_e, el) => comoDJ(() => DJ.ajustar({ reloj: Math.min(4, Math.max(0, leer().reloj + Number(el.dataset.n))) })),
      opcion: (_e, el) => comoDJ(() => DJ.ajustar({ [el.dataset.k]: el.checked })),
      decision: (_e, el) => comoDJ(() => DJ.decision(el.dataset.v)),
      reabrir: () => comoDJ(() => DJ.reabrir()), nuevaSesion: () => comoDJ(() => DJ.nuevaSesion()),
      historia: () => (historiaActiva() ? historiaActiva().sheet.render({ force: true }) : game.packs.get(`${ID}.historias`)?.render({ force: true }))
    }
  };
  static PARTS = { mesa: { template: `${RUTA}/templates/mesa.hbs`, scrollable: [""] } };

  async _prepareContext() {
    const m = leer(), dj = game.user.isGM, nombre = id => game.actors.get(id)?.name ?? "";
    const vi = valorInvestigacion(m), e = m.epilogo;
    const vivas = m.pistas.filter(p => !p.tachada).length;
    const turno = e?.orden.find(id => e.resultados[id]?.fisico === undefined || e.resultados[id]?.autocontrol === undefined);
    return {
      m, dj, vi, vivas, probabilidad: Math.min(100, Math.max(0, (vi - 1) * 5)), tension: hayTension(m), lleno: m.reloj >= 4, investigacion: m.fase === "investigacion",
      puede: puedeDesentranar(m) && !m.pendiente.pistas && !m.pendiente.pjs.length,
      preguntas: m.preguntas.map((texto, i) => ({ i, texto, respuesta: m.conclusiones[i] ?? "" })),
      pistas: m.pistas.map((p, i) => ({ ...p, n: i + 1, deNombre: nombre(p.de), soloNombre: nombre(p.soloDe), puedeSolo: !!p.de && (dj || game.actors.get(p.de)?.isOwner), eliminable: m.pendiente.pistas > 0 && !p.tachada })),
      huecos: Array.from({ length: Math.max(0, Math.min(20, m.pistas.length ? m.pistas.length + 2 : 5) - m.pistas.length) }, (_, i) => m.pistas.length + i + 1),
      pagos: m.pendiente.pjs.map(id => game.actors.get(id)).filter(Boolean).map(a => ({ id: a.id, nombre: a.name, mio: a.isOwner, recursos: Object.keys(RECURSOS).filter(r => a.system.recursos[r].value).map(r => ({ r, nombre: nombreRecurso(r), dado: a.system.recursos[r].value })) })),
      reparto: pjs().map(a => ({ id: a.id, nombre: a.name, img: a.img, rol: a.system.rol.nombre, creado: a.system.creado, recursos: Object.entries(RECURSOS).map(([k, r]) => ({ k, nombre: r.nombre, dado: a.system.recursos[k].value })), marcas: [a.system.rol.marcado && "rol", a.system.objeto.perdido ? t("cthulhubay.UI.SinObjeto2") : a.system.objeto.marcado && "Objeto"].filter(Boolean).join(", ") })),
      epilogo: e && {
        exito: e.exito, decision: e.decision,
        filas: e.orden.map((id, i) => {
          const a = game.actors.get(id), r = e.resultados[id] ?? {};
          return a && { id, n: i + 1, nombre: a.name, img: a.img, turno: id === turno, chequeos: ["autocontrol", "fisico"].map(k => ({ k, nombre: nombreRecurso(k), hecho: r[k] !== undefined, exito: r[k], puede: a.isOwner && r[k] === undefined, dado: a.system.recursos[k].value })) };
        }).filter(Boolean)
      }
    };
  }
  _onRender(c, o) {
    super._onRender(c, o);
    if (this.element.dataset.cb) return;
    this.element.dataset.cb = "1";
    this.element.addEventListener("change", ev => {
      const { conclusion, nota } = ev.target.dataset;
      if (conclusion !== undefined) pedir("conclusion", { i: Number(conclusion), texto: ev.target.value });
      else if (nota) pedir("notaPista", { id: nota, notas: ev.target.value });
    });
    // Si llegó un cambio mientras alguien escribía, se pinta al salir del campo.
    this.element.addEventListener("focusout", () => { if (this.atrasada) { this.atrasada = false; setTimeout(() => this.refrescar(), 50); } });
  }
  refrescar() {
    if (!this.rendered) return;
    if (this.element.contains(document.activeElement) && document.activeElement.matches("textarea, input[type=text]")) { this.atrasada = true; return; }
    this.render();
  }
}

let mesa = null;
export function abrirMesa() { mesa ??= new Mesa(); mesa.render({ force: true }); return mesa; }

/** El reloj, el fondo de PR y las Pistas, siempre a la vista. Clic para abrir la mesa. */
function pintarVisor() {
  const anterior = document.getElementById("cb-visor");
  const m = leer();
  if (!game.settings.get(ID, "visor") || (!m.historia && !m.pistas.length && !m.pr && !m.reloj)) return anterior?.remove();
  const el = anterior ?? document.createElement("button");
  if (!anterior) {
    el.id = "cb-visor"; el.type = "button";
    el.addEventListener("click", abrirMesa);
    (document.querySelector("#ui-top") ?? document.querySelector("#interface") ?? document.body).append(el);
  }
  const vivas = m.pistas.filter(p => !p.tachada).length;
  el.innerHTML = `${reloj(m.reloj)}<span><b>${m.pr}</b> PR</span><span><b>${vivas}</b> ${vivas === 1 ? "Pista" : "Pistas"}</span>`;
  el.dataset.tooltip = m.nombre ? t("cthulhubay.UI.NombreAbrirLaMesa", { nombre: foundry.utils.escapeHTML(m.nombre) }) : t("cthulhubay.UI.AbrirLaMesa");
}
export function refrescar() {
  if (!game.ready) return;
  pintarVisor();
  mesa?.refrescar();
  for (const a of foundry.applications.instances.values()) if (a.element?.classList.contains("cb-investigador") && !a.element.contains(document.activeElement)) a.render();
}
