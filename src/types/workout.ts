export type MuscleGroup =
  | 'Peito'
  | 'Costas'
  | 'Pernas'
  | 'Quadríceps'
  | 'Posterior'
  | 'Glúteo'
  | 'Panturrilha'
  | 'Ombros'
  | 'Trapézio'
  | 'Bíceps'
  | 'Tríceps'
  | 'Antebraço'
  | 'Abdômen'
  | 'Cardio';

export const UNASSIGNED_MUSCLE = 'Sem grupo' as const;

export type ExerciseMuscle = MuscleGroup | typeof UNASSIGNED_MUSCLE;

export type FilterOption = 'Todos' | 'Braços' | ExerciseMuscle;

export type DayOfWeek = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';

export type DayFilter = 'todos' | DayOfWeek;

export type ScheduleRange = '5' | '6' | '7';

export type DayPlanMode =
  | 'simples'
  | 'conjugado2'
  | 'conjugado3'
  | 'conjugado4'
  | 'conjugado5'
  | 'conjugado6'
  | 'descanso';

export interface DayPlan {
  day: DayOfWeek;
  mode: DayPlanMode;
  muscles: MuscleGroup[];
}

export interface WorkoutPlan {
  range: ScheduleRange;
  days: Record<DayOfWeek, DayPlan>;
}

export interface Exercise {
  id: string;
  name: string;
  muscle: ExerciseMuscle;
  setsReps: string;
  weight: number;
  durationSeconds?: number;
  completed: boolean;
  imageUrl?: string;
  notes?: string;
  executionInstructions?: string;
  videoUrl?: string;
  videoFileId?: string;
  videoFileName?: string;
  videoDurationLabel?: string;
  videoDataUrl?: string;
  videoChunkCount?: number;
  videoMimeType?: string;
  videoSizeBytes?: number;
  days?: DayOfWeek[];
  isConjugated?: boolean;
  gymCode?: string;
  updatedAt?: string;
}

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'Peito',
  'Costas',
  'Pernas',
  'Quadríceps',
  'Posterior',
  'Glúteo',
  'Panturrilha',
  'Ombros',
  'Trapézio',
  'Bíceps',
  'Tríceps',
  'Antebraço',
  'Abdômen',
  'Cardio',
];

export const FILTER_OPTIONS: FilterOption[] = ['Todos', ...MUSCLE_GROUPS];

export interface DayMeta {
  id: DayOfWeek;
  short: string;
  label: string;
}

export const DAYS_META: DayMeta[] = [
  { id: 'seg', short: 'Seg', label: 'Segunda-feira' },
  { id: 'ter', short: 'Ter', label: 'Terça-feira' },
  { id: 'qua', short: 'Qua', label: 'Quarta-feira' },
  { id: 'qui', short: 'Qui', label: 'Quinta-feira' },
  { id: 'sex', short: 'Sex', label: 'Sexta-feira' },
  { id: 'sab', short: 'Sáb', label: 'Sábado' },
  { id: 'dom', short: 'Dom', label: 'Domingo' },
];

export function getDaysForRange(range: ScheduleRange): DayMeta[] {
  const count = range === '5' ? 5 : range === '6' ? 6 : 7;
  return DAYS_META.slice(0, count);
}

export function getModeLimit(mode: DayPlanMode): number {
  switch (mode) {
    case 'simples':
      return 1;
    case 'conjugado2':
      return 2;
    case 'conjugado3':
      return 3;
    case 'conjugado4':
      return 4;
    case 'conjugado5':
      return 5;
    case 'conjugado6':
      return 6;
    case 'descanso':
      return 0;
  }
}

export function formatDayPlanSummary(plan: DayPlan): string {
  if (plan.mode === 'descanso') return 'Descanso';
  if (plan.muscles.length === 0) return 'Sem grupo definido';
  return plan.muscles.join(' + ');
}

export const DEFAULT_WORKOUT_PLAN: WorkoutPlan = {
  range: '5',
  days: {
    seg: { day: 'seg', mode: 'conjugado2', muscles: ['Tríceps', 'Bíceps'] },
    ter: { day: 'ter', mode: 'simples', muscles: ['Pernas'] },
    qua: { day: 'qua', mode: 'conjugado2', muscles: ['Peito', 'Ombros'] },
    qui: { day: 'qui', mode: 'simples', muscles: ['Costas'] },
    sex: { day: 'sex', mode: 'conjugado4', muscles: ['Peito', 'Costas', 'Bíceps', 'Tríceps'] },
    sab: { day: 'sab', mode: 'simples', muscles: ['Abdômen'] },
    dom: { day: 'dom', mode: 'descanso', muscles: [] },
  },
};

