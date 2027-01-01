/**
 * Estado compartido de la partida (ajuste de mundo «mesa»): Historia activa, Reloj del Abismo, fondo de PR, Hoja de Pistas y Epílogo.
 * Solo escribe el cliente del DJ activo. Los jugadores le piden los cambios con pedir(), que usa las consultas de Foundry (v13 y v14).
 */
import { EPILOGO, ID, MAX_PISTAS, PR_POR_COMPRA, RECURSOS, RUTA } from "./config.mjs";
import { nombreRecurso, pjs } from "./documentos.mjs";
import { t as tr } from "./i18n.mjs";

export const VACIA = {
  historia: "", nombre: "", preguntas: [], conclusiones: [], fase: "investigacion", reloj: 0, avanceReaccion: false, pr: 0,
  halladas: 0, pistas: [], borradas: [], reacciones: [], tension: false, unaSesion: false, pendiente: { pistas: 0, pjs: [] }, epilogo: null
};
export const leer = () => ({ ...foundry.utils.deepClone(VACIA), ...foundry.utils.deepClone(game.settings.get(ID, "mesa")) });
export const historiaActiva = () => (leer().historia ? game.actors.get(leer().historia) ?? null : null);
export const valorInvestigacion = m => m.pistas.filter(p => p.usada && !p.tachada).length;
/** «Aumenta la tensión» (pág. 18): truco opcional del DJ. */
export const hayTension = m => m.tension && (m.reloj >= 2 || m.halladas >= 10);
/** Se puede Desentrañar con 5 Pistas o con el Reloj peligrosamente lleno (pág. 11). */
export const puedeDesentranar = m => m.fase === "investigacion" && (m.reloj >= 3 || m.pistas.filter(p => !p.tachada).length >= 5 || m.unaSesion);
export const pistasPorDescubrir = (historia, m = leer()) => {
  const vistas = new Set([...m.pistas.map(p => p.ref), ...m.borradas]);
  return historia?.items.filter(i => i.type === "pista" && !vistas.has(i.id)).sort((a, b) => a.sort - b.sort) ?? [];
};

/* ---------- Tarjetas de chat ---------- */

export async function crearTarjeta(tipo, datos, { actor = null, rolls = [], alias = null, whisper = [] } = {}) {
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/templates/chat-${tipo}.hbs`, datos);
  return ChatMessage.implementation.create({
    speaker: alias ? { alias } : ChatMessage.implementation.getSpeaker({ actor }), content, rolls, whisper,
    sound: rolls.length ? CONFIG.sounds?.dice : undefined, flags: { [ID]: { tipo, datos } }
  });
}
export async function repintar(mensaje, cambios) {
  const { tipo, datos } = mensaje.flags[ID];
  const nuevos = { ...foundry.utils.deepClone(datos), ...cambios };
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/templates/chat-${tipo}.hbs`, nuevos);
  return mensaje.update({ content, [`flags.${ID}.datos`]: nuevos });
}
export const nota = (titulo, texto, { actor = null, alias = tr("cthulhubay.Datos._.CthulhuBay"), ...extra } = {}) => crearTarjeta("nota", { titulo, texto, actor: actor?.id ?? "", ...extra }, { alias, actor });

/* ---------- Escritura (cliente del DJ) ---------- */

let cola = Promise.resolve();
/** Cambia el estado en serie y publica después los avisos que se hayan apuntado. */
export function cambiar(fn) {
  const paso = cola.then(async () => {
    const m = leer(), avisos = [];
    const r = await fn(m, avisos);
    await game.settings.set(ID, "mesa", m);
    for (const a of avisos) await a();
    return r;
  });
  cola = paso.catch(() => {});
  return paso;
}

