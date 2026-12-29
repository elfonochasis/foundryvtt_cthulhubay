/** Chequeos: diálogo, tirada, consecuencias en las tablas y botones de las tarjetas de chat. */
import { GENERICAS, ID, RECURSOS, RUTA, TABLAS } from "./config.mjs";
import { nombreRecurso, pjs } from "./documentos.mjs";
import { DJ, comoDJ, crearTarjeta, hayTension, historiaActiva, leer, nota, pedir, pistasPorDescubrir, repintar } from "./mesa.mjs";

const { DialogV2 } = foundry.applications.api;
/** Avisa y no devuelve nada, para que quien llama sepa que no se ha hecho. */
const avisar = t => { ui.notifications.warn(t); };
const pintar = (t, d) => foundry.applications.handlebars.renderTemplate(`${RUTA}/templates/${t}.hbs`, d);
export const dialogo = (titulo, content, buttons, { icon = "fa-solid fa-dice-d6", ancho = 460, render } = {}) =>
  DialogV2.wait({ classes: [ID, "cb-dialogo"], window: { title: titulo, icon }, position: { width: ancho }, content, buttons, rejectClose: false, render });
const elegidos = (form, n) => [...form.querySelectorAll(`[name="${n}"]:checked`)].map(x => x.value);

/** Ventajas y Desventajas se anulan, y nunca cuenta más de una (págs. 5 y 6). */
export const modoFinal = (v, d) => (v && d) || (!v && !d) ? "normal" : v ? "ventaja" : "desventaja";
const formula = (dado, modo) => (modo === "ventaja" ? `2d${dado}kh` : modo === "desventaja" ? `2d${dado}kl` : `1d${dado}`);
const afecta = (ambito, recurso, investiga) => ambito === "todos" || ambito === recurso || (ambito === "investigacion" && investiga);

/** Todo lo que puede dar Ventaja o Desventaja a un Chequeo. */
export function modificadores(actor, recurso, { investiga = false, epilogo = false, desventaja = false, ventaja = false, motivo = "", pregunta = null } = {}) {
  const s = actor.system, m = leer(), l = [];
  if (ventaja) l.push({ id: "fija-v", modo: "ventaja", nombre: motivo || "Ventaja", fijo: true });
  if (desventaja) l.push({ id: "fija-d", modo: "desventaja", nombre: motivo || "Desventaja", fijo: true });
  if (!s.rol.marcado && s.rol.nombre) l.push({ id: "rol", modo: "ventaja", nombre: `Marcar tu rol: ${s.rol.nombre}`, pista: "Una vez por Historia" });
  if (!s.objeto.marcado && !s.objeto.perdido && s.objeto.nombre) l.push({ id: "objeto", modo: "ventaja", nombre: `Marcar tu Objeto: ${s.objeto.nombre}`, pista: "Una vez por sesión" });
  s.preguntas.forEach((q, i) => {
    if (i === pregunta || q.accion || !q.modo || (q.unaVez && q.usada) || (q.epilogo && !epilogo) || !afecta(q.ambito, recurso, investiga)) return;
    l.push({ id: `pregunta-${i}`, modo: q.modo, nombre: q.efecto, pista: `Pregunta ${i + 1}` });
  });
  for (const e of actor.efectos) {
    if (!afecta(e.system.ambito, recurso, investiga)) continue;
    l.push({ id: `efecto-${e.id}`, modo: "desventaja", nombre: e.name, pista: e.system.condicional ? "Solo si te afecta aquí" : "", marcado: true, fijo: !e.system.condicional });
  }
  if (investiga && hayTension(m)) l.push({ id: "tension", modo: "desventaja", nombre: "Aumenta la tensión", pista: "Pág. 18", fijo: true });
  if (epilogo && m.epilogo?.sabotajes.some(x => x.a === actor.id && x.recurso === recurso)) l.push({ id: "sabotaje", modo: "desventaja", nombre: "Un compañero te da Desventaja", fijo: true });
  return l;
}

