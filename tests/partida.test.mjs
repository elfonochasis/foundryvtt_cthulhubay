// Partida completa contra las reglas del manual, con un DJ y una jugadora.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { cargar, como, director, jugador, leerPack, pulsar, simulador as sim } from "./simulador.mjs";

const B = await cargar();
let pj, otro, historia;
const ultimo = () => game.messages.contents.at(-1), datos = m => m.flags.cthulhubay.datos;
const tarjeta = tipo => game.messages.contents.findLast(m => m.flags.cthulhubay.tipo === tipo);
const nuevo = (n, d) => new B.CBActor({ name: n, type: "investigador", system: { recursos: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { value: v, max: v }])) } });
const dado = r => pj.system.recursos[r].value;
const tirar = (r, dados, op = {}) => { sim.dados.push(...dados); return B.abrirChequeo(pj, r, { rapido: true, ...op }); };

beforeEach(async () => {
  game.actors.clear(); game.messages.clear(); sim.dados.length = sim.respuestas.length = sim.avisos.length = 0;
  historia = new B.CBActor(leerPack("historias").find(h => h.name === "El Monasterio"));
  pj = nuevo("Frank", { linternas: 4, voz: 6, fisico: 6, autocontrol: 8 }); otro = nuevo("Agnes", { linternas: 8, voz: 6, fisico: 4, autocontrol: 6 });
  pj.dueno = jugador; otro.dueno = { id: "x" };
  await B.DJ.empezar(historia);
});

test("un 1 o un 2 falla: baja un Tamaño y suma 1 PR; un 3 no", async () => {
  await tirar("voz", [3]);
  assert.equal(dado("voz"), 6); assert.equal(B.leer().pr, 0);
  await tirar("voz", [2]);
  assert.equal(dado("voz"), 4); assert.equal(B.leer().pr, 1);
  await tirar("voz", [1]);
  assert.equal(dado("voz"), 0); assert.equal(B.leer().pr, 2);
  assert.equal(await tirar("voz", [4]), undefined); // a 0 ya no se puede tirar
});

test("Ventaja y Desventaja: la mejor, la peor y se anulan", async () => {
  assert.equal(B.modoFinal(true, true), "normal"); assert.equal(B.modoFinal(true, false), "ventaja"); assert.equal(B.modoFinal(false, true), "desventaja");
  await tirar("voz", [1, 5], { ventaja: true });
  assert.equal(datos(ultimo()).exito, true); assert.equal(datos(ultimo()).dados[0].fuera, true);
  await tirar("voz", [5, 1], { desventaja: true });
  assert.equal(datos(ultimo()).exito, false);
});

test("rol y Objeto se marcan al usarlos y no vuelven a salir", async () => {
  await pj.update({ "system.rol.nombre": "Detective", "system.objeto.nombre": "Pistola" });
  sim.respuestas.push({ mods: ["rol"], v: false, d: false, motivo: "" }); sim.dados.push(1, 6);
  await B.abrirChequeo(pj, "voz");
  assert.equal(pj.system.rol.marcado, true); assert.equal(datos(ultimo()).modo, "ventaja");
  assert.deepEqual(B.modificadores(pj, "voz").map(m => m.id), ["objeto"]);
  await B.DJ.nuevaSesion(); assert.equal(pj.system.rol.marcado, true);
});

test("sin Físico o sin Autocontrol no se buscan Pistas", async () => {
  await pj.update({ "system.recursos.fisico.value": 0 });
  assert.equal(await tirar("linternas", [4]), undefined); assert.match(sim.avisos.at(-1), /Físico a 0/);
  assert.ok(pj.statuses.has("cthulhubay-fisico"));
  await tirar("autocontrol", [5]); assert.equal(datos(ultimo()).exito, true); // pero sí se reacciona
});