function avanzarReloj(m, avisos, motivo) {
  if (m.reloj >= 4) return;
  m.reloj++;
  const lleno = m.reloj === 4, cuadrante = m.reloj;
  avisos.push(() => nota(tr("cthulhubay.UI.ElRelojDelAbismoAvanza"), motivo, {
    reloj: cuadrante, detalle: lleno ? tr("cthulhubay.UI.ElRelojSeCompletaHayQue") : tr("cthulhubay.UI.CuadranteCuadranteDe4", { cuadrante })
  }));
}

function apuntarPista(m, avisos, p) {
  if (m.pistas.length >= MAX_PISTAS) throw new Error(tr("cthulhubay.UI.LaHojaDePistasEstaCompleta"));
  m.pistas.push({ id: foundry.utils.randomID(), ref: "", nombre: "", pregunta: "", texto: "", notas: "", de: "", soloDe: "", usada: false, tachada: false, ...p });
  m.halladas++;
  if (m.halladas % 5 === 0) {
    avanzarReloj(m, avisos, tr("cthulhubay.UI.LosPjsHanObtenidoHalladasPistas", { halladas: m.halladas }));
    avisos.push(() => nota(tr("cthulhubay.UI.CincoPistasMas"), tr("cthulhubay.UI.ElDjActivaUnaReaccion"), { dj: true, botones: [{ cb: "reaccion", texto: tr("cthulhubay.UI.ActivarReaccion"), para: "dj" }] }));
  }
}

const puntos = a => Object.values(a.system.recursos).reduce((s, r) => s + r.value, 0);
function abrirEpilogo(m, avisos, exito) {
  m.fase = "epilogo";
  m.pendiente = { pistas: 0, pjs: [] };
  // Empieza el PJ con menos puntuación en Recursos; los empates, al azar (pág. 13).
  const orden = pjs().map(a => ({ id: a.id, suma: puntos(a), azar: Math.random() })).sort((a, b) => a.suma - b.suma || a.azar - b.azar).map(x => x.id);
  m.epilogo = { exito, decision: "", orden, resultados: {}, sabotajes: [] };
  avisos.push(() => nota(tr("cthulhubay.UI.ElEpilogo"), exito
    ? tr("cthulhubay.UI.ElDjDaDosOpcionesIntervenir")
    : tr("cthulhubay.UI.ElDjPrecipitaLosAcontecimientosY"),
  { detalle: tr("cthulhubay.UI.PorTurnosCadaPjHaceUn", { p: orden.map(id => game.actors.get(id)?.name).join(", ") }), botones: [{ cb: "mesa", texto: tr("cthulhubay.UI.AbrirLaMesa") }] }));
}

const actorDe = (id, usuario) => {
  const a = game.actors.get(id);
  if (a?.type !== "investigador") throw new Error(tr("cthulhubay.UI.EsePjNoExiste"));
  if (usuario && !usuario.isGM && !a.testUserPermission(usuario, "OWNER")) throw new Error(tr("cthulhubay.UI.EsePjNoEsTuyo"));
  return a;
};
const recursoValido = r => { if (!(r in RECURSOS)) throw new Error(tr("cthulhubay.UI.RecursoDesconocido")); return r; };
const corto = (t, n = 2000) => String(t ?? "").slice(0, n);
const pistaDe = (m, id) => { const p = m.pistas.find(p => p.id === id); if (!p) throw new Error(tr("cthulhubay.UI.EsaPistaYaNoEstaEn")); return p; };

