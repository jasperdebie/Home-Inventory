'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

export type EnergyInfoContent = {
  title: string;
  summary: string;
  bullets?: string[];
  tip?: string;
};

export const ENERGY_INFO = {
  flow: {
    title: '⚡ Live energiestroom',
    summary:
      'Toont in één oogopslag waar je stroom op dit moment vandaan komt en naartoe gaat: zonnepanelen (geel), elektriciteitsnet (blauw/groen), thuisbatterij (paars/groen) en je VW ID.7 op de oprit (blauw).',
    bullets: [
      'Verbruik nu = netafname + zon + batterij-ontlading (min wat er terug naar het net of in de batterij gaat).',
      'Snellere bolletjes op een lijn betekenen een hoger vermogen in watt.',
      'Staat de thuisbatterij op 0 W of is de auto geparkeerd, dan blijft de lijn subtiel gestippeld.',
    ],
    tip: 'Zie je blauwe bolletjes naar het huis én een piek boven 2,5 kW? Dan springt je thuisbatterij na 20 seconden automatisch bij tot 800 W.',
  },
  homeBattery: {
    title: '🔋 Thuisbatterij (Marstek Venus E 3.0)',
    summary:
      'Je plug-in thuisbatterij (5,12 kWh) communiceert lokaal via bekabelde Modbus TCP met Home Assistant en verwerkt zowel zonne-overschot als piekopvang.',
    bullets: [
      'Ondergrens (DOD 88%): de batterij ontlaadt nooit onder ~12% om de cellen gezond te houden.',
      'Stopcontactlimiet: laden en ontladen staan altijd begrensd op max. 800 W voor veilig gebruik op een gewoon stopcontact.',
      'Rendement (~76%): per volledige laad/ontlaad-cyclus gaat ongeveer 24% verloren aan omzetting. Rechtstreeks op de zon verbruiken blijft dus altijd voordeliger.',
    ],
    tip: 'Op grijze dagen houdt Home Assistant je batterij bewust in Piek-reserve (0 W) zodat ze klaarstaat voor echte pieken.',
  },
  car: {
    title: '🚗 VW ID.7 Tourer Pro & Thuisladen',
    summary:
      'Combineert live voertuigdata uit het VW EU Data Act-portaal (elke 15 minuten ververst) met de Thuisladen-schakelaar die je thuisbatterij beschermt.',
    bullets: [
      'Waarom beschermen? Je bedrijfswagen wordt vergoed via je laadpaal; je wil dus niet dat je eigen thuisbatterij zich leegtrekt in de auto.',
      'Directe bescherming: zet "Thuisladen" aan zodra je inplugt — je Marstek gaat meteen naar 0 W.',
      'Automatisch vangnet: vergeet je de knop, dan schakelt Home Assistant hem zelf aan zodra VW AC-laden (≥ 0,5 kW) meldt én je thuis > 1,2 kW afneemt.',
      'Klaar-om-tijdstip: schat de resterende laadtijd tot je laaddoel op basis van het actuele AC-laadvermogen en ~90% laadrendement.',
      'Automatisch uit: na 2 minuten onder 1 kW op je P1-meter (of zodra VW stopt met laden) gaat de knop vanzelf weer uit.',
    ],
    tip: 'Laad je op het werk of aan een snellader langs de snelweg (DC), dan blijft Thuisladen uit en werkt je thuisbatterij gewoon verder.',
  },
  costs: {
    title: '💰 Kosten & besparing',
    summary:
      'Berekent je variabele dagkosten, je directe zonnebesparing en de maandelijkse impact van je piek op basis van je exacte Energie.be Vast 03/26 contract (incl. 6% btw).',
    bullets: [
      'Stroom vandaag: afname × 25,55 c€/kWh min teruglevering × 2,44 c€/kWh.',
      'Privé vs. werkgever (CREG): kiest automatisch het officiële Vlaamse CREG-kwartaaltarief (Q4 2026: 32,25 c€/kWh · Q1 2027: 36,16 c€/kWh), zodat je meteen je echte eigen stroomkost én je netto CREG-marge ziet.',
      'Gas vandaag: gasverbruik in m³ × 79,03 c€/m³ (11,456 kWh/m³).',
      'Zon uitgespaard: elke zelf gebruikte kWh spaart 25,55 c€ uit (i.p.v. slechts 2,44 c€ injectievergoeding).',
      'Capaciteit (maand): € 12,60 basis voor het Vlaamse minimumforfait (2,5 kW) + € 5,04 per kW daarboven.',
    ],
    tip: 'Vaste jaarlijkse abonnementskosten zitten niet in deze dagteller; zo zie je zuiver het effect van je verbruik en pieken.',
  },
  strategy: {
    title: '🧠 Slimme dagstrategie',
    summary:
      'Vertaalt de zonnevoorspelling voor vandaag en morgen naar het slimste advies voor jouw vast enkelvoudig contract en 5,12 kWh thuisbatterij.',
    bullets: [
      'Grijze dag (< 1,5 kWh zon): focus op lage kwartierpieken en zet de batterij op Piek-reserve (0 W).',
      'Wisselvallige dag (1,5–4 kWh): combineer één groot toestel in de beste zonuren met spreiding.',
      'Zonnige dag (≥ 4 kWh): laat de batterij open (800 W) en draai wasmachine/vaatwasser rechtstreeks op de zon om ~24% batterijverlies te vermijden.',
    ],
    tip: 'Bij een vast enkelvoudig tarief loont het niet om de batterij helemaal uit het net vol te laden — enkel een kleine piekbuffer (~40%) op grijze dagen is zinvol.',
  },
  batteryControl: {
    title: '🎛️ Batterij-sturing (Modbus TCP)',
    summary:
      'Hiermee bepaal je rechtstreeks via Modbus TCP het maximale ontlaadvermogen van je Marstek Venus E 3.0 of start je handmatig een piekbuffer-laadsessie.',
    bullets: [
      'Volledig actief (800 W): de batterij dekt je huisverbruik tot 800 W (veilig voor stopcontact).',
      'Rustig ontladen (400 W): smeert je batterijlading rustiger uit over de avond.',
      'Piek-reserve (0 W): pauzeert ontladen zodat je reserve bewaard blijft voor pieken. Zonne-overschot laadt wél nog gewoon bij.',
      'Piekbuffer bijladen: laadt rustig op 800 W bij tot 40% en stopt automatisch bij 40% of als je huisafname boven 2,1 kW gaat.',
    ],
    tip: 'In Piek-reserve opent de automatisering bij > 2,5 kW na 20s vanzelf naar 800 W en vergrendelt na 30s onder 1,2 kW weer terug.',
  },
  automations: {
    title: '🤖 Automatisaties (Home Assistant)',
    summary:
      'Deze 6 automatisaties draaien 24/7 lokaal op je Home Assistant — ook als deze app dicht staat — om je pieken laag te houden en je batterij slim te sturen.',
    bullets: [
      'Elke schakelaar zet de bijbehorende Home Assistant-automatisering direct aan of uit.',
      'Onder elke regel zie je wanneer de automatisering het laatst in actie kwam.',
      'Daarnaast draait op de achtergrond een Modbus-watchdog die de batterijverbinding automatisch herstelt als die even wegvalt.',
    ],
    tip: 'Wil je eens een avond volledig zelf testen? Zet de betreffende schakelaar gerust even uit en nadien weer aan.',
  },
  peakGuard: {
    title: '📈 Kwartierpiek-bewaker',
    summary:
      'Bewaakt in real time je lopende Fluvius-klokkwartier (:00, :15, :30, :45) zodat je je maandpiek voor het Vlaamse capaciteitstarief niet onbedoeld verhoogt.',
    bullets: [
      'Donkere balk = al opgebouwde kwartierstand; lichte balk = verwachte eindstand als je huidige verbruik aanhoudt.',
      'Minimumforfait: in Vlaanderen betaal je altijd minstens voor 2,5 kW. Alles daaronder kost niets extra.',
      'Nog veilig te trekken: het constante vermogen dat je in de resterende minuten van dit kwartier nog mag gebruiken zonder boven je grens te gaan.',
      'Top 5 kwartierpieken (7 dagen): berekend uit 5-minuten P1-gemiddelden per klokkwartier, zodat je precies ziet welk moment je pieken veroorzaakt.',
    ],
    tip: 'Elke 1 kW hogere maandpiek kost gemiddeld € 5,04 extra voor die maand (op jaarbasis € 60,50/kW). Vermijd dus oven + kookplaat + wasmachine in hetzelfde kwartier.',
  },
  solarForecast: {
    title: '☀️ Zonnevoorspelling',
    summary:
      'Berekent per uur de verwachte opbrengst van je dakinstallatie (1,5 kWp · Zuid · 35° helling) op basis van Open-Meteo zonne-instraling voor jouw locatie.',
    bullets: [
      'Rekent met 86% systeemrendement (omvormer-, kabel- en temperatuurverlies).',
      'Beste uren: het aaneengesloten 2-uurs venster met de hoogste verwachte opbrengst — ideaal voor een uitstel-timer.',
      'Uitstel-timer pilletje: verschijnt automatisch in het adviesvakje wanneer uitstellen vandaag echt loont (betere zonuren later vandaag, piekgevaar, actief thuisladen of tijdens het koken 17u–19u).',
      'Toesteladvies bovenaan houdt rekening met kwartierpiekgevaar, live teruglevering, batterijlading en aankomende zon.',
    ],
    tip: 'Piekgevaar krijgt altijd voorrang op zonne-advies, zodat je nooit onbedoeld een hoge maandpiek trekt.',
  },
  todayTotals: {
    title: '📅 Dagtotalen (Vandaag)',
    summary:
      'Overzicht van alle opgetelde energie sinds middernacht (Belgische tijd), rechtstreeks uit je HomeWizard P1-meter, SMA Sunny Boy en Marstek Modbus.',
    bullets: [
      'Zon opgewekt: gemeten door je SMA Sunny Boy 1.5; "% zelf gebruikt" toont welk deel niet terug naar het net ging.',
      'Afgenomen / Teruggeleverd: nettostroom via je digitale Fluvius P1-meter.',
      'Batterij geladen / ontladen: totale kWh die vandaag de Marstek in en uit gingen.',
    ],
    tip: 'Hoe dichter "zelf gebruikt" bij 100% zit, hoe meer dure netstroom (25,6 c€/kWh) je vandaag hebt uitgespaard.',
  },
  charts: {
    title: '📊 Grafieken: 24u, 7d & Gas/verwarming',
    summary:
      'Interactieve historiek uit de langetermijnstatistieken van Home Assistant, gecombineerd met uurlijkse buitentemperatuur en je binnensensor (Hal).',
    bullets: [
      '24 uur: netafname (blauw), zon (geel) en het verloop van je batterij-% (groene lijn) per uur.',
      '7 dagen: dagelijkse stroom- en gaskost naast elkaar, inclusief de hoogste kwartierpiek per dag.',
      'Gas & verwarming: uurlijks gasverbruik (oranje) afgezet tegen de buitentemperatuur (blauwe lijn) — zo zie je exact op welke uren de ketel het hardst draait.',
    ],
    tip: 'Tik of klik op een uur- of dagbalk om de exacte cijfers van dat moment te bekijken.',
  },
  monthlyRoi: {
    title: '📈 Maandoverzicht, ID.7 CREG & batterij-ROI',
    summary:
      'Bundelt je nachtelijke sluimerverbruik, de maandelijkse ID.7 CREG-vergoeding, de opbrengst/terugverdientijd van je Marstek-batterij én je maandelijkse stroom-, gas- en piekhistoriek.',
    bullets: [
      'Sluimerverbruik: berekend uit het 25e percentiel van je rustige nachturen (01:00–05:00, laadnachten uitgefilterd). Elke 100 W continu kost ~€ 224/jaar.',
      'ID.7 CREG-check: telt voltooide thuisladingen automatisch op per maand en rekent met het officiële Vlaamse CREG-kwartaaltarief. Klik op de kWh om exact gelijk te trekken met Optimile.',
      'Marstek ROI: netto uitgespaard = ontladen × 25,55 c€ min geladen × 2,44 c€. Aankoopprijs én startmaand zijn met 1 klik aanpasbaar.',
      'Maandpieken: nieuwe maanden worden automatisch om 23:55 bewaard in Home Assistant; oudere Fluvius-maandpieken kan je eenmalig invullen voor je echte 12-maands gemiddelde.',
    ],
    tip: 'Eén hoge maandpiek telt op je jaarafrekening maar voor 1/12 mee — elke rustige maand onder 2,5 kW trekt je gemiddelde direct weer omlaag.',
  },
} as const satisfies Record<string, EnergyInfoContent>;

export type EnergyInfoKey = keyof typeof ENERGY_INFO;

export function InfoButton({
  infoKey,
  className = '',
}: {
  infoKey: EnergyInfoKey;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const content: EnergyInfoContent = ENERGY_INFO[infoKey];

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`Meer info over ${content.title}`}
        title="Meer informatie"
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-[11px] font-bold leading-none text-gray-500 transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-400/50 ${className}`}
      >
        i
      </button>

      <Dialog open={open} onClose={() => setOpen(false)} title={content.title}>
        <div className="space-y-3 text-sm text-gray-600">
          <p className="leading-relaxed text-gray-700">{content.summary}</p>

          {content.bullets && content.bullets.length > 0 && (
            <ul className="space-y-1.5 text-xs leading-relaxed text-gray-600">
              {content.bullets.map((bullet, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-0.5 text-amber-600">•</span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          )}

          {content.tip && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <span className="font-semibold">💡 Tip: </span>
              {content.tip}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              Sluiten
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
