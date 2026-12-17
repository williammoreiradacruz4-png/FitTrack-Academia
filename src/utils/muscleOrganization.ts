import {
  Exercise,
  ExerciseMuscle,
  FilterOption,
  MUSCLE_GROUPS,
  MuscleGroup,
  UNASSIGNED_MUSCLE,
} from '../types/workout';

export const ANATOMICAL_MUSCLE_ORDER: MuscleGroup[] = [
  'Peito',
  'Costas',
  'Pernas',
  'Ombros',
  'Trapézio',
  'Bíceps',
  'Tríceps',
  'Antebraço',
  'Abdômen',
  'Cardio',
];

export const STUDENT_QUICK_FILTERS: FilterOption[] = [
  'Todos',
  'Peito',
  'Costas',
  'Pernas',
  'Ombros',
  'Trapézio',
  'Braços',
  'Antebraço',
  'Abdômen',
];

const ANATOMICAL_RANK: Record<ExerciseMuscle, number> = {
  Peito: 0,
  Costas: 1,
  Pernas: 2,
  Quadríceps: 2.1,
  Posterior: 2.2,
  Glúteo: 2.3,
  Panturrilha: 2.4,
  Ombros: 3,
  Trapézio: 3.5,
  Bíceps: 4,
  Tríceps: 5,
  Antebraço: 5.5,
  Abdômen: 6,
  Cardio: 7,
  [UNASSIGNED_MUSCLE]: 99,
};

const LEG_SUBGROUPS = new Set<ExerciseMuscle>([
  'Pernas',
  'Quadríceps',
  'Posterior',
  'Glúteo',
  'Panturrilha',
]);