/** Abre el diálogo del Chequeo (o tira directamente con rapido) y resuelve. */
export async function abrirChequeo(actor, recurso, op = {}) {
  if (!actor?.isOwner) return avisar("Ese PJ no es tuyo.");
  const r = actor.system.recursos[recurso], info = RECURSOS[recurso];
  const epilogo = !!op.epilogo, investiga = !epilogo && (op.investiga ?? info.investiga);
  if (!actor.system.creado) return avisar("Antes hay que repartir los dados del PJ.");
  if (!r.value) {
    if (epilogo) { // Un Recurso a 0 se considera un fracaso.
      await crearTarjeta("chequeo", datosTarjeta(actor, recurso, { dado: 0, exito: false, epilogo, razones: ["Recurso agotado"] }), { actor });
      return pedir("epilogo", { actor: actor.id, recurso, exito: false });
    }
    return avisar(`${info.nombre} está a 0: hace falta una escena de recuperación.`);
  }
  if (investiga && actor.system.bloqueo) return avisar(`Con ${nombreRecurso(actor.system.bloqueo)} a 0 no puedes recoger Pistas hasta recuperar al menos un Tamaño.`);

  const mods = modificadores(actor, recurso, { ...op, investiga, epilogo });
  let marcados = mods.filter(m => m.fijo).map(m => m.id), motivo = op.motivo ?? "";
  if (!op.rapido) {
    const content = await pintar("dialogo-chequeo", { actor, recurso, info, dado: r.value, epilogo, investiga, motivo, grupos: [
      { titulo: "Ventaja", mods: mods.filter(m => m.modo === "ventaja") }, { titulo: "Desventaja", mods: mods.filter(m => m.modo === "desventaja") }] });
    const fd = await dialogo(`Chequeo de ${info.nombre.toLowerCase()}`, content, [{
      action: "tirar", label: "Tirar", icon: "fa-solid fa-dice-d6", default: true,
      callback: (_e, b) => ({ mods: elegidos(b.form, "mod"), v: b.form.elements.ventaja.checked, d: b.form.elements.desventaja.checked, motivo: b.form.elements.motivo.value.trim() })
    }], {
      render: (_e, d) => {
        const form = (d.element ?? d).querySelector("form"), aviso = form.querySelector("[data-modo]");
        const ver = () => {
          const on = [...form.querySelectorAll("input:checked")].map(x => x.dataset.modo);
          const modo = modoFinal(on.includes("ventaja"), on.includes("desventaja"));
          aviso.dataset.modo = modo;
          aviso.textContent = { normal: on.length > 1 && on.includes("ventaja") && on.includes("desventaja") ? `Se anulan: 1d${r.value}` : `1d${r.value}`, ventaja: `2d${r.value}, te quedas el mejor`, desventaja: `2d${r.value}, te quedas el peor` }[modo];
        };
        form.addEventListener("change", ver);
        ver();
      }
    });
    if (!fd) return;
    marcados = [...new Set([...marcados, ...fd.mods])];
    motivo = fd.motivo;
    if (fd.v) mods.push({ id: "mesa-v", modo: "ventaja", nombre: "Ventaja de la mesa" });
    if (fd.d) mods.push({ id: "mesa-d", modo: "desventaja", nombre: "Desventaja de la mesa" });
    if (fd.v) marcados.push("mesa-v");
    if (fd.d) marcados.push("mesa-d");
  }
  return tirarChequeo(actor, recurso, { mods: mods.filter(m => marcados.includes(m.id)), motivo, investiga, epilogo, pregunta: op.pregunta ?? null });
}

const datosTarjeta = (actor, recurso, d) => ({
  actor: actor.id, nombre: actor.name, recurso, recursoNombre: RECURSOS[recurso].nombre, dados: [], total: 0, modo: "normal", razones: [], motivo: "",
  investiga: false, epilogo: false, tabla: null, resultado: null, hechos: [], ...d
});

