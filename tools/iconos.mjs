// Genera assets/iconos/ a partir de game-icons.net (CC BY 3.0). Uso: node tools/iconos.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const set = createRequire(import.meta.url)("@iconify-json/game-icons/icons.json");
const OUT = new URL("../assets/iconos/", import.meta.url).pathname;

// archivo -> glifo
const MAPA = {
  linternas: "flashlight", voz: "megaphone", fisico: "strong-man", autocontrol: "octopus",
  pista: "magnifying-glass", reaccion: "tentacle-strike", efecto: "broken-heart", rol: "domino-mask", objeto: "swap-bag", localizacion: "position-marker",
  "act-investigador": "fedora", "act-pnj": "character", "act-historia": "open-book", agotado: "drowning",
  "rol-herbolario": "herbs-bundle", "rol-exorcista": "holy-symbol", "rol-inquisidor": "warlock-hood", "rol-amanuense": "quill-ink",
  "rol-arqueologo": "trowel", "rol-geologo": "stone-pile", "rol-medico": "stethoscope", "rol-guia": "igloo",
  "rol-piloto": "astronaut-helmet", "rol-tecnico": "monkey-wrench", "rol-compania": "briefcase", "rol-cientifico": "microscope",
  "rol-cartografo": "treasure-map", "rol-knut": "footprint", "rol-veterano": "musket", "rol-novato": "horse-head",
  "obj-cilicio": "crown-of-thorns", "obj-hierbas-psicoact": "herbs-bundle", "obj-crucifijo-de-pla": "cross-mark", "obj-libro-de-salmos": "book-cover",
  "obj-instrumentos-de": "pincers", "obj-sello-de-la-dioc": "stamper", "obj-biblia-apocrifa": "evil-book", "obj-hoja-del-amanuen": "scroll-quill",
  "obj-amuleto-con-form": "gem-pendant", "obj-pergaminos-indes": "scroll-unfurled", "obj-brujula": "compass", "obj-piedra-con-extra": "magnet-blast",
  "obj-barbituricos": "medicine-pills", "obj-pistola": "pistol-gun", "obj-ulu-adornado-cuc": "bone-knife", "obj-flauta-de-hueso": "flute",
  "obj-traje-de-alta-te": "space-suit", "obj-recuerdo-de-casa": "family-house", "obj-alijo-secreto-de": "locked-chest", "obj-kit-tecnologico": "toolbox",
  "obj-pistola-de-pulso": "ray-gun", "obj-anfetaminas-drog": "pill", "obj-escaner-portatil": "radar-sweep", "obj-botiquin": "first-aid-kit",
  "obj-catalejo": "spyglass", "obj-botella-de-vodka": "square-bottle", "obj-perro-bjorn": "sitting-dog", "obj-fiel-fusil": "musket",
  "obj-biblia-ortodoxa": "black-book", "obj-crucifijo-de-mad": "cross-mark", "obj-latigo": "whip",
  "loc-iglesia": "church", "loc-claustro": "greek-temple", "loc-biblioteca": "bookshelf", "loc-celda-del-hermano": "bed", "loc-comedor": "meal", "loc-cementerio": "graveyard", "loc-otras-ubicaciones": "position-marker",
  "loc-iceberg-donde-se-e": "iceberg", "loc-pueblo-de-godthab": "huts-village", "loc-tierras-interiores": "mountaintop",
  "loc-cargo-x": "spaceship", "loc-montanas": "mountains", "loc-complejo-exterior": "obelisk", "loc-complejo-subterran": "underground-cave",
  "loc-pueblo": "huts-village", "loc-bosque-cerca-del-p": "forest", "loc-pantanos-que-rodea": "swamp", "loc-sauna": "stone-block",
  "pnj-abad": "pope-crown", "pnj-prior": "monk-face", "pnj-hermano-tancredi": "hood", "pnj-maestro-de-invitados": "key", "pnj-cocinero": "cooking-pot", "pnj-hermano-brogio": "broken-heart", "pnj-sacristan": "candle-holder", "pnj-bibliotecario": "book-pile",
  "pnj-profesor-matt-curtis": "graduate-cap", "pnj-louis-philippe": "mountain-climbing", "pnj-hans-lenneke": "ship-wheel", "pnj-olaf-gulfson": "top-hat", "pnj-kunik": "drum", "pnj-nasak": "canoe", "pnj-anna-soderstrom": "newspaper",
  "pnj-ia": "cyber-eye", "pnj-unidad": "barracks", "pnj-musko": "saber-and-pistol", "pnj-kirill": "treasure-map", "pnj-aldeanos": "farmer", "pnj-tuula": "walking-boot", "pnj-eukko": "house", "pnj-emma": "jumping-rope", "pnj-mikail": "wooden-door", "pnj-padre-rafael": "holy-symbol", "pnj-sakarias": "wooden-chair", "pnj-vanya": "bird-cage"
};
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const faltan = Object.entries(MAPA).filter(([, g]) => !set.icons[g]);
  if (faltan.length) { console.error("Glifos inexistentes:", faltan.map(f => f.join("→")).join(", ")); process.exit(1); }
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const [archivo, glifo] of Object.entries(MAPA)) {
    // Personas y lugares, en negativo; objetos y reglas, tinta sobre papel de periódico.
    const [fondo, tinta] = /^(act|rol|pnj|loc)-/.test(archivo) ? ["#161513", "#e4e4e0"] : ["#e4e4e0", "#161513"];
    const cuerpo = set.icons[glifo].body.replaceAll("currentColor", tinta);
    fs.writeFileSync(`${OUT}${archivo}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><path fill="${fondo}" d="M7 9 503 5 507 504 4 507z"/><path fill="none" stroke="${tinta}" stroke-width="7" d="M27 28 484 25 487 485 25 487z"/><g transform="translate(77 77) scale(.7)">${cuerpo}</g></svg>\n`);
  }
  console.log(`${Object.keys(MAPA).length} iconos`);
}