export interface WaterLog {
  date: string;
  consumedMl: number;
  goalMl: number;
}

export interface ReminderSettings {
  workoutEnabled: boolean;
  workoutTime: string;
  activeDays: DayOfWeek[];
  waterEnabled: boolean;
  waterIntervalMinutes: 60 | 90 | 120;
  lastWorkoutNotifiedDate?: string;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  workoutEnabled: false,
  workoutTime: '18:00',
  activeDays: ['seg', 'ter', 'qua', 'qui', 'sex'],
  waterEnabled: false,
  waterIntervalMinutes: 90,
};

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDayId(date = new Date()): DayOfWeek {
  const map: DayOfWeek[] = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  return map[date.getDay()];
}

export interface WeekCalendarDay extends DayMeta {
  dateKey: string;
  dayNumber: string;
  monthNumber: string;
  isToday: boolean;
}

export function getCurrentWeekDates(referenceDate = new Date()): WeekCalendarDay[] {
  const localMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  // Monday-first week index: Mon=0 .. Sun=6
  const jsDay = localMidnight.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(localMidnight);
  monday.setDate(localMidnight.getDate() + mondayOffset);
  const todayKey = getLocalDateKey(localMidnight);

  return DAYS_META.map((meta, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const dateKey = getLocalDateKey(d);
    return {
      ...meta,
      dateKey,
      dayNumber: String(d.getDate()).padStart(2, '0'),
      monthNumber: String(d.getMonth() + 1).padStart(2, '0'),
      isToday: dateKey === todayKey,
    };
  });
}

export function isTimeBasedExercise(muscle: ExerciseMuscle, name: string): boolean {
  if (muscle === 'Cardio') return true;
  if (muscle !== 'Abdômen') return false;
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const isCableOrCrossOver =
    /\bcabo\b/.test(normalized) ||
    /cross\s*-?\s*over/.test(normalized);
  return !isCableOrCrossOver;
}

export function formatCardioMinutes(durationSeconds?: number): number {
  const secs = durationSeconds ?? 1200;
  return Math.round((secs / 60) * 10) / 10;
}

export type UserRole = 'student' | 'professor';

export type BiologicalSex = 'Masculino' | 'Feminino';

export type StudentGoal =
  | 'Hipertrofia'
  | 'Emagrecimento'
  | 'Condicionamento'
  | 'Reabilitação'
  | 'Qualidade de vida'
  | 'Saúde';

export type ActivityLevel =
  | 'Sedentário'
  | 'Iniciante'
  | 'Intermediário'
  | 'Avançado';

export type TrainingSplit3x = 'Full Body' | 'ABC';

export type CompositionMethod = 'pollock3' | 'pollock7' | 'bioimpedancia';

export interface StudentAnamnesis {
  jointOrSpinePain: boolean;
  painDetails?: string;
  surgeriesOrInjuries: boolean;
  surgeryDetails?: string;
  medications: boolean;
  medicationDetails?: string;
  medicalClearance: boolean;
  additionalNotes?: string;
}

export interface ParqChecklist {
  chestPain: boolean;
  dizziness: boolean;
  boneOrJointProblems: boolean;
  bloodPressureOrHeartMeds: boolean;
}

export interface PostureDeviations {
  hyperlordosis?: boolean;
  hyperkyphosis?: boolean;
  scoliosis?: boolean;
  roundedShoulders?: boolean;
  kneeValgusVarus?: boolean;
}

export interface PosturePhotos {
  front?: string;
  back?: string;
  profile?: string;
}

export interface Academy {
  code: string; // normalized uppercase gymCode (document ID in fittrack_gyms)
  gymCode: string; // normalized uppercase gymCode field in Firestore
  name: string;
  professorName: string;
  professorCpf?: string; // clean 11-digit CPF
  password: string;
  logoUrl?: string;
  createdAt: string;
}

