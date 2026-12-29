// Los diálogos responden: suma de PR, dados que se intercambian, aviso de Ventaja y buscador.
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { cargar, leerPack, simulador as sim } from "./simulador.mjs";
const B = await cargar();
const historia = new B.CBActor(leerPack("historias").find(h => h.name === "El Monasterio"));
await B.DJ.empezar(historia);
const pj = new B.CBActor({ name: "Guido", type: "investigador", system: { recursos: { linternas: { value: 4, max: 6 }, voz: { value: 0, max: 8 }, fisico: { value: 6, max: 6 }, autocontrol: { value: 4, max: 4 } } } });
await pj.anadirEfecto({ nombre: "Fobia", ambito: "todos" });

/** Abre el diálogo de verdad en un DOM y deja que la prueba lo toque antes de pulsar el botón. */
const abrir = (f, tocar) => {
  sim.respuestas.push(o => {
    const { document } = new JSDOM(`<dialog><form><div>${o.content}</div>${o.buttons.map(b => `<button type="button" data-action="${b.action}">${b.label}</button>`).join("")}</form></dialog>`).window;
    const element = document.querySelector("dialog"), form = element.querySelector("form");
    o.render?.(null, { element });
    const cambia = (sel, v) => { const x = form.querySelector(sel); if (typeof v === "boolean") x.checked = v; else x.value = v; x.dispatchEvent(new document.defaultView.Event("change", { bubbles: true })); x.dispatchEvent(new document.defaultView.Event("input", { bubbles: true })); };
    tocar(form, cambia);
    return o.buttons[0].callback(null, { form });
  });
  return f();
};

test("recuperación: el coste se suma, avisa si faltan PR y se aplica", async () => {
  await B.DJ.ajustar({ pr: 6 });
  await abrir(() => B.abrirRecuperacion(pj), (form, cambia) => {
    const si = form.querySelector("[data-action=si]"), coste = form.querySelector("[data-coste]");
    assert.equal(si.disabled, true);
    cambia("[name=r-voz]", "2"); cambia("[name=efecto]", true); assert.equal(coste.textContent, "9 de 6 PR"); assert.equal(si.disabled, true);
    cambia("[name=efecto]", false); assert.equal(si.disabled, false);
    assert.equal(form.querySelector("[name=r-fisico]"), null); // ya está completo
  });
  assert.equal(pj.system.recursos.voz.value, 6); assert.equal(B.leer().pr, 0);
});
test("Chequeo: el aviso cambia con lo que se marca", async () => {
  sim.dados.push(5, 6);
  await abrir(() => B.abrirChequeo(pj, "voz"), (form, cambia) => {
    const a = form.querySelector("[data-modo][aria-live]");
    assert.match(a.textContent, /el peor/); // la Fobia viene marcada
    cambia("[name=ventaja]", true); assert.match(a.textContent, /Se anulan/);
    cambia("[name=mod]", false); assert.match(a.textContent, /el mejor/);
  });
  assert.equal(game.messages.contents.at(-1).flags.cthulhubay.datos.modo, "ventaja");
});
test("preparar: el reparto es siempre d8, d6, d6 y d4", async () => {
  const a = new B.CBActor({ name: "Nuevo", type: "investigador" });
  await abrir(() => B.prepararPJ(a), (form, cambia) => {
    cambia("[name=d-autocontrol]", "8"); cambia("[name=d-voz]", "4"); cambia("[name=rol]", "2");
    assert.deepEqual([...form.querySelectorAll("[data-dado]")].map(x => +x.value).sort(), [4, 6, 6, 8]);
    assert.deepEqual([...form.querySelectorAll("[data-rol]")].map(x => x.hidden), [true, true, false, true]);
    cambia("[data-rol='2'] input[type=radio]", true);
  });
  assert.deepEqual(Object.values(a.system.recursos).map(r => r.max).sort(), [4, 6, 6, 8]); assert.ok(a.system.objeto.nombre); assert.equal(a.system.creado, true);
});
test("el buscador de Pistas ignora las tildes", async () => {
  await abrir(() => B.entregarPista(pj.id), (form, cambia) => { cambia("[data-buscar]", "TRAMPÍLLA"); assert.equal([...form.querySelectorAll("[data-fila]")].filter(f => !f.hidden).length, 1); form.querySelector("[name=pista]").checked = true; });
  assert.equal(game.messages.contents.at(-1).flags.cthulhubay.tipo, "pista");
});
