import { useMemo, useState } from 'react';
import { FilterOption, UNASSIGNED_MUSCLE } from '../types/workout';
import { detectLegSubgroups } from '../utils/muscleOrganization';

const MASCOT_FRONT_SRC =
  '/assets/aistudio/Mascote_Fitness_HardCore_Sem_Rosto_100c7786.png';
const MASCOT_BACK_SRC =
  '/assets/aistudio/Fisiculturista_HardCore_de_Costas_53fcbf06.png';

export type MascotRegionId =
  | 'peito'
  | 'ombros_frente'
  | 'biceps'
  | 'antebraco_frente'
  | 'abdomen'
  | 'quadriceps'
  | 'panturrilha_frente'
  | 'trapezio'
  | 'ombros_costas'
  | 'costas'
  | 'triceps'
  | 'antebraco_costas'
  | 'gluteos'
  | 'posterior'
  | 'panturrilha_costas';

interface MascotRegionDef {
  id: MascotRegionId;
  label: string;
  filterGroup: FilterOption;
  view: 'front' | 'back';
  paths: string[];
}

// Unified 4:3 coordinate system (400x300):
// Left half (x: 0..200) -> Front view (1024x1536, 2:3)
// Right half (x: 200..400) -> Back view (1024x1535, 2:3)
const MASCOT_REGIONS: MascotRegionDef[] = [
  // FRENTE (x: 0..200)
  {
    id: 'peito',
    label: 'Peito',
    filterGroup: 'Peito',
    view: 'front',
    paths: [
      'M 99 54 C 91 51, 77 52, 70 59 C 68 67, 71 77, 79 80 C 88 82, 96 79, 99 73 Z',
      'M 101 54 C 109 51, 123 52, 130 59 C 132 67, 129 77, 121 80 C 112 82, 104 79, 101 73 Z',
    ],
  },
  {
    id: 'ombros_frente',
    label: 'Ombros',
    filterGroup: 'Ombros',
    view: 'front',
    paths: [
      'M 73 49 C 62 50, 55 57, 55 67 C 56 73, 61 77, 68 76 C 72 72, 75 63, 73 49 Z',
      'M 127 49 C 138 50, 145 57, 145 67 C 144 73, 139 77, 132 76 C 128 72, 125 63, 127 49 Z',
    ],
  },
  {
    id: 'biceps',
    label: 'Bíceps',
    filterGroup: 'Bíceps',
    view: 'front',
    paths: [
      'M 56 73 C 50 81, 47 92, 49 101 C 54 103, 60 100, 64 94 C 67 87, 68 79, 65 75 Z',
      'M 144 73 C 150 81, 153 92, 151 101 C 146 103, 140 100, 136 94 C 133 87, 132 79, 135 75 Z',
    ],
  },
  {
    id: 'antebraco_frente',
    label: 'Antebraço',
    filterGroup: 'Antebraço',
    view: 'front',
    paths: [
      'M 48 102 C 43 109, 41 118, 43 126 C 48 127, 54 126, 56 121 C 59 114, 60 106, 58 101 Z',
      'M 152 102 C 157 109, 159 118, 157 126 C 152 127, 146 126, 144 121 C 141 114, 140 106, 142 101 Z',
    ],
  },
  {
    id: 'abdomen',
    label: 'Abdômen',
    filterGroup: 'Abdômen',
    view: 'front',
    paths: [
      'M 78 79 C 89 81, 111 81, 122 79 C 123 91, 121 105, 117 113 C 107 115, 93 115, 83 113 C 79 105, 77 91, 78 79 Z',
    ],
  },
  {
    id: 'quadriceps',
    label: 'Quadríceps',
    filterGroup: 'Quadríceps',
    view: 'front',
    paths: [
      'M 59 173 C 58 188, 62 206, 68 218 C 75 220, 84 217, 87 209 C 91 196, 92 184, 90 175 Z',
      'M 141 173 C 142 188, 138 206, 132 218 C 125 220, 116 217, 113 209 C 109 196, 108 184, 110 175 Z',
    ],
  },
  {
    id: 'panturrilha_frente',
    label: 'Panturrilha',
    filterGroup: 'Panturrilha',
    view: 'front',
    paths: [
      'M 64 219 C 56 229, 55 245, 61 263 C 66 265, 73 262, 76 252 C 81 240, 84 228, 79 219 Z',
      'M 136 219 C 144 229, 145 245, 139 263 C 134 265, 127 262, 124 252 C 119 240, 116 228, 121 219 Z',
    ],
  },

  // COSTAS (x: 200..400)
  {
    id: 'trapezio',
    label: 'Trapézio',
    filterGroup: 'Trapézio',
    view: 'back',
    paths: [
      'M 288 29 C 296 31, 304 31, 312 29 L 339 44 C 328 53, 314 70, 300 94 C 286 70, 272 53, 261 44 Z',
    ],
  },
  {
    id: 'ombros_costas',
    label: 'Ombro posterior',
    filterGroup: 'Ombros',
    view: 'back',
    paths: [
      'M 269 44 C 256 44, 248 51, 248 61 C 249 67, 254 71, 262 70 C 268 65, 272 56, 269 44 Z',
      'M 331 44 C 344 44, 352 51, 352 61 C 351 67, 346 71, 338 70 C 332 65, 328 56, 331 44 Z',
    ],
  },
  {
    id: 'costas',
    label: 'Costas',
    filterGroup: 'Costas',
    view: 'back',
    paths: [
      'M 268 58 C 259 64, 255 74, 261 86 C 267 96, 274 104, 278 110 L 299 111 L 299 88 C 288 74, 276 63, 268 58 Z',
      'M 332 58 C 341 64, 345 74, 339 86 C 333 96, 326 104, 322 110 L 301 111 L 301 88 C 312 74, 324 63, 332 58 Z',
    ],
  },
  {
    id: 'triceps',
    label: 'Tríceps',
    filterGroup: 'Tríceps',
    view: 'back',
    paths: [
      'M 248 68 C 240 75, 236 87, 239 97 C 244 99, 251 96, 256 89 C 260 82, 261 74, 258 69 Z',
      'M 352 68 C 360 75, 364 87, 361 97 C 356 99, 349 96, 344 89 C 340 82, 339 74, 342 69 Z',
    ],
  },
  {
    id: 'antebraco_costas',
    label: 'Antebraço',
    filterGroup: 'Antebraço',
    view: 'back',
    paths: [
      'M 237 97 C 231 104, 229 114, 231 122 C 236 123, 243 122, 246 116 C 249 109, 250 101, 248 96 Z',
      'M 363 97 C 369 104, 371 114, 369 122 C 364 123, 357 122, 354 116 C 351 109, 350 101, 352 96 Z',
    ],
  },
  {
    id: 'gluteos',
    label: 'Glúteos',
    filterGroup: 'Glúteo',
    view: 'back',
    paths: [
      'M 263 121 C 276 119, 293 120, 299 126 L 299 167 C 287 171, 267 169, 257 159 C 254 146, 257 132, 263 121 Z',
      'M 337 121 C 324 119, 307 120, 301 126 L 301 167 C 313 171, 333 169, 343 159 C 346 146, 343 132, 337 121 Z',
    ],
  },
  {
    id: 'posterior',
    label: 'Posterior de Coxa',
    filterGroup: 'Posterior',
    view: 'back',
    paths: [
      'M 254 171 C 248 184, 241 198, 238 207 C 246 210, 259 209, 266 202 C 276 192, 285 181, 288 171 Z',
      'M 346 171 C 352 184, 359 198, 362 207 C 354 210, 341 209, 334 202 C 324 192, 315 181, 312 171 Z',
    ],
  },
  {
    id: 'panturrilha_costas',
    label: 'Panturrilha',
    filterGroup: 'Panturrilha',
    view: 'back',
    paths: [
      'M 237 210 C 225 220, 220 234, 224 249 C 227 256, 231 262, 237 263 C 243 261, 248 250, 254 236 C 258 225, 259 214, 254 209 Z',
      'M 363 210 C 375 220, 380 234, 376 249 C 373 256, 369 262, 363 263 C 357 261, 352 250, 346 236 C 342 225, 341 214, 346 209 Z',
    ],
  },
];

