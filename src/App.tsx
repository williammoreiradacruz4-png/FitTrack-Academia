import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  ClipboardList,
  Dumbbell,
  FolderOpen,
  Images,
  Megaphone,
  Music2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { DEFAULT_EXERCISES } from './data/defaultExercises';
import {
  Academy,
  AcademyBanner,
  DAYS_META,
  DEFAULT_REMINDERS,
  DEFAULT_WORKOUT_PLAN,
  DayFilter,
  DayOfWeek,
  Exercise,
  ExerciseMuscle,
  FilterOption,
  GALLERY_GYM_CODE,
  MUSCLE_GROUPS,
  PhysicalAssessment,
  ReminderSettings,
  StudentProfile,
  StudentWorkoutRecord,
  UNASSIGNED_MUSCLE,
  UserSession,
  WorkoutPlan,
  formatDayPlanSummary,
  getDaysForRange,
  getLocalDateKey,
  getTodayDayId,
  normalizeAcademyCode,
  normalizeCpf,
} from './types/workout';
import {
  ANATOMICAL_MUSCLE_ORDER,
  STUDENT_QUICK_FILTERS,
  groupExercisesAnatomically,
  matchesMuscleFilter,
  sortExercisesAnatomically,
  withAutoDetectedMuscle,
} from './utils/muscleOrganization';
import { compressImageFile, compressLogoFile } from './utils/imageCompression';
import {
  deleteLibraryExercise,
  fetchStudentWorkoutByCpf,
  importGalleryExercisesToGym,
  saveBulkLibraryExercises,
  saveLibraryExercise,
  subscribeAcademyBanners,
  subscribeAcademyByCode,
  subscribeAssessmentsByStudentCpf,
  subscribeGlobalGallery,
  subscribeLibraryByGym,
  subscribeStudentProfileByCpf,
  subscribeStudentWorkout,
  updateAcademyLogo,
  updateStudentWorkoutExercises,
} from './utils/fittrackStore';
import { Header } from './components/Header';
import { WorkoutSummary } from './components/WorkoutSummary';
import { ExerciseCard } from './components/ExerciseCard';
import { MuscleGroupSection } from './components/MuscleGroupSection';
import { ExerciseModal } from './components/ExerciseModal';
import { ExerciseDetailsModal } from './components/ExerciseDetailsModal';
import { RemindersModal } from './components/RemindersModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import { PhysicalAssessmentView } from './components/PhysicalAssessmentView';
import { StudentWaitingScreen } from './components/StudentWaitingScreen';
import { StudentAssessmentView } from './components/StudentAssessmentView';
import { LinkAcademyModal } from './components/LinkAcademyModal';
import { QrCodeModal } from './components/QrCodeModal';
import { GlobalGalleryView } from './components/GlobalGalleryView';
import { BulkGalleryUploadModal } from './components/BulkGalleryUploadModal';
import { GalleryImagePickerModal } from './components/GalleryImagePickerModal';
import { WorkoutMusicPlayer } from './components/WorkoutMusicPlayer';
import { SystemPlaylistModal } from './components/SystemPlaylistModal';
import { PromoBannerCarousel } from './components/PromoBannerCarousel';
import { BannerManagerModal } from './components/BannerManagerModal';
import { PushNotificationBar } from './components/PushNotificationBar';
import { MascotMuscleMapModal } from './components/MascotMuscleMapModal';
import { showAppPushNotification } from './utils/pushNotifications';
import {
  SmartWorkoutCalendar,
  getExercisesForCalendarDay,
} from './components/SmartWorkoutCalendar';

const PLAN_STORAGE_KEY = 'fittrack_plan_v1';
const REMINDERS_STORAGE_KEY = 'fittrack_reminders_v1';
const SESSION_STORAGE_KEY = 'fittrack_session_v1';

function normalizeExerciseNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function dedupeExercisesList(list: Exercise[]): Exercise[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: Exercise[] = [];
  for (const ex of list) {
    if (!ex || !ex.id) continue;
    const matchKey = `${ex.muscle}::${normalizeExerciseNameKey(ex.name)}`;
    if (seenIds.has(ex.id) || seenKeys.has(matchKey)) continue;
    seenIds.add(ex.id);
    seenKeys.add(matchKey);
    out.push(ex);
  }
  return out;
}

interface UndoToastState {
  message: string;
  previousExercises: Exercise[];
}

function loadInitialPlan(): WorkoutPlan {
  try {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return DEFAULT_WORKOUT_PLAN;
    const parsed = JSON.parse(raw) as WorkoutPlan;
    if (parsed && parsed.range && parsed.days) {
      return parsed;
    }
    return DEFAULT_WORKOUT_PLAN;
  } catch {
    return DEFAULT_WORKOUT_PLAN;
  }
}

function loadInitialReminders(): ReminderSettings {
  try {
    const raw = window.localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDERS;
    const parsed = JSON.parse(raw) as ReminderSettings;
    if (parsed && typeof parsed.workoutTime === 'string') {
      return { ...DEFAULT_REMINDERS, ...parsed };
    }
    return DEFAULT_REMINDERS;
  } catch {
    return DEFAULT_REMINDERS;
  }
}

function loadInitialSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    if (
      parsed &&
      (parsed.role === 'student' || parsed.role === 'professor') &&
      typeof parsed.name === 'string' &&
      parsed.name.trim()
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

interface ActiveReminderBanner {
  title: string;
  body: string;
  targetDay?: DayOfWeek;
}

type ProfessorTab = 'workouts' | 'gallery' | 'assessment';
type StudentTab = 'workout' | 'assessment';

export default function App() {
  const [session, setSession] = useState<UserSession | null>(loadInitialSession);
  const [professorTab, setProfessorTab] = useState<ProfessorTab>('workouts');
  const [studentTab, setStudentTab] = useState<StudentTab>('workout');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [galleryExercises, setGalleryExercises] = useState<Exercise[]>([]);
  const [academyBanners, setAcademyBanners] = useState<AcademyBanner[]>([]);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [studentWorkout, setStudentWorkout] = useState<StudentWorkoutRecord | null>(null);
  const [studentAssessments, setStudentAssessments] = useState<PhysicalAssessment[]>([]);
  const [studentAssessmentsLoaded, setStudentAssessmentsLoaded] = useState(false);
  const [isCheckingWorkout, setIsCheckingWorkout] = useState(false);
  const [workoutPlan] = useState<WorkoutPlan>(loadInitialPlan);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(loadInitialReminders);
  const [todayDateKey, setTodayDateKey] = useState<string>(() => getLocalDateKey());
  const [activeDay, setActiveDay] = useState<DayFilter>(() => {
    const initial = loadInitialSession();
    return initial?.role === 'student' ? getTodayDayId() : 'todos';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterOption>('Todos');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isSystemPlaylistOpen, setIsSystemPlaylistOpen] = useState(false);
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [isRemindersModalOpen, setIsRemindersModalOpen] = useState(false);
  const [isMuscleMapOpen, setIsMuscleMapOpen] = useState(false);
  const [isLinkAcademyModalOpen, setIsLinkAcademyModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [galleryPickerTargetId, setGalleryPickerTargetId] = useState<string | null>(null);
  const [detailsExercise, setDetailsExercise] = useState<Exercise | null>(null);
  const [detailsFromGallery, setDetailsFromGallery] = useState(false);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [autoResetNotice, setAutoResetNotice] = useState<string | null>(null);
  const [reminderBanner, setReminderBanner] = useState<ActiveReminderBanner | null>(null);
  const [gymMissingInCloud, setGymMissingInCloud] = useState(false);
  const [syncWarning, setSyncWarning] = useState('');
  const [showSplash, setShowSplash] = useState(true);
  const handleFinishSplash = useCallback(() => setShowSplash(false), []);

  const uploadTargetIdRef = useRef<string | null>(null);
  const hiddenFileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoResetDoneKeyRef = useRef<string>('');
  const exercisesRef = useRef<Exercise[]>(exercises);
  exercisesRef.current = exercises;

  useEffect(() => {
    try {
      window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(workoutPlan));
    } catch {
      // Ignore quota errors silently if storage is full
    }
  }, [workoutPlan]);

  useEffect(() => {
    try {
      if (session) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [session]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminderSettings));
    } catch {
      // Ignore storage errors
    }
  }, [reminderSettings]);

  const handleLogin = (nextSession: UserSession) => {
    const currentDateKey = getLocalDateKey();
    setTodayDateKey(currentDateKey);
    autoResetDoneKeyRef.current = '';
    setAutoResetNotice(null);
    setSession(nextSession);
    setProfessorTab('workouts');
    setStudentTab('workout');
    setActiveDay(nextSession.role === 'student' ? getTodayDayId() : 'todos');
    setSearchQuery('');
    setActiveFilter('Todos');
  };

  const handleLogout = () => {
    setSession(null);
    setExercises([]);
    setGalleryExercises([]);
    setAcademyBanners([]);
    setStudentProfile(null);
    setStudentWorkout(null);
    setStudentAssessments([]);
    setStudentAssessmentsLoaded(false);
    autoResetDoneKeyRef.current = '';
    setAutoResetNotice(null);
    setProfessorTab('workouts');
    setStudentTab('workout');
    setActiveDay('todos');
    setSearchQuery('');
    setActiveFilter('Todos');
    setIsModalOpen(false);
    setIsBulkModalOpen(false);
    setIsSystemPlaylistOpen(false);
    setIsBannerModalOpen(false);
    setIsRemindersModalOpen(false);
    setIsMuscleMapOpen(false);
    setIsQrModalOpen(false);
    setDetailsExercise(null);
    setDetailsFromGallery(false);
    setEditingExercise(null);
    setGalleryPickerTargetId(null);
    setUndoToast(null);
    setReminderBanner(null);
  };

  const isProfessor = session?.role === 'professor';
  const professorGymCode = normalizeAcademyCode(
    session?.academyCode ?? session?.identifier ?? ''
  );
  const isCreator = Boolean(
    isProfessor && (session?.isCreator || professorGymCode === GALLERY_GYM_CODE)
  );
  const studentCpf =
    session?.role === 'student'
      ? (session.cpf ?? normalizeCpf(session.identifier))
      : '';
  const activeStudentGymCode = normalizeAcademyCode(
    session?.academyCode ?? studentProfile?.academyCode ?? ''
  );
  const studentHasAcademyAssessment = useMemo(() => {
    if (session?.role !== 'student' || !studentAssessmentsLoaded) return false;
    return studentAssessments.some((a) => {
      if (!activeStudentGymCode) return true;
      const aGym = normalizeAcademyCode(a.gymCode || a.academyCode || '');
      return aGym === activeStudentGymCode;
    });
  }, [
    session?.role,
    studentAssessmentsLoaded,
    studentAssessments,
    activeStudentGymCode,
  ]);
  const studentHasWorkout = Boolean(
    studentWorkout &&
      studentWorkout.exercises.length > 0 &&
      (!activeStudentGymCode ||
        normalizeAcademyCode(
          studentWorkout.gymCode || studentWorkout.academyCode || ''
        ) === activeStudentGymCode) &&
      studentHasAcademyAssessment
  );
  const activeExercises = isProfessor
    ? exercises
    : (studentWorkout?.exercises ?? []);
  const showWorkouts = isProfessor
    ? isCreator || professorTab === 'workouts'
    : studentTab === 'workout' && studentHasWorkout;

  // Real-time onSnapshot subscription for Professor Exercise Library (fittrack_library)
  useEffect(() => {
    if (!session || session.role !== 'professor' || !professorGymCode) {
      setExercises([]);
      return;
    }

    const unsubscribeLibrary = subscribeLibraryByGym(
      professorGymCode,
      isCreator ? [] : DEFAULT_EXERCISES,
      (cloudExercises) => setExercises(cloudExercises)
    );

    return () => {
      unsubscribeLibrary();
    };
  }, [session?.role, professorGymCode, isCreator]);

  // Real-time onSnapshot subscription for the Global Creator Gallery (visible to all professors/academies)
  useEffect(() => {
    if (!session || session.role !== 'professor' || isCreator) {
      setGalleryExercises([]);
      return;
    }

    const unsubscribeGallery = subscribeGlobalGallery((items) => {
      setGalleryExercises(items);
    });

    return () => {
      unsubscribeGallery();
    };
  }, [session?.role, isCreator]);

  // Load & subscribe in real time to personalized workout + profile + assessments when a student logs in
  useEffect(() => {
    if (!session || session.role !== 'student' || studentCpf.length !== 11) {
      setStudentProfile(null);
      setStudentWorkout(null);
      setStudentAssessments([]);
      setStudentAssessmentsLoaded(false);
      return;
    }

    setStudentAssessmentsLoaded(false);

    const unsubProfile = subscribeStudentProfileByCpf(studentCpf, (prof) => {
      setStudentProfile(prof);
    });

    const unsubWorkout = subscribeStudentWorkout(
      studentCpf,
      (record) => {
        setStudentWorkout(record);
      },
      activeStudentGymCode
    );

    const unsubAssessments = subscribeAssessmentsByStudentCpf(
      studentCpf,
      (list) => {
        setStudentAssessments(list);
        setStudentAssessmentsLoaded(true);
      }
    );

    return () => {
      unsubProfile();
      unsubWorkout();
      unsubAssessments();
    };
  }, [session?.role, studentCpf, activeStudentGymCode]);

  const activeBannerGymCode = normalizeAcademyCode(
    session?.academyCode ??
      studentProfile?.academyCode ??
      (isProfessor && !isCreator ? session?.identifier ?? '' : '')
  );

  // Real-time onSnapshot subscription for Academy Promo & Announcement Banners
  useEffect(() => {
    if (!session || isCreator || !activeBannerGymCode) {
      setAcademyBanners([]);
      return;
    }

    const storageKey = `hardcore_seen_banners_${activeBannerGymCode}`;

    const unsubscribeBanners = subscribeAcademyBanners(
      activeBannerGymCode,
      (banners) => {
        setAcademyBanners(banners);

        if (session.role !== 'student' || banners.length === 0) {
          return;
        }

        try {
          const raw = window.localStorage.getItem(storageKey);
          const currentIds = banners.map((b) => b.id);

          if (raw === null) {
            window.localStorage.setItem(storageKey, JSON.stringify(currentIds));
            return;
          }

          const seenIds = new Set<string>(JSON.parse(raw) as string[]);
          const newBanners = banners.filter((b) => !seenIds.has(b.id));
          if (newBanners.length > 0) {
            const mergedIds = Array.from(new Set([...seenIds, ...currentIds]));
            window.localStorage.setItem(storageKey, JSON.stringify(mergedIds));

            const newest = newBanners[0];
            const notifTitle = newest.title?.trim()
              ? `${newest.tag}: ${newest.title.trim()}`
              : `Nova novidade na academia (${newest.tag})`;
            void showAppPushNotification(
              notifTitle,
              newest.description || 'Confira a novidade publicada no topo do aplicativo!',
              {
                tag: `banner-${newest.id}`,
                url: newest.linkUrl,
              }
            );
          }
        } catch {
          // Ignore storage errors silently
        }
      }
    );

    return () => {
      unsubscribeBanners();
    };
  }, [session, isCreator, activeBannerGymCode]);

  const todayId = useMemo<DayOfWeek>(() => {
    const parts = todayDateKey.split('-').map(Number);
    const refDate =
      parts.length === 3 && !parts.some((n) => Number.isNaN(n))
        ? new Date(parts[0], parts[1] - 1, parts[2])
        : new Date();
    return getTodayDayId(refDate);
  }, [todayDateKey]);

  // Detect midnight / day turnaround while app is open or resumed from background
  useEffect(() => {
    const checkDayTurnaround = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const nextDateKey = getLocalDateKey();
      if (nextDateKey !== todayDateKey) {
        setTodayDateKey(nextDateKey);
        if (session?.role === 'student') {
          setActiveDay(getTodayDayId());
        }
      }
    };

    const interval = window.setInterval(checkDayTurnaround, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDayTurnaround();
      }
    };
    window.addEventListener('focus', checkDayTurnaround);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkDayTurnaround);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [todayDateKey, session?.role]);

  // Automatic daily workout reset ("na virada do treino ele zera automaticamente")
  useEffect(() => {
    if (
      !session ||
      session.role !== 'student' ||
      studentCpf.length !== 11 ||
      !studentWorkout
    ) {
      return;
    }

    const cycleKey = `${studentCpf}:${todayDateKey}`;
    if (autoResetDoneKeyRef.current === cycleKey) return;

    const localStorageKey = `hardcore_workout_reset_${studentCpf}`;
    let localResetDate: string | null = null;
    try {
      localResetDate = window.localStorage.getItem(localStorageKey);
    } catch {
      // Ignore storage errors
    }

    let recordResetDate = studentWorkout.lastResetDate;
    if (!recordResetDate && studentWorkout.updatedAt) {
      const parsed = new Date(studentWorkout.updatedAt);
      if (!Number.isNaN(parsed.getTime())) {
        recordResetDate = getLocalDateKey(parsed);
      }
    }

    const isNewDayOnCloud = Boolean(
      recordResetDate && recordResetDate !== todayDateKey
    );
    const isNewDayLocal = Boolean(
      !recordResetDate && localResetDate && localResetDate !== todayDateKey
    );

    autoResetDoneKeyRef.current = cycleKey;
    try {
      window.localStorage.setItem(localStorageKey, todayDateKey);
    } catch {
      // Ignore storage errors
    }

    if (isNewDayOnCloud || isNewDayLocal) {
      const hadCompleted = studentWorkout.exercises.some((ex) => ex.completed);
      const resetExercises = studentWorkout.exercises.map((ex) =>
        ex.completed ? { ...ex, completed: false } : ex
      );

      if (hadCompleted || studentWorkout.lastResetDate !== todayDateKey) {
        setStudentWorkout((prev) =>
          prev
            ? { ...prev, exercises: resetExercises, lastResetDate: todayDateKey }
            : prev
        );
        void updateStudentWorkoutExercises(studentCpf, resetExercises, todayDateKey);
      }

      if (hadCompleted) {
        const dayMeta = DAYS_META.find((d) => d.id === todayId);
        setAutoResetNotice(
          `Virada do dia (${dayMeta?.label ?? 'Hoje'}): treino anterior zerado automaticamente.`
        );
      }
    }
  }, [session, studentCpf, studentWorkout, todayDateKey, todayId]);

  // Keep academy name and custom logo synced in real time with Firestore (fittrack_gyms)
  useEffect(() => {
    const code = session?.academyCode;
    if (!code) {
      setGymMissingInCloud(false);
      return;
    }
    const unsubscribe = subscribeAcademyByCode(code, (academy, fromServer) => {
      if (!academy) {
        if (fromServer) {
          setGymMissingInCloud(true);
        }
        return;
      }
      setGymMissingInCloud(false);
      setSession((prev) => {
        if (!prev || normalizeAcademyCode(prev.academyCode ?? '') !== academy.gymCode) {
          return prev;
        }
        if (
          prev.academyName === academy.name &&
          prev.academyLogo === academy.logoUrl
        ) {
          return prev;
        }
        return {
          ...prev,
          academyName: academy.name,
          academyLogo: academy.logoUrl,
        };
      });
    });
    return () => {
      unsubscribe();
    };
  }, [session?.academyCode]);

  const handleUploadAcademyLogo = async (file: File) => {
    const code = session?.academyCode ?? session?.identifier;
    if (!isProfessor || !code) return;
    try {
      const compressedLogo = await compressLogoFile(file);
      await updateAcademyLogo(code, compressedLogo);
      setSession((prev) =>
        prev ? { ...prev, academyLogo: compressedLogo } : prev
      );
    } catch {
      // Fail gracefully without alert
    }
  };

  const handleRefreshStudentWorkout = async () => {
    if (studentCpf.length !== 11) return;
    setIsCheckingWorkout(true);
    try {
      const record = await fetchStudentWorkoutByCpf(
        studentCpf,
        activeStudentGymCode
      );
      setStudentWorkout(record);
    } finally {
      setIsCheckingWorkout(false);
    }
  };

  const sendSystemNotification = async (title: string, body: string) => {
    await showAppPushNotification(title, body, {
      tag: 'hardcore-reminder',
    });
  };

  // Weekly workout reminder scheduler (Student only)
  useEffect(() => {
    if (!session || session.role !== 'student' || !reminderSettings.workoutEnabled) return;

    const checkWorkoutReminder = () => {
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const todayId = getTodayDayId(now);
      if (reminderSettings.lastWorkoutNotifiedDate === todayKey) return;
      if (!reminderSettings.activeDays.includes(todayId)) return;

      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      if (currentHHMM < reminderSettings.workoutTime) return;

      const dayMeta = DAYS_META.find((d) => d.id === todayId);
      const dayPlan = workoutPlan.days[todayId];
      const focusSummary = formatDayPlanSummary(dayPlan);
      const title = `Hora do treino — ${dayMeta?.label ?? 'Hoje'}`;
      const body =
        dayPlan.mode === 'descanso'
          ? 'Hoje é dia de descanso programado no seu plano.'
          : `Foco de hoje: ${focusSummary}`;

      setReminderBanner({
        title,
        body,
        targetDay: todayId,
      });
      void sendSystemNotification(title, body);
      setReminderSettings((prev) => ({
        ...prev,
        lastWorkoutNotifiedDate: todayKey,
      }));
    };

    checkWorkoutReminder();
    const interval = window.setInterval(checkWorkoutReminder, 30000);
    return () => window.clearInterval(interval);
  }, [session, reminderSettings, workoutPlan]);

  // Periodic daily water intake reminder while app is active (Student only)
  useEffect(() => {
    if (!session || session.role !== 'student' || !reminderSettings.waterEnabled) return;
    const ms = reminderSettings.waterIntervalMinutes * 60 * 1000;
    const interval = window.setInterval(() => {
      const title = 'Hora de beber água';
      const body = 'Mantenha sua hidratação em dia e registre no HardCore.';
      setReminderBanner({ title, body });
      void sendSystemNotification(title, body);
    }, ms);
    return () => window.clearInterval(interval);
  }, [session, reminderSettings.waterEnabled, reminderSettings.waterIntervalMinutes]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showUndoToast = (message: string, previousExercises: Exercise[]) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setUndoToast({ message, previousExercises });
    toastTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 5000);
  };

  const handleUndo = () => {
    if (!undoToast) return;
    if (isProfessor) {
      const safePrevious = dedupeExercisesList(undoToast.previousExercises);
      const currentIds = new Set(exercises.map((ex) => ex.id));
      const restored = safePrevious.filter((ex) => !currentIds.has(ex.id));
      setExercises(safePrevious);
      if (professorGymCode) {
        restored.forEach((ex) => {
          void saveLibraryExercise(professorGymCode, ex);
        });
      }
    } else if (studentCpf) {
      const safePrevious = dedupeExercisesList(undoToast.previousExercises);
      setStudentWorkout((prev) =>
        prev ? { ...prev, exercises: safePrevious } : prev
      );
      void updateStudentWorkoutExercises(studentCpf, safePrevious);
    }
    setUndoToast(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
  };

  const availableDays = useMemo(() => {
    if (isProfessor) return getDaysForRange(workoutPlan.range);
    return DAYS_META;
  }, [workoutPlan.range, isProfessor]);

  // If professor/plan range hides a day, fall back safely
  useEffect(() => {
    if (
      activeDay !== 'todos' &&
      !availableDays.some((d) => d.id === activeDay)
    ) {
      setActiveDay(isProfessor ? 'todos' : todayId);
    }
  }, [activeDay, availableDays, isProfessor, todayId]);

  const dayScopedExercises = useMemo(() => {
    const scoped = (
      isProfessor
        ? activeExercises
        : getExercisesForCalendarDay(activeExercises, todayId)
    ).map(withAutoDetectedMuscle);
    return sortExercisesAnatomically(scoped);
  }, [isProfessor, activeExercises, todayId]);

  const filteredExercises = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return dayScopedExercises.filter((ex) => {
      const matchesFilter = matchesMuscleFilter(ex.muscle, activeFilter, ex.name);
      const matchesSearch =
        !normalizedSearch ||
        ex.name.toLowerCase().includes(normalizedSearch) ||
        ex.muscle.toLowerCase().includes(normalizedSearch);
      return matchesFilter && matchesSearch;
    });
  }, [dayScopedExercises, activeFilter, searchQuery]);

  const groupedExercises = useMemo(
    () => groupExercisesAnatomically(filteredExercises),
    [filteredExercises]
  );

  const completedCount = useMemo(
    () => dayScopedExercises.filter((ex) => ex.completed).length,
    [dayScopedExercises]
  );

  const unassignedCount = useMemo(
    () =>
      isProfessor
        ? dayScopedExercises.filter((ex) => ex.muscle === UNASSIGNED_MUSCLE).length
        : 0,
    [isProfessor, dayScopedExercises]
  );

  const libraryFilterTabs = useMemo<FilterOption[]>(() => {
    if (!isProfessor) {
      const hasCardio = dayScopedExercises.some((ex) => ex.muscle === 'Cardio');
      const tabs = hasCardio
        ? [...STUDENT_QUICK_FILTERS, 'Cardio' as FilterOption]
        : [...STUDENT_QUICK_FILTERS];
      if (activeFilter !== 'Todos' && !tabs.includes(activeFilter)) {
        tabs.splice(1, 0, activeFilter);
      }
      return tabs;
    }

    const present = new Set(dayScopedExercises.map((ex) => ex.muscle));
    const tabs: FilterOption[] = ['Todos'];
    if (unassignedCount > 0) {
      tabs.push(UNASSIGNED_MUSCLE);
    }
    const baseProfOrder: FilterOption[] = [
      'Peito',
      'Costas',
      'Pernas',
      'Ombros',
      'Trapézio',
      'Braços',
      'Bíceps',
      'Tríceps',
      'Antebraço',
      'Abdômen',
      'Cardio',
    ];
    tabs.push(...baseProfOrder);
    MUSCLE_GROUPS.forEach((g) => {
      if (!ANATOMICAL_MUSCLE_ORDER.includes(g) && present.has(g) && !tabs.includes(g)) {
        tabs.push(g);
      }
    });
    return tabs;
  }, [isProfessor, unassignedCount, dayScopedExercises]);

  const forceExpandAllSections =
    activeFilter !== 'Todos' || searchQuery.trim().length > 0;

  const toggleGroupCollapse = (muscle: ExerciseMuscle) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [muscle]: !prev[muscle],
    }));
  };

  const areAllSectionsCollapsed =
    groupedExercises.length > 0 &&
    groupedExercises.every((sec) => Boolean(collapsedGroups[sec.muscle]));

  const handleToggleAllSections = () => {
    if (areAllSectionsCollapsed) {
      setCollapsedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      groupedExercises.forEach((sec) => {
        next[sec.muscle] = true;
      });
      setCollapsedGroups(next);
    }
  };

  useEffect(() => {
    setActiveFilter('Todos');
  }, [activeDay]);

  useEffect(() => {
    if (activeFilter === UNASSIGNED_MUSCLE && unassignedCount === 0) {
      setActiveFilter('Todos');
    }
  }, [activeFilter, unassignedCount]);

  const currentDayMeta = useMemo(
    () =>
      isProfessor
        ? null
        : (DAYS_META.find((d) => d.id === todayId) ?? null),
    [isProfessor, todayId]
  );

  const currentDayPlan = isProfessor ? null : workoutPlan.days[todayId];

  const applyExerciseMutation = (
    updater: (list: Exercise[]) => Exercise[],
    changedId?: string
  ) => {
    if (isProfessor) {
      const nextList = updater(exercises);
      setExercises(nextList);
      if (professorGymCode && changedId) {
        const updatedItem = nextList.find((ex) => ex.id === changedId);
        if (updatedItem) {
          void saveLibraryExercise(professorGymCode, updatedItem).then((res) => {
            if (!res.syncedToCloud) {
              setSyncWarning(
                'Não foi possível sincronizar este exercício com o Firebase. Verifique sua conexão.'
              );
            } else {
              setSyncWarning('');
            }
          });
        }
      }
      return;
    }
    if (!studentCpf || !studentWorkout) return;
    const nextList = updater(studentWorkout.exercises);
    setStudentWorkout((prev) =>
      prev ? { ...prev, exercises: nextList, lastResetDate: todayDateKey } : prev
    );
    try {
      window.localStorage.setItem(`hardcore_workout_reset_${studentCpf}`, todayDateKey);
    } catch {
      // Ignore storage errors
    }
    void updateStudentWorkoutExercises(studentCpf, nextList, todayDateKey);
  };

  const handleToggleComplete = (id: string) => {
    applyExerciseMutation(
      (list) => list.map((ex) => (ex.id === id ? { ...ex, completed: !ex.completed } : ex)),
      id
    );
  };

  const handleUpdateWeight = (id: string, weight: number) => {
    applyExerciseMutation(
      (list) => list.map((ex) => (ex.id === id ? { ...ex, weight } : ex)),
      id
    );
  };

  const handleUpdateDuration = (id: string, durationSeconds: number) => {
    applyExerciseMutation(
      (list) =>
        list.map((ex) =>
          ex.id === id ? { ...ex, durationSeconds, weight: 0 } : ex
        ),
      id
    );
  };

  const handleUpdateMuscle = (id: string, nextMuscle: ExerciseMuscle) => {
    applyExerciseMutation(
      (list) =>
        list.map((ex) => {
          if (ex.id !== id) return ex;
          const becomingCardio = nextMuscle === 'Cardio';
          const wasCardio = ex.muscle === 'Cardio';
          return {
            ...ex,
            muscle: nextMuscle,
            setsReps: becomingCardio
              ? ''
              : wasCardio
                ? ex.setsReps || '4 × 10–12'
                : ex.setsReps,
            weight: becomingCardio ? 0 : ex.weight,
            durationSeconds: becomingCardio
              ? ex.durationSeconds || 1200
              : wasCardio
                ? undefined
                : ex.durationSeconds,
          };
        }),
      id
    );
  };

  const handleResetChecks = () => {
    if (completedCount === 0) return;
    const snapshot = activeExercises;
    if (isProfessor) {
      applyExerciseMutation((list) =>
        list.map((ex) => ({ ...ex, completed: false }))
      );
      showUndoToast('Marcações zeradas.', snapshot);
    } else {
      applyExerciseMutation((list) =>
        list.map((ex) =>
          !ex.days || ex.days.length === 0 || ex.days.includes(todayId)
            ? { ...ex, completed: false }
            : ex
        )
      );
      showUndoToast(`Marcações de ${currentDayMeta?.short ?? 'hoje'} zeradas.`, snapshot);
    }
  };

  const handleUploadImageFile = async (targetId: string, file: File) => {
    try {
      const compressed = await compressImageFile(file);
      const target = exercisesRef.current.find((ex) => ex.id === targetId);
      const updatedExercise = target
        ? { ...target, imageUrl: compressed, gymCode: professorGymCode || target.gymCode }
        : null;
      setExercises((prev) =>
        prev.map((ex) =>
          ex.id === targetId ? { ...ex, imageUrl: compressed } : ex
        )
      );
      setDetailsExercise((prev) =>
        prev && prev.id === targetId ? { ...prev, imageUrl: compressed } : prev
      );
      if (professorGymCode && updatedExercise) {
        void saveLibraryExercise(professorGymCode, updatedExercise).then((res) => {
          if (!res.syncedToCloud) {
            setSyncWarning(
              'Não foi possível sincronizar a imagem com o Firebase. Tente uma imagem menor ou verifique sua conexão.'
            );
          } else {
            setSyncWarning('');
          }
        });
      }
    } catch {
      setSyncWarning('Não foi possível processar a imagem selecionada.');
    }
  };

  const handleSelectGalleryImageForCard = (targetId: string, selected: Exercise) => {
    if (!selected.imageUrl) return;
    const nextImageUrl = selected.imageUrl;
    const target = exercisesRef.current.find((ex) => ex.id === targetId);
    const updatedExercise = target
      ? { ...target, imageUrl: nextImageUrl, gymCode: professorGymCode || target.gymCode }
      : null;

    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === targetId ? { ...ex, imageUrl: nextImageUrl } : ex
      )
    );
    setDetailsExercise((prev) =>
      prev && prev.id === targetId ? { ...prev, imageUrl: nextImageUrl } : prev
    );
    if (professorGymCode && updatedExercise) {
      void saveLibraryExercise(professorGymCode, updatedExercise).then((res) => {
        if (!res.syncedToCloud) {
          setSyncWarning(
            'Não foi possível sincronizar a imagem com o Firebase. Verifique sua conexão.'
          );
        } else {
          setSyncWarning('');
        }
      });
    }
  };

  const handleTriggerImageUpload = (id: string) => {
    if (!isCreator) {
      setGalleryPickerTargetId(id);
      return;
    }
    uploadTargetIdRef.current = id;
    hiddenFileInputRef.current?.click();
  };

  const handleHiddenImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    const targetId = uploadTargetIdRef.current;
    if (!file || !targetId) {
      inputEl.value = '';
      uploadTargetIdRef.current = null;
      return;
    }

    try {
      await handleUploadImageFile(targetId, file);
    } finally {
      inputEl.value = '';
      uploadTargetIdRef.current = null;
    }
  };

  const handleOpenNewModal = () => {
    setEditingExercise(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (exercise: Exercise) => {
    setEditingExercise(exercise);
    setIsModalOpen(true);
  };

  const handleSaveExercise = (
    data: Omit<Exercise, 'id' | 'completed'>,
    existingId?: string
  ) => {
    const normalizedNewName = normalizeExerciseNameKey(data.name);
    const duplicateTarget = !existingId
      ? exercisesRef.current.find(
          (ex) =>
            normalizeExerciseNameKey(ex.name) === normalizedNewName &&
            ex.muscle === data.muscle
        )
      : undefined;
    const resolvedExistingId = existingId ?? duplicateTarget?.id;

    if (resolvedExistingId) {
      const target = exercisesRef.current.find((ex) => ex.id === resolvedExistingId);
      const updatedExercise: Exercise | null = target
        ? { ...target, ...data, gymCode: professorGymCode || target.gymCode }
        : null;
      setExercises((prev) =>
        dedupeExercisesList(
          prev.map((ex) =>
            ex.id === resolvedExistingId
              ? { ...ex, ...data, gymCode: professorGymCode || ex.gymCode }
              : ex
          )
        )
      );
      if (professorGymCode && updatedExercise) {
        void saveLibraryExercise(professorGymCode, updatedExercise).then((res) => {
          if (!res.syncedToCloud) {
            setSyncWarning(
              'Não foi possível salvar a alteração no Firebase. Verifique sua conexão.'
            );
          } else {
            setSyncWarning('');
          }
        });
      }
      return;
    }

    const newExercise: Exercise = {
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      completed: false,
      gymCode: professorGymCode || undefined,
      ...data,
    };
    setExercises((prev) => dedupeExercisesList([newExercise, ...prev]));
    if (professorGymCode) {
      void saveLibraryExercise(professorGymCode, newExercise).then((res) => {
        if (!res.syncedToCloud) {
          setSyncWarning(
            'Não foi possível sincronizar o novo exercício com o Firebase. Verifique sua conexão.'
          );
        } else {
          setSyncWarning('');
        }
      });
    }
    if (activeFilter !== 'Todos' && activeFilter !== data.muscle) {
      setActiveFilter('Todos');
    }
  };

  const handleDeleteExercise = (id: string) => {
    const target = exercisesRef.current.find((ex) => ex.id === id);
    if (!target) return;
    const snapshot = exercisesRef.current;
    const targetNormName = normalizeExerciseNameKey(target.name);
    setExercises((prev) =>
      prev.filter(
        (ex) =>
          ex.id !== id &&
          !(
            normalizeExerciseNameKey(ex.name) === targetNormName &&
            ex.muscle === target.muscle
          )
      )
    );
    setDetailsExercise((prev) => (prev && prev.id === id ? null : prev));
    if (professorGymCode) {
      void deleteLibraryExercise(professorGymCode, id, {
        name: target.name,
        muscle: target.muscle,
      }).then((res) => {
        if (!res.syncedToCloud) {
          setSyncWarning(
            'Não foi possível remover o exercício no Firebase. Verifique sua conexão.'
          );
        } else {
          setSyncWarning('');
        }
      });
    }
    showUndoToast(`"${target.name}" removido.`, snapshot);
  };

  const handleImportGalleryExercises = async (
    items: Exercise[],
    muscleOverrides?: Record<string, ExerciseMuscle>
  ): Promise<{ addedCount: number; syncedToCloud: boolean }> => {
    if (!professorGymCode || isCreator) {
      return { addedCount: 0, syncedToCloud: false };
    }
    const res = await importGalleryExercisesToGym(
      professorGymCode,
      items,
      exercisesRef.current,
      muscleOverrides
    );
    if (res.addedExercises.length > 0) {
      setExercises((prev) => dedupeExercisesList([...res.addedExercises, ...prev]));
    }
    if (!res.syncedToCloud && res.addedExercises.length > 0) {
      setSyncWarning(
        'Não foi possível sincronizar os exercícios importados com o Firebase. Verifique sua conexão.'
      );
    } else if (res.syncedToCloud) {
      setSyncWarning('');
    }
    return {
      addedCount: res.addedExercises.length,
      syncedToCloud: res.syncedToCloud,
    };
  };

  const handlePublishBulkGalleryExercises = async (
    items: Exercise[]
  ): Promise<{ syncedToCloud: boolean }> => {
    if (!isCreator || items.length === 0) {
      return { syncedToCloud: false };
    }
    const existingKeys = new Set(
      exercisesRef.current.map(
        (ex) => `${ex.muscle}::${normalizeExerciseNameKey(ex.name)}`
      )
    );
    const uniqueItems = items.filter((ex) => {
      const key = `${ex.muscle}::${normalizeExerciseNameKey(ex.name)}`;
      if (existingKeys.has(key)) return false;
      existingKeys.add(key);
      return true;
    });
    if (uniqueItems.length === 0) {
      return { syncedToCloud: true };
    }
    setExercises((prev) => dedupeExercisesList([...uniqueItems, ...prev]));
    const res = await saveBulkLibraryExercises(GALLERY_GYM_CODE, uniqueItems);
    if (!res.syncedToCloud) {
      setSyncWarning(
        'Não foi possível sincronizar todos os exercícios com o Firebase. Verifique sua conexão.'
      );
    } else {
      setSyncWarning('');
    }
    return res;
  };

  const defaultDayForNewExercise: DayOfWeek | undefined =
    isProfessor || activeDay === 'todos' ? undefined : activeDay;

  const defaultMuscleForNewExercise =
    !isProfessor && currentDayPlan && currentDayPlan.muscles.length > 0
      ? currentDayPlan.muscles[0]
      : undefined;

  if (showSplash) {
    return (
      <>
        <SplashScreen durationMs={5000} onFinish={handleFinishSplash} />
        <OfflineIndicator />
      </>
    );
  }

  if (!session) {
    return (
      <>
        <LoginScreen onLogin={handleLogin} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <div
        className={`min-h-screen bg-[#0b0c0e] text-zinc-100 ${
          isProfessor ? 'pb-20 sm:pb-12' : 'pb-28 sm:pb-24'
        } ${isQrModalOpen ? 'no-print' : ''}`}
      >
        <Header
          session={session}
          completedCount={completedCount}
          totalCount={dayScopedExercises.length}
          showWorkoutActions={showWorkouts}
          onResetChecks={handleResetChecks}
          onOpenNewModal={handleOpenNewModal}
          onOpenBulkUpload={isCreator ? () => setIsBulkModalOpen(true) : undefined}
          onOpenQrModal={() => setIsQrModalOpen(true)}
          onUploadAcademyLogo={
            isProfessor ? (file) => void handleUploadAcademyLogo(file) : undefined
          }
          onAcademyBadgeClick={() => setIsLinkAcademyModalOpen(true)}
          onLogout={handleLogout}
        />

      {!isCreator && <PromoBannerCarousel banners={academyBanners} />}
      {!isProfessor && !isCreator && <PushNotificationBar />}

      {(gymMissingInCloud || syncWarning) && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 space-y-2">
          {gymMissingInCloud && (
            <div
              role="alert"
              className="rounded-xl bg-amber-500/15 border border-amber-500/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200"
            >
              <span>
                A academia <strong className="font-mono">{session.academyCode}</strong> não foi encontrada no Firebase (<span className="font-mono">fittrack_gyms</span>). Clique em <strong>Sair</strong> e cadastre ou vincule uma academia ativa para sincronizar entre PC e celular.
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-bold cursor-pointer"
              >
                Sair e recadastrar
              </button>
            </div>
          )}
          {syncWarning && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-200"
            >
              <span>{syncWarning}</span>
              <button
                type="button"
                onClick={() => setSyncWarning('')}
                aria-label="Fechar aviso de sincronização"
                className="p-1 text-rose-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {isCreator ? (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-2xl bg-orange-500/10 border border-orange-500/35 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Sparkles className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-zinc-200 leading-relaxed">
                <strong className="text-orange-300">Modo Criador · Galeria Oficial HardCore:</strong>{' '}
                traga várias imagens da galeria do PC sem precisar escolher grupo muscular e adicione o detalhamento quando desejar. Todas as academias acessam na aba <strong>Galeria Global</strong> e cada professor organiza os exercícios na biblioteca.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
                <span>Fazer upload de imagens do PC</span>
              </button>

              <button
                type="button"
                onClick={() => setIsSystemPlaylistOpen(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-500/45 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Music2 className="w-4 h-4" aria-hidden="true" />
                <span>Play do Sistema</span>
              </button>

              <button
                type="button"
                onClick={handleOpenNewModal}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-orange-500/45 bg-[#14161a] hover:bg-orange-500/15 text-orange-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Novo Exercício</span>
              </button>
            </div>
          </div>
        </div>
      ) : isProfessor ? (
        <nav
          aria-label="Painel do professor"
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div
            role="tablist"
            className="flex flex-wrap sm:inline-flex gap-1.5 p-1 rounded-xl bg-[#14161a] border border-zinc-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={professorTab === 'workouts'}
              onClick={() => setProfessorTab('workouts')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                professorTab === 'workouts'
                  ? 'bg-orange-500 text-zinc-950 font-bold'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <Dumbbell className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Biblioteca de Exercícios</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={professorTab === 'gallery'}
              onClick={() => setProfessorTab('gallery')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                professorTab === 'gallery'
                  ? 'bg-orange-500 text-zinc-950 font-bold'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <Images className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Galeria Global{galleryExercises.length > 0 ? ` (${galleryExercises.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={professorTab === 'assessment'}
              onClick={() => setProfessorTab('assessment')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                professorTab === 'assessment'
                  ? 'bg-purple-600 text-white font-bold'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Avaliação Física</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsBannerModalOpen(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#22c55e]/15 border border-[#22c55e]/45 hover:bg-[#22c55e]/25 text-[#22c55e] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Promoções & Banners{academyBanners.length > 0 ? ` (${academyBanners.length})` : ''}
            </span>
          </button>
        </nav>
      ) : (
        <nav
          aria-label="Painel do aluno"
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-4"
        >
          <div
            role="tablist"
            className="grid grid-cols-2 sm:inline-grid gap-2 p-1 rounded-xl bg-[#14161a] border border-zinc-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studentTab === 'workout'}
              onClick={() => setStudentTab('workout')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                studentTab === 'workout'
                  ? 'bg-orange-500 text-zinc-950 font-bold'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <Dumbbell className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Meu Treino</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={studentTab === 'assessment'}
              onClick={() => setStudentTab('assessment')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                studentTab === 'assessment'
                  ? 'bg-orange-500 text-zinc-950 font-bold'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Minha Avaliação</span>
            </button>
          </div>
        </nav>
      )}

      {isProfessor && !isCreator && professorTab === 'gallery' ? (
        <GlobalGalleryView
          galleryExercises={galleryExercises}
          academyExercises={exercises}
          academyName={session.academyName ?? session.name}
          onSelectExercise={(ex) => {
            setDetailsFromGallery(true);
            setDetailsExercise(ex);
          }}
          onImportExercises={handleImportGalleryExercises}
          onGoToLibrary={() => {
            setProfessorTab('workouts');
            setActiveFilter('Todos');
          }}
        />
      ) : isProfessor && !isCreator && professorTab === 'assessment' ? (
        <PhysicalAssessmentView
          academyCode={session.academyCode ?? session.identifier}
          academyName={session.academyName ?? session.name}
          libraryExercises={exercises}
          professorName={session.name}
        />
      ) : !isProfessor && studentTab === 'assessment' ? (
        <StudentAssessmentView
          studentCpf={studentCpf}
          studentName={session.name}
          academyCode={activeStudentGymCode}
        />
      ) : !isProfessor && !studentHasWorkout ? (
        <StudentWaitingScreen
          studentName={session.name}
          studentProfile={studentProfile}
          academyName={session.academyName ?? studentProfile?.academyName}
          academyCode={session.academyCode ?? studentProfile?.academyCode}
          reminderSettings={reminderSettings}
          isChecking={isCheckingWorkout}
          onRefreshCheck={() => void handleRefreshStudentWorkout()}
          onOpenReminders={() => setIsRemindersModalOpen(true)}
          onOpenLinkAcademy={() => setIsLinkAcademyModalOpen(true)}
        />
      ) : (
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sidebar / Summary, Water & Rest Timer (Student) or Library Overview (Professor) */}
          <div className="lg:col-span-4">
            <WorkoutSummary
              exercises={dayScopedExercises}
              isProfessor={Boolean(isProfessor)}
              activeFilter={activeFilter}
              reminderSettings={reminderSettings}
              onSelectFilter={setActiveFilter}
              onOpenReminders={() => setIsRemindersModalOpen(true)}
            />
          </div>

        {/* Right Main Exercise Feed */}
        <section aria-label="Lista de exercícios" className="lg:col-span-8 space-y-4">
          {!isProfessor && reminderBanner && (
            <div
              role="status"
              className="bg-[#14161a] border border-orange-500/50 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <BellRing className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-100 truncate">
                    {reminderBanner.title}
                  </p>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    {reminderBanner.body}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setReminderBanner(null)}
                  aria-label="Fechar lembrete"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
          {/* Auto-Reset Daily Banner (Student only) */}
          {!isProfessor && autoResetNotice && (
            <div
              role="status"
              className="bg-emerald-500/10 border border-emerald-500/40 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-200"
            >
              <span>{autoResetNotice}</span>
              <button
                type="button"
                onClick={() => setAutoResetNotice(null)}
                aria-label="Fechar aviso de virada do treino"
                className="p-1 text-emerald-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Smart Weekly Calendar (Student only — strictly 1 day unlocked at a time) */}
          {!isProfessor && (
            <SmartWorkoutCalendar
              exercises={activeExercises}
              todayId={todayId}
              todayDateKey={todayDateKey}
              trainingSplit={
                studentWorkout?.trainingSplit ??
                studentAssessments.find((a) =>
                  !activeStudentGymCode ||
                  normalizeAcademyCode(a.gymCode || a.academyCode || '') ===
                    activeStudentGymCode
                )?.trainingSplit
              }
            />
          )}

          {/* Search & Muscle Filters */}
          {(isProfessor || dayScopedExercises.length > 0) && (
            <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar exercício..."
                  aria-label="Buscar exercício"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-[#14161a] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {!isProfessor && (
                <button
                  type="button"
                  onClick={() => setIsMuscleMapOpen(true)}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    activeFilter !== 'Todos'
                      ? 'bg-emerald-500/15 border-emerald-500/55 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-[#14161a] border-zinc-700 hover:border-emerald-500/60 text-zinc-100 hover:text-emerald-300'
                  }`}
                >
                  <span>🧍 Ver Mapa Muscular</span>
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Filtrar por grupo muscular"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            >
              {libraryFilterTabs.map((option) => {
                const isActive = activeFilter === option;
                const isUnassignedTab = option === UNASSIGNED_MUSCLE;
                return (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFilter(option)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                      isActive
                        ? isUnassignedTab
                          ? 'bg-amber-400 text-zinc-950 font-bold'
                          : 'bg-orange-500 text-zinc-950 font-bold'
                        : isUnassignedTab
                          ? 'bg-amber-500/10 text-amber-300 border border-amber-500/40 hover:border-amber-400'
                          : 'bg-[#14161a] text-zinc-300 border border-zinc-800 hover:border-zinc-700 hover:text-zinc-100'
                    }`}
                  >
                    {isUnassignedTab ? `Sem grupo (${unassignedCount})` : option}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {isProfessor && !isCreator && unassignedCount > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-200 leading-relaxed">
                <strong className="text-amber-300">
                  {unassignedCount} exercício{unassignedCount === 1 ? '' : 's'} sem grupo muscular definido.
                </strong>{' '}
                Escolha o grupo muscular diretamente no seletor de cada exercício abaixo para organizar sua biblioteca.
              </div>
              <button
                type="button"
                onClick={() =>
                  setActiveFilter(
                    activeFilter === UNASSIGNED_MUSCLE ? 'Todos' : UNASSIGNED_MUSCLE
                  )
                }
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
              >
                {activeFilter === UNASSIGNED_MUSCLE ? 'Ver todos' : 'Filtrar sem grupo'}
              </button>
            </div>
          )}

          {isProfessor && !isCreator && (
            <div className="bg-[#14161a] border border-zinc-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Images className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
                <span className="text-xs text-zinc-300">
                  {galleryExercises.length > 0
                    ? `${galleryExercises.length} exercício${galleryExercises.length === 1 ? '' : 's'} na Galeria Global pronto${galleryExercises.length === 1 ? '' : 's'} para importar para sua academia.`
                    : 'Acesse a Galeria Global para visualizar e importar exercícios cadastrados pelo criador.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setProfessorTab('gallery')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-orange-500/15 border border-orange-500/40 hover:bg-orange-500 hover:text-zinc-950 text-xs font-bold text-orange-300 whitespace-nowrap transition-colors cursor-pointer"
              >
                Explorar Galeria
              </button>
            </div>
          )}

          {/* Grouped Collapsible Exercise Sections (Anatomical Order) */}
          {groupedExercises.length > 0 ? (
            <div className="space-y-3.5">
              {groupedExercises.length > 1 && !forceExpandAllSections && (
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs text-zinc-400">
                    Organizado por grupo muscular ({groupedExercises.length}{' '}
                    {groupedExercises.length === 1 ? 'bloco' : 'blocos'})
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleAllSections}
                    className="text-xs font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
                  >
                    {areAllSectionsCollapsed ? 'Expandir todos' : 'Recolher todos'}
                  </button>
                </div>
              )}

              {groupedExercises.map((section) => {
                const isSectionOpen =
                  forceExpandAllSections || !collapsedGroups[section.muscle];
                return (
                  <MuscleGroupSection
                    key={section.muscle}
                    muscle={section.muscle}
                    totalCount={section.totalCount}
                    completedCount={section.completedCount}
                    mode={isProfessor ? 'professor' : 'student'}
                    isOpen={isSectionOpen}
                    onToggle={() => toggleGroupCollapse(section.muscle)}
                  >
                    <div className="space-y-3">
                      {section.exercises.map((exercise) => (
                        <ExerciseCard
                          key={exercise.id}
                          exercise={exercise}
                          isProfessor={Boolean(isProfessor)}
                          showAssignedDays={false}
                          onSelectExercise={(ex) => {
                            setDetailsFromGallery(false);
                            setDetailsExercise(ex);
                          }}
                          onToggleComplete={handleToggleComplete}
                          onUpdateWeight={handleUpdateWeight}
                          onUpdateDuration={handleUpdateDuration}
                          onUpdateMuscle={isProfessor ? handleUpdateMuscle : undefined}
                          onTriggerImageUpload={handleTriggerImageUpload}
                          onUploadImageFile={
                            isCreator
                              ? (id, file) => void handleUploadImageFile(id, file)
                              : undefined
                          }
                          onEdit={handleOpenEditModal}
                          onDelete={handleDeleteExercise}
                        />
                      ))}
                    </div>
                  </MuscleGroupSection>
                );
              })}
            </div>
          ) : (
            <div className="bg-[#14161a] border border-zinc-800 rounded-2xl p-8 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#0b0c0e] border border-zinc-800 flex items-center justify-center mx-auto mb-3 text-zinc-400">
                <Dumbbell className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-zinc-100">
                {!isProfessor && dayScopedExercises.length === 0
                  ? `Descanso hoje (${currentDayMeta?.label ?? 'Hoje'})`
                  : 'Nenhum exercício encontrado'}
              </h3>
              <p className="text-sm text-zinc-400 mt-1 max-w-sm mx-auto">
                {searchQuery || activeFilter !== 'Todos'
                  ? 'Tente limpar a busca ou selecionar outro grupo muscular.'
                  : !isProfessor && dayScopedExercises.length === 0
                    ? 'Hoje é dia de descanso programado no seu Calendário Inteligente. O próximo treino será liberado automaticamente no dia certo!'
                    : isCreator
                      ? 'Adicione seu primeiro exercício para disponibilizar na Galeria Global.'
                      : isProfessor
                        ? 'Adicione seu primeiro exercício ou importe da Galeria Global.'
                        : 'Nenhum exercício cadastrado na ficha no momento.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                {(searchQuery || activeFilter !== 'Todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveFilter('Todos');
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
                {isProfessor && !isCreator && (
                  <button
                    type="button"
                    onClick={() => setProfessorTab('gallery')}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-orange-500/40 text-orange-300 hover:bg-orange-500/10 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Abrir Galeria Global
                  </button>
                )}
                {isCreator && (
                  <button
                    type="button"
                    onClick={() => setIsBulkModalOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-orange-500/40 text-orange-300 hover:bg-orange-500/10 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Trazer várias imagens do PC</span>
                  </button>
                )}
                {isProfessor && (
                  <button
                    type="button"
                    onClick={handleOpenNewModal}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Adicionar exercício
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
      )}

      {/* Hidden file input for card image upload (Creator only) */}
      {isCreator && (
        <input
          ref={hiddenFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleHiddenImageChange}
          className="hidden"
        />
      )}

      {/* Mobile Floating Action Button (Professor only, on workouts tab) */}
      {isProfessor && showWorkouts && (
        <button
          type="button"
          onClick={handleOpenNewModal}
          className="sm:hidden fixed bottom-6 right-4 z-30 h-11 px-4 rounded-full bg-orange-500 hover:bg-orange-400 active:scale-[0.98] text-zinc-950 text-sm font-bold shadow-lg shadow-black/60 flex items-center gap-1.5 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          <span>Exercício</span>
        </button>
      )}

      {/* Undo Toast */}
      {undoToast && (
        <div
          role="status"
          className={`fixed left-4 right-4 sm:left-auto sm:right-6 z-40 sm:max-w-sm bg-[#14161a] border border-zinc-700 rounded-xl px-4 py-3 shadow-xl flex items-center justify-between gap-4 ${
            isProfessor ? 'bottom-6' : 'bottom-20'
          }`}
        >
          <span className="text-xs font-medium text-zinc-200 truncate">
            {undoToast.message}
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="text-xs font-bold text-orange-400 hover:text-orange-300 whitespace-nowrap shrink-0 cursor-pointer py-1 px-2"
          >
            Desfazer
          </button>
        </div>
      )}

      {/* Add / Edit Exercise Modal (Professor & Creator) */}
      {isProfessor && (
        <ExerciseModal
          isOpen={isModalOpen}
          editingExercise={editingExercise}
          isCreator={isCreator}
          galleryExercises={galleryExercises}
          defaultDay={defaultDayForNewExercise}
          defaultMuscle={defaultMuscleForNewExercise}
          scheduleRange={workoutPlan.range}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveExercise}
        />
      )}

      {/* Card Image Picker from App Gallery (Professor only) */}
      {isProfessor && !isCreator && (
        <GalleryImagePickerModal
          isOpen={Boolean(galleryPickerTargetId)}
          galleryExercises={galleryExercises}
          currentImageUrl={
            exercises.find((ex) => ex.id === galleryPickerTargetId)?.imageUrl
          }
          targetExerciseName={
            exercises.find((ex) => ex.id === galleryPickerTargetId)?.name
          }
          onClose={() => setGalleryPickerTargetId(null)}
          onSelectImage={(selected) => {
            if (galleryPickerTargetId) {
              handleSelectGalleryImageForCard(galleryPickerTargetId, selected);
            }
          }}
        />
      )}

      {/* Bulk PC Image Upload Modal (Creator only) */}
      {isCreator && (
        <BulkGalleryUploadModal
          isOpen={isBulkModalOpen}
          onClose={() => setIsBulkModalOpen(false)}
          onPublishAll={handlePublishBulkGalleryExercises}
        />
      )}

      {/* Global System Playlist Manager Modal (Creator only) */}
      {isCreator && (
        <SystemPlaylistModal
          isOpen={isSystemPlaylistOpen}
          onClose={() => setIsSystemPlaylistOpen(false)}
        />
      )}

      {/* Weekly & Water Reminders Modal (Student only) */}
      {!isProfessor && (
        <RemindersModal
          isOpen={isRemindersModalOpen}
          initialSettings={reminderSettings}
          workoutPlan={workoutPlan}
          onClose={() => setIsRemindersModalOpen(false)}
          onSave={(next) => setReminderSettings(next)}
          onTestReminder={() => {
            const todayId = getTodayDayId();
            const dayMeta = DAYS_META.find((d) => d.id === todayId);
            const dayPlan = workoutPlan.days[todayId];
            const title = `Lembrete HardCore — ${dayMeta?.label ?? 'Hoje'}`;
            const body = `Foco: ${formatDayPlanSummary(dayPlan)} · Beba água e bom treino!`;
            setReminderBanner({ title, body, targetDay: todayId });
            void sendSystemNotification(title, body);
            setIsRemindersModalOpen(false);
          }}
        />
      )}

      {/* Exercise Details & Explanatory Video Modal */}
      <ExerciseDetailsModal
        exercise={detailsExercise}
        isProfessor={Boolean(isProfessor && !detailsFromGallery)}
        showMuscleMap={!isProfessor}
        onClose={() => {
          setDetailsExercise(null);
          setDetailsFromGallery(false);
        }}
        onEditAsTeacher={(ex) => handleOpenEditModal(ex)}
      />

      {/* Interactive Student Mascot Muscle Map Modal */}
      {!isProfessor && (
        <MascotMuscleMapModal
          isOpen={isMuscleMapOpen}
          activeFilter={activeFilter}
          matchingCount={filteredExercises.length}
          onSelectFilter={(nextFilter) => setActiveFilter(nextFilter)}
          onClose={() => setIsMuscleMapOpen(false)}
        />
      )}

      {/* Student Link / Switch Academy Modal */}
      {!isProfessor && (
        <LinkAcademyModal
          isOpen={isLinkAcademyModalOpen}
          currentCode={session.academyCode ?? studentProfile?.academyCode}
          studentProfile={studentProfile}
          onClose={() => setIsLinkAcademyModalOpen(false)}
          onLinked={(academy: Academy, updatedProfile: StudentProfile | null) => {
            if (normalizeAcademyCode(academy.code) !== activeStudentGymCode) {
              setStudentWorkout(null);
            }
            if (updatedProfile) setStudentProfile(updatedProfile);
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    academyCode: academy.code,
                    academyName: academy.name,
                    academyLogo: academy.logoUrl,
                  }
                : prev
            );
          }}
        />
      )}

      {/* Student-only Workout Music Player */}
      {!isProfessor && <WorkoutMusicPlayer />}

      <OfflineIndicator />
    </div>

    {isProfessor && !isCreator && (
      <>
        <QrCodeModal
          isOpen={isQrModalOpen}
          academyCode={session.academyCode ?? session.identifier}
          academyName={session.academyName ?? session.name}
          academyLogo={session.academyLogo}
          onClose={() => setIsQrModalOpen(false)}
        />
        <BannerManagerModal
          isOpen={isBannerModalOpen}
          academyCode={professorGymCode}
          academyName={session.academyName ?? session.name}
          banners={academyBanners}
          onClose={() => setIsBannerModalOpen(false)}
        />
      </>
    )}
    </>
  );
}
