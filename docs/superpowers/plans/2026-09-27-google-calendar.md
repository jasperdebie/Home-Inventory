# Agenda (Google Calendar-koppeling) — Plan

**Goal:** Een nieuwe module `/calendar` die de afspraken uit een Gmail-agenda toont, samen met wat de app al kent (taken, verjaardagen, herinneringen), plus een agendablok op het tv-dashboard.

**Aanpak:** Google Calendar API via een **service account**. De Gmail-agenda wordt gedeeld met het e-mailadres van dat service account; de server haalt met een eigen ondertekend JWT een toegangstoken op en leest de afspraken. Geen Google-login in de app, geen OAuth-toestemmingsscherm, geen verlopende refresh tokens.

**Fasering:**
- **Fase 1 (dit plan, uitgewerkt):** afspraken **lezen** en tonen.
- **Fase 2 (later, schets onderaan):** afspraken aanmaken vanuit de app en taken van categorie `appointment` naar Google sturen.

**Tech Stack:** zoals de rest van het project — Next.js 16 (App Router), React 19, TypeScript, Postgres via `postgres`, Tailwind v4, `node --test`.

## Global Constraints

- Alle UI-teksten en foutmeldingen in het **Nederlands**.
- **Geen nieuwe npm-dependencies.** Het JWT wordt ondertekend met `node:crypto` (`createSign('RSA-SHA256')`), de Google API wordt aangesproken met `fetch`. Geen `googleapis`-pakket nodig.
- Google-sleutels en tokens blijven **uitsluitend op de server** (API-routes, `src/lib/calendar/google.ts`). Niets met `NEXT_PUBLIC_`.
- Tijdzone overal `Europe/Brussels`. Datums in de app blijven `'YYYY-MM-DD'`; Google-tijdstippen worden als ISO-string met offset doorgegeven.
- "Vandaag" en het gevraagde bereik komen van de client, zoals bij de andere modules.
- Pure logica in `src/lib/calendar/shared.ts` zonder `@/`-imports en zonder React, zodat `node --test` ze rechtstreeks kan laden.
- Bestaande UI-componenten uit `src/components/ui` gebruiken.
- Tests: `npm test`. Type-check: `npx tsc --noEmit`.

## Review Focus

1. **De Google-sleutel lekt nergens**: niet naar de browser, niet in logs, niet in Git (`.env.local` staat niet in de repo).
2. **Afspraken van een hele dag** (Google geeft `date`, geen `dateTime`) staan op de juiste dag en niet een dag te vroeg door tijdzone-omrekening. `end.date` is bij Google *exclusief*.
3. **Afspraken over meerdere dagen** verschijnen op elke dag waarop ze lopen.
4. **Terugkerende afspraken** worden correct uitgevouwen (via `singleEvents=true`, niet zelf rekenen).
5. **Als Google niet bereikbaar is**, toont de kalender nog steeds taken en verjaardagen, met een duidelijke melding in plaats van een lege pagina.

---

## Stap 0 — Voorbereiding in Google (handwerk, geen code)

Uit te voeren met het **privé Gmail-account** waar de agenda op staat (niet met een werkaccount: daar kan de beheerder het aanmaken van sleutels blokkeren).

1. **Google Cloud-project aanmaken**
   - Ga naar https://console.cloud.google.com en log in met het Gmail-account.
   - Bovenaan: projectkiezer → *New project* → naam `home-inventory` → *Create*.
   - Er is **geen betaalaccount** nodig. Voeg er ook geen toe.

2. **Calendar API aanzetten**
   - *APIs & Services* → *Library* → zoek "Google Calendar API" → *Enable*.

3. **Service account aanmaken**
   - *IAM & Admin* → *Service Accounts* → *Create service account*.
   - Naam: `home-inventory-calendar`. Rollen toekennen: **overslaan** (niet nodig).
   - Noteer het e-mailadres, iets als `home-inventory-calendar@home-inventory-xxxx.iam.gserviceaccount.com`.

