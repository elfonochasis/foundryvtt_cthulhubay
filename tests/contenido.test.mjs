// Los compendios cargan en los modelos de datos y traen lo que promete el manual.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cargar, leerPack, pintar } from "./simulador.mjs";
const B = await cargar();
test("cada Historia: 20 Pistas con tres respuestas, Reacciones, cuatro roles y tres preguntas", () => {
  const n = { "El Monasterio": 10, "La Estela en el Hielo": 10, "Planeta Desconocido": 10, "La Sauna": 11 };
  for (const h of leerPack("historias")) {
    const a = new B.CBActor(h), de = t => a.items.filter(i => i.type === t);
    assert.equal(de("pista").length, 20); assert.ok(de("pista").every(p => p.system.opciones.length === 3 && p.system.opciones.every(Boolean)));
    assert.equal(de("reaccion").length, n[h.name]); assert.equal(de("rol").length, 4); assert.equal(a.system.preguntas.length, 3);
    for (const k of ["cita", "introduccion", "advertencias", "sugerencias", "porque", "trasfondo", "primeraEscena", "notaPistas"]) assert.ok(a.system[k], `${h.name}: ${k}`);
  }
});
test("PJs, PNJs, roles y objetos son válidos y cada ficha se pinta", async () => {
  for (const p of ["personajes", "pnjs"]) for (const d of leerPack(p)) new B.CBActor(d);
  for (const p of ["roles", "objetos"]) for (const d of leerPack(p)) new B.CBItem(d);
  const a = new B.CBActor(leerPack("personajes")[0]);
  assert.match(pintar("templates/investigador.hbs", await new B.HojaInvestigador(a)._prepareContext({})), /Preparar PJ/);
  const h = new B.CBActor(leerPack("historias")[0]);
  assert.match(pintar("templates/historia.hbs", await new B.HojaHistoria(h)._prepareContext({})), /Activar esta Historia/);
  for (const i of h.items) assert.ok(pintar("templates/objeto.hbs", await new B.HojaObjeto(i)._prepareContext({})));
});
test("las tablas del código dicen lo mismo que las del compendio", () => {
  const t = n => leerPack("tablas").find(x => x.name === n).results.map(r => r.description);
  assert.deepEqual(t("Tabla de Heridas"), B.TABLAS.heridas.filas.map(f => f.texto)); assert.deepEqual(t("Tabla de conmoción"), B.TABLAS.conmocion.filas.map(f => f.texto)); assert.deepEqual(t("Reacciones genéricas"), B.GENERICAS);
});