function normalizeTextForKeywords(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesAnyKeyword(
  normalized: string,
  keywords: ReadonlyArray<string>
): boolean {
  return keywords.some((kw) => {
    const cleanKw = normalizeTextForKeywords(kw);
    if (!cleanKw) return false;
    // Use word boundaries for short terms to avoid accidental substring matches
    if (cleanKw.length <= 6 && !cleanKw.includes(' ')) {
      const regex = new RegExp(`(?:^|\\b)${escapeRegExp(cleanKw)}(?:s|\\b)`, 'i');
      return regex.test(normalized);
    }
    return normalized.includes(cleanKw);
  });
}

/**
 * Classifica automaticamente o grupo muscular com base em palavras-chave do nome do exercício.
 * Retorna null quando nenhuma palavra-chave conhecida é identificada.
 */
export function detectMuscleGroup(name: string): MuscleGroup | null {
  const normalized = normalizeTextForKeywords(name);
  if (!normalized) return null;

  // 1. Cardio (check before generic terms like "corda" or "remo")
  if (
    matchesAnyKeyword(normalized, [
      'esteira',
      'bike',
      'bicicleta',
      'corrida',
      'correr',
      'eliptico',
      'transport',
      'simulador de escada',
      'escada',
      'pular corda',
      'corda naval',
      'remo ergometrico',
      'spinning',
      'caminhada',
      'aerobico',
      'cardio',
      'hiit',
      'polichinelo',
      'burpee',
    ])
  ) {
    return 'Cardio';
  }

  // 2. Disambiguate posterior-shoulder exercises before Chest ("crucifixo"/"voador")
  if (
    matchesAnyKeyword(normalized, [
      'crucifixo inverso',
      'voador inverso',
      'peck deck inverso',
      'face pull',
      'manguito',
    ])
  ) {
    return 'Ombros';
  }

  // 3. Abdômen (check before generic "elevação")
  if (
    matchesAnyKeyword(normalized, [
      'abdominal',
      'abdomen',
      'prancha',
      'infra',
      'supra',
      'obliquo',
      'roda abdominal',
      'crunch',
      'elevacao de pernas',
      'elevacao de joelhos',
      'vacuum',
    ])
  ) {
    return 'Abdômen';
  }

  // 4. Pernas (specific leg movements like "flexão plantar" / "elevação pélvica" before Chest/Ombros)
  if (
    matchesAnyKeyword(normalized, [
      'agachamento',
      'leg press',
      'leg',
      'extensora',
      'flexora',
      'flexao plantar',
      'stiff',
      'panturrilha',
      'gemeos',
      'gluteo',
      'bumbum',
      'elevacao pelvica',
      'afundo',
      'passada',
      'bulgaro',
      'hack',
      'adutora',
      'abdutora',
      'levantamento terra',
      'terra',
      'sumo',
      'coxa',
      'perna',
      'quadriceps',
      'posterior',
    ])
  ) {
    return 'Pernas';
  }

  // 5. Antebraço (check before generic "rosca" -> Bíceps and "flexao" -> Peito)
  if (
    matchesAnyKeyword(normalized, [
      'antebraco',
      'punho',
      'rosca punho',
      'flexao de punho',
      'extensao de punho',
      'rosca inversa',
      'hand grip',
      'pegada',
    ])
  ) {
    return 'Antebraço';
  }

  // 6. Bíceps (check before generic "pulley" or "cross")
  if (
    matchesAnyKeyword(normalized, [
      'biceps',
      'rosca',
      'scott',
      'martelo',
      'concentrada',
    ])
  ) {
    return 'Bíceps';
  }

  // 7. Trapézio (check before "remada" -> Costas and generic Ombros)
  if (
    matchesAnyKeyword(normalized, [
      'trapezio',
      'encolhimento',
      'remada alta',
    ])
  ) {
    return 'Trapézio';
  }

  // 8. Costas Pulley / Puxada / Remada (check before Tríceps "pulley" and Ombros "frontal")
  if (
    matchesAnyKeyword(normalized, [
      'puxada',
      'remada',
      'pulldown',
      'serrote',
      'pulley frente',
      'pulley costas',
      'pulley aberto',
      'pulley supinado',
      'pulley fechado',
      'barra fixa',
      'graviton',
      'cavalinho',
      'dorsal',
      'costas',
      'lombar',
      'hiperextensao',
      'chin up',
      'pull up',
    ])
  ) {
    return 'Costas';
  }

  // 9. Tríceps
  if (
    matchesAnyKeyword(normalized, [
      'triceps',
      'pulley',
      'testa',
      'frances',
      'mergulho',
      'paralelas',
      'coice',
      'corda',
    ])
  ) {
    return 'Tríceps';
  }

  // 10. Peito
  if (
    matchesAnyKeyword(normalized, [
      'supino',
      'crucifixo',
      'peck',
      'pec deck',
      'crossover',
      'cross over',
      'voador',
      'peitoral',
      'peito',
      'flexao de braco',
      'flexao',
      'chest',
    ])
  ) {
    return 'Peito';
  }

  // 11. Ombros
  if (
    matchesAnyKeyword(normalized, [
      'desenvolvimento',
      'elevacao lateral',
      'elevacao frontal',
      'lateral',
      'frontal',
      'militar',
      'arnold',
      'ombro',
      'deltoide',
    ])
  ) {
    return 'Ombros';
  }

  return null;
}

/**
 * Se o exercício ainda não tiver grupo muscular definido (ou estiver 'Sem grupo'),
 * aplica a classificação automática pelas palavras-chave do nome.
 */
export function resolveExerciseMuscle(
  exercise: Pick<Exercise, 'name' | 'muscle'>
): ExerciseMuscle {
  const current = exercise.muscle;
  if (
    current &&
    current !== UNASSIGNED_MUSCLE &&
    (current as string).trim() !== ''
  ) {
    return current;
  }
  return detectMuscleGroup(exercise.name) ?? UNASSIGNED_MUSCLE;
}

export function withAutoDetectedMuscle<T extends Pick<Exercise, 'name' | 'muscle'>>(
  exercise: T
): T {
  const resolved = resolveExerciseMuscle(exercise);
  if (resolved === exercise.muscle) return exercise;
  return {
    ...exercise,
    muscle: resolved,
  };
}

export function getAnatomicalMuscleRank(muscle: ExerciseMuscle): number {
  return ANATOMICAL_RANK[muscle] ?? 50;
}

export function sortExercisesAnatomically<
  T extends { name: string; muscle: ExerciseMuscle; id?: string },
>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const rankDiff =
      getAnatomicalMuscleRank(a.muscle) - getAnatomicalMuscleRank(b.muscle);
    if (rankDiff !== 0) return rankDiff;

    const nameCmp = (a.name ?? '')
      .trim()
      .localeCompare((b.name ?? '').trim(), 'pt-BR', {
        sensitivity: 'base',
        numeric: true,
      });
    if (nameCmp !== 0) return nameCmp;

    return (a.id ?? '').localeCompare(b.id ?? '');
  });
}