4. **Sleutel downloaden**
   - Open het service account → tab *Keys* → *Add key* → *Create new key* → **JSON** → het bestand wordt gedownload.
   - Dit bestand is een wachtwoord: niet in de projectmap zetten, niet committen, niet mailen. Bewaar het bv. in je wachtwoordmanager.
   - Uit het JSON-bestand heb je twee velden nodig: `client_email` en `private_key`.

5. **Agenda delen met het service account**
   - Ga naar https://calendar.google.com → tandwiel → *Instellingen*.
   - Links onder *Instellingen voor mijn agenda's*: kies de agenda.
   - *Delen met bepaalde personen of groepen* → *Personen toevoegen* → plak het e-mailadres van het service account.
   - Recht: **"Alle details van afspraken bekijken"** voor fase 1. (Voor fase 2 later wijzigen naar "Wijzigingen aanbrengen in afspraken".)
   - Herhaal dit voor elke extra agenda die in de app moet komen (bv. een gedeelde gezinsagenda).

6. **Agenda-ID opzoeken**
   - Zelfde instellingenpagina → sectie *Agenda integreren* → *Agenda-ID*.
   - Voor de hoofdagenda is dat gewoon het Gmail-adres; voor extra agenda's iets als `abc123@group.calendar.google.com`.

7. **Omgevingsvariabelen instellen**, zowel in `.env.local` (lokaal) als bij de hosting:

   ```
   GOOGLE_SERVICE_ACCOUNT_EMAIL=home-inventory-calendar@home-inventory-xxxx.iam.gserviceaccount.com
   GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
   GOOGLE_CALENDAR_IDS=jouwnaam@gmail.com,abc123@group.calendar.google.com
   AUTH_SECRET=<lange willekeurige string, zie stap 1>
   ```

   De private key staat op één regel met letterlijke `\n`; de code zet die om naar echte regeleinden.

**Controle:** na stap 2 van de code (hieronder) moet `GET /api/calendar/health` "ok" teruggeven met de namen van de agenda's.

---

## Stap 1 — Login-cookie beveiligen (vóór de koppeling)

**Waarom:** nu is de cookie `home-inventory-auth=authenticated`. Wie dat weet, kan de cookie zelf zetten en is binnen, zonder pincode. Met de agenda erbij geeft dat toegang tot je privé-afspraken. Daarnaast staat er een standaardpincode (`'2907'`) in `src/app/api/auth/verify-pin/route.ts`, die op GitHub leesbaar is als `APP_PIN` ontbreekt.

**Wat:**
- Nieuwe env var `AUTH_SECRET`.
- `verify-pin`: zet als cookiewaarde een ondertekend token (bv. `<vervaldatum>.<HMAC-SHA256(vervaldatum, AUTH_SECRET)>`).
- `middleware.ts`: controleert de handtekening en vervaldatum met Web Crypto (`crypto.subtle`, want middleware draait in de edge-runtime).
- Standaardpincode verwijderen: zonder `APP_PIN` weigert de login.
- Gevolg: iedereen moet één keer opnieuw de pincode ingeven.

**Bestanden:** `src/app/api/auth/verify-pin/route.ts`, `src/middleware.ts`, nieuw `src/lib/auth/token.ts` (+ test).

---

## Stap 2 — Google-client op de server

**Nieuw:** `src/lib/calendar/google.ts` (server-only)

- `getAccessToken()`:
  - bouwt een JWT: header `{alg:'RS256',typ:'JWT'}`, claims `iss` = service-account-e-mail, `scope` = `https://www.googleapis.com/auth/calendar.readonly`, `aud` = `https://oauth2.googleapis.com/token`, `iat`, `exp` (= iat + 3600).
  - ondertekent met `createSign('RSA-SHA256')` en de private key.
  - `POST https://oauth2.googleapis.com/token` met `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=<jwt>`.
  - bewaart het token in het geheugen tot ±5 minuten vóór het verloopt.
