# Timeline · I miei viaggi

Dashboard personale della cronologia di Google Maps. Carichi l'export della Timeline e l'app mostra:

- **grafici**: soste per anno, soste per mese, quota di soste per paese;
- **mappa del mondo esplorato**: i paesi visitati sono colorati in base alle soste;
- **nazioni**: elenco con bandiera, città, anni e dettaglio di regioni e città;
- **passaporto**: un timbro per ogni nazione, con bandiera e anni di visita;
- **Italia**: mappa di regioni o province, con elenco di regioni → province → comuni;
- **luoghi**: albero Paese → Regione → Provincia → Città con visite e tempo;
- **mappa** delle soste con la traccia GPS.

Tutto gira nel browser: nessun backend, nessun account, nessun dato inviato a un server.

## Come esportare i dati

### Android (consigliato)

1. Impostazioni → **Posizione** → **Servizi di posizione**
2. **Timeline** → **Esporta i dati della Timeline**
3. Salva il file `location-history.json` e caricalo nell'app

### iPhone

1. Google Maps → foto profilo → **Impostazioni**
2. **Posizione e privacy** → **Esporta i dati della Timeline**
3. Salva il file e caricalo nell'app

### Export vecchi (Google Takeout)

Vanno bene anche i file storici di Takeout:

- `Cronologia posizioni semantiche/Semantic Location History/2023/2023_APRILE.json`
- `Records.json` (punti GPS grezzi, file molto grande)

Se hai più file mensili puoi caricarli uno alla volta: ogni import sostituisce il precedente.

### Cosa non basta

`Settings.json`, `Encrypted Backups.txt` e `Timeline Edits.json` da soli non contengono la
cronologia completa. L'app li legge (il file Edits produce le soste recenti), ma per tutti i viaggi
serve `location-history.json` o `Records.json`.

## Come si avvia

```bash
npm install
npm run dev      # http://localhost:3000
```

Build statica nella cartella `out/`, test del parser:

```bash
npm run build
npm test
```

## Deploy su Vercel

La guida breve è in [DEPLOY.md](DEPLOY.md). In sintesi:

```bash
npx vercel deploy --prod
```

## Cosa fa

- **Quattro formati riconosciuti automaticamente**: export del telefono (array di segmenti o
  `semanticSegments`/`rawSignals`), Takeout con `timelineObjects`, `Records.json`, `Timeline Edits.json`.
- **Soste**: i punti GPS vengono raggruppati (raggio ~150 m, permanenza minima 10 minuti); le visite già
  presenti nel file vengono usate direttamente.
- **Geocodifica inversa** solo delle soste, con OpenStreetMap Nominatim: una richiesta al secondo, con
  coda, retry, pausa/ripresa e cache in IndexedDB. La seconda importazione dello stesso file non costa
  nessuna richiesta.
- **Gerarchia** Paese → Regione → Provincia → Città con numero di visite e tempo totale per ogni nodo.
- **Mappe dei confini** incluse nell'app (Natural Earth per i paesi, ISTAT per regioni e province): nessuna
  tile scaricata, nessuna chiave API, colori per numero di soste.
- **Bandiere** incluse nel pacchetto `flag-icons`: il passaporto funziona anche senza rete.
- **Filtro** per anno e mese che aggiorna grafici, mappe, passaporto, alberi e km.
- **Dati di esempio** per vedere subito l'app senza un export reale.
- **Persistenza** in IndexedDB: ricaricando la pagina non serve ricaricare il file. C'è
  "Cancella i miei dati" per rimuovere dataset e cache di geocodifica.

## Privacy

- Il file viene letto e analizzato nel browser (in un Web Worker, così l'interfaccia non si blocca anche
  con file da 100 MB e oltre).
- Le coordinate delle soste vengono inviate a `nominatim.openstreetmap.org` solo per ottenere
  paese/regione/provincia/città. Le risposte restano nella cache locale.
- Nessun dato viene inviato altrove e non ci sono analytics.

## Struttura

```
app/                     pagine Next.js (App Router), icona e stili globali
components/App.tsx       schede, filtri, stato dell'import
components/Charts.tsx    grafici in SVG/CSS (nessuna libreria)
components/AreaMap.tsx   mappa a colori dei confini (paesi, regioni, province)
components/Mondo.tsx     mondo esplorato + elenco nazioni
components/Passport.tsx  passaporto con i timbri delle nazioni
components/Italia.tsx    regioni, province e comuni
lib/parser.ts            parser tollerante dei formati + clustering delle soste
lib/geocode.ts           coda Nominatim con cache, retry e pausa
lib/hierarchy.ts         costruzione della gerarchia e dei contatori
lib/world.ts             statistiche per paese e continenti
lib/italy.ts             confronto tra nomi OSM e confini ISTAT
lib/db.ts                IndexedDB: dataset e cache di geocodifica
public/geo/*.json        confini semplificati (paesi, regioni, province)
scripts/build-geo.mjs    rigenera i confini dalle sorgenti
workers/parse.worker.ts  parsing fuori dal thread principale
tests/parser.test.ts     test dei formati
```

## Note

- I km sono una stima: somma delle distanze tra punti consecutivi, scartando i salti impossibili
  (oltre 1000 km/h) e le pause superiori a 12 ore.
- Per i luoghi senza provincia nell'indirizzo OSM la provincia ricade sulla regione, e la città sulla
  provincia.
- Le nazioni sono confrontate con i confini tramite il codice ISO a due lettere; il totale di riferimento
  è 195 paesi.
- Il passaporto usa le bandiere: per gli Stati che mettono lo stemma sulla bandiera (es. Spagna, Messico)
  lo stemma è incluso nella bandiera.
- Nominatim è un servizio pubblico con limiti d'uso: se compare qualche errore, premi "Riprova" dopo
  qualche minuto.