export async function tirarChequeo(actor, recurso, { mods = [], motivo = "", investiga = false, epilogo = false, pregunta = null } = {}) {
  const dado = actor.system.recursos[recurso].value;
  const modo = modoFinal(mods.some(m => m.modo === "ventaja"), mods.some(m => m.modo === "desventaja"));
  const roll = await new Roll(formula(dado, modo)).evaluate();
  const exito = roll.total > 2;

  // Lo gastado: marcas de rol y Objeto, preguntas de un solo uso y efectos que solo valían para esta tirada.
  const cambios = {}, preguntas = foundry.utils.deepClone(actor.system.toObject().preguntas);
  if (mods.some(m => m.id === "rol")) cambios["system.rol.marcado"] = true;
  if (mods.some(m => m.id === "objeto")) cambios["system.objeto.marcado"] = true;
  const usadas = [pregunta, ...mods.filter(m => m.id.startsWith("pregunta-")).map(m => Number(m.id.slice(9)))].filter(i => i !== null && preguntas[i]?.unaVez);
  if (usadas.length) { for (const i of usadas) preguntas[i].usada = true; cambios["system.preguntas"] = preguntas; }
  const pierde = !exito && !epilogo;
  const antes = dado;
  if (Object.keys(cambios).length) await actor.update(cambios);
  if (pierde) await actor.perder(recurso);
  const gastados = actor.efectos.filter(e => e.system.siguiente && afecta(e.system.ambito, recurso, investiga)).map(e => e.id);
  if (gastados.length) await actor.deleteEmbeddedDocuments("Item", gastados);

  const tipoTabla = pierde ? { fisico: "heridas", autocontrol: "conmocion" }[recurso] : null;
  const mensaje = await crearTarjeta("chequeo", datosTarjeta(actor, recurso, {
    dado, dados: roll.dice[0].results.map(x => ({ n: x.result, fuera: !!x.discarded })), total: roll.total, modo, exito, motivo, investiga, epilogo,
    razones: mods.map(m => m.nombre).filter(n => n !== motivo), queda: actor.system.recursos[recurso].value, antes, tabla: tipoTabla ? verTabla(tipoTabla) : null
  }), { actor, rolls: [roll] });
  if (epilogo) await pedir("epilogo", { actor: actor.id, recurso, exito });
  else if (!exito) await pedir("fallo");
  return mensaje;
}

/** La tabla de la Historia activa, si trae una propia, o la del manual. */
export function verTabla(tipo) {
  const propia = historiaActiva()?.system.tablas[tipo] ?? [];
  return { tipo, nombre: propia.length ? `${TABLAS[tipo].nombre} de esta Historia` : TABLAS[tipo].nombre, filas: (propia.length ? propia : TABLAS[tipo].filas).map((f, i) => ({ n: i + 1, texto: f.texto, accion: f.accion })) };
}
/** Tarjeta suelta con la tabla (pregunta de Erik, o para el DJ). */
export const lanzarTabla = (actor, tipo) => crearTarjeta("chequeo", datosTarjeta(actor, tipo === "heridas" ? "fisico" : "autocontrol", { suelta: true, tabla: verTabla(tipo) }), { actor });

/* ---------- Consecuencias de las tablas ---------- */

const boton = (cb, texto, para = "pj", extra = {}) => ({ cb, texto, para, ...extra });
const PIDE_PISTA = boton("darPista", "Entregar una Pista", "dj");
const REACCION = boton("reaccion", "Activar Reacción", "dj");
const ELIMINAR = boton("borrarPista", "Eliminar una Pista sin descubrir", "dj");
const conDado = (a, quitar = []) => Object.keys(RECURSOS).filter(r => a.system.recursos[r].value && !quitar.includes(r));

