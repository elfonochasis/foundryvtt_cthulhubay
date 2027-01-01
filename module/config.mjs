import { registraDatos } from "./i18n.mjs";
export const ID = "cthulhubay";
export const RUTA = `systems/${ID}`;
export const icono = n => `${RUTA}/assets/iconos/${n}.svg`;

/** Tamaños de dado: d8 > d6 > d4 > 0 (pág. 5). */
export const TAMANOS = [0, 4, 6, 8];
export const REPARTO = [8, 6, 6, 4];
export const bajar = v => TAMANOS[Math.max(0, TAMANOS.indexOf(v) - 1)];
export const subir = (v, tope = 8) => Math.min(tope, TAMANOS[Math.min(3, TAMANOS.indexOf(v) + 1)]);
export const PR_POR_COMPRA = 3;
export const MAX_PISTAS = 20;

export const RECURSOS = {
  linternas: { nombre: "Linternas", investiga: true, lema: "Registra una habitación, haz una autopsia, rebusca entre libros antiguos o identifica huellas en el barro." },
  voz: { nombre: "Voz", investiga: true, lema: "Interroga, extorsiona, amenaza o engaña a alguien." },
  fisico: { nombre: "Físico", investiga: false, lema: "Resistencia y habilidades físicas: sufrir heridas, luchar, escalar…" },
  autocontrol: { nombre: "Autocontrol", investiga: false, lema: "Situaciones impactantes, sobrenaturales o delicadas." }
};
/** A qué Chequeos afecta un modificador. */
export const AMBITOS = { "": "Ninguno", linternas: "Linternas", voz: "Voz", fisico: "Físico", autocontrol: "Autocontrol", investigacion: "Buscar Pistas", todos: "Cualquier Chequeo" };
export const MODOS = { "": "Sin modificador", ventaja: "Ventaja", desventaja: "Desventaja" };
export const ACCIONES_PREGUNTA = {
  "": "Modifica un Chequeo", pista: "Chequeo para encontrar una Pista", perder: "Perder un Tamaño para encontrar una Pista",
  sanar: "Perder Autocontrol para que otro PJ recupere Físico", recuperar: "Recuperar Autocontrol con 2 PR",
  sabotaje: "Dar Desventaja a otro PJ en el Epílogo", conmocion: "Tirar en la Tabla de conmoción"
};

/** Qué automatiza cada resultado de las tablas. Una Historia puede reordenarlos en sus tablas propias. */
export const RESULTADOS = {
  "": "Solo narrativo", claridad: "Desventaja al buscar la siguiente Pista", conmocionado: "Pierde Autocontrol en lugar de Físico", objeto: "Pierde el Objeto",
  transformacion: "Pierde un Tamaño a elegir y obtiene una Pista", pnj: "No pierde el Tamaño; le ocurre a un PNJ", grave: "Desventaja en Físico si la herida dificulta",
  huir: "El DJ elimina una Pista o activa una Reacción", suenos: "Puede perder Físico para encontrar una Pista", tenso: "Pierde Voz en lugar de Autocontrol",
  negacion: "Tacha una Pista propia o el DJ elimina una", paralisis: "El DJ puede activar una Reacción", fobiaDJ: "Fobia: huir o parálisis, y Desventaja",
  vision: "Puede hacer un Chequeo de autocontrol para una Pista", irritable: "Pierde un Tamaño de Voz", oracion: "Puede perder Linternas o Voz para recuperar Autocontrol", fobia: "Fobia: Desventaja en Chequeos relacionados"
};