/** Lo que puede pedir cualquiera de la mesa. El segundo argumento es quien lo pide; en v13 llega vacío y no se puede comprobar. */
const PUBLICAS = {
  /** Un Chequeo fallado suma 1 PR al fondo común. */
  fallo: () => cambiar(m => { m.pr++; }),

  /** El jugador elige una de las respuestas de la Pista que le ha dado el DJ. */
  async elegirPista({ mensaje, opcion }) {
    const msg = game.messages.get(mensaje), d = msg?.flags[ID]?.datos;
    if (msg?.flags[ID]?.tipo !== "pista" || !d.opciones[opcion]) throw new Error(tr("cthulhubay.UI.EsaPistaYaNoEstaDisponible"));
    await cambiar((m, avisos) => {
      if (game.messages.get(mensaje).flags[ID].datos.elegida !== null || m.pistas.some(p => p.mensaje === mensaje)) throw new Error(tr("cthulhubay.UI.EstaPistaYaEstaAnotada"));
      apuntarPista(m, avisos, { ref: d.ref, nombre: d.nombre, pregunta: d.pregunta, texto: d.opciones[opcion], de: d.actor, mensaje });
    });
    await repintar(msg, { elegida: opcion });
  },

  usarPista: ({ id, usada }) => cambiar(m => { pistaDe(m, id).usada = !!usada; }),
  notaPista: ({ id, notas }) => cambiar(m => { pistaDe(m, id).notas = corto(notas); }),
  soloPista: ({ id, actor }) => cambiar(m => { const p = pistaDe(m, id); p.soloDe = p.soloDe ? "" : corto(actor, 16); }),
  conclusion: ({ i, texto }) => cambiar(m => { if (i >= 0 && i < m.preguntas.length) m.conclusiones[i] = corto(texto, 5000); }),

  /** Resultado 4 de la Tabla de conmoción: táchala si solo la conocías tú. */
  async tacharPropia({ id, actor }, usuario) {
    actorDe(actor, usuario);
    await cambiar(m => {
      const p = pistaDe(m, id);
      if (p.soloDe !== actor) throw new Error(tr("cthulhubay.UI.EsaPistaLaConoceAlguienMas"));
      Object.assign(p, { tachada: true, usada: false });
    });
  },
  /** Tras fallar al Desentrañar hay que eliminar dos Pistas a elección de los Jugadores. */
  eliminarPista: ({ id }) => cambiar(m => {
    if (!m.pendiente.pistas) throw new Error(tr("cthulhubay.UI.NoHayPistasPendientesDeEliminar"));
    const p = pistaDe(m, id);
    if (p.tachada) return;
    Object.assign(p, { tachada: true, usada: false });
    m.pendiente.pistas--;
  }),
  async pagarFracaso({ actor, recurso }, usuario) {
    const a = actorDe(actor, usuario);
    recursoValido(recurso);
    if (!a.system.recursos[recurso].value) throw new Error(`${a.name} ya tiene ${nombreRecurso(recurso)} a 0.`);
    await cambiar((m, avisos) => {
      if (!m.pendiente.pjs.includes(actor)) throw new Error(tr("cthulhubay.UI.NameNoTieneNadaPendiente", { name: a.name }));
      m.pendiente.pjs = m.pendiente.pjs.filter(x => x !== actor);
      avisos.push(() => nota(a.name, tr("cthulhubay.UI.ReduceRecursoEnUnTamano", { recurso: nombreRecurso(recurso) }), { actor: a }));
    });
    await a.perder(recurso);
  },

  /** Escena de recuperación: 3 PR por compra y el Reloj avanza (págs. 10 y 11). */
  async recuperar({ actor, recursos = [], efectos = [], relato = "", barato = false }, usuario) {
    const a = actorDe(actor, usuario);
    recursos.forEach(recursoValido);
    const quitar = efectos.filter(id => a.items.get(id)?.type === "efecto");
    const conDescuento = barato && recursos.includes("autocontrol") && a.system.preguntas.some(q => q.accion === "recuperar");
    const coste = (recursos.length + quitar.length) * PR_POR_COMPRA - (conDescuento ? 1 : 0);
    // Comprueba que cada Tamaño comprado cabe.
    const veces = {};
    for (const r of recursos) veces[r] = (veces[r] ?? 0) + 1;
    const cambios = {}, hechos = [];
    for (const [r, n] of Object.entries(veces)) {
      let v = a.system.recursos[r].value;
      for (let i = 0; i < n; i++) {
        if (v >= a.tope(r)) throw new Error(tr("cthulhubay.UI.RNoPuedeSubirMas", { r: nombreRecurso(r) }));
        v = v === 0 ? 4 : v + 2;
      }
      cambios[`system.recursos.${r}.value`] = v;
      hechos.push(`${nombreRecurso(r)} sube a d${v}`);
    }
    for (const id of quitar) hechos.push(`desaparece «${a.items.get(id).name}»`);
    await cambiar((m, avisos) => {
      if (m.fase !== "investigacion") throw new Error(tr("cthulhubay.UI.EnElEpilogoYaNoHay"));
      if (m.pr < coste) throw new Error(tr("cthulhubay.UI.HacenFaltaCostePrYEl", { coste, pr: m.pr }));
      m.pr -= coste;
      const lista = new Intl.ListFormat("es", { type: "conjunction" }).format(hechos);
      avisos.push(() => nota(tr("cthulhubay.UI.EscenaDeRecuperacion"), corto(relato), { actor: a, alias: a.name, detalle: `${lista ? `${lista[0].toUpperCase()}${lista.slice(1)}. ` : ""}Gasto: ${coste} PR.` }));
      avanzarReloj(m, avisos, tr("cthulhubay.UI.LosPjsHanJugadoUnaEscena"));
    });
    if (hechos.length) {
      await a.update(cambios);
      if (quitar.length) await a.deleteEmbeddedDocuments("Item", quitar);
    }
  },

  /** Pregunta del médico herbolario: un Tamaño de Autocontrol propio por uno de Físico de otro PJ. */
  async sanar({ actor, objetivo }, usuario) {
    const a = actorDe(actor, usuario), b = actorDe(objetivo);
    if (a === b || !a.system.preguntas.some(q => q.accion === "sanar")) throw new Error(tr("cthulhubay.UI.NoPuedesHacerEso"));
    if (!a.system.recursos.autocontrol.value) throw new Error(tr("cthulhubay.UI.NoTeQuedaAutocontrolQuePerder"));
    if (!b.recuperable("fisico")) throw new Error(tr("cthulhubay.UI.NameNoPuedeRecuperarMasFisico", { name: b.name }));
    await a.perder("autocontrol");
    await b.recuperar("fisico");
    await nota(a.name, tr("cthulhubay.UI.PierdeUnTamanoDeAutocontrolPara", { name: b.name }), { actor: a });
  },

  /** Durante el Epílogo, dar Desventaja a uno de los dos Chequeos de otro PJ. */
  async sabotaje({ actor, pregunta, objetivo, recurso }, usuario) {
    const a = actorDe(actor, usuario), b = actorDe(objetivo), q = a.system.preguntas[pregunta];
    if (a === b || q?.accion !== "sabotaje" || !["fisico", "autocontrol"].includes(recurso)) throw new Error(tr("cthulhubay.UI.NoPuedesHacerEso"));
    await cambiar((m, avisos) => {
      if (m.fase !== "epilogo") throw new Error(tr("cthulhubay.UI.SoloSePuedeDuranteElEpilogo"));
      if (m.epilogo.sabotajes.some(s => s.de === actor)) throw new Error(tr("cthulhubay.UI.YaLoHasUsadoEnEste"));
      if (m.epilogo.resultados[objetivo]?.[recurso] !== undefined) throw new Error(`${b.name} ya ha hecho ese Chequeo.`);
      m.epilogo.sabotajes.push({ de: actor, a: objetivo, recurso });
      avisos.push(() => nota(a.name, tr("cthulhubay.UI.NameHaraSuChequeoDeRecurso", { name: b.name, recurso: nombreRecurso(recurso) }), { actor: a }));
    });
  },

  /** Apunta un Chequeo del Epílogo y, con los dos hechos, publica el destino del PJ. */
  async epilogo({ actor, recurso, exito }, usuario) {
    const a = actorDe(actor, usuario);
    if (!["fisico", "autocontrol"].includes(recurso)) throw new Error(tr("cthulhubay.UI.ChequeoDesconocido"));
    await cambiar((m, avisos) => {
      const e = m.epilogo;
      if (!e?.orden.includes(actor)) throw new Error(tr("cthulhubay.UI.NameNoParticipaEnEsteEpilogo", { name: a.name }));
      const r = e.resultados[actor] ??= {};
      if (r[recurso] !== undefined) return;
      r[recurso] = !!exito && a.system.recursos[recurso].value > 0;
      if (r.fisico === undefined || r.autocontrol === undefined) return;
      const textos = EPILOGO[e.exito ? "exito" : "tarde"], aciertos = Number(r.fisico) + Number(r.autocontrol);
      const listos = e.orden.filter(id => e.resultados[id]?.fisico !== undefined && e.resultados[id]?.autocontrol !== undefined);
      const ultimo = listos.length === e.orden.length;
      const detalle = ultimo && aciertos ? textos.ultimo : "";
      avisos.push(() => nota(tr("cthulhubay.UI.ElDestinoDeName", { name: a.name }), textos[aciertos].replace("{trauma}", r.fisico ? "psicológico" : "físico"), { actor: a, alias: a.name, detalle, imagen: a.img }));
      if (ultimo) avisos.push(() => nota(tr("cthulhubay.UI.CierreDelEpilogo"), "", { lista: textos.cierre }));
    });
  },

  /** Desentrañar el misterio: 1d20 por debajo del Valor de Investigación (pág. 11). */
  async desentranar() {
    await cambiar(async (m, avisos) => {
      if (m.fase !== "investigacion") throw new Error(tr("cthulhubay.UI.ElMisterioYaEstaDesentranado"));
      if (m.pendiente.pistas || m.pendiente.pjs.length) throw new Error(tr("cthulhubay.UI.AntesHayQueResolverLasConsecuencias"));
      const vi = valorInvestigacion(m);
      if (m.reloj >= 4) {
        avisos.push(() => nota(tr("cthulhubay.UI.DesentranarElMisterio"), tr("cthulhubay.UI.ElRelojDelAbismoEstaCompleto")));
        return abrirEpilogo(m, avisos, false);
      }
      const roll = await new Roll("1d20").evaluate();
      const exito = roll.total < vi;
      let texto = tr("cthulhubay.UI.VuestrasSuposicionesSonCorrectas");
      if (!exito && m.unaSesion) texto = tr("cthulhubay.UI.VuestrasDeduccionesSonCorrectasPeroLas");
      else if (!exito && m.reloj === 3) texto = tr("cthulhubay.UI.VuestrasSuposicionesSonCorrectasPeroLa");
      else if (!exito) texto = tr("cthulhubay.UI.ElDjIntroduceUnSucesoRelevante");
      avisos.push(() => crearTarjeta("desentranar", { total: roll.total, vi, exito, texto }, { rolls: [roll], alias: tr("cthulhubay.UI.DesentranarElMisterio") }));
      if (exito) return abrirEpilogo(m, avisos, true);
      if (m.unaSesion) return abrirEpilogo(m, avisos, false);
      avanzarReloj(m, avisos, tr("cthulhubay.UI.LosPjsHanFracasadoAlDesentranar"));
      if (m.reloj >= 4) return abrirEpilogo(m, avisos, false);
      m.pendiente = {
        pistas: Math.min(2, m.pistas.filter(p => !p.tachada).length),
        pjs: pjs().filter(a => Object.values(a.system.recursos).some(r => r.value)).map(a => a.id)
      };
    });
  }
};

