/** «Cómo empezar» (pág. 21): rol, nombre, reparto de dados, Objeto y preguntas en una sola ventana. */
import { ID, RECURSOS, REPARTO, RUTA } from "./config.mjs";
import { dialogo } from "./chequeo.mjs";
import { historiaActiva, leer } from "./mesa.mjs";
import { t as tr } from "./i18n.mjs";

async function rolesDisponibles() {
  const h = historiaActiva(), propios = h?.items.filter(i => i.type === "rol") ?? [];
  if (propios.length) return propios;
  const todos = await game.packs.get(`${ID}.roles`)?.getDocuments() ?? [];
  const nombre = leer().nombre, suyos = todos.filter(r => r.system.historia === nombre);
  return (suyos.length ? suyos : todos).sort((a, b) => a.system.historia.localeCompare(b.system.historia, "es") || a.name.localeCompare(b.name, "es"));
}

export async function prepararPJ(actor) {
  const s = actor.system, roles = await rolesDisponibles();
  const actual = roles.findIndex(r => r.name === s.rol.nombre);
  const valores = s.creado ? Object.fromEntries(Object.keys(RECURSOS).map(k => [k, s.recursos[k].max])) : Object.fromEntries(Object.keys(RECURSOS).map((k, i) => [k, REPARTO[i]]));
  const datos = {
    nombre: actor.name, recursos: Object.entries(RECURSOS).map(([k, r]) => ({ k, nombre: r.nombre, valor: valores[k] })),
    roles: roles.map((r, i) => ({
      i, id: r.uuid, nombre: r.name, img: r.img, historia: r.system.historia, descripcion: r.system.descripcion, sel: i === Math.max(0, actual),
      objetos: r.system.objetos.map(o => ({ o, sel: i === actual && o === s.objeto.nombre })),
      preguntas: r.system.preguntas.map((q, j) => ({ j, texto: q.texto, efecto: q.efecto, respuesta: i === actual ? s.preguntas[j]?.respuesta ?? "" : "" }))
    }))
  };
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/templates/dialogo-creacion.hbs`, datos);
  const fd = await dialogo(tr("cthulhubay.UI.PrepararPj"), content, [{
    action: "si", label: tr("cthulhubay.UI.Empezar"), icon: "fa-solid fa-check", default: true,
    callback: (_e, b) => {
      const f = b.form, i = Number(f.elements.rol?.value ?? -1), bloque = f.querySelector(`[data-rol="${i}"]`);
      return {
        i, nombre: f.elements.nombre.value.trim(), dados: Object.fromEntries(Object.keys(RECURSOS).map(k => [k, Number(f.elements[`d-${k}`].value)])),
        objeto: bloque?.querySelector("input[type=radio]:checked")?.value ?? "", respuestas: [...(bloque?.querySelectorAll("textarea") ?? [])].map(t => t.value.trim())
      };
    }
  }], {
    icon: "fa-solid fa-user-pen", ancho: 620,
    render: (_e, d) => {
      const form = (d.element ?? d).querySelector("form"), dados = [...form.querySelectorAll("[data-dado]")];
      const ver = () => { const i = form.elements.rol?.value; for (const b of form.querySelectorAll("[data-rol]")) b.hidden = b.dataset.rol !== i; };
      form.addEventListener("change", ev => {
        if (ev.target.name === "rol") return ver();
        if (!("dado" in ev.target.dataset)) return;
        // Los cuatro dados son siempre d8, d6, d6 y d4: al elegir uno, se cambia por el del Recurso que lo tenía.
        const sobra = [...REPARTO];
        for (const x of dados) { const i = sobra.indexOf(Number(x.value)); if (i >= 0) sobra.splice(i, 1); }
        const otro = dados.find(x => x !== ev.target && x.value === ev.target.value);
        if (sobra.length && otro) otro.value = String(sobra[0]);
      });
      ver();
    }
  });
  if (!fd) return;
  const rol = roles[fd.i];
  if (rol && (rol.name !== s.rol.nombre || rol.system.historia !== s.historia)) await actor.ponerRol(rol);
  const preguntas = actor.system.toObject().preguntas.map((q, i) => ({ ...q, respuesta: fd.respuestas[i] ?? q.respuesta }));
  await actor.update({
    ...(fd.nombre ? { name: fd.nombre, "prototypeToken.name": fd.nombre } : {}), "system.preguntas": preguntas, "system.objeto.nombre": fd.objeto || actor.system.objeto.nombre,
    "system.recursos": Object.fromEntries(Object.entries(fd.dados).map(([k, v]) => [k, { value: v, max: v }])),
    ...(actor.system.jugador || game.user.isGM ? {} : { "system.jugador": game.user.name })
  });
}