test("la jugadora tira, el DJ entrega y ella elige respuesta; a la quinta avanza el Reloj", async () => {
  const pistas = B.pistasPorDescubrir(historia); assert.equal(pistas.length, 20);
  for (let i = 0; i < 5; i++) {
    const m = await como(jugador, () => tirar("linternas", [4]));
    sim.respuestas.push({ id: pistas[i].id, actor: pj.id, propia: "" });
    assert.ok(await pulsar(B.prepararMensaje, m, "darPista"));
    const p = tarjeta("pista");
    assert.equal(await como(otro.dueno, () => pulsar(B.prepararMensaje, p, "opcion", { n: "1" })), false); // no es su PJ
    assert.ok(await como(jugador, () => pulsar(B.prepararMensaje, p, "opcion", { n: "1" })));
    assert.equal(B.leer().pistas[i].texto, pistas[i].system.opciones[1]);
    assert.equal(datos(p).elegida, 1);
  }
  assert.equal(B.leer().reloj, 1); assert.equal(B.pistasPorDescubrir(historia).length, 15);
  await como(jugador, () => B.pedir("elegirPista", { mensaje: tarjeta("pista").id, opcion: 0 }));
  assert.equal(B.leer().pistas.length, 5); // no se anota dos veces
});

const herida = async n => { const m = await tirar("fisico", [1]); sim.dados.push(n); await pulsar(B.prepararMensaje, m, "tirarTabla"); return m; };
test("Tabla de Heridas", async () => {
  await herida(1); assert.equal(dado("fisico"), 4);
  await tirar("linternas", [4, 1]); assert.equal(datos(ultimo()).modo, "desventaja"); assert.equal(pj.efectos.length, 0); // solo la siguiente Pista
  await herida(2); assert.equal(dado("fisico"), 4); assert.equal(dado("autocontrol"), 6);
  await herida(5); assert.equal(dado("fisico"), 4);
  await pj.update({ "system.recursos.fisico.value": 8 });
  await herida(3); assert.equal(pj.system.objeto.perdido, true); assert.equal(dado("fisico"), 6);
  await herida(6); assert.equal(pj.efectos[0].system.ambito, "fisico");
  await pj.deleteEmbeddedDocuments("Item", pj.efectos.map(e => e.id)); await pj.update({ "system.recursos.fisico.value": 8 });
  const m = await herida(4); await pulsar(B.prepararMensaje, m, "cambiarPorPista", { r: "voz" });
  assert.equal(dado("voz"), 4); assert.match(m.content, /Entregar una Pista/);
});

const susto = async n => { const m = await tirar("autocontrol", [1]); sim.dados.push(n); await pulsar(B.prepararMensaje, m, "tirarTabla"); return m; };
test("Tabla de conmoción del manual y la propia de El Monasterio", async () => {
  const propia = B.verTabla("conmocion"); assert.equal(propia.filas[4].accion, "oracion");
  let m = await susto(5); assert.equal(dado("autocontrol"), 6);
  await pulsar(B.prepararMensaje, m, "orar", { r: "voz" }); assert.equal(dado("autocontrol"), 8); assert.equal(dado("voz"), 4);
  await susto(3); assert.equal(dado("autocontrol"), 6); assert.equal(dado("voz"), 0);
  await historia.update({ "system.tablas.conmocion": [] });
  await pj.update({ "system.recursos.voz.value": 6 });
  await susto(3); assert.equal(dado("autocontrol"), 6); assert.equal(dado("voz"), 4); // «en lugar de»
  await susto(6); assert.equal(pj.efectos.at(-1).name, "Fobia");
  await B.DJ.apuntarPista({ nombre: "Mía", de: pj.id }); await B.pedir("soloPista", { id: B.leer().pistas[0].id, actor: pj.id });
  await pj.deleteEmbeddedDocuments("Item", pj.efectos.map(e => e.id));
  m = await susto(4); assert.match(m.content, /Tachar «Mía»/);
  await como(jugador, () => pulsar(B.prepararMensaje, m, "tacharPropia", { id: B.leer().pistas[0].id }));
});

test("escena de recuperación: 3 PR, tope en el dado asignado y avanza el Reloj", async () => {
  await B.DJ.ajustar({ pr: 6 });
  await pj.update({ "system.recursos.voz.value": 4 });
  assert.equal(await como(jugador, () => B.pedir("recuperar", { actor: pj.id, recursos: ["voz", "voz"] })), false);
  assert.equal(B.leer().pr, 6);
  assert.equal(await como(jugador, () => B.pedir("recuperar", { actor: otro.id, recursos: ["voz"] })), false); // PJ ajeno
  const e = await pj.anadirEfecto({ nombre: "Fobia", ambito: "todos" });
  assert.equal(await como(jugador, () => B.pedir("recuperar", { actor: pj.id, recursos: ["voz"], efectos: [e.id], relato: "Aquel perro rabioso" })), true);
  assert.equal(dado("voz"), 6); assert.equal(pj.efectos.length, 0); assert.equal(B.leer().pr, 0); assert.equal(B.leer().reloj, 1);
  assert.equal(await B.pedir("recuperar", { actor: pj.id, recursos: ["voz"] }), false);
});