/** Lo que ocurre al salir cada resultado: cambia la ficha y devuelve qué se ha hecho y qué falta por decidir. */
const APLICAR = {
  "": async () => ({}),
  claridad: async a => { await a.anadirEfecto({ nombre: "Pierdes claridad", ambito: "investigacion", condicional: false, siguiente: true, origen: "Tabla de Heridas", descripcion: "<p>Desventaja cuando busques la siguiente Pista.</p>" }); return { hecho: "Desventaja al buscar la siguiente Pista." }; },
  conmocionado: async (a, d) => { await devolver(a, d); await a.perder("autocontrol"); return { hecho: "Pierde Autocontrol en lugar de Físico." }; },
  objeto: async a => { await a.update({ "system.objeto.perdido": true }); return { hecho: "El Objeto se ha perdido." }; },
  transformacion: async a => ({ botones: conDado(a).map(r => boton("cambiarPorPista", `Perder ${nombreRecurso(r)}`, "pj", { r })) }),
  pnj: async (a, d) => { await devolver(a, d); return { hecho: "No pierde el Tamaño: le ocurre a un PNJ." }; },
  grave: async a => { await a.anadirEfecto({ nombre: "Herida grave", ambito: "fisico", origen: "Tabla de Heridas", descripcion: "<p>Desventaja en los Chequeos de físico en los que la herida te dificulte de alguna manera.</p>" }); return { hecho: "Efecto apuntado en la hoja: decide cómo y qué." }; },
  huir: async () => ({ botones: [ELIMINAR, REACCION] }),
  suenos: async a => ({ botones: a.system.recursos.fisico.value ? [boton("cambiarPorPista", "Perder Físico para encontrar una Pista", "pj", { r: "fisico" })] : [] }),
  tenso: async (a, d) => { await devolver(a, d); await a.perder("voz"); return { hecho: "Pierde Voz en lugar de Autocontrol." }; },
  negacion: async a => {
    const mias = leer().pistas.filter(p => p.soloDe === a.id && !p.tachada);
    return { botones: mias.length ? mias.map(p => boton("tacharPropia", `Tachar «${p.nombre}»`, "pj", { id: p.id })) : [ELIMINAR] };
  },
  paralisis: async () => ({ botones: [REACCION] }),
  fobiaDJ: async a => ({ ...(await fobia(a)), botones: [ELIMINAR, REACCION] }),
  vision: async () => ({ botones: [boton("vision", "Chequeo de autocontrol para una Pista")] }),
  irritable: async a => { await a.perder("voz"); return { hecho: "Pierde un Tamaño de Voz." }; },
  oracion: async a => ({ botones: a.recuperable("autocontrol") ? conDado(a, ["fisico", "autocontrol"]).map(r => boton("orar", `Perder ${nombreRecurso(r)} y recuperar Autocontrol`, "pj", { r })) : [] }),
  fobia
};
async function fobia(a) {
  await a.anadirEfecto({ nombre: "Fobia", ambito: "todos", origen: "Tabla de conmoción", descripcion: "<p>El origen del suceso te genera terror: Desventaja en todos los Chequeos relacionados.</p>" });
  return { hecho: "Fobia apuntada en la hoja: escribe qué la causó." };
}
/** Devuelve el Tamaño que se acababa de perder en el Chequeo. */
const devolver = (a, d) => (d.suelta || !d.antes ? null : a.update({ [`system.recursos.${d.recurso}.value`]: d.antes }));

async function aplicarResultado(mensaje, n, tirado, rolls = []) {
  const d = mensaje.flags[ID].datos, a = game.actors.get(d.actor), fila = d.tabla.filas[n - 1];
  if (!a || !fila || d.resultado) return;
  const r = await (APLICAR[fila.accion] ?? APLICAR[""])(a, d);
  if (rolls.length) await mensaje.update({ rolls: [...mensaje.rolls, ...rolls] });
  await repintar(mensaje, { resultado: { n, texto: fila.texto, tirado }, hechos: r.hecho ? [r.hecho] : [], botones: r.botones ?? [], queda: a.system.recursos[d.recurso].value });
}
const cerrar = (mensaje, hecho) => { const d = mensaje.flags[ID].datos; return repintar(mensaje, { hechos: [...(d.hechos ?? []), hecho], botones: [] }); };

/* ---------- Pistas y Reacciones (DJ) ---------- */

/** El DJ elige qué Pista entrega; el jugador escogerá después una de las tres respuestas. */
export async function entregarPista(actorId = "") {
  const historia = historiaActiva(), m = leer();
  const pistas = pistasPorDescubrir(historia, m).map(p => ({ id: p.id, nombre: p.name, ...p.system.toObject(), cerrada: p.system.desde > m.halladas }));
  const lista = pjs(), destino = actorId || lista[0]?.id || "";
  const content = await pintar("dialogo-pista", { pistas, historia: historia?.name, nota: historia?.system.notaPistas, pjs: lista.map(a => ({ id: a.id, nombre: a.name, sel: a.id === destino })), halladas: m.halladas });
  const leerForm = (_e, b) => ({ id: b.form.elements.pista?.value, actor: b.form.elements.actor?.value ?? "", propia: b.form.elements.propia.value.trim() });
  const fd = await dialogo("Entregar una Pista", content, [
    { action: "dar", label: "Entregar", icon: "fa-solid fa-magnifying-glass", default: true, callback: leerForm },
    { action: "azar", label: "Al azar", icon: "fa-solid fa-shuffle", callback: (e, b) => ({ ...leerForm(e, b), id: "azar", propia: "" }) }
  ], { icon: "fa-solid fa-magnifying-glass", ancho: 560, render: filtrar });
  if (!fd) return false;
  const actor = game.actors.get(fd.actor);
  if (fd.propia) return comoDJ(async () => {
    await DJ.apuntarPista({ nombre: fd.propia, de: fd.actor });
    await nota("Una Pista", fd.propia, { actor });
  });
  const abiertas = pistas.filter(p => !p.cerrada);
  const p = fd.id === "azar" ? abiertas[Math.floor(Math.random() * abiertas.length)] : pistas.find(p => p.id === fd.id);
  if (!p) { ui.notifications.warn("Elige una Pista o escribe una propia."); return false; }
  await crearTarjeta("pista", { ref: p.id, nombre: p.nombre, pregunta: p.pregunta, opciones: p.opciones, chequeo: p.chequeo, chequeoNombre: nombreRecurso(p.chequeo), actor: fd.actor, actorNombre: actor?.name ?? "", elegida: null }, { actor, alias: actor?.name ?? "Una Pista" });
  return true;
}