export interface MascotHighlightResult {
  regionIds: MascotRegionId[];
  focusLabel: string;
}

/**
 * Mapeia o grupo muscular (e opcionalmente o nome do exercício para especificar pernas)
 * para as regiões anatômicas iluminadas no mascote HardCore Academia.
 */
export function highlightMascotMuscle(
  muscleGroup?: FilterOption | null,
  exerciseName?: string
): MascotHighlightResult {
  if (!muscleGroup || muscleGroup === 'Todos' || muscleGroup === UNASSIGNED_MUSCLE) {
    return { regionIds: [], focusLabel: '' };
  }

  switch (muscleGroup) {
    case 'Peito':
      return { regionIds: ['peito'], focusLabel: 'Peito' };
    case 'Costas':
      return { regionIds: ['costas'], focusLabel: 'Costas' };
    case 'Ombros':
      return {
        regionIds: ['ombros_frente', 'ombros_costas'],
        focusLabel: 'Ombros',
      };
    case 'Trapézio':
      return { regionIds: ['trapezio'], focusLabel: 'Trapézio' };
    case 'Bíceps':
      return { regionIds: ['biceps'], focusLabel: 'Bíceps' };
    case 'Tríceps':
      return { regionIds: ['triceps'], focusLabel: 'Tríceps' };
    case 'Antebraço':
      return {
        regionIds: ['antebraco_frente', 'antebraco_costas'],
        focusLabel: 'Antebraço',
      };
    case 'Braços':
      return {
        regionIds: ['biceps', 'triceps', 'antebraco_frente', 'antebraco_costas'],
        focusLabel: 'Braços',
      };
    case 'Abdômen':
      return { regionIds: ['abdomen'], focusLabel: 'Abdômen' };
    case 'Quadríceps':
      return { regionIds: ['quadriceps'], focusLabel: 'Quadríceps' };
    case 'Posterior':
      return { regionIds: ['posterior'], focusLabel: 'Posterior de Coxa' };
    case 'Glúteo':
      return { regionIds: ['gluteos'], focusLabel: 'Glúteos' };
    case 'Panturrilha':
      return {
        regionIds: ['panturrilha_frente', 'panturrilha_costas'],
        focusLabel: 'Panturrilha',
      };
    case 'Pernas': {
      const detected = exerciseName ? detectLegSubgroups(exerciseName) : [];
      if (detected.length > 0) {
        const regions = new Set<MascotRegionId>();
        if (detected.includes('Quadríceps')) regions.add('quadriceps');
        if (detected.includes('Posterior')) regions.add('posterior');
        if (detected.includes('Glúteo')) regions.add('gluteos');
        if (detected.includes('Panturrilha')) {
          regions.add('panturrilha_frente');
          regions.add('panturrilha_costas');
        }
        const label =
          detected.length === 1
            ? detected[0] === 'Posterior'
              ? 'Posterior de Coxa'
              : detected[0] === 'Glúteo'
                ? 'Glúteos'
                : detected[0]
            : 'Pernas';
        return { regionIds: Array.from(regions), focusLabel: label };
      }
      return {
        regionIds: [
          'quadriceps',
          'gluteos',
          'posterior',
          'panturrilha_frente',
          'panturrilha_costas',
        ],
        focusLabel: 'Pernas',
      };
    }
    case 'Cardio':
      return {
        regionIds: [
          'quadriceps',
          'posterior',
          'panturrilha_frente',
          'panturrilha_costas',
          'abdomen',
        ],
        focusLabel: 'Cardio',
      };
    default:
      return { regionIds: [], focusLabel: '' };
  }
}