test("el exorcista recupera Autocontrol con 2 PR", async () => {
  await pj.ponerRol(historia.items.find(i => i.name === "El exorcista"));
  await pj.update({ "system.recursos.autocontrol.value": 6 }); await B.DJ.ajustar({ pr: 2 });
  assert.equal(await B.pedir("recuperar", { actor: pj.id, recursos: ["autocontrol"], barato: true }), true); assert.equal(B.leer().pr, 0);
});

test("preguntas con efecto: una vez por Historia y curar a otro", async () => {
  await pj.ponerRol(historia.items.find(i => i.name === "El exorcista"));
  sim.dados.push(1, 8); await B.usarPregunta(pj, 1, { rapido: true });
  assert.equal(datos(ultimo()).modo, "ventaja"); assert.equal(datos(ultimo()).recurso, "autocontrol"); assert.equal(pj.system.preguntas[1].usada, true); assert.ok(pj.system.preguntas[1].texto);
  assert.match(ultimo().content, /Entregar una Pista/);
  await B.usarPregunta(pj, 1, { rapido: true }); assert.match(sim.avisos.at(-1), /Ya la has usado/);
  await pj.ponerRol(historia.items.find(i => i.name === "El médico herbolario")); await otro.update({ "system.recursos.fisico": { value: 0, max: 4 } });
  sim.respuestas.push({ pj: otro.id }); await como(jugador, () => B.usarPregunta(pj, 1));
  assert.equal(otro.system.recursos.fisico.value, 4); assert.equal(dado("autocontrol"), 6);
});

test("la Reacción genérica del Reloj: una vez y sin completar el último cuadrante", async () => {
  await B.DJ.relojPorReaccion(); assert.equal(B.leer().reloj, 1);
  await assert.rejects(B.DJ.relojPorReaccion());
  await B.DJ.ajustar({ avanceReaccion: false, reloj: 3 }); await assert.rejects(B.DJ.relojPorReaccion());
});

const conPistas = async (n, usadas = n) => { for (let i = 0; i < n; i++) await B.DJ.apuntarPista({ nombre: `P${i}` }); await B.DJ.ajustar({ reloj: 0, pistas: B.leer().pistas.map((p, i) => ({ ...p, usada: i < usadas })) }); };
test("Desentrañar: hay que sacar menos que el VI", async () => {
  await conPistas(10); sim.dados.push(9); await como(jugador, () => B.pedir("desentranar"));
  assert.equal(B.leer().fase, "epilogo"); assert.equal(B.leer().epilogo.exito, true);
  assert.equal(B.leer().epilogo.orden.length, 2);
});
test("Desentrañar: igualar el VI falla, avanza el Reloj y cuesta dos Pistas y un Tamaño por cabeza", async () => {
  await conPistas(10); sim.dados.push(10); await B.pedir("desentranar");
  let m = B.leer(); assert.equal(m.fase, "investigacion"); assert.equal(m.reloj, 1); assert.deepEqual(m.pendiente, { pistas: 2, pjs: [pj.id, otro.id] });
  assert.equal(await B.pedir("desentranar"), false);
  for (const p of m.pistas.slice(0, 2)) await como(jugador, () => B.pedir("eliminarPista", { id: p.id }));
  await como(jugador, () => B.pedir("pagarFracaso", { actor: pj.id, recurso: "voz" })); assert.equal(dado("voz"), 4);
  assert.equal(await como(jugador, () => B.pedir("pagarFracaso", { actor: otro.id, recurso: "voz" })), false);
  await B.pedir("pagarFracaso", { actor: otro.id, recurso: "voz" });
  m = B.leer(); assert.equal(B.valorInvestigacion(m), 8); assert.deepEqual(m.pendiente, { pistas: 0, pjs: [] });
});
test("Desentrañar con el Reloj en 3 y fallo, con el Reloj lleno y en una sola sesión: Epílogo sombrío", async () => {
  await conPistas(5); await B.DJ.ajustar({ reloj: 3 }); sim.dados.push(20); await B.pedir("desentranar");
  assert.equal(B.leer().reloj, 4); assert.equal(B.leer().epilogo.exito, false);
  await B.DJ.reabrir(); await B.pedir("desentranar"); assert.equal(B.leer().epilogo.exito, false);
  await B.DJ.reabrir(); await B.DJ.ajustar({ reloj: 0, unaSesion: true }); sim.dados.push(20); await B.pedir("desentranar");
  assert.equal(B.leer().epilogo.exito, false); assert.equal(B.leer().pendiente.pistas, 0);
});

