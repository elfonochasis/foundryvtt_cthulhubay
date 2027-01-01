/** Chequeos: diálogo, tirada, consecuencias en las tablas y botones de las tarjetas de chat. */
import { GENERICAS, ID, RECURSOS, RUTA, TABLAS } from "./config.mjs";
import { nombreRecurso, pjs } from "./documentos.mjs";
import { DJ, comoDJ, crearTarjeta, hayTension, historiaActiva, leer, nota, pedir, pistasPorDescubrir, repintar } from "./mesa.mjs";
import { t as tr, registraDatos, D } from "./i18n.mjs";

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
  if (ventaja) l.push({ id: "fija-v", modo: "ventaja", nombre: motivo || tr("cthulhubay.UI.Ventaja"), fijo: true });
  if (desventaja) l.push({ id: "fija-d", modo: "desventaja", nombre: motivo || tr("cthulhubay.UI.Desventaja"), fijo: true });
  if (!s.rol.marcado && s.rol.nombre) l.push({ id: "rol", modo: "ventaja", nombre: tr("cthulhubay.UI.MarcarTuRolNombre", { nombre: s.rol.nombre }), pista: tr("cthulhubay.UI.UnaVezPorHistoria") });
  if (!s.objeto.marcado && !s.objeto.perdido && s.objeto.nombre) l.push({ id: "objeto", modo: "ventaja", nombre: tr("cthulhubay.UI.MarcarTuObjetoNombre", { nombre: s.objeto.nombre }), pista: tr("cthulhubay.UI.UnaVezPorSesion") });
  s.preguntas.forEach((q, i) => {
    if (i === pregunta || q.accion || !q.modo || (q.unaVez && q.usada) || (q.epilogo && !epilogo) || !afecta(q.ambito, recurso, investiga)) return;
    l.push({ id: `pregunta-${i}`, modo: q.modo, nombre: q.efecto, pista: tr("cthulhubay.UI.PreguntaP", { p: i + 1 }) });
  });
  for (const e of actor.efectos) {
    if (!afecta(e.system.ambito, recurso, investiga)) continue;
    l.push({ id: `efecto-${e.id}`, modo: "desventaja", nombre: e.name, pista: e.system.condicional ? tr("cthulhubay.UI.SoloSiTeAfectaAqui") : "", marcado: true, fijo: !e.system.condicional });
  }
  if (investiga && hayTension(m)) l.push({ id: "tension", modo: "desventaja", nombre: tr("cthulhubay.UI.AumentaLaTension"), pista: tr("cthulhubay.UI.Pag18"), fijo: true });
  if (epilogo && m.epilogo?.sabotajes.some(x => x.a === actor.id && x.recurso === recurso)) l.push({ id: "sabotaje", modo: "desventaja", nombre: tr("cthulhubay.UI.UnCompaneroTeDaDesventaja"), fijo: true });
  return l;
}