- `listEvents(calendarId, timeMin, timeMax)`:
  - `GET https://www.googleapis.com/calendar/v3/calendars/{calendarId}/events`
  - parameters: `singleEvents=true` (terugkerende afspraken uitgevouwen), `orderBy=startTime`, `timeZone=Europe/Brussels`, `maxResults=250`, `timeMin`, `timeMax`.
  - volgt `nextPageToken` tot alles binnen is.
  - vraagt enkel de nodige velden op (`fields=items(id,summary,location,description,start,end,status,htmlLink),nextPageToken`).
  - negeert afspraken met `status = 'cancelled'`.
- `getCalendarMeta(calendarId)`: naam en kleur (`GET /calendars/{id}`), voor de legende.
- Resultaten in het geheugen cachen per (agenda, bereik) voor 5 minuten, zodat het tv-dashboard Google niet om de paar seconden aanspreekt.
- Duidelijke fouten: 403 = agenda niet gedeeld met het service account; 404 = verkeerde agenda-ID; ontbrekende env vars = "Agenda niet geconfigureerd".

**Nieuw:** `src/app/api/calendar/health/route.ts` — probeert een token op te halen en de agenda-namen te lezen. Handig om stap 0 te controleren.

---

## Stap 3 — Pure logica en tests

**Nieuw:** `src/lib/calendar/shared.ts` + `shared.test.ts`

- Type:
  ```ts
  type CalendarItem = {
    id: string;
    source: 'google' | 'task' | 'birthday' | 'reminder';
    title: string;
    allDay: boolean;
    start: string;   // 'YYYY-MM-DD' of ISO-tijdstip
    end: string;     // idem; bij allDay exclusief (zoals Google)
    location?: string;
    calendarId?: string;
    href?: string;   // link naar taak/persoon in de app of naar Google
  };
  ```
- `fromGoogleEvent(event, calendarId)`: zet `start.date` / `start.dateTime` om naar `CalendarItem`.
- `itemsByDay(items, from, to)`: groepeert per dag; afspraken over meerdere dagen komen op elke dag.
- `monthGrid(year, month)`: de weken (maandag als eerste dag) voor de maandweergave.
- `isValidRange(from, to)`: max. 100 dagen, `from <= to`.
- Tests voor: hele-dag-afspraak, afspraak die over middernacht loopt, meerdaagse afspraak, maand die op zondag begint, februari in een schrikkeljaar.

---

## Stap 4 — API-route `/api/calendar`

**Nieuw:** `src/app/api/calendar/route.ts`

`GET /api/calendar?from=2026-10-01&to=2026-10-31`

1. Bereik valideren (`isValidRange`), anders 400.
2. Parallel ophalen:
   - Google-afspraken voor elke ID in `GOOGLE_CALENDAR_IDS`.
   - Taken: `next_due` binnen het bereik (niet-gearchiveerd). Optioneel: de volgende keren van terugkerende taken projecteren met de bestaande schemalogica in `src/lib/tasks/shared.ts`.
   - Verjaardagen en herinneringen: hergebruik de logica uit `src/lib/people/shared.ts` (`nextOccurrence`).
3. Antwoord:
   ```json
   { "items": [...], "calendars": [{ "id": "...", "name": "...", "color": "#..." }], "warnings": ["Google Agenda kon niet geladen worden"] }
   ```
   Als Google faalt, komen de app-items er toch in en staat er een waarschuwing bij (zie Review Focus 5).

---

## Stap 5 — Client-API en hook

**Nieuw:**
- `src/lib/calendar/client.ts` — `calendarApi.list(from, to)`, zoals `src/lib/tasks/client.ts`.
- `src/lib/hooks/useCalendar.ts` — `useCalendar(from, to)` met `items`, `calendars`, `warnings`, `loading`, `error`, `refresh`.

---

## Stap 6 — Kalenderpagina