/** Solo para el DJ, siempre desde su propio cliente. */
export const DJ = {
  ajustar: cambios => cambiar(m => Object.assign(m, cambios)),
  decision: decision => cambiar(m => { if (m.epilogo) m.epilogo.decision = decision; }),
  relojPorReaccion: () => cambiar((m, avisos) => {
    if (m.avanceReaccion) throw new Error(tr("cthulhubay.UI.EstaReaccionSoloPuedeAvanzarEl"));
    if (m.reloj >= 3) throw new Error(tr("cthulhubay.UI.UnaReaccionNoPuedeCompletarEl"));
    m.avanceReaccion = true;
    avanzarReloj(m, avisos, tr("cthulhubay.UI.ElDjUsaUnaReaccion"));
  }),
  apuntarPista: p => cambiar((m, avisos) => apuntarPista(m, avisos, p)),
  quitarPista: id => cambiar(m => { m.pistas = m.pistas.filter(p => p.id !== id); }),
  alternarTachada: id => cambiar(m => { const p = pistaDe(m, id); p.tachada = !p.tachada; if (p.tachada) p.usada = false; }),
  borrarSinDescubrir: ref => cambiar((m, avisos) => {
    m.borradas.push(ref);
    avisos.push(() => nota(tr("cthulhubay.UI.UnaPistaSePierde"), tr("cthulhubay.UI.ElDjEliminaUnaPistaQue")));
  }),
  reaccionUsada: id => cambiar(m => { if (id && !m.reacciones.includes(id)) m.reacciones.push(id); }),
  /** Vuelve a la investigación, por si el DJ quiere deshacer un paso. */
  reabrir: () => cambiar(m => Object.assign(m, { fase: "investigacion", epilogo: null })),

  async empezar(historia, { limpiarPJs = true } = {}) {
    await cambiar(m => {
      Object.assign(m, foundry.utils.deepClone(VACIA), { historia: historia.id, nombre: historia.name, preguntas: [...historia.system.preguntas], conclusiones: historia.system.preguntas.map(() => "") });
    });
    if (limpiarPJs) {
      for (const a of pjs()) await a.update({ "system.rol.marcado": false, "system.objeto.marcado": false, "system.preguntas": a.system.toObject().preguntas.map(q => ({ ...q, usada: false })) });
    }
    await nota(historia.name, historia.system.introduccion, { imagen: historia.img, detalle: historia.system.advertencias ? tr("cthulhubay.UI.AdvertenciasDeContenidoAdvertencias", { advertencias: historia.system.advertencias }) : "", ancha: true });
  },
  /** El Objeto se marca una vez por sesión; el rol y las preguntas, una por Historia. */
  async nuevaSesion() {
    for (const a of pjs()) if (a.system.objeto.marcado) await a.update({ "system.objeto.marcado": false });
    await nota(tr("cthulhubay.UI.NuevaSesion"), tr("cthulhubay.UI.CadaPjPuedeVolverAMarcar2"));
  }
};