export function detectLegSubgroups(name: string): MuscleGroup[] {
  const normalized = normalizeTextForKeywords(name);
  if (!normalized) return [];

  const matches: MuscleGroup[] = [];
  if (
    matchesAnyKeyword(normalized, [
      'panturrilha',
      'gemeos',
      'flexao plantar',
      'soleo',
    ])
  ) {
    matches.push('Panturrilha');
  }
  if (
    matchesAnyKeyword(normalized, [
      'flexora',
      'stiff',
      'posterior',
      'mesa flexora',
      'cadeira flexora',
    ])
  ) {
    matches.push('Posterior');
  }
  if (
    matchesAnyKeyword(normalized, [
      'gluteo',
      'elevacao pelvica',
      'pelvica',
      'abdutora',
      'bumbum',
      'coice',
      'stiff',
    ])
  ) {
    matches.push('Glúteo');
  }
  if (
    matchesAnyKeyword(normalized, [
      'extensora',
      'quadriceps',
      'adutora',
      'sissy',
      'agachamento',
      'leg press',
      'leg',
      'hack',
      'afundo',
      'passada',
      'bulgaro',
      'sumo',
    ])
  ) {
    matches.push('Quadríceps');
  }
  if (
    matchesAnyKeyword(normalized, [
      'agachamento',
      'bulgaro',
      'afundo',
      'passada',
      'levantamento terra',
      'terra',
    ]) &&
    !matches.includes('Glúteo')
  ) {
    matches.push('Glúteo');
  }
  return matches;
}

export function matchesMuscleFilter(
  exerciseMuscle: ExerciseMuscle,
  filter: FilterOption,
  exerciseName?: string
): boolean {
  if (filter === 'Todos') return true;
  if (filter === 'Braços') {
    return (
      exerciseMuscle === 'Bíceps' ||
      exerciseMuscle === 'Tríceps' ||
      exerciseMuscle === 'Antebraço'
    );
  }
  if (filter === 'Pernas') {
    return LEG_SUBGROUPS.has(exerciseMuscle);
  }
  if (
    exerciseMuscle === 'Pernas' &&
    (filter === 'Quadríceps' ||
      filter === 'Posterior' ||
      filter === 'Glúteo' ||
      filter === 'Panturrilha')
  ) {
    const detected = exerciseName ? detectLegSubgroups(exerciseName) : [];
    if (detected.length > 0) {
      return detected.includes(filter);
    }
    return true;
  }
  return exerciseMuscle === filter;
}

export interface MuscleGroupSectionData {
  muscle: ExerciseMuscle;
  exercises: Exercise[];
  totalCount: number;
  completedCount: number;
}

export function groupExercisesAnatomically(
  exercises: Exercise[]
): MuscleGroupSectionData[] {
  const sorted = sortExercisesAnatomically(exercises);
  const buckets = new Map<ExerciseMuscle, Exercise[]>();

  for (const ex of sorted) {
    const list = buckets.get(ex.muscle) ?? [];
    list.push(ex);
    buckets.set(ex.muscle, list);
  }

  const orderedMuscles: ExerciseMuscle[] = [
    ...MUSCLE_GROUPS,
    UNASSIGNED_MUSCLE,
  ];

  // Include any unexpected muscle values just in case
  buckets.forEach((_val, key) => {
    if (!orderedMuscles.includes(key)) {
      orderedMuscles.push(key);
    }
  });

  orderedMuscles.sort(
    (a, b) => getAnatomicalMuscleRank(a) - getAnatomicalMuscleRank(b)
  );

  const sections: MuscleGroupSectionData[] = [];
  for (const muscle of orderedMuscles) {
    const items = buckets.get(muscle);
    if (!items || items.length === 0) continue;
    sections.push({
      muscle,
      exercises: items,
      totalCount: items.length,
      completedCount: items.filter((ex) => ex.completed).length,
    });
  }

  return sections;
}