interface MascotMuscleMapProps {
  activeMuscle?: FilterOption | null;
  exerciseName?: string;
  interactive?: boolean;
  onSelectMuscle?: (muscle: FilterOption, regionLabel: string) => void;
  compact?: boolean;
}

export function MascotMuscleMap({
  activeMuscle,
  exerciseName,
  interactive = false,
  onSelectMuscle,
  compact = false,
}: MascotMuscleMapProps) {
  const [hoveredRegion, setHoveredRegion] = useState<MascotRegionDef | null>(null);
  const [frontError, setFrontError] = useState(false);
  const [backError, setBackError] = useState(false);

  const highlight = useMemo(
    () => highlightMascotMuscle(activeMuscle, exerciseName),
    [activeMuscle, exerciseName]
  );

  const activeSet = useMemo(
    () => new Set<MascotRegionId>(highlight.regionIds),
    [highlight.regionIds]
  );

  const displayLabel = hoveredRegion?.label || highlight.focusLabel;

  return (
    <div className="space-y-3">
      <div
        className={`relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-gradient-to-b from-[#14171d] via-[#0d0f13] to-[#08090c] border border-zinc-800 select-none ${
          compact ? 'max-w-[440px] mx-auto' : ''
        }`}
      >
        <div className="grid grid-cols-2 w-full h-full">
          {!frontError ? (
            <img
              src={MASCOT_FRONT_SRC}
              alt="Mascote HardCore Academia — Frente"
              referrerPolicy="no-referrer"
              onError={() => setFrontError(true)}
              className="w-full h-full object-fill pointer-events-none select-none"
            />
          ) : (
            <div className="w-full h-full bg-[#0b0c0e] flex items-center justify-center text-xs text-zinc-500">
              Vista Frontal
            </div>
          )}

          {!backError ? (
            <img
              src={MASCOT_BACK_SRC}
              alt="Mascote HardCore Academia — Costas"
              referrerPolicy="no-referrer"
              onError={() => setBackError(true)}
              className="w-full h-full object-fill pointer-events-none select-none"
            />
          ) : (
            <div className="w-full h-full bg-[#0b0c0e] flex items-center justify-center text-xs text-zinc-500">
              Vista das Costas
            </div>
          )}
        </div>

        <span className="pointer-events-none absolute top-2.5 left-3 text-[11px] font-semibold tracking-widest text-zinc-400">
          FRENTE
        </span>
        <span className="pointer-events-none absolute top-2.5 right-3 text-[11px] font-semibold tracking-widest text-zinc-400">
          COSTAS
        </span>

        <svg
          viewBox="0 0 400 300"
          preserveAspectRatio="none"
          role="img"
          aria-label="Mapa muscular interativo do mascote HardCore frente e costas"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        >
          {MASCOT_REGIONS.map((region) => {
            const isActive = activeSet.has(region.id);
            const className = [
              'mascot-muscle-region',
              interactive ? 'mascot-muscle-region--interactive' : '',
              isActive ? 'mascot-muscle-region--active' : '',
            ]
              .filter(Boolean)
              .join(' ');

            if (interactive && onSelectMuscle) {
              return (
                <g
                  key={region.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Filtrar exercícios de ${region.label}`}
                  aria-pressed={isActive}
                  className={className}
                  onMouseEnter={() => setHoveredRegion(region)}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onFocus={() => setHoveredRegion(region)}
                  onBlur={() => setHoveredRegion(null)}
                  onClick={() => onSelectMuscle(region.filterGroup, region.label)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectMuscle(region.filterGroup, region.label);
                    }
                  }}
                >
                  <title>{region.label}</title>
                  {region.paths.map((d, idx) => (
                    <path key={`${region.id}-${idx}`} d={d} />
                  ))}
                </g>
              );
            }

            return (
              <g key={region.id} className={className}>
                <title>{region.label}</title>
                {region.paths.map((d, idx) => (
                  <path key={`${region.id}-${idx}`} d={d} />
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selo de músculo foco abaixo do mascote */}
      <div className="flex items-center justify-center">
        {displayLabel ? (
          <div
            role="status"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/45 text-xs sm:text-sm font-semibold text-emerald-300"
          >
            <span>🎯 Músculo Foco: {displayLabel}</span>
          </div>
        ) : (
          <p className="text-xs text-zinc-400 text-center">
            Toque diretamente em qualquer músculo da imagem para filtrar os exercícios.
          </p>
        )}
      </div>
    </div>
  );
}