export interface StudentProfile {
  cpf: string; // 11 digits only (document ID in fittrack_users)
  formattedCpf: string;
  gymCode: string;
  academyCode: string;
  academyName?: string;
  role: 'student' | 'prof';
  name: string;
  email?: string;
  password?: string;
  birthDate: string; // YYYY-MM-DD
  age: number;
  phone: string;
  biologicalSex: BiologicalSex;
  goal?: StudentGoal;
  anamnesis?: StudentAnamnesis;
  createdAt: string;
  updatedAt: string;
}

export interface StudentWorkoutRecord {
  cpf: string; // 11 digits only (document ID in fittrack_student_workouts)
  gymCode: string;
  academyCode: string;
  academyName?: string;
  studentName: string;
  exercises: Exercise[];
  trainingSplit?: TrainingSplit3x;
  releasedAt: string;
  updatedAt: string;
  lastResetDate?: string;
  professorName?: string;
  imagesFromLibrary?: boolean;
}

export const GALLERY_GYM_CODE = 'FITTRACK-GALERIA';
export const EXERCISE_VIDEO_CHUNK_CODE = 'FITTRACK-EXERCISE-VIDEO-CHUNK';
export const SYSTEM_PLAYLIST_GYM_CODE = 'FITTRACK-PLAYLIST';
export const SYSTEM_PLAYLIST_CHUNK_CODE = 'FITTRACK-PLAYLIST-CHUNK';

export type SystemPlaylistMediaKind = 'audio' | 'video';

export interface SystemPlaylistTrack {
  id: string;
  name: string;
  subtitle: string;
  mediaType: SystemPlaylistMediaKind;
  mediaUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  chunkCount?: number;
  hidden?: boolean;
  createdAt: string;
}

export type AcademyBannerTag =
  | 'Promoção'
  | 'Aviso Importante'
  | 'Evento / Aulão'
  | 'Novidade';

export interface AcademyBanner {
  id: string;
  gymCode: string;
  tag: AcademyBannerTag;
  title: string;
  description?: string;
  imageUrl: string;
  linkUrl?: string;
  imageOnly?: boolean;
  createdAt: string;
}

export interface UserSession {
  role: UserRole;
  name: string;
  identifier: string;
  cpf?: string; // normalized 11-digit CPF
  academyCode?: string;
  academyName?: string;
  academyLogo?: string;
  isCreator?: boolean;
  loggedInAt: string;
}

export interface PhysicalAssessment {
  id: string;
  gymCode: string;
  academyCode?: string;
  studentName: string;
  studentIdentifier?: string;
  studentCpf: string; // clean 11-digit CPF
  studentAge?: number;
  studentPhone?: string;
  biologicalSex?: BiologicalSex;
  date: string;
  nextReassessmentDate?: string;

  // Bloco A — Anamnese e PAR-Q
  goal?: string;
  activityLevel?: ActivityLevel;
  parq?: ParqChecklist;
  sleepHours?: number;
  weeklyFrequency?: number;
  trainingSplit?: TrainingSplit3x;
  clinicalHistory?: string;
  anamnesisSummary?: string;

  // Bloco B — Dados Gerais & Sinais Vitais
  weightKg: number;
  heightCm: number;
  bmi?: number;
  systolicBp?: number;
  diastolicBp?: number;
  restingHr?: number;

  // Bloco C — Perimetria (cm) e Simetria D/E
  chestCm?: number;
  waistCm?: number;
  abdomenCm?: number;
  hipCm?: number;
  whr?: number; // RCQ
  armRelaxedRightCm?: number;
  armRelaxedLeftCm?: number;
  armContractedRightCm?: number;
  armContractedLeftCm?: number;
  forearmRightCm?: number;
  forearmLeftCm?: number;
  thighProxRightCm?: number;
  thighProxLeftCm?: number;
  thighMedRightCm?: number;
  thighMedLeftCm?: number;
  calfRightCm?: number;
  calfLeftCm?: number;
  // Legacy summary fields kept optional for backwards compatibility
  armCm?: number;
  thighCm?: number;

  // Bloco D — Composição Corporal
  compositionMethod?: CompositionMethod;
  bodyFatPercent?: number;
  fatMassKg?: number;
  leanMassKg?: number;
  // Dobras (mm)
  skinfoldPectoralMm?: number;
  skinfoldAbdominalMm?: number;
  skinfoldThighMm?: number;
  skinfoldTricepsMm?: number;
  skinfoldSuprailiacMm?: number;
  skinfoldSubscapularMm?: number;
  skinfoldMidaxillaryMm?: number;
  // Bioimpedância
  skeletalMuscleMassKg?: number;
  visceralFatLevel?: number;
  bmrKcal?: number;
  bodyWaterPercent?: number;

