# Facturen & garantie — Ontwerp

**Status:** goedgekeurd ontwerp, nog niet uitgewerkt. Stappenplan: `docs/superpowers/plans/2026-12-25-invoices.md`.

**Doel:** een nieuwe module `/invoices` ("Facturen") naast Personen, Taken, Energiebeheer… om aankopen bij te houden met hun factuur, zodat je bij een defect snel ziet of iets nog onder garantie valt en het bewijs meteen bij de hand hebt.

## Beslissingen (25-12-2026)

1. **Geen extra velden**: geen prijs, categorie, serienummer of notitie. Enkel wat hieronder staat.
2. **PDF van bij de start**: naast foto's kan je ook PDF-facturen (bv. uit mails) toevoegen.
3. **Einde garantie handmatig aanpasbaar**: standaard automatisch berekend, maar je kan het overschrijven (extra garantie, 5 jaar fabrieksgarantie…).
4. **Geen meldingen**: enkel een aanduiding bij de factuur zelf (badge in overzicht en detail).
5. **Back-up**: `UPLOAD_DIR` wordt vermoedelijk al mee geback-upt; even nakijken bij oplevering.

---

## 1. Wat de gebruiker kan

- Een aankoop toevoegen met:
  - **Wat** (omschrijving, bv. "Wasmachine Miele W1"), verplicht
  - **Datum van aankoop**, verplicht
  - **Winkel**: vrije tekst, met suggesties uit eerder gebruikte winkels
  - **Garantietermijn** in maanden: snelkeuzes geen, 6, 12, **24 (standaard)**, 36, 60, of zelf invullen
  - **Einde garantie**: automatisch berekend en live getoond; met "Aanpassen" kies je zelf een datum, met "Automatisch berekenen" ga je terug naar de berekende datum
  - **Factuur**: één of meer foto's (camera of galerij) en/of PDF-bestanden
- Een overzicht van alle aankopen met een garantiebadge per aankoop:
  - 🟢 *Onder garantie · nog 14 maanden*
  - 🟠 *Verloopt binnenkort · nog 45 dagen* (minder dan 60 dagen)
  - ⚪ *Garantie verlopen* / *Geen garantie*
- Zoeken op omschrijving of winkel, filteren op garantiestatus, sorteren op aankoopdatum of einde garantie.
- Een detailpagina met alle gegevens; foto's groot (tikken = schermvullend), PDF's openen in een nieuw tabblad.
- Bewerken, losse bestanden toevoegen of verwijderen, en de hele aankoop verwijderen (bestanden gaan mee weg).

Standaard 24 maanden omdat je in België als consument 2 jaar wettelijke garantie hebt op nieuwe goederen.

---

## 2. Datamodel (migratie `030_invoices.sql`)

**`invoices`**

| kolom | type | opmerking |
|---|---|---|
| `id` | UUID PK | |
| `title` | TEXT NOT NULL | wat er gekocht is |
| `store` | TEXT NULL | winkel |
| `purchase_date` | DATE NOT NULL | |
| `warranty_months` | INT NULL, CHECK `>= 0` | NULL of 0 = geen garantie |
| `warranty_until` | DATE NULL | het geldende einde van de garantie |
| `warranty_until_manual` | BOOLEAN NOT NULL DEFAULT FALSE | TRUE = door de gebruiker gekozen, niet herberekenen |
| `created_at` | TIMESTAMPTZ | |

**`invoice_files`** (meerdere bestanden per factuur)

| kolom | type |
|---|---|
| `id` | UUID PK |
| `invoice_id` | UUID FK → `invoices` ON DELETE CASCADE |
| `url` | TEXT NOT NULL (`/api/uploads/…`) |
| `kind` | TEXT NOT NULL CHECK IN (`'image'`, `'pdf'`) |
| `sort_order` | INT NOT NULL DEFAULT 0 |
| `created_at` | TIMESTAMPTZ |

Indexen op `invoices(warranty_until)`, `invoices(purchase_date)`, `invoice_files(invoice_id, sort_order)`. Open RLS-policies zoals de andere modules (PIN-check op app-niveau).

### Regels voor het einde van de garantie

- Pure functie `warrantyEndDate(purchaseDate, months)` in `src/lib/invoices/shared.ts`, gebruikt door client (live voorbeeld) en server (opslaan).
  - 31-01 + 1 maand → laatste dag van februari; 29-02 + 12 maanden → 28-02.
  - `months` NULL of 0 → `null` (geen garantie).
