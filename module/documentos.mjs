import { bajar, icono, ID, RECURSOS, subir } from "./config.mjs";

const RETRATO = { investigador: "act-investigador", pnj: "act-pnj", historia: "act-historia" };

export class CBActor extends Actor {
  static getDefaultArtwork(datos) {
    const src = icono(RETRATO[datos?.type] ?? "act-pnj");
    return { img: src, texture: { src } };
  }

  async _preCreate(datos, opciones, usuario) {
    if (await super._preCreate(datos, opciones, usuario) === false) return false;
    if (this.type !== "investigador") return;
    const foto = this._source.img;
    this.updateSource({
      prototypeToken: { actorLink: true, disposition: 1, displayName: 30, bar1: { attribute: "recursos.fisico" }, bar2: { attribute: "recursos.autocontrol" }, texture: { src: foto } }
    });
  }

  /** Los dos estados del token siguen a los Recursos agotados. */
  _onUpdate(cambios, opciones, usuario) {
    super._onUpdate(cambios, opciones, usuario);
    if (this.type !== "investigador" || game.userId !== usuario || !foundry.utils.hasProperty(cambios, "system.recursos")) return;
    for (const r of ["fisico", "autocontrol"]) {
      const active = this.system.creado && !this.system.recursos[r].value, estado = `${ID}-${r}`;
      if (active !== this.statuses.has(estado)) this.toggleStatusEffect(estado, { active });
    }
  }

  getRollData() {
    if (this.type !== "investigador") return { ...this.system };
    return Object.fromEntries(Object.entries(this.system.recursos).map(([k, r]) => [k, r.value]));
  }

  get efectos() { return this.items.filter(i => i.type === "efecto"); }

  perder(recurso) { return this.update({ [`system.recursos.${recurso}.value`]: bajar(this.system.recursos[recurso].value) }); }

  /** Hasta dónde se puede recuperar un Recurso: el Tamaño asignado al crear el PJ, o d8 si la mesa lo prefiere. */
  tope(recurso) { return game.settings.get(ID, "superarInicial") ? 8 : this.system.recursos[recurso].max; }
  recuperar(recurso) { return this.update({ [`system.recursos.${recurso}.value`]: subir(this.system.recursos[recurso].value, this.tope(recurso)) }); }
  recuperable(recurso) { return this.system.recursos[recurso].value < this.tope(recurso); }

  /** Cambia un campo de una de las listas de system sin perder el resto. */
  cambiarEnLista(ruta, i, datos) {
    const l = foundry.utils.deepClone(foundry.utils.getProperty(this._source, ruta));
    if (l[i] === undefined) return;
    l[i] = typeof datos === "object" ? { ...l[i], ...datos } : datos;
    return this.update({ [ruta]: l });
  }

  async anadirEfecto({ nombre, ambito = "", condicional = true, siguiente = false, origen = "", descripcion = "" }) {
    const [e] = await this.createEmbeddedDocuments("Item", [{ name: nombre, type: "efecto", img: icono("efecto"), system: { ambito, condicional, siguiente, origen, descripcion } }]);
    return e;
  }

  /** Aplica un rol: descripción, preguntas y los dos Objetos entre los que elegir. */
  async ponerRol(rol) {
    const s = rol.system.toObject();
    const generico = !this.img || this.img === icono(RETRATO.investigador) || this.img.includes("/iconos/rol-");
    return this.update({
      ...(generico ? { img: rol.img, "prototypeToken.texture.src": rol.img } : {}),
      "system.historia": s.historia, "system.rol": { nombre: rol.name, descripcion: s.descripcion, marcado: false },
      "system.objeto": { nombre: "", opciones: s.objetos, marcado: false, perdido: false }, "system.preguntas": s.preguntas
    });
  }
}

export class CBItem extends Item {
  static getDefaultArtwork(datos) { return { img: icono({ rol: "rol", objeto: "objeto", pista: "pista", reaccion: "reaccion", localizacion: "localizacion", efecto: "efecto" }[datos?.type] ?? "objeto") }; }
}

/** Los PJs de la partida: los que lleva algún jugador o, si no hay ninguno, todos. */
export function pjs() {
  const todos = game.actors.filter(a => a.type === "investigador");
  const conJugador = todos.filter(a => a.hasPlayerOwner);
  return conJugador.length ? conJugador : todos;
}
export function miPJ() {
  const t = canvas?.tokens?.controlled?.find(t => t.actor?.type === "investigador" && t.actor.isOwner);
  return t?.actor ?? (game.user.character?.type === "investigador" ? game.user.character : null) ?? (game.user.isGM ? null : pjs().find(a => a.isOwner)) ?? null;
}
export const nombreRecurso = k => RECURSOS[k]?.nombre ?? k;