  // Bloco E — Postural, Fotos e Testes Físicos
  posturePhotos?: PosturePhotos;
  postureDeviations?: PostureDeviations;
  posturalNotes?: string;
  wellsBenchCm?: number;
  pushups1Min?: number;
  situps1Min?: number;
  vo2Max?: number;

  // Cálculo Nutricional e Suplementação por Peso
  proteinG?: number;
  waterMl?: number;
  caloriesKcal?: number;
  creatineG?: number;
  caffeineMg?: number;
  omegaMg?: number;

  notes?: string;
}

export const OFFICIAL_APP_URL = 'https://hardcoreacademia.netlify.app/';

export function sortExercisesAlphabetically<T extends { name: string; id?: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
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

export function normalizeAcademyCode(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function buildAcademyInviteUrl(academyCode: string): string {
  const clean = normalizeAcademyCode(academyCode);
  return `${OFFICIAL_APP_URL}?gym=${encodeURIComponent(clean)}`;
}

export function normalizeCpf(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 11);
}

export function formatCpfMask(raw: string): string {
  const digits = normalizeCpf(raw);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function formatPhoneMask(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function calculateAgeFromBirthDate(birthDate: string): number | null {
  if (!birthDate) return null;
  const parts = birthDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [year, month, day] = parts;
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age--;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

export function calculateBMI(
  weightKg: number,
  heightCm: number
): { value: number; label: string } | null {
  if (!weightKg || !heightCm || heightCm < 50) return null;
  const meters = heightCm / 100;
  const bmi = weightKg / (meters * meters);
  const rounded = Math.round(bmi * 10) / 10;

  let label = 'Peso normal';
  if (rounded < 18.5) label = 'Abaixo do peso';
  else if (rounded < 25) label = 'Peso normal';
  else if (rounded < 30) label = 'Sobrepeso';
  else if (rounded < 35) label = 'Obesidade grau I';
  else if (rounded < 40) label = 'Obesidade grau II';
  else label = 'Obesidade grau III';

  return { value: rounded, label };
}

export interface NutritionSupplementationPlan {
  proteinG: number;
  waterMl: number;
  caloriesKcal: number;
  creatineG: number;
  caffeineMg: number;
  omegaMg: number;
}

export function calculateNutritionAndSupplements(
  weightKg: number
): NutritionSupplementationPlan | null {
  if (!weightKg || !Number.isFinite(weightKg) || weightKg <= 0) return null;
  return {
    proteinG: Math.round(weightKg * 2 * 10) / 10,
    waterMl: Math.round(weightKg * 35),
    caloriesKcal: Math.round(weightKg * 25),
    creatineG: Math.round(weightKg * 0.03 * 100) / 100,
    caffeineMg: Math.round(weightKg * 3 * 10) / 10,
    omegaMg: Math.round(weightKg * 25),
  };
}

export function calculateWHR(
  waistCm: number,
  hipCm: number,
  sex: BiologicalSex
): { value: number; riskLabel: string } | null {
  if (!waistCm || !hipCm || waistCm <= 0 || hipCm <= 0) return null;
  const value = Math.round((waistCm / hipCm) * 100) / 100;
  const threshold = sex === 'Masculino' ? 0.9 : 0.85;
  const riskLabel =
    value > threshold ? 'Risco metabólico aumentado' : 'Dentro do esperado';
  return { value, riskLabel };
}

export function calculatePollock3BodyFat(
  sex: BiologicalSex,
  age: number,
  folds: {
    pectoral?: number;
    abdominal?: number;
    thigh?: number;
    triceps?: number;
    suprailiac?: number;
  }
): number | null {
  const safeAge = age > 0 && age < 120 ? age : 25;
  let sum = 0;
  let density = 0;

  if (sex === 'Masculino') {
    const { pectoral, abdominal, thigh } = folds;
    if (!pectoral || !abdominal || !thigh) return null;
    sum = pectoral + abdominal + thigh;
    density =
      1.10938 -
      0.0008267 * sum +
      0.0000016 * sum * sum -
      0.0002574 * safeAge;
  } else {
    const { triceps, suprailiac, thigh } = folds;
    if (!triceps || !suprailiac || !thigh) return null;
    sum = triceps + suprailiac + thigh;
    density =
      1.0994921 -
      0.0009929 * sum +
      0.0000023 * sum * sum -
      0.0001392 * safeAge;
  }

  if (density <= 0) return null;
  const bf = 495 / density - 450;
  if (!Number.isFinite(bf) || bf < 2 || bf > 70) return null;
  return Math.round(bf * 10) / 10;
}

export function calculatePollock7BodyFat(
  sex: BiologicalSex,
  age: number,
  folds: {
    triceps?: number;
    subscapular?: number;
    pectoral?: number;
    midaxillary?: number;
    suprailiac?: number;
    abdominal?: number;
    thigh?: number;
  }
): number | null {
  const {
    triceps,
    subscapular,
    pectoral,
    midaxillary,
    suprailiac,
    abdominal,
    thigh,
  } = folds;
  if (
    !triceps ||
    !subscapular ||
    !pectoral ||
    !midaxillary ||
    !suprailiac ||
    !abdominal ||
    !thigh
  ) {
    return null;
  }

  const safeAge = age > 0 && age < 120 ? age : 25;
  const sum =
    triceps +
    subscapular +
    pectoral +
    midaxillary +
    suprailiac +
    abdominal +
    thigh;

  const density =
    sex === 'Masculino'
      ? 1.112 - 0.00043499 * sum + 0.00000055 * sum * sum - 0.00028826 * safeAge
      : 1.097 - 0.00046971 * sum + 0.00000056 * sum * sum - 0.00012828 * safeAge;

  if (density <= 0) return null;
  const bf = 495 / density - 450;
  if (!Number.isFinite(bf) || bf < 2 || bf > 70) return null;
  return Math.round(bf * 10) / 10;
}

export function addDaysToDateKey(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number);
  const base =
    parts.length === 3 && !parts.some((n) => Number.isNaN(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  base.setDate(base.getDate() + days);
  return getLocalDateKey(base);
}

export function formatDateBr(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getReassessmentStatus(nextDate?: string): {
  status: 'ok' | 'soon' | 'overdue' | 'none';
  daysDiff: number | null;
  label: string;
} {
  if (!nextDate) {
    return { status: 'none', daysDiff: null, label: 'Sem reavaliação agendada' };
  }
  const parts = nextDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return { status: 'none', daysDiff: null, label: 'Data inválida' };
  }
  const today = new Date();
  const todayMidnight = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const targetMidnight = new Date(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.round(
    (targetMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays < 0) {
    return {
      status: 'overdue',
      daysDiff: diffDays,
      label: `Reavaliação vencida há ${Math.abs(diffDays)} dia${Math.abs(diffDays) === 1 ? '' : 's'}`,
    };
  }
  if (diffDays === 0) {
    return {
      status: 'soon',
      daysDiff: 0,
      label: 'Reavaliação vence hoje',
    };
  }
  if (diffDays <= 10) {
    return {
      status: 'soon',
      daysDiff: diffDays,
      label: `Reavaliação em ${diffDays} dia${diffDays === 1 ? '' : 's'}`,
    };
  }
  return {
    status: 'ok',
    daysDiff: diffDays,
    label: `Válida até ${formatDateBr(nextDate)}`,
  };
}

export function formatAnamnesisSummary(anamnesis?: StudentAnamnesis): string {
  if (!anamnesis) return 'Anamnese preenchida pelo professor na avaliação.';
  const items: string[] = [];
  items.push(
    anamnesis.jointOrSpinePain
      ? `Dores articulares/coluna: Sim${anamnesis.painDetails ? ` (${anamnesis.painDetails})` : ''}`
      : 'Dores articulares/coluna: Não'
  );
  items.push(
    anamnesis.surgeriesOrInjuries
      ? `Cirurgias/lesões: Sim${anamnesis.surgeryDetails ? ` (${anamnesis.surgeryDetails})` : ''}`
      : 'Cirurgias/lesões: Não'
  );
  items.push(
    anamnesis.medications
      ? `Medicamentos: Sim${anamnesis.medicationDetails ? ` (${anamnesis.medicationDetails})` : ''}`
      : 'Medicamentos: Não'
  );
  items.push(
    anamnesis.medicalClearance
      ? 'Liberação médica: Sim'
      : 'Liberação médica: Não informada'
  );
  if (anamnesis.additionalNotes?.trim()) {
    items.push(`Obs: ${anamnesis.additionalNotes.trim()}`);
  }
  return items.join(' · ');
}




