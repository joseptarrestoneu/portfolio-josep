# Eines del Mapa de senders

Scripts (Node) amb què s'ha generat la capa de PR de la Comunitat Valenciana. Dades d'OpenStreetMap (ODbL).

Ordre: `npm i d3-geo@3 topojson-client@3 es-atlas` → `node base.mjs` (projecció, genera `base.json`) → `node prvc.mjs` (llista de relacions) → `node dlprvc.mjs` (baixa la geometria a `raw_prvc/`, es pot rellançar per reintentar) → `node extract.cjs` (extreu `senders.json` i la plantilla del `index.html` publicat) → `node process_prvc.mjs` → `node build_prvc.cjs` (escriu `index_new.html`).

Nota: les dades en brut de GR, vies verdes, camins de Santiago, EuroVelo i PR de Catalunya no s'han conservat; l'estat actual del mapa és el que hi ha a `index.html`.

## PR d'Aragó

Mateix procés amb `dlprar.mjs` (baixa a `raw_prar/`, rellançable), `process_prar.mjs` i `build_prar.cjs`. La llista de relacions (`meta_prar.json`, 209 relacions) es genera amb una consulta Overpass pels PR-HU, PR-TE i PR-Z. Les targetes enllacen al llistat de la FAM (https://www.senderosfam.es/senderos/senderos_de_pequeno_recorrido/); no se'n copien dades. Cal adaptar les rutes dels scripts a la teva carpeta de treball.

## Senders al mapa d'ultraciclisme

El mapa d'ultraciclisme (`mapa-ultraciclisme/`) té una capa opcional amb els senders (xips apagats per defecte). Fa servir la mateixa base i projecció que el mapa de senders. Les dades es llegeixen de `mapa-ultraciclisme/senders.json`, que es genera amb `node export_senders.mjs` a partir de `mapa-grs/index.html` (cal rellançar-ho cada cop que s'actualitzin els senders). Si canvien els recomptes per tipus, actualitza `SEN_COUNT` a `mapa-ultraciclisme/index.html`. La posició dels esdeveniments és la projecció de `lat`/`lon` amb aquesta mateixa base (`x`,`y`); en afegir un esdeveniment nou, calcula-les amb la projecció de `base.mjs`.

## PR de la Regió de Múrcia

Mateix procés amb `dlprmu.mjs` (baixa a `raw_prmu/` a partir de `meta_prmu.json`, la llista de relacions `PR-MU` que dóna Overpass dins `ISO3166-2=ES-MC`; es pot rellançar per reintentar), `process_prmu.mjs` i `build_prmu.cjs`. Les targetes enllacen al llistat de la FMRM; no se'n copien dades. El PR-MU 135 existeix a OpenStreetMap però Overpass no en serveix la geometria, així que no hi és. Després, `node export_senders.mjs` actualitza el mapa d'ultraciclisme.

## PR de Navarra

Mateix procés amb `dlprna.mjs` (baixa a `raw_prna/` a partir de `meta_prna.json`, la llista de relacions `PR-NA` que dóna Overpass; es pot rellançar diverses vegades perquè els servidors d'Overpass van sovint saturats), `process_prna.mjs` i `build_prna.cjs`. A OpenStreetMap només hi ha unes 27 rutes PR-NA, molt menys que al cercador de la FNDME; les targetes enllacen al cercador de la Federació Navarra de Deportes de Montaña y Escalada (https://senderos.nafarmendi.org/) i no se'n copien dades ni tracks. Després, `node export_senders.mjs` actualitza el mapa d'ultraciclisme i `SEN_COUNT`.