/** Tablas del manual (págs. 8 y 9), con su texto exacto. */
export const TABLAS = {
  heridas: { nombre: "Tabla de Heridas", filas: [
    { texto: "El trauma físico te hace perder claridad. Sufres una desventaja cuando busques la siguiente Pista.", accion: "claridad" },
    { texto: "Estás conmocionado por lo que ha pasado. Pierdes un nivel de autocontrol en lugar de físico.", accion: "conmocionado" },
    { texto: "Pierdes o rompes irremediablemente tu objeto.", accion: "objeto" },
    { texto: "La herida allana el camino para algún tipo de transformación extraña. Pierdes un nivel de un recurso de tu elección para obtener una Pista.", accion: "transformacion" },
    { texto: "En un intento por protegerte, involucras a un PNJ. No pierdes un punto, pero a cambio, le sucede algo terrible a dicho PNJ.", accion: "pnj" },
    { texto: "Sufres una herida bastante grave: decide cómo y qué. A partir de ahora, sufres una desventaja en todos los Chequeos de físico en las que tu herida te dificulte de alguna manera.", accion: "grave" }
  ] },
  conmocion: { nombre: "Tabla de conmoción", filas: [
    { texto: "Huir de la escena. Elige una opción: el DJ elimina una Pista de entre las que aún no se han descubierto o te metes en problemas inmediatamente (el DJ activa una reacción).", accion: "huir" },
    { texto: "En ese momento mantienes el control, pero durante los siguientes días (u horas) te cuesta dormir y, cuando lo haces, tienes sueños extraños. Puedes perder un tamaño de Físico para encontrar una Pista.", accion: "suenos" },
    { texto: "En ese momento mantienes el control, pero te pones tenso e irritable. Pierdes un tamaño de Voz en lugar de uno de Autocontrol que acabas de perder.", accion: "tenso" },
    { texto: "Reaccionas negando el incidente y bloqueando toda la experiencia. Si encontraste una Pista que solo tú conocías, táchala de la lista; de lo contrario, el DJ elimina una Pista aún no descubierta.", accion: "negacion" },
    { texto: "Te quedas completamente paralizado. Eres incapaz de reaccionar ante el peligro (el DJ puede desencadenar una reacción).", accion: "paralisis" },
    { texto: "Fobia. Estás aterrorizado y reaccionas como en el n.º 1 o el n.º 5, a elección del DJ. A partir de ahora, el origen del suceso te genera terror: sufres una desventaja en todos los Chequeos relacionados.", accion: "fobiaDJ" }
  ] }
};

/** Reacciones genéricas (págs. 17 y 18). */
export const GENERICAS = [
  "Algo se rompe (su Objeto, por ejemplo).", "El PJ resulta herido.", "El PJ pierde algo (la cordura, por ejemplo).", "El PJ tiene que tomar una decisión complicada.",
  "Algo ocurre fuera de cámara.", "Los PJs pierden acceso a una fuente de Pistas.", "Alguien más se ve arrastrado a la situación.", "El Reloj del Abismo avanza (máximo una vez por Historia)."
];

/** Desenlaces del Epílogo (págs. 13 y 14): aciertos -> texto. */
export const EPILOGO = {
  exito: {
    2: "Explica cómo ayudas a detener la amenaza que surgió cuando se Desentrañó el misterio y/o salvas a un PNJ o PJ que fracasó en sus Chequeos.",
    1: "Explica cómo consigues detener parcialmente la amenaza que surgió cuando se Desentrañó el misterio y qué trauma {trauma} sufres.",
    0: "Mueres o quedas marcado para siempre, sin poder detener la amenaza.",
    ultimo: "Eres el último en tirar: consigues detener la amenaza, aunque puedes sufrir un trauma físico grave o quedar marcado para siempre.",
    cierre: ["El DJ cuenta a los PJs algo que se les ha escapado durante la historia.", "Los PJs supervivientes representan una breve escena en la que describen algo extraño relacionado con los acontecimientos que les sucederán años más tarde."]
  },
  tarde: {
    2: "Explica cómo consigues escapar de la amenaza que surgió cuando se Desentrañó el misterio, para salvar a un PNJ o PJ, o cómo te sacrificas para oponerte a la amenaza.",
    1: "Explica cómo logras escapar de la amenaza que surgió cuando se Desentrañó el misterio y qué trauma {trauma} sufres.",
    0: "Mueres sin poder escapar o quedas marcado para siempre (aunque, en este caso, es posible que puedas escapar).",
    ultimo: "Eres el último en tirar: puedes decidir sacrificarte para salvar a uno de los PJs que ha fracasado ambos Chequeos.",
    cierre: ["El DJ describe una última imagen aterradora que los PJs supervivientes presencian antes de marcharse o algo que ocurre años más tarde relacionado con estos acontecimientos.", "Los PJs supervivientes representan una breve escena en la que describen algo extraño relacionado con los acontecimientos que les sucederán años más tarde."]
  }
};

registraDatos({ RECURSOS, AMBITOS, MODOS, ACCIONES_PREGUNTA, RESULTADOS, TABLAS, GENERICAS, EPILOGO });
