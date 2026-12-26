import {
  computeHousePower,
  computeSelfConsumption,
  describeBatteryPower,
  describeHouseSources,
  formatAmount,
  formatPower,
  IDLE_THRESHOLD_W,
  type EnergySnapshot,
} from '@/lib/energy/shared';

type EnergyFlowDiagramProps = {
  data: EnergySnapshot;
  dark?: boolean;
  /** Compactere schaal voor mobiel/app; op TV-dashboard iets ruimer. */
  variant?: 'app' | 'tv';
};

function flowDuration(watts: number): string {
  const abs = Math.abs(watts);
  if (abs >= 2000) return '1.1s';
  if (abs >= 800) return '1.7s';
  if (abs >= 250) return '2.4s';
  return '3.2s';
}

export function EnergyFlowDiagram({ data, dark = false, variant = 'app' }: EnergyFlowDiagramProps) {
  const { grid, battery, pv, gas } = data;
  const batteryOnline = battery.socPercent !== null;
  const housePowerW = computeHousePower(grid.powerW, pv.powerW, battery.powerW, batteryOnline);
  const houseSources = describeHouseSources(grid.powerW, pv.powerW, battery.powerW, batteryOnline);
  const selfConsumption = computeSelfConsumption(pv.todayKWh, grid.exportTodayKWh);
  const batteryStatus = describeBatteryPower(battery.powerW);

  const pvWatts = Math.max(0, pv.powerW ?? 0);
  const pvActive = pvWatts > IDLE_THRESHOLD_W;

  const gridWatts = grid.powerW ?? 0;
  const gridImporting = grid.powerW !== null && gridWatts > IDLE_THRESHOLD_W;
  const gridExporting = grid.powerW !== null && gridWatts < -IDLE_THRESHOLD_W;

  const batWatts = battery.powerW ?? 0;
  const batCharging = battery.powerW !== null && batWatts < -IDLE_THRESHOLD_W;
  const batDischarging = battery.powerW !== null && batWatts > IDLE_THRESHOLD_W;

  const showCar = data.car !== null || data.carChargingHome;
  // Alleen tonen als thuisladen wanneer de schakelaar echt aanstaat (handmatig of via verse VW-check in HA).
  const carChargingAtHome = data.carChargingHome;
  const carWatts =
    data.car?.charging && data.car.chargePowerKw !== null && data.car.chargePowerKw > 0.1
      ? Math.round(data.car.chargePowerKw * 1000)
      : 1600;

  const soc = battery.socPercent !== null ? Math.min(100, Math.max(0, battery.socPercent)) : 0;
  const socFillColor = soc <= 15 ? '#ef4444' : soc <= 40 ? '#f59e0b' : '#10b981';

  // Kleuren afgestemd op licht (app / dag-TV) vs donker (AMOLED nacht-TV).
  const surface = dark
    ? 'bg-neutral-900 border border-neutral-800 text-neutral-100'
    : 'bg-gradient-to-br from-slate-50 via-white to-amber-50/40 border border-gray-200/90 text-gray-900 shadow-sm';
  const muted = dark ? 'text-neutral-400' : 'text-gray-500';
  const subtle = dark ? 'text-neutral-500' : 'text-gray-400';
  const pillBg = dark ? 'bg-neutral-800/90 text-neutral-300' : 'bg-white/90 text-gray-600 border border-gray-200/80 shadow-xs';
  const idleStroke = dark ? '#404040' : '#cbd5e1';
  const houseWallFront = dark ? '#262626' : '#f1f5f9';
  const houseWallSide = dark ? '#1f1f1f' : '#e2e8f0';
  const houseRoof = dark ? '#334155' : '#1e293b';
  const houseRoofSide = dark ? '#1e293b' : '#0f172a';
  const houseStroke = dark ? '#525252' : '#94a3b8';
  const windowFill = dark ? '#fbbf24' : '#334155';
  const pylonStroke = dark ? '#737373' : '#64748b';
  const batBody = dark ? '#262626' : '#ffffff';
  const batBorder = dark ? '#525252' : '#94a3b8';

  const bigNum = variant === 'tv' ? 'text-4xl' : 'text-2xl sm:text-3xl';
  const midNum = variant === 'tv' ? 'text-3xl' : 'text-xl sm:text-2xl';
  const labelText = variant === 'tv' ? 'text-sm' : 'text-[11px] sm:text-xs';

  // Kleur van de streep onder "Verbruik nu" op basis van voornaamste bron.
  const houseAccent =
    pvActive && !gridImporting
      ? 'bg-amber-400'
      : batDischarging && !gridImporting
        ? 'bg-violet-500'
        : gridImporting
          ? 'bg-sky-500'
          : 'bg-emerald-500';

  const gridLineColor = gridExporting ? '#10b981' : gridImporting ? '#0ea5e9' : idleStroke;
  const batLineColor = batCharging ? '#10b981' : batDischarging ? '#8b5cf6' : idleStroke;
  const pvLineColor = pvActive ? '#f59e0b' : idleStroke;
  const carLineColor = carChargingAtHome ? '#0ea5e9' : idleStroke;

  const gridLabelShort = gridExporting ? 'teruglevering' : gridImporting ? 'afname' : grid.powerW === null ? 'onbekend' : 'in balans';
  const batLabelShort = batCharging
    ? 'laden'
    : batDischarging
      ? 'ontladen'
      : battery.maxDischargeW === 0
        ? 'piek-reserve'
        : batteryStatus.label.toLowerCase();

  return (
    <div className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 ${surface}`}>
      {/* Bovenste rij: Verbruik nu (links) & Zon (rechts) */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className={`font-semibold uppercase tracking-wider ${labelText} ${muted}`}>Verbruik nu</div>
          <div className={`mt-0.5 font-bold tabular-nums leading-none ${bigNum}`}>
            {housePowerW === null ? '–' : formatPower(housePowerW)}
          </div>
          <div className={`mt-2 h-1.5 w-24 rounded-full ${houseAccent}`} />
          <div className={`mt-1.5 text-xs sm:text-sm ${muted}`}>{houseSources}</div>
        </div>

        <div className="text-right">
          <div className={`font-semibold uppercase tracking-wider ${labelText} ${pvActive ? 'text-amber-500' : muted}`}>
            ☀️ Zon
          </div>
          <div className={`mt-0.5 font-bold tabular-nums leading-none ${bigNum}`}>
            {pv.powerW === null ? '0 W' : formatPower(pv.powerW)}
          </div>
          <div className={`mt-1.5 text-xs sm:text-sm ${muted}`}>
            {pv.todayKWh !== null ? `${formatAmount(pv.todayKWh, 'kWh', 2)} vandaag` : '–'}
          </div>
          {selfConsumption && (
            <div className={`text-[11px] sm:text-xs ${subtle}`}>{selfConsumption.percent}% eigen gebruik</div>
          )}
        </div>
      </div>

      {/* Centrale isometrische SVG met geanimeerde energiestromen */}
      <div className="relative -my-2 select-none">
        <svg
          viewBox={showCar ? '0 0 560 332' : '0 0 560 285'}
          className="mx-auto w-full max-w-[540px]"
          role="img"
          aria-label={`Energiestroom: huis ${housePowerW ?? 0} W, zon ${pvWatts} W, net ${gridWatts} W, batterij ${Math.round(soc)}%${showCar ? `, auto ${carChargingAtHome ? 'aan het laden' : 'geparkeerd'}` : ''}`}
        >
          <defs>
            <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity={pvActive ? '0.65' : '0.18'} />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
            </radialGradient>
            <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Zachte vloerschaduw onder huis */}
          <ellipse cx="282" cy="212" rx="115" ry="26" fill={dark ? '#000000' : '#94a3b8'} opacity={dark ? 0.5 : 0.16} />

          {/* === STROOMLIJNEN === */}
          {/* 1. Zon -> Dak zonnepanelen */}
          <path
            id="flow-pv"
            d="M 405 34 Q 360 72 318 118"
            fill="none"
            stroke={pvLineColor}
            strokeWidth={pvActive ? 3.5 : 2}
            strokeLinecap="round"
            strokeDasharray={pvActive ? 'none' : '4 5'}
            opacity={pvActive ? 0.85 : 0.45}
          />
          {pvActive && (
            <>
              <circle r="5" fill="#fbbf24" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(pvWatts)} repeatCount="indefinite" path="M 405 34 Q 360 72 318 118" />
              </circle>
              <circle r="4" fill="#fde68a" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(pvWatts)} begin="-0.9s" repeatCount="indefinite" path="M 405 34 Q 360 72 318 118" />
              </circle>
            </>
          )}

          {/* 2. Elektriciteitsmast <-> Huis */}
          <path
            d="M 108 214 Q 158 216 218 188"
            fill="none"
            stroke={gridLineColor}
            strokeWidth={gridImporting || gridExporting ? 3.5 : 2}
            strokeLinecap="round"
            strokeDasharray={gridImporting || gridExporting ? 'none' : '4 5'}
            opacity={gridImporting || gridExporting ? 0.9 : 0.45}
          />
          {gridImporting && (
            <>
              <circle r="5" fill="#38bdf8" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(gridWatts)} repeatCount="indefinite" path="M 108 214 Q 158 216 218 188" />
              </circle>
              <circle r="4" fill="#bae6fd" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(gridWatts)} begin="-0.85s" repeatCount="indefinite" path="M 108 214 Q 158 216 218 188" />
              </circle>
            </>
          )}
          {gridExporting && (
            <>
              <circle r="5" fill="#10b981" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(gridWatts)} repeatCount="indefinite" path="M 218 188 Q 158 216 108 214" />
              </circle>
              <circle r="4" fill="#a7f3d0" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(gridWatts)} begin="-0.85s" repeatCount="indefinite" path="M 218 188 Q 158 216 108 214" />
              </circle>
            </>
          )}

          {/* 3. Huis <-> Thuisbatterij */}
          <path
            d="M 342 188 Q 392 214 432 212"
            fill="none"
            stroke={batLineColor}
            strokeWidth={batCharging || batDischarging ? 3.5 : 2}
            strokeLinecap="round"
            strokeDasharray={batCharging || batDischarging ? 'none' : '4 5'}
            opacity={batCharging || batDischarging ? 0.9 : 0.45}
          />
          {batCharging && (
            <>
              <circle r="5" fill="#10b981" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(batWatts)} repeatCount="indefinite" path="M 342 188 Q 392 214 432 212" />
              </circle>
              <circle r="4" fill="#a7f3d0" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(batWatts)} begin="-0.85s" repeatCount="indefinite" path="M 342 188 Q 392 214 432 212" />
              </circle>
            </>
          )}
          {batDischarging && (
            <>
              <circle r="5" fill="#a78bfa" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(batWatts)} repeatCount="indefinite" path="M 432 212 Q 392 214 342 188" />
              </circle>
              <circle r="4" fill="#ddd6fe" filter="url(#softGlow)">
                <animateMotion dur={flowDuration(batWatts)} begin="-0.85s" repeatCount="indefinite" path="M 432 212 Q 392 214 342 188" />
              </circle>
            </>
          )}

          {/* 4. Huis -> Auto / laadpaal (onder midden) */}
          {showCar && (
            <>
              <path
                d="M 276 226 Q 268 250 280 270"
                fill="none"
                stroke={carLineColor}
                strokeWidth={carChargingAtHome ? 3.5 : 2}
                strokeLinecap="round"
                strokeDasharray={carChargingAtHome ? 'none' : '4 5'}
                opacity={carChargingAtHome ? 0.95 : 0.45}
              />
              {carChargingAtHome && (
                <>
                  <circle r="5" fill="#38bdf8" filter="url(#softGlow)">
                    <animateMotion
                      dur={flowDuration(carWatts)}
                      repeatCount="indefinite"
                      path="M 276 226 Q 268 250 280 270"
                    />
                  </circle>
                  <circle r="4" fill="#bae6fd" filter="url(#softGlow)">
                    <animateMotion
                      dur={flowDuration(carWatts)}
                      begin="-0.8s"
                      repeatCount="indefinite"
                      path="M 276 226 Q 268 250 280 270"
                    />
                  </circle>
                </>
              )}
            </>
          )}

          {/* === ZON (rechtsboven) === */}
          <g transform="translate(414, 28)">
            <circle r="28" fill="url(#sunGlow)" />
            <circle r="11" fill={pvActive ? '#f59e0b' : dark ? '#525252' : '#cbd5e1'} />
            {pvActive &&
              [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <line
                  key={deg}
                  x1="0"
                  y1="-15"
                  x2="0"
                  y2="-20"
                  stroke="#fbbf24"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  transform={`rotate(${deg})`}
                />
              ))}
          </g>

          {/* === ELEKTRICITEITSMAST (linksonder) === */}
          <g transform="translate(52, 118)" stroke={pylonStroke} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* Bovenste draden */}
            <path d="M -18 20 Q 10 26 26 20 M -18 40 Q 8 46 22 40" strokeWidth="1.2" opacity="0.45" />
            {/* Mast frame */}
            <path d="M 44 6 L 26 98 M 44 6 L 62 98" />
            <path d="M 22 22 L 66 22 M 16 42 L 72 42" />
            <path d="M 35 22 L 56 42 M 53 22 L 32 42" strokeWidth="1.6" />
            <path d="M 32 42 L 58 68 M 56 42 L 30 68" strokeWidth="1.6" />
            <path d="M 30 68 L 62 96 M 58 68 L 26 96" strokeWidth="1.6" />
            <circle cx="44" cy="98" r="3" fill={gridLineColor} stroke="none" />
          </g>

          {/* === ISOMETRISCH HUIS MET ZONNEPANELEN (midden) === */}
          <g transform="translate(0, 4)">
            {/* Linker voorgevel (isometrisch) */}
            <polygon
              points="210,145 276,180 276,228 210,192"
              fill={houseWallFront}
              stroke={houseStroke}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Rechter zijgevel */}
            <polygon
              points="276,180 352,144 352,192 276,228"
              fill={houseWallSide}
              stroke={houseStroke}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Geveltop links */}
            <polygon
              points="210,145 243,96 276,180"
              fill={houseWallFront}
              stroke={houseStroke}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Linker dakrand */}
            <polygon
              points="204,145 243,88 282,181 275,184 243,101 210,148"
              fill={houseRoofSide}
            />
            {/* Rechter dakvlak (met zonnepanelen!) */}
            <polygon
              points="243,88 320,56 359,144 282,181"
              fill={houseRoof}
              stroke={houseStroke}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Zonnepanelen op het dak (2 rijen × 3 panelen) */}
            <g opacity={pvActive ? 1 : 0.72}>
              <polygon
                points="260,92 316,69 346,136 289,161"
                fill={pvActive ? '#1d4ed8' : '#1e3a5f'}
                stroke={pvActive ? '#fbbf24' : '#64748b'}
                strokeWidth="1.6"
              />
              {/* Rasterlijnen over de panelen */}
              <line x1="278" y1="84" x2="308" y2="152" stroke="#93c5fd" strokeWidth="1" opacity="0.6" />
              <line x1="297" y1="77" x2="327" y2="144" stroke="#93c5fd" strokeWidth="1" opacity="0.6" />
              <line x1="274" y1="126" x2="331" y2="102" stroke="#93c5fd" strokeWidth="1" opacity="0.6" />
            </g>

            {/* Ramen + deur op voorgevel & zijgevel */}
            <polygon points="222,163 238,172 238,187 222,178" fill={windowFill} opacity="0.8" />
            <polygon points="247,176 263,185 263,200 247,191" fill={windowFill} opacity="0.8" />
            <polygon points="292,185 310,176 310,211 292,220" fill={dark ? '#404040' : '#475569'} />
            <polygon points="322,170 340,161 340,180 322,189" fill={windowFill} opacity="0.8" />
          </g>

          {/* === THUISBATTERIJ / MARSTEK VENUS E (rechtsonder) === */}
          <g transform="translate(434, 148)">
            {/* Zijkant 3D */}
            <polygon
              points="46,6 60,13 60,82 46,89"
              fill={dark ? '#171717' : '#e2e8f0'}
              stroke={batBorder}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Bovenkant 3D */}
            <polygon
              points="8,0 22,-6 60,13 46,19"
              fill={dark ? '#2e2e2e' : '#f8fafc'}
              stroke={batBorder}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Voorzijde behuizing */}
            <rect x="8" y="6" width="38" height="83" rx="4" fill={batBody} stroke={batBorder} strokeWidth="1.6" />
            {/* Binnenste balk-achtergrond */}
            <rect x="15" y="18" width="24" height="58" rx="3" fill={dark ? '#171717' : '#f1f5f9'} />
            {/* Live SOC vulniveau */}
            {batteryOnline && soc > 0 && (
              <rect
                x="15"
                y={18 + 58 * (1 - soc / 100)}
                width="24"
                height={Math.max(4, 58 * (soc / 100))}
                rx="3"
                fill={socFillColor}
              />
            )}
            {/* Klein bliksem- of reserve-stipje */}
            <circle
              cx="27"
              cy="12"
              r="2.4"
              fill={batCharging ? '#10b981' : batDischarging ? '#8b5cf6' : battery.maxDischargeW === 0 ? '#f59e0b' : '#94a3b8'}
            />
          </g>

          {/* === LAADPAAL & ISOMETRISCHE VW ID.7 TOURER (oprit voor het huis) === */}
          {showCar && (
            <>
              {/* Compacte wallbox op de voorhoek van het huis */}
              <g transform="translate(263, 206)">
                <rect
                  x="0"
                  y="0"
                  width="9"
                  height="13"
                  rx="2"
                  fill={dark ? '#262626' : '#ffffff'}
                  stroke={carChargingAtHome ? '#0ea5e9' : houseStroke}
                  strokeWidth="1.3"
                />
                <circle
                  cx="4.5"
                  cy="4.5"
                  r="1.8"
                  fill={carChargingAtHome ? '#38bdf8' : '#94a3b8'}
                  filter={carChargingAtHome ? 'url(#softGlow)' : undefined}
                />
              </g>

              {/* Isometrische VW ID.7 Tourer */}
              <g transform="translate(226, 258)">
                {/* Vloerschaduw + subtiele blauwe laadgloed */}
                <ellipse
                  cx="55"
                  cy="53"
                  rx="48"
                  ry="12"
                  fill={dark ? '#000000' : '#94a3b8'}
                  opacity={dark ? 0.5 : 0.18}
                />
                {carChargingAtHome && (
                  <ellipse cx="55" cy="51" rx="44" ry="10" fill="#38bdf8" opacity="0.22" filter="url(#softGlow)" />
                )}

                {/* Rechter zijkant carrosserie (lange Tourer-lijn) */}
                <path
                  d="M 34 45 L 98 20 Q 102 22 101 29 L 97 34 L 35 58 Z"
                  fill={dark ? '#262626' : '#e2e8f0'}
                  stroke={carChargingAtHome ? '#0ea5e9' : houseStroke}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                {/* Voorbumper & neus */}
                <path
                  d="M 11 36 L 34 45 L 35 58 L 12 48 Q 9 43 11 36 Z"
                  fill={dark ? '#334155' : '#cbd5e1'}
                  stroke={carChargingAtHome ? '#0ea5e9' : houseStroke}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                {/* Motorkap */}
                <path
                  d="M 11 36 L 34 45 L 54 36 L 31 27 Z"
                  fill={dark ? '#404040' : '#f8fafc'}
                  stroke={carChargingAtHome ? '#0ea5e9' : houseStroke}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                {/* Voorruit */}
                <path
                  d="M 31 27 L 54 36 L 64 22 L 44 15 Z"
                  fill={dark ? '#0f172a' : '#1e293b'}
                  stroke={houseStroke}
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {/* Lang Tourer-dak */}
                <path
                  d="M 44 15 L 64 22 L 93 11 L 74 5 Z"
                  fill={dark ? '#404040' : '#f8fafc'}
                  stroke={carChargingAtHome ? '#0ea5e9' : houseStroke}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                {/* Zijruiten (doorlopende Tourer-raamlijn) */}
                <path
                  d="M 54 36 L 64 22 L 93 11 L 98 20 Z"
                  fill={dark ? '#0f172a' : '#334155'}
                  stroke={houseStroke}
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {/* B- en C-stijlen */}
                <line x1="74" y1="18" x2="73" y2="29" stroke={dark ? '#525252' : '#94a3b8'} strokeWidth="1.2" />
                <line x1="87" y1="13" x2="88" y2="23" stroke={dark ? '#525252' : '#94a3b8'} strokeWidth="1.2" />

                {/* VW ID LED-lichtstrip vooraan + achterlicht */}
                <line
                  x1="13"
                  y1="40"
                  x2="32"
                  y2="48"
                  stroke={carChargingAtHome ? '#38bdf8' : dark ? '#e2e8f0' : '#64748b'}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  filter={carChargingAtHome ? 'url(#softGlow)' : undefined}
                />
                <line x1="97" y1="22" x2="100" y2="26" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />

                {/* Wielen (isometrisch) */}
                <g>
                  <ellipse cx="47" cy="52" rx="6.5" ry="7.8" fill="#0f172a" stroke={dark ? '#525252' : '#475569'} strokeWidth="1.2" />
                  <ellipse cx="47.5" cy="52" rx="2.8" ry="3.4" fill={dark ? '#737373' : '#cbd5e1'} />
                  <ellipse cx="86" cy="37" rx="6" ry="7.2" fill="#0f172a" stroke={dark ? '#525252' : '#475569'} strokeWidth="1.2" />
                  <ellipse cx="86.5" cy="37" rx="2.6" ry="3.1" fill={dark ? '#737373' : '#cbd5e1'} />
                </g>
              </g>
            </>
          )}
        </svg>
      </div>

      {/* Onderste rij: Net (links), Gas pilletje (midden), Accu (rechts) */}
      <div className="relative z-10 grid grid-cols-3 items-end gap-2 pt-1">
        <div>
          <div className={`font-semibold uppercase tracking-wider ${labelText} ${gridExporting ? 'text-emerald-500' : gridImporting ? 'text-sky-500' : muted}`}>
            Net
          </div>
          <div className={`mt-0.5 font-bold tabular-nums leading-tight ${midNum}`}>
            {grid.powerW === null ? '–' : formatPower(grid.powerW)}
          </div>
          <div className={`text-xs sm:text-sm ${muted}`}>{gridLabelShort}</div>
          {(grid.importTodayKWh !== null || grid.exportTodayKWh !== null) && (
            <div className={`mt-0.5 text-[11px] tabular-nums sm:text-xs ${subtle}`}>
              ↓ {formatAmount(grid.importTodayKWh, 'kWh')} · ↑ {formatAmount(grid.exportTodayKWh, 'kWh')}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-1.5">
          {carChargingAtHome ? (
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                dark ? 'bg-sky-950/90 text-sky-300 border border-sky-700/60' : 'bg-sky-50 text-sky-800 border border-sky-200'
              }`}
            >
              <span>🚗</span>
              <span>
                {data.car?.socPercent !== null && data.car?.socPercent !== undefined
                  ? `ID.7 laadt · ${Math.round(data.car.socPercent)}%`
                  : 'Auto laadt'}
                {data.car?.charging && data.car.chargePowerKw !== null && data.car.chargePowerKw >= 0.1
                  ? ` (${formatAmount(data.car.chargePowerKw, 'kW', 1)})`
                  : ''}
              </span>
            </div>
          ) : data.car && data.car.socPercent !== null ? (
            <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums ${pillBg}`}>
              <span>🚗</span>
              <span>ID.7</span>
              <span className="font-semibold">{Math.round(data.car.socPercent)}%</span>
              {data.car.charging ? (
                <span className="hidden sm:inline">· laadt elders</span>
              ) : data.car.rangeKm !== null ? (
                <span className="hidden sm:inline">· {Math.round(data.car.rangeKm)} km</span>
              ) : null}
            </div>
          ) : null}
          <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums ${pillBg}`}>
            <span>🔥</span>
            <span className="hidden sm:inline">Gas vandaag</span>
            <span className="font-semibold">{formatAmount(gas.todayM3, 'm³', 2)}</span>
          </div>
        </div>

        <div className="text-right">
          <div className={`font-semibold uppercase tracking-wider ${labelText} ${batCharging ? 'text-emerald-500' : batDischarging ? 'text-violet-500' : muted}`}>
            Accu · {battery.socPercent === null ? '–' : `${Math.round(battery.socPercent)}%`}
          </div>
          <div className={`mt-0.5 font-bold tabular-nums leading-tight ${midNum}`}>
            {battery.powerW === null ? '–' : formatPower(battery.powerW)}
          </div>
          <div className={`text-xs sm:text-sm ${muted}`}>{batLabelShort}</div>
          {(battery.chargedTodayKWh !== null || battery.dischargedTodayKWh !== null) && (
            <div className={`mt-0.5 text-[11px] tabular-nums sm:text-xs ${subtle}`}>
              +{formatAmount(battery.chargedTodayKWh, 'kWh')} · −{formatAmount(battery.dischargedTodayKWh, 'kWh')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