**Nieuw:**
- `src/app/calendar/page.tsx`
- `src/components/calendar/MonthView.tsx` — maandraster, per dag een paar gekleurde regels + "+3 meer".
- `src/components/calendar/AgendaList.tsx` — lijst per dag (standaard op gsm).
- `src/components/calendar/DayDialog.tsx` — alle items van één dag; tik op een item → taak/persoon in de app of "Openen in Google Agenda" (`htmlLink`).
- `src/components/calendar/Legend.tsx` — kleur per bron/agenda, aan- en uitvinkbaar.

**Gedrag:**
- Knoppen ‹ vorige · Vandaag · volgende ›, schakelaar Maand / Lijst.
- Kleuren: Google-agenda's in hun eigen Google-kleur; taken teal; verjaardagen roze; herinneringen oranje.
- Knop "Nieuwe afspraak" opent in fase 1 gewoon Google Agenda in een nieuw tabblad.

**Navigatie:** tegel op de startpagina (`src/app/page.tsx`) en item in `Sidebar` / `BottomNav`, zoals de andere modules.

---

## Stap 7 — Tv-dashboard

- In `src/app/tv-dashboard/page.tsx` een extra scherm **"Agenda"** (naast Binnenkort, Voorraad, Boodschappen), of een blok "Vandaag" op het scherm "Binnenkort".
- Toont vandaag + de komende 6 dagen, met uur, titel en plaats.
- Vernieuwt mee met de bestaande `REFRESH_INTERVAL_MS` (5 minuten), wat samenvalt met de servercache.

---

## Stap 8 — Offline (PWA)

- `src/sw.ts` gebruikt nu `defaultCache` van Serwist. Controleren dat `/api/calendar` met *NetworkFirst* gecachet wordt, zodat de laatst geladen agenda zichtbaar blijft zonder internet. Zo niet: een eigen `runtimeCaching`-regel toevoegen.
- In de UI tonen wanneer de gegevens uit de cache komen ("Laatst bijgewerkt om 14:05").

---

## Stap 9 — Eindcontrole

- `npm test`, `npx tsc --noEmit`, `npm run lint`.
- Handmatig testen met echte afspraken in Google:
  - een afspraak met uur, een hele-dag-afspraak, een afspraak over drie dagen, een wekelijks terugkerende afspraak, een verwijderde afspraak.
  - een afspraak in Google aanpassen → na max. 5 minuten zichtbaar in de app.
- Delen van de agenda tijdelijk intrekken → de app toont de waarschuwing, taken en verjaardagen blijven zichtbaar.
- Controleren in de browser (DevTools → Network) dat nergens de private key of het toegangstoken naar de browser gaat.
- Env vars instellen bij de hosting en daar opnieuw testen.

---

## Fase 2 — Schrijven naar Google (schets, later)

- Agenda-deling wijzigen naar **"Wijzigingen aanbrengen in afspraken"**; scope naar `https://www.googleapis.com/auth/calendar.events`.
- `createEvent`, `updateEvent`, `deleteEvent` in `google.ts` (`POST/PATCH/DELETE .../events`).
- Formulier "Nieuwe afspraak" in de app (titel, dag, hele dag / van–tot, plaats, agenda).
- Taken van categorie `appointment` automatisch als afspraak in Google zetten:
  - migratie `028_tasks_google_event.sql`: kolom `google_event_id TEXT` op `tasks`.
  - bij aanmaken/wijzigen/archiveren van de taak de afspraak mee aanpassen.
  - enkel richting app → Google; wijzigingen in Google overschrijven de taak niet.
- Beperking service account: kan geen uitnodigingen naar deelnemers sturen.

---

## Open keuzes (standaard tussen haakjes)

1. Welke agenda's? (enkel de hoofdagenda van het Gmail-account)
2. Terugkerende taken meerdere keren tonen, of enkel de eerstvolgende keer? (enkel eerstvolgende)
3. Tv-dashboard: apart scherm of blok op "Binnenkort"? (apart scherm)
4. Stap 1 (cookie beveiligen) nu meteen, of als aparte wijziging? (meteen, vóór stap 2)