export async function borrarPista() {
  const pistas = pistasPorDescubrir(historiaActiva());
  if (!pistas.length) { ui.notifications.warn("No quedan Pistas sin descubrir en la Historia activa."); return false; }
  const content = await pintar("dialogo-pista", { borrar: true, pistas: pistas.map(p => ({ id: p.id, nombre: p.name, ...p.system.toObject() })) });
  const id = await dialogo("Eliminar una Pista sin descubrir", content, [
    { action: "borrar", label: "Eliminar", icon: "fa-solid fa-eraser", default: true, callback: (_e, b) => b.form.elements.pista?.value },
    { action: "azar", label: "Al azar", icon: "fa-solid fa-shuffle", callback: () => pistas[Math.floor(Math.random() * pistas.length)].id }
  ], { icon: "fa-solid fa-eraser", ancho: 560, render: filtrar });
  return id ? comoDJ(() => DJ.borrarSinDescubrir(id)) : false;
}

const MECANICAS = { "": "Lo que diga la Reacción", fisico: "Chequeo de físico", autocontrol: "Chequeo de autocontrol", linternas: "Chequeo de linternas", voz: "Chequeo de voz", tamano: "Perder un Tamaño de dado", desventaja: "Desventaja en un Recurso", borrar: "Borrar una Pista sin descubrir" };

export async function activarReaccion(actorId = "") {
  const historia = historiaActiva(), m = leer(), lista = pjs();
  const propias = (historia?.items.filter(i => i.type === "reaccion") ?? []).sort((a, b) => a.sort - b.sort)
    .map(r => ({ id: r.id, texto: r.system.texto, usada: m.reacciones.includes(r.id) })).sort((a, b) => a.usada - b.usada);
  const genericas = GENERICAS.map((texto, i) => ({ id: `g${i}`, texto, cerrada: i === 7 && (m.avanceReaccion || m.reloj >= 3) }));
  const destino = actorId || lista[0]?.id || "";
  const content = await pintar("dialogo-reaccion", { historia: historia?.name, propias, genericas, mecanicas: MECANICAS, recursos: RECURSOS, pjs: lista.map(a => ({ id: a.id, nombre: a.name, sel: a.id === destino })) });
  const leerForm = (_e, b) => { const f = b.form.elements; return { id: f.reaccion?.value, propia: f.propia.value.trim(), actor: f.actor?.value ?? "", mecanica: f.mecanica.value, recurso: f.recurso.value }; };
  const fd = await dialogo("Activar una Reacción", content, [
    { action: "dar", label: "Activar", icon: "fa-solid fa-bolt", default: true, callback: leerForm },
    { action: "azar", label: "Al azar", icon: "fa-solid fa-shuffle", callback: (e, b) => ({ ...leerForm(e, b), id: "azar", propia: "" }) }
  ], { icon: "fa-solid fa-bolt", ancho: 560, render: filtrar });
  if (!fd) return false;
  let id = fd.id;
  if (id === "azar") {
    const libres = propias.filter(r => !r.usada), monton = libres.length ? libres : genericas.filter(g => !g.cerrada);
    id = monton[Math.floor(Math.random() * monton.length)].id;
  }
  if (!fd.propia && id === "g7") return comoDJ(() => DJ.relojPorReaccion());
  const item = fd.propia ? null : historia?.items.get(id);
  const texto = fd.propia || item?.system.texto || GENERICAS[Number(id?.slice(1))];
  if (!texto) { ui.notifications.warn("Elige una Reacción o escribe una propia."); return false; }

  const s = item && !fd.mecanica ? item.system.toObject() : { chequeo: "", voluntario: false, desventaja: false, pierdeObjeto: false, borraPista: false, efecto: "" };
  const botones = [];
  if (fd.mecanica in RECURSOS) s.chequeo = fd.mecanica;
  if (s.chequeo) botones.push(boton("chequeoReaccion", `Chequeo de ${nombreRecurso(s.chequeo).toLowerCase()}${s.desventaja ? " con Desventaja" : ""}`, "pj", { r: s.chequeo, d: s.desventaja ? 1 : "" }));
  if (s.pierdeObjeto) botones.push(boton("perderObjeto", "Perder el Objeto"));
  if (fd.mecanica === "tamano") botones.push(boton("perderTamano", `Perder un Tamaño de ${nombreRecurso(fd.recurso)}`, "pj", { r: fd.recurso }));
  if (s.efecto || fd.mecanica === "desventaja") botones.push(boton("apuntarEfecto", `Desventaja en ${nombreRecurso(s.efecto || fd.recurso)}`, "pj", { r: s.efecto || fd.recurso, c: s.efecto ? "" : 1 }));
  if (s.borraPista || fd.mecanica === "borrar") botones.push(ELIMINAR);
  const actor = game.actors.get(fd.actor);
  await crearTarjeta("reaccion", { texto, actor: fd.actor, actorNombre: actor?.name ?? "", voluntario: s.voluntario, botones, hechos: [] }, { actor, alias: "Reacción" });
  if (item) await comoDJ(() => DJ.reaccionUsada(item.id));
  return true;
}

