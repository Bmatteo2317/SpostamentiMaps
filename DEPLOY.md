# Mettere l'app su Vercel

Il progetto è pronto: c'è `vercel.json` con le impostazioni giuste.

## Cosa serve

- Un account gratis su [vercel.com](https://vercel.com).
- Nient'altro: nessuna chiave API, nessun database, nessuna variabile d'ambiente.

## Modo 1 · da GitHub

1. Vai su [vercel.com/new](https://vercel.com/new) e scegli **Import Git Repository**.
2. Scegli il repository `SpostamentiMaps`.
3. Premi **Deploy** senza cambiare niente. Vercel legge `vercel.json` e riconosce Next.js da solo.
4. Dopo circa un minuto Vercel mostra l'indirizzo pubblico `https://….vercel.app`.

Ogni volta che fai un commit su `main`, Vercel ricompila e pubblica da solo.

## Modo 2 · dal terminale

Serve Node.js 20 o successivo.

```bash
npx vercel login
npx vercel deploy --prod
```

La prima volta Vercel chiede il nome del progetto: premi Invio. Alla fine stampa
l'indirizzo pubblico.

## Modo 3 · solo il sito già compilato

```bash
npm ci
npm run build
npx vercel deploy out --prod
```

Funziona anche su Netlify o su qualsiasi hosting statico: basta servire `index.html` e la
cartella `_next/`. Se hai scaricato lo zip `timeline-viaggi.zip`, la stessa cartella si
chiama `sito-pronto/` ed è già compilata.

## Impostazioni già pronte

- `vercel.json`: framework `nextjs`, installazione con `npm ci`, build con `npm run build`.
- `next.config.ts`: `output: "export"`, quindi il risultato è un sito statico.
- `package.json`: `engines.node >= 20`.
- `package-lock.json`: le versioni delle librerie sono bloccate.
- `.gitignore`: `node_modules`, `.next`, `out` e `.vercel` non vanno su GitHub.

Il build è stato provato da zero con `npm ci` e `npm run build`: finisce senza errori e
crea `out/`.

## Dopo il deploy

- Il sito non ha backend: i file della Timeline restano nel browser di chi usa l'app.
- La prima apertura mostra la schermata per caricare il file.
- Se cambi il codice: fai un commit su GitHub, oppure `npm run build` e
  `npx vercel deploy --prod`.
