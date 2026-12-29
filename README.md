This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Opslag voor afbeeldingen (`UPLOAD_DIR`)

De app heeft een persistente map waarin geüploade afbeeldingen (foto's van recepten, producten, personen, ...) bewaard kunnen worden. Die map overleeft redeploys.

| Omgeving | Waarde van `UPLOAD_DIR` | Hoe ingesteld |
|----------|-------------------------|---------------|
| Productie (Coolify) | `/data/uploads` | Persistent Storage → Volume gekoppeld aan `/data/uploads`, plus env-variabele `UPLOAD_DIR` (alleen runtime) |
| Lokaal | zelf te kiezen, bv. `./uploads` | `UPLOAD_DIR=./uploads` in `.env.local` |

**Richtlijnen voor implementaties die afbeeldingen gebruiken:**

- Lees het pad altijd uit `process.env.UPLOAD_DIR`, nooit hardcoded. Ontbreekt de variabele, geef dan een duidelijke fout.
- Schrijf **niet** naar `public/` of ergens anders onder `/app`: de container wordt bij elke deploy vervangen, en Next.js serveert in `public/` enkel bestanden die er bij de build al stonden.
- Serveer afbeeldingen via een API-route (bv. `/api/uploads/[file]`) die het bestand uit `UPLOAD_DIR` leest. Valideer de bestandsnaam zodat er geen paden buiten de map gelezen kunnen worden (`..`, `/`).
- Sla in de database enkel de bestandsnaam of de URL naar die API-route op (bv. in de bestaande `image_url`-kolommen), niet het volledige pad op schijf.
- Verklein en comprimeer foto's bij upload (bv. met `sharp`) en gebruik unieke bestandsnamen (bv. een UUID) om conflicten te vermijden.
- Verwijder het bestand wanneer het bijhorende record of de foto verwijderd wordt.

> Backups: de afbeeldingen zitten niet in de databank, enkel de verwijzingen ernaar. Het Coolify-volume wordt meegenomen in de volledige Proxmox-backup van de Coolify-VM.

## Facturen in Google Drive

Foto's en PDF's van facturen staan in een Google Drive-map; in de database staat enkel een verwijzing (`/api/invoice-files/<drive-id>.webp|pdf`). Oudere facturen met bestanden op schijf (`/api/uploads/...`) blijven werken.

| Variabele | Waarde |
|-----------|--------|
| `GOOGLE_DRIVE_FOLDER_ID` | ID van de map (het laatste deel van de map-URL) |
| `GOOGLE_DRIVE_CLIENT_ID` / `GOOGLE_DRIVE_CLIENT_SECRET` | OAuth-client (type "Web application") uit Google Cloud, met de Drive API aan en redirect-URI `http://localhost:53682/callback` |
| `GOOGLE_DRIVE_REFRESH_TOKEN` | eenmalig op te halen met `node scripts/drive-auth.mjs <client-id> <client-secret>` |

Zet ze in `.env.local` en in Coolify (runtime).

## Home Assistant (Energie-scherm op het TV-dashboard)

Het vierde scherm van `/tv-dashboard` toont P1-meter (HomeWizard), gas en de Marstek-thuisbatterij. De server haalt de data op via `/api/energy`; het token komt nooit in de browser.

| Variabele | Voorbeeld | Waar |
|-----------|-----------|------|
| `HA_URL` | `http://192.168.1.51` | `.env.local` en Coolify (runtime) |
| `HA_TOKEN` | long-lived access token (HA → profiel → Beveiliging) | `.env.local` en Coolify (runtime) |

De gebruikte entity-ID's en zonnepanelen-instellingen (standaard 1,5 kWp, Zuid, 35°) staan in `src/lib/energy/shared.ts` (optioneel overschrijfbaar met `SOLAR_KWP`, `SOLAR_TILT`, `SOLAR_AZIMUTH`). "Vandaag"-waarden zijn de huidige meterstand min de stand om middernacht (via de history-API van HA); de zonnevoorspelling gebruikt Open-Meteo op basis van de HA-locatie.

## Afvalkalender (Recycle! / Fost Plus)

De app haalt ophaaldata automatisch op via de publieke Recycle!-API (`api.fostplus.be/recyclecms/public/v1`) zonder API-sleutel of omgevingsvariabelen.

- Voer eenmalig de migratie `supabase/migrations/031_waste_calendar.sql` uit.
- Stel je adres (postcode, straat, huisnummer en optioneel einduur op de ophaaldag) in via **Taken (`/tasks`) → 🗑️ Afval**.
- Actieve ophalingen verschijnen automatisch de dag vóór ophaling en op de ophaaldag zelf (tot het ingestelde uur, standaard 10:00) in **Te doen** op `/tv-dashboard` én bovenaan `/tasks`, met een knop **✓ Staat buiten** die tussen beide schermen synchroniseert.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