/** Buscador de los diálogos del DJ. */
function filtrar(_e, d) {
  const form = (d.element ?? d).querySelector("form"), caja = form.querySelector("[data-buscar]");
  const llano = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  caja?.addEventListener("input", () => { const q = llano(caja.value); for (const f of form.querySelectorAll("[data-fila]")) f.hidden = !llano(f.textContent).includes(q); });
  caja?.addEventListener("keydown", e => { if (e.key === "Enter") e.preventDefault(); });
}

/* ---------- Preguntas con acción propia ---------- */

const elegirPJ = async (actor, titulo, texto, extra = "") => {
  const otros = pjs().filter(a => a !== actor);
  if (!otros.length) { ui.notifications.warn("No hay otros PJs en la partida."); return null; }
  const opciones = otros.map(a => `<option value="${a.id}">${foundry.utils.escapeHTML(a.name)}</option>`).join("");
  return dialogo(titulo, `<p>${foundry.utils.escapeHTML(texto)}</p><label class="cb-campo"><span>PJ</span><select name="pj">${opciones}</select></label>${extra}`,
    [{ action: "si", label: "Aceptar", icon: "fa-solid fa-check", default: true, callback: (_e, b) => ({ pj: b.form.elements.pj.value, recurso: b.form.elements.recurso?.value }) }], { icon: "fa-solid fa-user-group" });
};

export async function usarPregunta(actor, i, { rapido = false } = {}) {
  const q = actor.system.preguntas[i];
  if (!q) return;
  if (q.unaVez && q.usada) return avisar("Ya la has usado en esta Historia.");
  const gastar = () => (q.unaVez ? actor.cambiarEnLista("system.preguntas", i, { usada: true }) : null);
  switch (q.accion) {
    case "pista": return abrirChequeo(actor, q.ambito, { investiga: true, ventaja: q.modo === "ventaja", desventaja: q.modo === "desventaja", motivo: q.efecto, pregunta: i, rapido });
    case "perder": {
      if (actor.system.bloqueo) return avisar("No puedes recoger Pistas hasta recuperar al menos un Tamaño.");
      if (!actor.system.recursos[q.ambito]?.value) return avisar(`No te queda ${nombreRecurso(q.ambito)} que perder.`);
      await actor.perder(q.ambito);
      await gastar();
      return nota(actor.name, q.efecto, { actor, detalle: `${nombreRecurso(q.ambito)} baja un Tamaño.`, botones: [PIDE_PISTA] });
    }
    case "sanar": { const r = await elegirPJ(actor, "Curar a otro PJ", q.efecto); return r && pedir("sanar", { actor: actor.id, objetivo: r.pj }); }
    case "recuperar": return abrirRecuperacion(actor);
    case "conmocion": return lanzarTabla(actor, "conmocion");
    case "sabotaje": {
      if (leer().fase !== "epilogo") return avisar("Solo se puede durante el Epílogo.");
      const r = await elegirPJ(actor, "Desventaja en el Epílogo", q.efecto, `<label class="cb-campo"><span>Chequeo</span><select name="recurso"><option value="autocontrol">Autocontrol</option><option value="fisico">Físico</option></select></label>`);
      return r && pedir("sabotaje", { actor: actor.id, pregunta: i, objetivo: r.pj, recurso: r.recurso });
    }
    default: {
      const r = q.ambito in RECURSOS ? q.ambito : "linternas";
      return abrirChequeo(actor, r);
    }
  }
}

