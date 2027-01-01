import { ID, RUTA, icono } from "./module/config.mjs";
import { ACTORES, ITEMS } from "./module/datos.mjs";
import { CBActor, CBItem, miPJ } from "./module/documentos.mjs";
import { VACIA, atender } from "./module/mesa.mjs";
import { abrirChequeo, abrirRecuperacion, activarReaccion, entregarPista, prepararMensaje } from "./module/chequeo.mjs";
import { HojaHistoria, HojaInvestigador, HojaObjeto, HojaPNJ } from "./module/hojas.mjs";
import { abrirMesa, refrescar, reloj } from "./module/panel.mjs";
import { registrarSoporte } from "./module/soporte.mjs";
import { t as tr, D } from "./module/i18n.mjs";

registrarSoporte({ id: ID, tipo: "system", titulo: D("cthulhubay.Datos._.CthulhuBay", "Cthulhu Bay"), repo: "https://github.com/elfonochasis/foundryvtt_cthulhubay" });

Hooks.once("init", () => {
  const conMiPJ = fn => (...args) => { const a = miPJ(); return a ? fn(a, ...args) : ui.notifications.warn(tr("cthulhubay.UI.SeleccionaElTokenDeUnPj")); };
  game.cthulhubay = { abrirMesa, entregarPista, activarReaccion, chequeo: conMiPJ(abrirChequeo), recuperacion: conMiPJ(abrirRecuperacion) };

  CONFIG.Actor.documentClass = CBActor;
  CONFIG.Item.documentClass = CBItem;
  Object.assign(CONFIG.Actor.dataModels, ACTORES);
  Object.assign(CONFIG.Item.dataModels, ITEMS);
  CONFIG.Actor.trackableAttributes = { investigador: { bar: Object.keys(ACTORES.investigador.schema.fields.recursos.fields).map(r => `recursos.${r}`), value: [] } };
  CONFIG.queries[`${ID}.mesa`] = atender;

  const { DocumentSheetConfig } = foundry.applications.apps;
  const hoja = (doc, clase, types, label) => DocumentSheetConfig.registerSheet(doc, ID, clase, { types, makeDefault: true, label });
  hoja(Actor, HojaInvestigador, ["investigador"], tr("cthulhubay.UI.CthulhuBayInvestigador"));
  hoja(Actor, HojaPNJ, ["pnj"], tr("cthulhubay.UI.CthulhuBayPnj"));
  hoja(Actor, HojaHistoria, ["historia"], tr("cthulhubay.UI.CthulhuBayHistoria"));
  hoja(Item, HojaObjeto, Object.keys(ITEMS), tr("cthulhubay.UI.CthulhuBayFicha"));

  for (const [r, name] of [["fisico", tr("cthulhubay.UI.SinFisico")], ["autocontrol", tr("cthulhubay.UI.SinAutocontrol")]]) {
    const estado = { id: `${ID}-${r}`, name, img: icono(r === "fisico" ? "agotado" : "autocontrol") };
    if (Array.isArray(CONFIG.statusEffects)) CONFIG.statusEffects.push(estado); // v13
    else CONFIG.statusEffects[estado.id] = estado;
  }

  game.settings.register(ID, "mesa", { scope: "world", config: false, type: Object, default: VACIA, onChange: refrescar });
  game.settings.register(ID, "superarInicial", {
    scope: "world", config: true, type: Boolean, default: false, name: tr("cthulhubay.UI.RecuperarPorEncimaDelDadoAsignado"),
    hint: tr("cthulhubay.UI.ElManualNoDiceSiUna")
  });
  game.settings.register(ID, "visor", { scope: "client", config: true, type: Boolean, default: true, name: tr("cthulhubay.UI.RelojDelAbismoALaVista"), hint: tr("cthulhubay.UI.MuestraArribaElRelojLosPr"), onChange: refrescar });

  game.keybindings.register(ID, "mesa", { name: tr("cthulhubay.UI.AbrirLaMesa"), hint: tr("cthulhubay.UI.HojaDePistasRelojDelAbismo"), editable: [{ key: "KeyM", modifiers: ["Shift"] }], onDown: () => { abrirMesa(); return true; } });

  Handlebars.registerHelper("cbReloj", n => reloj(n));
  Handlebars.registerHelper("cbNulo", v => v === null || v === undefined);
  Handlebars.registerHelper("cbLeer", k => (game.user.isGM ? `<button type="button" class="cb-enlace" data-action="leer" data-k="${k}">${tr("cthulhubay.UI.LeerEnElChat")}</button>` : ""));
  return foundry.applications.handlebars.loadTemplates([`${RUTA}/templates/botones.hbs`]);
});

Hooks.once("ready", refrescar);
Hooks.on("renderChatMessageHTML", prepararMensaje);
for (const h of ["updateActor", "createActor", "deleteActor"]) Hooks.on(h, a => { if (a.type === "investigador") refrescar(); });

Hooks.on("getSceneControlButtons", controles => {
  const t = controles.tokens?.tools;
  if (t) t.cbMesa = { name: "cbMesa", title: tr("cthulhubay.UI.LaMesa"), icon: "fa-solid fa-folder-open", order: 90, button: true, visible: true, onChange: () => abrirMesa() };
});
