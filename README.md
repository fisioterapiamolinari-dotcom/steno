# Steno

App per telefono: incolli il link di un video YouTube, di uno Short o di un reel Instagram e leggi le parole che vengono dette. Il testo si copia, si condivide e resta salvato sul telefono.

## Metterla online con GitHub Pages

1. Crea un repository **pubblico** su GitHub (per esempio `steno`) e carica tutto il contenuto di questa cartella.
2. Nel repository: **Settings → Pages → Branch: main → Save**.
3. Dopo un minuto l'app è su `https://TUO-NOME.github.io/steno/`.

## Installarla sul telefono

- **iPhone**: apri l'indirizzo in Safari, tocca Condividi, poi «Aggiungi alla schermata Home».
- **Android**: apri l'indirizzo in Chrome, menu ⋮, poi «Installa app». Da quel momento Steno compare anche nel menu Condividi di YouTube e Instagram.

Poi apri Steno dall'icona e inserisci lì la chiave: su iPhone l'app installata non vede quella salvata in Safari.

## La chiave

Le trascrizioni le fa [Supadata](https://supadata.ai/pricing). Crea un account su [dash.supadata.ai](https://dash.supadata.ai), copia la API key e incollala nelle impostazioni di Steno. **Non scriverla mai nei file del repository**: resta solo nella memoria del telefono.

Piano gratuito (dicembre 2026): 100 crediti al mese, non cumulabili.

| Cosa | Crediti |
| --- | --- |
| Video con sottotitoli già pronti | 1 |
| Parole ricavate dall'audio | 2 al minuto |
| Riaprire una trascrizione salvata | 0 |
| Cambiare lingua | 1 |

Per i video YouTube normali Steno cerca prima i sottotitoli e chiede conferma prima di passare all'audio. Per Short e reel, che sono brevi, passa all'audio da sola.

## Limiti

- Solo video pubblici: niente profili privati, video riservati agli abbonati o con limite di età, dirette in corso.
- Le trascrizioni sono salvate nel browser: se cancelli i dati del sito o disinstalli l'app, spariscono.
- La memoria del browser è condivisa con le altre pagine dello stesso `nome.github.io`: pubblica lì solo siti tuoi.

## Per chi ci mette mano

HTML, CSS e JavaScript senza dipendenze né compilazione. `npm start` la apre su `localhost:8080`, `npm test` prova le funzioni di `lib.js`.

Font: Atkinson Hyperlegible Next, Braille Institute, licenza SIL Open Font 1.1.