test("Epílogo: orden por puntuación, 0 es fracaso, no desgasta y publica cada destino", async () => {
  await otro.update({ "system.recursos.fisico.value": 0 });
  await conPistas(10); sim.dados.push(1); await B.pedir("desentranar");
  const e = B.leer().epilogo; assert.equal(e.orden[0], otro.system.suma < pj.system.suma ? otro.id : pj.id);
  sim.dados.push(5); await B.abrirChequeo(otro, "autocontrol", { rapido: true, epilogo: true });
  await B.abrirChequeo(otro, "fisico", { rapido: true, epilogo: true });
  assert.deepEqual(B.leer().epilogo.resultados[otro.id], { autocontrol: true, fisico: false });
  assert.ok(game.messages.some(m => /detener parcialmente.*trauma físico/s.test(m.content)));
  sim.dados.push(2, 6); await tirar("fisico", [], { epilogo: true }); assert.equal(dado("fisico"), 6); assert.equal(B.leer().pr, 0);
  await tirar("autocontrol", [], { epilogo: true });
  assert.ok(game.messages.some(m => /Eres el último en tirar/.test(m.content))); assert.ok(game.messages.some(m => /Cierre del Epílogo/.test(m.content)));
});

test("Reacciones de la Historia: Chequeo con Desventaja y uso único anotado", async () => {
  const r = historia.items.filter(i => i.type === "reaccion").find(i => i.system.desventaja);
  sim.respuestas.push({ id: r.id, propia: "", actor: pj.id, mecanica: "", recurso: "fisico" });
  await B.activarReaccion(); assert.ok(B.leer().reacciones.includes(r.id));
  sim.dados.push(8, 3); await como(jugador, () => pulsar(B.prepararMensaje, tarjeta("reaccion"), "chequeoReaccion", { r: "autocontrol", d: "1" }));
  assert.equal(datos(tarjeta("chequeo")).modo, "desventaja");
});
test("Aumenta la tensión: Desventaja al investigar desde el segundo cuadrante", async () => {
  await B.DJ.ajustar({ tension: true, reloj: 2 });
  await tirar("linternas", [4, 3]); assert.equal(datos(ultimo()).modo, "desventaja");
  await tirar("fisico", [4]); assert.equal(datos(ultimo()).modo, "normal");
});
test("los jugadores no pueden pedir acciones del DJ", async () => {
  assert.equal((await B.atender({ accion: "constructor", datos: {} })).ok, false); assert.equal((await B.atender({ accion: "ajustar", datos: { pr: 99 } })).ok, false);
});
test("preparar un PJ aplica rol, dados, Objeto y respuestas", async () => {
  const a = new B.CBActor({ name: "Nuevo", type: "investigador" });
  sim.respuestas.push({ i: 1, nombre: "Fray Guido", dados: { linternas: 4, voz: 8, fisico: 6, autocontrol: 6 }, objeto: "Libro de salmos", respuestas: ["Uno", "Dos"] });
  await B.prepararPJ(a);
  assert.equal(a.name, "Fray Guido"); assert.equal(a.system.rol.nombre, historia.items.filter(i => i.type === "rol")[1].name); assert.deepEqual(a.system.recursos.voz, { value: 8, max: 8 });
  assert.equal(a.system.objeto.nombre, "Libro de salmos"); assert.equal(a.system.preguntas[1].respuesta, "Dos"); assert.ok(a.system.preguntas[1].accion);
});