export async function abrirRecuperacion(actor) {
  if (!actor?.isOwner) return avisar("Ese PJ no es tuyo.");
  const m = leer(), barato = actor.system.preguntas.some(q => q.accion === "recuperar");
  const content = await pintar("dialogo-recuperacion", {
    actor, pr: m.pr, reloj: m.reloj, barato, efectos: actor.efectos.map(e => ({ id: e.id, nombre: e.name, origen: e.system.origen })),
    recursos: Object.entries(RECURSOS).map(([k, r]) => ({ k, nombre: r.nombre, dado: actor.system.recursos[k].value, puede: actor.recuperable(k), max: Math.max(0, [0, 4, 6, 8].indexOf(actor.tope(k)) - [0, 4, 6, 8].indexOf(actor.system.recursos[k].value)) }))
  });
  const fd = await dialogo("Escena de recuperación", content, [{
    action: "si", label: "Jugar la escena", icon: "fa-solid fa-mug-hot", default: true, callback: (_e, b) => {
      const f = b.form, recursos = Object.keys(RECURSOS).flatMap(k => Array(Number(f.elements[`r-${k}`]?.value) || 0).fill(k));
      return { recursos, efectos: elegidos(f, "efecto"), relato: f.elements.relato.value.trim(), barato: !!f.elements.barato?.checked };
    }
  }], {
    icon: "fa-solid fa-mug-hot", ancho: 520,
    render: (_e, d) => {
      const form = (d.element ?? d).querySelector("form"), caja = form.querySelector("[data-coste]"), ok = form.querySelector("[data-action=si]");
      const ver = () => {
        const autoc = Number(form.elements["r-autocontrol"]?.value) || 0;
        if (form.elements.barato) { form.elements.barato.disabled = !autoc; if (!autoc) form.elements.barato.checked = false; }
        const n = Object.keys(RECURSOS).reduce((s, k) => s + (Number(form.elements[`r-${k}`]?.value) || 0), 0) + elegidos(form, "efecto").length;
        const coste = n * 3 - (form.elements.barato?.checked ? 1 : 0);
        caja.textContent = `${coste} de ${m.pr} PR`;
        caja.classList.toggle("falta", coste > m.pr);
        if (ok) ok.disabled = !n || coste > m.pr;
      };
      form.addEventListener("input", ver);
      form.addEventListener("change", ver);
      ver();
    }
  });
  if (fd) return pedir("recuperar", { actor: actor.id, ...fd });
}

/* ---------- Botones de las tarjetas ---------- */