/** Abre el diálogo del Chequeo (o tira directamente con rapido) y resuelve. */
export async function abrirChequeo(actor, recurso, op = {}) {
  if (!actor?.isOwner) return avisar(tr("cthulhubay.UI.EsePjNoEsTuyo"));
  const r = actor.system.recursos[recurso], info = RECURSOS[recurso];
  const epilogo = !!op.epilogo, investiga = !epilogo && (op.investiga ?? info.investiga);
  if (!actor.system.creado) return avisar(tr("cthulhubay.UI.AntesHayQueRepartirLosDados"));
  if (!r.value) {
    if (epilogo) { // Un Recurso a 0 se considera un fracaso.
      await crearTarjeta("chequeo", datosTarjeta(actor, recurso, { dado: 0, exito: false, epilogo, razones: [tr("cthulhubay.UI.RecursoAgotado")] }), { actor });
      return pedir("epilogo", { actor: actor.id, recurso, exito: false });
    }
    return avisar(tr("cthulhubay.UI.NombreEstaA0HaceFalta", { nombre: info.nombre }));
  }
  if (investiga && actor.system.bloqueo) return avisar(tr("cthulhubay.UI.ConBloqueoA0NoPuedes", { bloqueo: nombreRecurso(actor.system.bloqueo) }));

  const mods = modificadores(actor, recurso, { ...op, investiga, epilogo });
  let marcados = mods.filter(m => m.fijo).map(m => m.id), motivo = op.motivo ?? "";
  if (!op.rapido) {
    const content = await pintar("dialogo-chequeo", { actor, recurso, info, dado: r.value, epilogo, investiga, motivo, grupos: [
      { titulo: tr("cthulhubay.UI.Ventaja"), mods: mods.filter(m => m.modo === "ventaja") }, { titulo: tr("cthulhubay.UI.Desventaja"), mods: mods.filter(m => m.modo === "desventaja") }] });
    const fd = await dialogo(tr("cthulhubay.UI.ChequeoDeP", { p: info.nombre.toLowerCase() }), content, [{
      action: "tirar", label: tr("cthulhubay.UI.Tirar"), icon: "fa-solid fa-dice-d6", default: true,
      callback: (_e, b) => ({ mods: elegidos(b.form, "mod"), v: b.form.elements.ventaja.checked, d: b.form.elements.desventaja.checked, motivo: b.form.elements.motivo.value.trim() })
    }], {
      render: (_e, d) => {
        const form = (d.element ?? d).querySelector("form"), aviso = form.querySelector("[data-modo]");
        const ver = () => {
          const on = [...form.querySelectorAll("input:checked")].map(x => x.dataset.modo);
          const modo = modoFinal(on.includes("ventaja"), on.includes("desventaja"));
          aviso.dataset.modo = modo;
          aviso.textContent = { normal: on.length > 1 && on.includes("ventaja") && on.includes("desventaja") ? tr("cthulhubay.UI.SeAnulan1dValue", { value: r.value }) : `1d${r.value}`, ventaja: tr("cthulhubay.UI.N2dValueTeQuedasElMejor", { value: r.value }), desventaja: tr("cthulhubay.UI.N2dValueTeQuedasElPeor", { value: r.value }) }[modo];
        };
        form.addEventListener("change", ver);
        ver();
      }
    });
    if (!fd) return;
    marcados = [...new Set([...marcados, ...fd.mods])];
    motivo = fd.motivo;
    if (fd.v) mods.push({ id: "mesa-v", modo: "ventaja", nombre: tr("cthulhubay.UI.VentajaDeLaMesa") });
    if (fd.d) mods.push({ id: "mesa-d", modo: "desventaja", nombre: tr("cthulhubay.UI.DesventajaDeLaMesa") });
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
  return { tipo, nombre: propia.length ? tr("cthulhubay.UI.NombreDeEstaHistoria", { nombre: TABLAS[tipo].nombre }) : TABLAS[tipo].nombre, filas: (propia.length ? propia : TABLAS[tipo].filas).map((f, i) => ({ n: i + 1, texto: f.texto, accion: f.accion })) };
}
/** Tarjeta suelta con la tabla (pregunta de Erik, o para el DJ). */
export const lanzarTabla = (actor, tipo) => crearTarjeta("chequeo", datosTarjeta(actor, tipo === "heridas" ? "fisico" : "autocontrol", { suelta: true, tabla: verTabla(tipo) }), { actor });

/* ---------- Consecuencias de las tablas ---------- */

const boton = (cb, texto, para = "pj", extra = {}) => ({ cb, texto, para, ...extra });
const PIDE_PISTA = boton("darPista", D("cthulhubay.UI.EntregarUnaPista", "Entregar una Pista"), "dj");
const REACCION = boton("reaccion", D("cthulhubay.UI.ActivarReaccion", "Activar Reacción"), "dj");
const ELIMINAR = boton("borrarPista", D("cthulhubay.Datos._.EliminarUnaPistaSinDescubrir", "Eliminar una Pista sin descubrir"), "dj");
const conDado = (a, quitar = []) => Object.keys(RECURSOS).filter(r => a.system.recursos[r].value && !quitar.includes(r));

/** Lo que ocurre al salir cada resultado: cambia la ficha y devuelve qué se ha hecho y qué falta por decidir. */
const APLICAR = {
  "": async () => ({}),
  claridad: async a => { await a.anadirEfecto({ nombre: tr("cthulhubay.UI.PierdesClaridad"), ambito: "investigacion", condicional: false, siguiente: true, origen: tr("cthulhubay.UI.TablaDeHeridas"), descripcion: `<p>${tr("cthulhubay.UI.DesventajaCuandoBusquesLaSiguientePista")}</p>` }); return { hecho: tr("cthulhubay.UI.DesventajaAlBuscarLaSiguientePista") }; },
  conmocionado: async (a, d) => { await devolver(a, d); await a.perder("autocontrol"); return { hecho: tr("cthulhubay.UI.PierdeAutocontrolEnLugarDeFisico") }; },
  objeto: async a => { await a.update({ "system.objeto.perdido": true }); return { hecho: tr("cthulhubay.UI.ElObjetoSeHaPerdido") }; },
  transformacion: async a => ({ botones: conDado(a).map(r => boton("cambiarPorPista", tr("cthulhubay.UI.PerderR", { r: nombreRecurso(r) }), "pj", { r })) }),
  pnj: async (a, d) => { await devolver(a, d); return { hecho: tr("cthulhubay.UI.NoPierdeElTamanoLeOcurre") }; },
  grave: async a => { await a.anadirEfecto({ nombre: tr("cthulhubay.UI.HeridaGrave"), ambito: "fisico", origen: tr("cthulhubay.UI.TablaDeHeridas"), descripcion: `<p>${tr("cthulhubay.UI.DesventajaEnLosChequeosDeFisico")}</p>` }); return { hecho: tr("cthulhubay.UI.EfectoApuntadoEnLaHojaDecide") }; },
  huir: async () => ({ botones: [ELIMINAR, REACCION] }),
  suenos: async a => ({ botones: a.system.recursos.fisico.value ? [boton("cambiarPorPista", tr("cthulhubay.UI.PerderFisicoParaEncontrarUnaPista"), "pj", { r: "fisico" })] : [] }),
  tenso: async (a, d) => { await devolver(a, d); await a.perder("voz"); return { hecho: tr("cthulhubay.UI.PierdeVozEnLugarDeAutocontrol") }; },
  negacion: async a => {
    const mias = leer().pistas.filter(p => p.soloDe === a.id && !p.tachada);
    return { botones: mias.length ? mias.map(p => boton("tacharPropia", tr("cthulhubay.UI.TacharNombre", { nombre: p.nombre }), "pj", { id: p.id })) : [ELIMINAR] };
  },
  paralisis: async () => ({ botones: [REACCION] }),
  fobiaDJ: async a => ({ ...(await fobia(a)), botones: [ELIMINAR, REACCION] }),
  vision: async () => ({ botones: [boton("vision", tr("cthulhubay.UI.ChequeoDeAutocontrolParaUnaPista"))] }),
  irritable: async a => { await a.perder("voz"); return { hecho: tr("cthulhubay.UI.PierdeUnTamanoDeVoz") }; },
  oracion: async a => ({ botones: a.recuperable("autocontrol") ? conDado(a, ["fisico", "autocontrol"]).map(r => boton("orar", tr("cthulhubay.UI.PerderRYRecuperarAutocontrol", { r: nombreRecurso(r) }), "pj", { r })) : [] }),
  fobia
};
async function fobia(a) {
  await a.anadirEfecto({ nombre: tr("cthulhubay.UI.Fobia"), ambito: "todos", origen: tr("cthulhubay.UI.TablaDeConmocion"), descripcion: `<p>${tr("cthulhubay.UI.ElOrigenDelSucesoTeGenera")}</p>` });
  return { hecho: tr("cthulhubay.UI.FobiaApuntadaEnLaHojaEscribe") };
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
  const fd = await dialogo(tr("cthulhubay.UI.EntregarUnaPista"), content, [
    { action: "dar", label: tr("cthulhubay.UI.Entregar"), icon: "fa-solid fa-magnifying-glass", default: true, callback: leerForm },
    { action: "azar", label: tr("cthulhubay.UI.AlAzar"), icon: "fa-solid fa-shuffle", callback: (e, b) => ({ ...leerForm(e, b), id: "azar", propia: "" }) }
  ], { icon: "fa-solid fa-magnifying-glass", ancho: 560, render: filtrar });
  if (!fd) return false;
  const actor = game.actors.get(fd.actor);
  if (fd.propia) return comoDJ(async () => {
    await DJ.apuntarPista({ nombre: fd.propia, de: fd.actor });
    await nota(tr("cthulhubay.UI.UnaPista2"), fd.propia, { actor });
  });
  const abiertas = pistas.filter(p => !p.cerrada);
  const p = fd.id === "azar" ? abiertas[Math.floor(Math.random() * abiertas.length)] : pistas.find(p => p.id === fd.id);
  if (!p) { ui.notifications.warn(tr("cthulhubay.UI.EligeUnaPistaOEscribeUna")); return false; }
  await crearTarjeta("pista", { ref: p.id, nombre: p.nombre, pregunta: p.pregunta, opciones: p.opciones, chequeo: p.chequeo, chequeoNombre: nombreRecurso(p.chequeo), actor: fd.actor, actorNombre: actor?.name ?? "", elegida: null }, { actor, alias: actor?.name ?? tr("cthulhubay.UI.UnaPista2") });
  return true;
}

export async function borrarPista() {
  const pistas = pistasPorDescubrir(historiaActiva());
  if (!pistas.length) { ui.notifications.warn(tr("cthulhubay.UI.NoQuedanPistasSinDescubrirEn2")); return false; }
  const content = await pintar("dialogo-pista", { borrar: true, pistas: pistas.map(p => ({ id: p.id, nombre: p.name, ...p.system.toObject() })) });
  const id = await dialogo(tr("cthulhubay.Datos._.EliminarUnaPistaSinDescubrir"), content, [
    { action: "borrar", label: tr("cthulhubay.UI.Eliminar"), icon: "fa-solid fa-eraser", default: true, callback: (_e, b) => b.form.elements.pista?.value },
    { action: "azar", label: tr("cthulhubay.UI.AlAzar"), icon: "fa-solid fa-shuffle", callback: () => pistas[Math.floor(Math.random() * pistas.length)].id }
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
  const fd = await dialogo(tr("cthulhubay.UI.ActivarUnaReaccion"), content, [
    { action: "dar", label: tr("cthulhubay.UI.Activar"), icon: "fa-solid fa-bolt", default: true, callback: leerForm },
    { action: "azar", label: tr("cthulhubay.UI.AlAzar"), icon: "fa-solid fa-shuffle", callback: (e, b) => ({ ...leerForm(e, b), id: "azar", propia: "" }) }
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
  if (!texto) { ui.notifications.warn(tr("cthulhubay.UI.EligeUnaReaccionOEscribeUna")); return false; }

  const s = item && !fd.mecanica ? item.system.toObject() : { chequeo: "", voluntario: false, desventaja: false, pierdeObjeto: false, borraPista: false, efecto: "" };
  const botones = [];
  if (fd.mecanica in RECURSOS) s.chequeo = fd.mecanica;
  if (s.chequeo) botones.push(boton("chequeoReaccion", tr("cthulhubay.UI.ChequeoDePP2", { p: nombreRecurso(s.chequeo).toLowerCase(), p2: s.desventaja ? tr("cthulhubay.UI.ConDesventaja") : "" }), "pj", { r: s.chequeo, d: s.desventaja ? 1 : "" }));
  if (s.pierdeObjeto) botones.push(boton("perderObjeto", tr("cthulhubay.UI.PerderElObjeto")));
  if (fd.mecanica === "tamano") botones.push(boton("perderTamano", tr("cthulhubay.UI.PerderUnTamanoDeRecurso", { recurso: nombreRecurso(fd.recurso) }), "pj", { r: fd.recurso }));
  if (s.efecto || fd.mecanica === "desventaja") botones.push(boton("apuntarEfecto", tr("cthulhubay.UI.DesventajaEnRecurso", { recurso: nombreRecurso(s.efecto || fd.recurso) }), "pj", { r: s.efecto || fd.recurso, c: s.efecto ? "" : 1 }));
  if (s.borraPista || fd.mecanica === "borrar") botones.push(ELIMINAR);
  const actor = game.actors.get(fd.actor);
  await crearTarjeta("reaccion", { texto, actor: fd.actor, actorNombre: actor?.name ?? "", voluntario: s.voluntario, botones, hechos: [] }, { actor, alias: tr("cthulhubay.UI.Reaccion") });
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
  if (!otros.length) { ui.notifications.warn(tr("cthulhubay.UI.NoHayOtrosPjsEnLa")); return null; }
  const opciones = otros.map(a => `<option value="${a.id}">${foundry.utils.escapeHTML(a.name)}</option>`).join("");
  return dialogo(titulo, `<p>${foundry.utils.escapeHTML(texto)}</p><label class="cb-campo"><span>PJ</span><select name="pj">${opciones}</select></label>${extra}`,
    [{ action: "si", label: tr("cthulhubay.UI.Aceptar"), icon: "fa-solid fa-check", default: true, callback: (_e, b) => ({ pj: b.form.elements.pj.value, recurso: b.form.elements.recurso?.value }) }], { icon: "fa-solid fa-user-group" });
};

export async function usarPregunta(actor, i, { rapido = false } = {}) {
  const q = actor.system.preguntas[i];
  if (!q) return;
  if (q.unaVez && q.usada) return avisar(tr("cthulhubay.UI.YaLaHasUsadoEnEsta"));
  const gastar = () => (q.unaVez ? actor.cambiarEnLista("system.preguntas", i, { usada: true }) : null);
  switch (q.accion) {
    case "pista": return abrirChequeo(actor, q.ambito, { investiga: true, ventaja: q.modo === "ventaja", desventaja: q.modo === "desventaja", motivo: q.efecto, pregunta: i, rapido });
    case "perder": {
      if (actor.system.bloqueo) return avisar(tr("cthulhubay.UI.NoPuedesRecogerPistasHastaRecuperar2"));
      if (!actor.system.recursos[q.ambito]?.value) return avisar(tr("cthulhubay.UI.NoTeQuedaAmbitoQuePerder", { ambito: nombreRecurso(q.ambito) }));
      await actor.perder(q.ambito);
      await gastar();
      return nota(actor.name, q.efecto, { actor, detalle: tr("cthulhubay.UI.AmbitoBajaUnTamano", { ambito: nombreRecurso(q.ambito) }), botones: [PIDE_PISTA] });
    }
    case "sanar": { const r = await elegirPJ(actor, tr("cthulhubay.UI.CurarAOtroPj"), q.efecto); return r && pedir("sanar", { actor: actor.id, objetivo: r.pj }); }
    case "recuperar": return abrirRecuperacion(actor);
    case "conmocion": return lanzarTabla(actor, "conmocion");
    case "sabotaje": {
      if (leer().fase !== "epilogo") return avisar(tr("cthulhubay.UI.SoloSePuedeDuranteElEpilogo"));
      const r = await elegirPJ(actor, tr("cthulhubay.UI.DesventajaEnElEpilogo"), q.efecto, `<label class="cb-campo"><span>${tr("cthulhubay.UI.Chequeo")}</span><select name="recurso"><option value="autocontrol">${tr("cthulhubay.UI.Autocontrol")}</option><option value="fisico">${tr("cthulhubay.UI.Fisico")}</option></select></label>`);
      return r && pedir("sabotaje", { actor: actor.id, pregunta: i, objetivo: r.pj, recurso: r.recurso });
    }
    default: {
      const r = q.ambito in RECURSOS ? q.ambito : "linternas";
      return abrirChequeo(actor, r);
    }
  }
}

export async function abrirRecuperacion(actor) {
  if (!actor?.isOwner) return avisar(tr("cthulhubay.UI.EsePjNoEsTuyo"));
  const m = leer(), barato = actor.system.preguntas.some(q => q.accion === "recuperar");
  const content = await pintar("dialogo-recuperacion", {
    actor, pr: m.pr, reloj: m.reloj, barato, efectos: actor.efectos.map(e => ({ id: e.id, nombre: e.name, origen: e.system.origen })),
    recursos: Object.entries(RECURSOS).map(([k, r]) => ({ k, nombre: r.nombre, dado: actor.system.recursos[k].value, puede: actor.recuperable(k), max: Math.max(0, [0, 4, 6, 8].indexOf(actor.tope(k)) - [0, 4, 6, 8].indexOf(actor.system.recursos[k].value)) }))
  });
  const fd = await dialogo(tr("cthulhubay.UI.EscenaDeRecuperacion"), content, [{
    action: "si", label: tr("cthulhubay.UI.JugarLaEscena"), icon: "fa-solid fa-mug-hot", default: true, callback: (_e, b) => {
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
        caja.textContent = tr("cthulhubay.UI.CosteDePrPr", { coste, pr: m.pr });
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
    await repintar(msg, { hechos: [...d.hechos, tr("cthulhubay.UI.PierdeUnTamanoDeRPara", { r: nombreRecurso(b.dataset.r) })], botones: [PIDE_PISTA], queda: a.system.recursos[d.recurso]?.value });
  },
  async orar(msg, b, a) {
    await a.perder(b.dataset.r);
    await a.recuperar("autocontrol");
    await cerrar(msg, tr("cthulhubay.UI.PierdeRYRecuperaUnTamano", { r: nombreRecurso(b.dataset.r) }));
  },
  async tacharPropia(msg, b, a) { if (await pedir("tacharPropia", { id: b.dataset.id, actor: a.id })) await cerrar(msg, tr("cthulhubay.UI.LaPistaQueSoloTuConocias")); },
  async vision(msg, _b, a) { if (await abrirChequeo(a, "autocontrol", { investiga: true, motivo: tr("cthulhubay.UI.VisionMistica") })) await cerrar(msg, tr("cthulhubay.UI.ChequeoHecho")); },
  chequeoReaccion: (_msg, b, a, ev) => abrirChequeo(a, b.dataset.r, { desventaja: !!b.dataset.d, motivo: tr("cthulhubay.UI.Reaccion"), investiga: false, rapido: ev.shiftKey }),
  chequeoPista: (_msg, b, a, ev) => abrirChequeo(a, b.dataset.r, { investiga: false, motivo: tr("cthulhubay.UI.Pista"), rapido: ev.shiftKey }),
  async perderObjeto(_msg, _b, a) { await a.update({ "system.objeto.perdido": true }); await nota(a.name, tr("cthulhubay.UI.PierdeSuObjetoP", { p: a.system.objeto.nombre ? `: ${a.system.objeto.nombre}` : "" }), { actor: a }); },
  async perderTamano(_msg, b, a) { await a.perder(b.dataset.r); await nota(a.name, tr("cthulhubay.UI.PierdeUnTamanoDeR", { r: nombreRecurso(b.dataset.r) }), { actor: a }); },
  async apuntarEfecto(msg, b, a) {
    await a.anadirEfecto({ nombre: tr("cthulhubay.UI.DesventajaEnR", { r: nombreRecurso(b.dataset.r) }), ambito: b.dataset.r, condicional: !!b.dataset.c, origen: "Reacción", descripcion: `<p>${foundry.utils.escapeHTML(msg.flags[ID].datos.texto)}</p>` });
    await nota(a.name, tr("cthulhubay.UI.SufreDesventajaEnR", { r: nombreRecurso(b.dataset.r) }), { actor: a });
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
      if (DE_TABLA.includes(cb) && !mensaje.isOwner) return avisar(tr("cthulhubay.UI.EsaTiradaLaHizoOtraPersona"));
      if (!SIN_PJ.includes(cb) && !actor) return avisar(tr("cthulhubay.UI.EsePjYaNoExiste"));
      b.disabled = true;
      try { await BOTONES[cb](mensaje, b, actor, ev); } finally { if (b.isConnected) b.disabled = false; }
    });
  }
  for (const c of raiz.querySelectorAll("[data-vacio]")) if (!c.querySelector("button")) c.remove();
}

registraDatos({ PIDE_PISTA, REACCION, ELIMINAR, MECANICAS });
