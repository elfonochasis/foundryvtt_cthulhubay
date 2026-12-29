import { ACCIONES_PREGUNTA, AMBITOS, MODOS, RECURSOS, RESULTADOS, TAMANOS } from "./config.mjs";

const { NumberField, StringField, BooleanField, HTMLField, SchemaField, ArrayField } = foundry.data.fields;
const texto = () => new StringField({ required: true, blank: true, initial: "" });
const html = () => new HTMLField({ required: true, blank: true, initial: "" });
const si = (initial = false) => new BooleanField({ initial });
const opcion = o => new StringField({ required: true, blank: true, initial: "", choices: () => Object.keys(o) });
const dado = () => new NumberField({ required: true, nullable: false, integer: true, initial: 0, choices: TAMANOS });
const lista = c => new ArrayField(c);

export const pregunta = () => new SchemaField({
  texto: texto(), efecto: texto(), respuesta: texto(), usada: si(),
  modo: opcion(MODOS), ambito: opcion(AMBITOS), unaVez: si(), epilogo: si(), accion: opcion(ACCIONES_PREGUNTA)
});
const fila = () => new SchemaField({ texto: texto(), accion: opcion(RESULTADOS) });
const Modelo = esquema => class extends foundry.abstract.TypeDataModel { static defineSchema() { return esquema(); } };

export class InvestigadorData extends Modelo(() => ({
  jugador: texto(), historia: texto(), apuntes: html(),
  rol: new SchemaField({ nombre: texto(), descripcion: html(), marcado: si() }),
  objeto: new SchemaField({ nombre: texto(), opciones: lista(texto()), marcado: si(), perdido: si() }),
  recursos: new SchemaField(Object.fromEntries(Object.keys(RECURSOS).map(k => [k, new SchemaField({ value: dado(), max: dado() })]))),
  preguntas: lista(pregunta())
})) {
  prepareDerivedData() {
    const r = this.recursos;
    this.creado = Object.values(r).some(x => x.max > 0);
    this.suma = Object.values(r).reduce((a, x) => a + x.value, 0);
    // Sin Físico o sin Autocontrol no se puede recoger Pistas hasta recuperar un Tamaño (págs. 8 y 9).
    this.bloqueo = !this.creado ? "" : !r.fisico.value ? "fisico" : !r.autocontrol.value ? "autocontrol" : "";
  }
}

export const ACTORES = {
  investigador: InvestigadorData,
  pnj: Modelo(() => ({ historia: texto(), descripcion: html(), cita: texto(), apuntes: html() })),
  historia: Modelo(() => ({
    autor: texto(), cita: texto(), citaFuente: texto(), introduccion: texto(), advertencias: texto(), sugerencias: texto(), porque: texto(),
    preguntas: lista(texto()), trasfondo: html(), primeraEscena: html(), contexto: html(), notaPistas: texto(), apuntes: html(),
    pnjs: lista(texto()), tablas: new SchemaField({ heridas: lista(fila()), conmocion: lista(fila()) })
  }))
};

export const ITEMS = {
  rol: Modelo(() => ({ historia: texto(), descripcion: html(), preguntas: lista(pregunta()), objetos: lista(texto()) })),
  objeto: Modelo(() => ({ historia: texto(), rol: texto(), descripcion: html() })),
  pista: Modelo(() => ({
    historia: texto(), pregunta: texto(), opciones: lista(texto()), restriccion: texto(),
    desde: new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 }), chequeo: opcion({ "": 1, ...RECURSOS })
  })),
  reaccion: Modelo(() => ({
    historia: texto(), texto: texto(), chequeo: opcion({ "": 1, ...RECURSOS }), voluntario: si(), desventaja: si(),
    pierdeObjeto: si(), borraPista: si(), efecto: opcion(AMBITOS)
  })),
  localizacion: Modelo(() => ({ historia: texto(), descripcion: html() })),
  efecto: Modelo(() => ({ ambito: opcion(AMBITOS), condicional: si(true), siguiente: si(), origen: texto(), descripcion: html() }))
};
