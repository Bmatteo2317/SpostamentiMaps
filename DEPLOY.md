# Mettere l'app su Vercel

La cartella pronta è `timeline-viaggi/` (con dentro anche `sito-pronto/`, la versione già compilata).

## Modo 1 · dalla cartella sorgente (consigliato)

Serve Node.js installato sul computer.

1. Apri il terminale nella cartella `timeline-viaggi`.
2. Esegui:

   ```bash
   npx vercel login
   npx vercel deploy --prod
   ```

3. La prima volta Vercel chiede il nome del progetto: premi Invio.
4. Alla fine stampa l'indirizzo pubblico `https://….vercel.app`.

Con GitHub è uguale: carica la cartella in un repository e importala da
[vercel.com/new](https://vercel.com/new). Vercel riconosce Next.js da solo.

## Modo 2 · dal sito già compilato

La cartella `sito-pronto/` è il risultato di `npm run build`: contiene solo file statici.

```bash
npx vercel deploy sito-pronto --prod
```

Funziona anche su Netlify (trascina la cartella) o su qualsiasi hosting statico: basta servire
`index.html` e la cartella `_next/`.

## Dopo il deploy

- Il sito non ha bisogno di variabili d'ambiente, database o chiavi API.
- La prima apertura mostra la schermata di caricamento del file: i dati restano nel browser di chi usa
  l'app.
- Se aggiorni il codice: `npm run build` e poi di nuovo `npx vercel deploy --prod`.