const BOTONES = {
  async tirarTabla(msg) {
    const roll = await new Roll(`1d${msg.flags[ID].datos.tabla.filas.length}`).evaluate();
    if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
    return aplicarResultado(msg, roll.total, true, [roll]);
  },
  elegirResultado: (msg, b) => aplicarResultado(msg, Number(b.dataset.n), false),
  async cambiarPorPista(msg, b, a) {
    if (!a.system.recursos[b.dataset.r].value) return;
    await a.perder(b.dataset.r);
    const d = msg.flags[ID].datos;
    await repintar(msg, { hechos: [...d.hechos, `Pierde un Tamaño de ${nombreRecurso(b.dataset.r)} para obtener una Pista.`], botones: [PIDE_PISTA], queda: a.system.recursos[d.recurso]?.value });
  },
  async orar(msg, b, a) {
    await a.perder(b.dataset.r);
    await a.recuperar("autocontrol");
    await cerrar(msg, `Pierde ${nombreRecurso(b.dataset.r)} y recupera un Tamaño de Autocontrol.`);
  },
  async tacharPropia(msg, b, a) { if (await pedir("tacharPropia", { id: b.dataset.id, actor: a.id })) await cerrar(msg, "La Pista que solo tú conocías queda tachada."); },
  async vision(msg, _b, a) { if (await abrirChequeo(a, "autocontrol", { investiga: true, motivo: "Visión mística" })) await cerrar(msg, "Chequeo hecho."); },
  chequeoReaccion: (_msg, b, a, ev) => abrirChequeo(a, b.dataset.r, { desventaja: !!b.dataset.d, motivo: "Reacción", investiga: false, rapido: ev.shiftKey }),
  chequeoPista: (_msg, b, a, ev) => abrirChequeo(a, b.dataset.r, { investiga: false, motivo: "Pista", rapido: ev.shiftKey }),
  async perderObjeto(_msg, _b, a) { await a.update({ "system.objeto.perdido": true }); await nota(a.name, `Pierde su Objeto${a.system.objeto.nombre ? `: ${a.system.objeto.nombre}` : ""}.`, { actor: a }); },
  async perderTamano(_msg, b, a) { await a.perder(b.dataset.r); await nota(a.name, `Pierde un Tamaño de ${nombreRecurso(b.dataset.r)}.`, { actor: a }); },
  async apuntarEfecto(msg, b, a) {
    await a.anadirEfecto({ nombre: `Desventaja en ${nombreRecurso(b.dataset.r)}`, ambito: b.dataset.r, condicional: !!b.dataset.c, origen: "Reacción", descripcion: `<p>${foundry.utils.escapeHTML(msg.flags[ID].datos.texto)}</p>` });
    await nota(a.name, `Sufre Desventaja en ${nombreRecurso(b.dataset.r)}.`, { actor: a });
  },
  opcion: (msg, b) => pedir("elegirPista", { mensaje: msg.id, opcion: Number(b.dataset.n) }),
  // Solo para el DJ
  darPista: async (msg, b) => { if (await entregarPista(msg.flags[ID].datos.actor)) await consumir(msg, b); },
  reaccion: async (msg, b) => { if (await activarReaccion(msg.flags[ID].datos.actor)) await consumir(msg, b); },
  borrarPista: async (msg, b) => { if (await borrarPista()) await consumir(msg, b); },
  mesa: () => game.cthulhubay.abrirMesa()
};
const SOLO_DJ = ["darPista", "reaccion", "borrarPista"];
const SIN_PJ = [...SOLO_DJ, "mesa", "opcion"];
const DE_TABLA = ["tirarTabla", "elegirResultado", "cambiarPorPista", "orar", "tacharPropia", "vision"];
/** Un botón usado desaparece; los que salen de una tabla son alternativas, así que se van todos. */
const consumir = (msg, b) => repintar(msg, b.dataset.alternativa ? { botones: [] } : { usados: [...(msg.flags[ID].datos.usados ?? []), b.dataset.cb] });

/** Prepara una tarjeta recién pintada: quita lo que no corresponde a este usuario y conecta los botones. */
export function prepararMensaje(mensaje, html) {
  const f = mensaje.flags?.[ID];
  if (!f) return;
  const raiz = html instanceof HTMLElement ? html : html[0];
  raiz.classList.add("cb-mensaje");
  const actor = game.actors.get(f.datos.actor), usados = f.datos.usados ?? [];
  const mio = game.user.isGM || !!actor?.isOwner;
  for (const b of raiz.querySelectorAll("[data-cb]")) {
    const cb = b.dataset.cb;
    if ((SOLO_DJ.includes(cb) && !game.user.isGM) || usados.includes(cb)) { b.remove(); continue; }
    if (!SOLO_DJ.includes(cb) && cb !== "mesa" && !mio && !(cb === "opcion" && !actor)) { b.disabled = true; continue; }
    b.addEventListener("click", async ev => {
      ev.preventDefault();
      if (b.disabled) return;
      if (DE_TABLA.includes(cb) && !mensaje.isOwner) return avisar("Esa tirada la hizo otra persona: pídele que pulse ella.");
      if (!SIN_PJ.includes(cb) && !actor) return avisar("Ese PJ ya no existe.");
      b.disabled = true;
      try { await BOTONES[cb](mensaje, b, actor, ev); } finally { if (b.isConnected) b.disabled = false; }
    });
  }
  for (const c of raiz.querySelectorAll("[data-vacio]")) if (!c.querySelector("button")) c.remove();
}