- **Automatisch** (`warranty_until_manual = false`): de server berekent `warranty_until` bij aanmaken en bij elke wijziging van datum of termijn. Een meegestuurde `warranty_until` wordt genegeerd.
- **Handmatig** (`warranty_until_manual = true`): de server bewaart de opgegeven datum en laat ze ongemoeid bij latere wijzigingen van datum of termijn. Een handmatige datum vóór de aankoopdatum wordt geweigerd.
- Terug naar automatisch: `warranty_until_manual = false` meesturen; de server herberekent.
- Status `warrantyStatus(warrantyUntil, today)`: `none` | `active` | `expiring` (≤ 60 dagen, constante `EXPIRING_SOON_DAYS`) | `expired`. De dag zelf telt nog als onder garantie.

---

## 3. Bestanden: foto's en PDF

De bestaande opslag in `UPLOAD_DIR` en de route `/api/uploads` worden uitgebreid, niet vervangen. Bestaande modules blijven werken zoals nu.

- **Upload** `POST /api/uploads` krijgt een optioneel formulierveld `profile=document`:
  - afbeelding → webp met max. 2400 px en kwaliteit 85 (in plaats van 1600 px / 80), zodat kleine letters op een kassaticket leesbaar blijven;
  - PDF → enkel toegelaten met dit profiel; inhoud moet met `%PDF-` beginnen; ongewijzigd bewaard als `<uuid>.pdf`;
  - max. 15 MB zoals nu; antwoord `{ url, kind }`.
- **Bestandsnamen**: patroon wordt `^[0-9a-f-]{36}\.(webp|pdf)$`.
- **Serveren** `GET /api/uploads/[file]`: `Content-Type` volgens extensie (`image/webp` of `application/pdf`), voor PDF `Content-Disposition: inline`, altijd `X-Content-Type-Options: nosniff`.
- **Verwijderen**: `deleteUploadByUrl` werkt voor beide extensies; bij verwijderen van een factuur of een los bestand wordt het bestand op schijf mee verwijderd.
- **Weergave**: foto's als miniatuur, tikken opent schermvullend. PDF's als tegel "📄 PDF openen" die het bestand in een nieuw tabblad opent (iframes tonen PDF's slecht op gsm).
- **Invoer**: knop "📷 Foto nemen" (`capture="environment"`) en knop "📎 Bestand kiezen" (`accept="image/*,application/pdf"`, meerdere tegelijk).

---

## 4. Code-opbouw (patroon van Taken/Personen)

**Nieuw**
- `supabase/migrations/030_invoices.sql`
- `src/lib/invoices/shared.ts` + test: types, `warrantyEndDate`, `warrantyStatus`, labels ("nog 14 maanden"), `isDateKey`
- `src/lib/invoices/validate.ts` + test: `parseInvoiceInput`, `applyInvoicePatch` (incl. regels handmatig/automatisch), `isUuid`
- `src/lib/invoices/queries.ts`: `findInvoices`, `findInvoice` (met bestanden), `findStores`
- `src/app/api/invoices/route.ts`: GET lijst, POST nieuw (met bestanden)
- `src/app/api/invoices/[id]/route.ts`: GET, PATCH, DELETE. Bestanden toevoegen of verwijderen gaat via PATCH met de volledige lijst `files`; de server verwijdert weggelaten bestanden van schijf.
- `src/app/api/invoices/stores/route.ts`: GET gebruikte winkels (suggesties)
- `src/lib/invoices/client.ts`, `src/lib/hooks/useInvoices.ts`, `src/lib/hooks/useInvoice.ts`
- `src/components/invoices/InvoiceFormDialog.tsx`, `InvoiceRow.tsx`, `WarrantyBadge.tsx`, `InvoiceFiles.tsx`, `FileViewer.tsx`
- `src/app/invoices/page.tsx`, `src/app/invoices/[id]/page.tsx`

**Wijzigen**
- `src/lib/uploads.ts`, `src/app/api/uploads/route.ts`, `src/app/api/uploads/[file]/route.ts`: profiel `document` en PDF
- `src/app/page.tsx`: tegel "🧾 Facturen" (indigo)
- `src/components/layout/AppShell.tsx`: `/invoices` zoals `/tasks`

"Vandaag" komt van de client, zoals bij Taken. Alle teksten in het Nederlands. Bestaande UI-componenten uit `src/components/ui`. Geen nieuwe npm-dependencies.

---

## 5. Buiten scope

- Meldingen of herinneringen (tv-dashboard, Taken).
- Prijs, categorie, serienummer, notitie.
- OCR / automatisch uitlezen van de factuur (zie idee 10 in `FEATURE_IDEAS.md`).
- Koppeling met producten uit Home Inventory.