/* ---------- Peticiones ---------- */

export async function atender({ accion, datos }, { user } = {}) {
  try {
    if (!Object.hasOwn(PUBLICAS, accion)) throw new Error(tr("cthulhubay.UI.AccionDesconocida"));
    // shortcut: v13 no dice quién pregunta, así que allí se confía en la mesa; en v14 llega el usuario y se comprueba.
    await PUBLICAS[accion](datos ?? {}, user?.id ? user : null);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/** Pide un cambio al DJ activo. Devuelve true si se ha aplicado y avisa si no. */
export async function pedir(accion, datos = {}) {
  const dj = game.users.activeGM;
  if (!dj) { ui.notifications.warn(tr("cthulhubay.UI.HaceFaltaQueElDjEste")); return false; }
  let r;
  try {
    r = game.user === dj ? await atender({ accion, datos }, { user: game.user }) : await dj.query(`${ID}.mesa`, { accion, datos }, { timeout: 15000 });
  } catch (e) { r = { ok: false, error: tr("cthulhubay.UI.ElDjNoRespondeMessage", { message: e.message }) }; }
  if (!r?.ok) ui.notifications.warn(r?.error ?? tr("cthulhubay.UI.NoSeHaPodidoHacer"));
  return !!r?.ok;
}
/** Igual para las funciones del DJ: avisa del error en vez de lanzarlo. */
export async function comoDJ(fn) {
  if (!game.user.isGM) return false;
  try { await fn(); return true; } catch (e) { ui.notifications.warn(e.message); return false; }
}
