import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../lib/firebase';
import {
  Academy,
  AcademyBanner,
  EXERCISE_VIDEO_CHUNK_CODE,
  Exercise,
  ExerciseMuscle,
  GALLERY_GYM_CODE,
  PhysicalAssessment,
  SYSTEM_PLAYLIST_CHUNK_CODE,
  SYSTEM_PLAYLIST_GYM_CODE,
  StudentProfile,
  StudentWorkoutRecord,
  SystemPlaylistMediaKind,
  SystemPlaylistTrack,
  getLocalDateKey,
  normalizeAcademyCode,
  normalizeCpf,
} from '../types/workout';
import {
  resolveExerciseMuscle,
  sortExercisesAnatomically,
  withAutoDetectedMuscle,
} from './muscleOrganization';
import {
  deleteCachedSystemTrackBlob,
  getCachedSystemTrackBlob,
  saveCachedSystemTrackBlob,
} from './audioPlaylistStorage';
import { getVideoBlob, saveVideoBlob } from './videoStorage';

function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function normalizeAcademyRecord(
  raw: Partial<Academy> & { gymCode?: string; code?: string },
  fallbackCode: string
): Academy {
  const cleanCode = normalizeAcademyCode(
    raw.gymCode ?? raw.code ?? fallbackCode
  );
  return {
    code: cleanCode,
    gymCode: cleanCode,
    name: raw.name ?? cleanCode,
    professorName: raw.professorName ?? '',
    professorCpf: raw.professorCpf ? normalizeCpf(raw.professorCpf) : undefined,
    password: raw.password ?? '',
    logoUrl: raw.logoUrl,
    createdAt: raw.createdAt ?? '',
  };
}

function normalizeUserRecord(
  raw: Partial<StudentProfile> & { gymCode?: string; academyCode?: string }
): StudentProfile {
  const cleanCpf = normalizeCpf(raw.cpf ?? '');
  const cleanGym = normalizeAcademyCode(raw.gymCode ?? raw.academyCode ?? '');
  return {
    cpf: cleanCpf,
    formattedCpf: raw.formattedCpf ?? cleanCpf,
    gymCode: cleanGym,
    academyCode: cleanGym,
    academyName: raw.academyName,
    role: raw.role === 'prof' ? 'prof' : 'student',
    name: raw.name ?? '',
    email: raw.email,
    password: raw.password,
    birthDate: raw.birthDate ?? '',
    age: typeof raw.age === 'number' ? raw.age : 0,
    phone: raw.phone ?? '',
    biologicalSex: raw.biologicalSex === 'Feminino' ? 'Feminino' : 'Masculino',
    goal: raw.goal,
    anamnesis: raw.anamnesis,
    createdAt: raw.createdAt ?? '',
    updatedAt: raw.updatedAt ?? raw.createdAt ?? '',
  };
}

/* ==================== fittrack_gyms (Academias) ==================== */

export async function saveAcademy(
  academy: Academy
): Promise<{ syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(academy.gymCode || academy.code);
  if (!cleanCode) return { syncedToCloud: false };

  const cleanAcademy = sanitizeForFirestore({
    ...academy,
    code: cleanCode,
    gymCode: cleanCode,
    professorCpf: academy.professorCpf
      ? normalizeCpf(academy.professorCpf)
      : undefined,
  });

  if (isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  try {
    await setDoc(doc(db, 'fittrack_gyms', cleanCode), cleanAcademy);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.WRITE,
      `fittrack_gyms/${cleanCode}`
    );
    return { syncedToCloud: false };
  }
}

export async function fetchAcademyByCode(
  rawCode: string
): Promise<Academy | null> {
  const code = normalizeAcademyCode(rawCode);
  if (!code || isBrowserOffline()) return null;

  try {
    const snap = await getDoc(doc(db, 'fittrack_gyms', code));
    if (snap.exists()) {
      return normalizeAcademyRecord(snap.data() as Partial<Academy>, code);
    }
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `fittrack_gyms/${code}`);
  }

  return null;
}

export function subscribeAcademyByCode(
  rawCode: string,
  onUpdate: (academy: Academy | null, fromServer: boolean) => void
): Unsubscribe {
  const code = normalizeAcademyCode(rawCode);
  if (!code) {
    onUpdate(null, false);
    return () => undefined;
  }

  return onSnapshot(
    doc(db, 'fittrack_gyms', code),
    (snap) => {
      const fromServer = !snap.metadata.fromCache;
      if (snap.exists()) {
        onUpdate(
          normalizeAcademyRecord(snap.data() as Partial<Academy>, code),
          fromServer
        );
      } else {
        onUpdate(null, fromServer);
      }
    },
    (error) => {
      logFirestoreError(error, OperationType.GET, `fittrack_gyms/${code}`);
    }
  );
}

export async function deleteAcademyByCode(rawCode: string): Promise<void> {
  const code = normalizeAcademyCode(rawCode);
  if (!code || isBrowserOffline()) return;

  try {
    await deleteDoc(doc(db, 'fittrack_gyms', code));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `fittrack_gyms/${code}`);
  }
}

export async function updateAcademyPassword(
  academy: Academy,
  newPassword: string
): Promise<{ syncedToCloud: boolean }> {
  return saveAcademy({
    ...academy,
    password: newPassword,
  });
}

export async function updateAcademyLogo(
  rawCode: string,
  logoUrl: string | undefined
): Promise<Academy | null> {
  const academy = await fetchAcademyByCode(rawCode);
  if (!academy) return null;
  const updated: Academy = {
    ...academy,
    logoUrl,
  };
  await saveAcademy(updated);
  return updated;
}

/* ==================== fittrack_users (Alunos e Professores) ==================== */

export async function saveStudentProfile(
  profile: StudentProfile
): Promise<{ syncedToCloud: boolean }> {
  const cleanCpf = normalizeCpf(profile.cpf);
  const cleanCode = normalizeAcademyCode(profile.gymCode || profile.academyCode);
  if (cleanCpf.length !== 11 || !cleanCode) {
    return { syncedToCloud: false };
  }

  const cleanProfile = sanitizeForFirestore({
    ...profile,
    cpf: cleanCpf,
    gymCode: cleanCode,
    academyCode: cleanCode,
    role: profile.role === 'prof' ? 'prof' : 'student',
  });

  if (isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  try {
    await setDoc(doc(db, 'fittrack_users', cleanCpf), cleanProfile);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `fittrack_users/${cleanCpf}`);
    return { syncedToCloud: false };
  }
}

export async function fetchStudentProfileByCpf(
  rawCpf: string
): Promise<StudentProfile | null> {
  const cpf = normalizeCpf(rawCpf);
  if (cpf.length !== 11 || isBrowserOffline()) return null;

  try {
    const snap = await getDoc(doc(db, 'fittrack_users', cpf));
    if (snap.exists()) {
      return normalizeUserRecord(snap.data() as Partial<StudentProfile>);
    }
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `fittrack_users/${cpf}`);
  }

  return null;
}

export function subscribeStudentProfileByCpf(
  rawCpf: string,
  onUpdate: (profile: StudentProfile | null) => void
): Unsubscribe {
  const cpf = normalizeCpf(rawCpf);
  if (cpf.length !== 11) {
    onUpdate(null);
    return () => undefined;
  }

  return onSnapshot(
    doc(db, 'fittrack_users', cpf),
    (snap) => {
      if (snap.exists()) {
        onUpdate(normalizeUserRecord(snap.data() as Partial<StudentProfile>));
      } else {
        onUpdate(null);
      }
    },
    (error) => {
      logFirestoreError(error, OperationType.GET, `fittrack_users/${cpf}`);
    }
  );
}

export async function fetchStudentsByAcademy(
  rawGymCode: string
): Promise<StudentProfile[]> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || isBrowserOffline()) return [];

  try {
    const byCpf = new Map<string, StudentProfile>();
    const [gymSnap, legacySnap] = await Promise.all([
      getDocs(
        query(collection(db, 'fittrack_users'), where('gymCode', '==', cleanCode))
      ),
      getDocs(
        query(
          collection(db, 'fittrack_users'),
          where('academyCode', '==', cleanCode)
        )
      ),
    ]);

    [gymSnap, legacySnap].forEach((snap) => {
      snap.forEach((docSnap) => {
        const normalized = normalizeUserRecord(
          docSnap.data() as Partial<StudentProfile>
        );
        if (normalized.cpf.length === 11 && normalized.role !== 'prof') {
          byCpf.set(normalized.cpf, normalized);
        }
      });
    });

    return Array.from(byCpf.values()).sort((a, b) =>
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
    );
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'fittrack_users');
    return [];
  }
}

export function subscribeStudentsByGym(
  rawGymCode: string,
  onUpdate: (students: StudentProfile[]) => void
): Unsubscribe {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode) {
    onUpdate([]);
    return () => undefined;
  }

  const gymStudents = new Map<string, StudentProfile>();
  const legacyStudents = new Map<string, StudentProfile>();

  const emitMerged = () => {
    const merged = new Map<string, StudentProfile>();
    legacyStudents.forEach((val, key) => merged.set(key, val));
    gymStudents.forEach((val, key) => merged.set(key, val));
    const list = Array.from(merged.values()).sort((a, b) =>
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
    );
    onUpdate(list);
  };

  const unsubGym = onSnapshot(
    query(collection(db, 'fittrack_users'), where('gymCode', '==', cleanCode)),
    (snap) => {
      gymStudents.clear();
      snap.forEach((docSnap) => {
        const normalized = normalizeUserRecord(
          docSnap.data() as Partial<StudentProfile>
        );
        if (normalized.cpf.length === 11 && normalized.role !== 'prof') {
          gymStudents.set(normalized.cpf, normalized);
        }
      });
      emitMerged();
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_users');
    }
  );

  const unsubLegacy = onSnapshot(
    query(
      collection(db, 'fittrack_users'),
      where('academyCode', '==', cleanCode)
    ),
    (snap) => {
      legacyStudents.clear();
      snap.forEach((docSnap) => {
        const normalized = normalizeUserRecord(
          docSnap.data() as Partial<StudentProfile>
        );
        if (normalized.cpf.length === 11 && normalized.role !== 'prof') {
          legacyStudents.set(normalized.cpf, normalized);
        }
      });
      emitMerged();
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_users');
    }
  );

  return () => {
    unsubGym();
    unsubLegacy();
  };
}

/* ==================== fittrack_library (Biblioteca de Exercícios) ==================== */

const knownLibraryDocIdsByKey = new Map<string, Set<string>>();

function getLibraryDocId(gymCode: string, exerciseId: string): string {
  return `${normalizeAcademyCode(gymCode)}_${exerciseId}`;
}

function getLibrarySeedMarkerDocId(gymCode: string): string {
  return `${normalizeAcademyCode(gymCode)}__SEEDED`;
}

function normalizeExerciseNameOnly(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function normalizeGalleryMatchKey(ex: Pick<Exercise, 'name' | 'muscle'>): string {
  return `${ex.muscle}::${normalizeExerciseNameOnly(ex.name)}`;
}

function trackLibraryDocId(cleanCode: string, exerciseId: string, docId: string): void {
  const key = `${cleanCode}::${exerciseId}`;
  const set = knownLibraryDocIdsByKey.get(key) ?? new Set<string>();
  set.add(docId);
  knownLibraryDocIdsByKey.set(key, set);
}

function collectDedupedSnapshotExercises(
  cleanCode: string,
  entries: Array<{ docId: string; data: Exercise }>
): Exercise[] {
  const byId = new Map<string, Exercise>();
  const byMatchKey = new Map<string, Exercise>();

  for (const { docId, data: rawData } of entries) {
    if (!rawData || !rawData.id) continue;
    const data = withAutoDetectedMuscle(rawData);
    trackLibraryDocId(cleanCode, data.id, docId);

    const existingById = byId.get(data.id);
    if (existingById) {
      // Keep canonical doc ID version or newest updatedAt
      const isCanonical = docId === getLibraryDocId(cleanCode, data.id);
      const isNewer = (data.updatedAt ?? '') > (existingById.updatedAt ?? '');
      if (isCanonical || isNewer) {
        byId.set(data.id, data);
      }
      continue;
    }

    const matchKey = normalizeGalleryMatchKey(data);
    const existingByKey = byMatchKey.get(matchKey);
    if (existingByKey) {
      // Associate duplicate doc ID with the surviving exercise ID so trash deletes both
      trackLibraryDocId(cleanCode, existingByKey.id, docId);
      const existingHasImage = Boolean(existingByKey.imageUrl);
      const nextHasImage = Boolean(data.imageUrl);
      const isNewer = (data.updatedAt ?? '') > (existingByKey.updatedAt ?? '');
      if ((!existingHasImage && nextHasImage) || (existingHasImage === nextHasImage && isNewer)) {
        trackLibraryDocId(cleanCode, data.id, getLibraryDocId(cleanCode, existingByKey.id));
        const prevDocIds = knownLibraryDocIdsByKey.get(`${cleanCode}::${existingByKey.id}`);
        if (prevDocIds) {
          prevDocIds.forEach((d) => trackLibraryDocId(cleanCode, data.id, d));
        }
        byId.delete(existingByKey.id);
        byId.set(data.id, data);
        byMatchKey.set(matchKey, data);
      }
      continue;
    }

    byId.set(data.id, data);
    byMatchKey.set(matchKey, data);
  }

  return sortLibraryExercises(Array.from(byId.values()));
}

function sortLibraryExercises(list: Exercise[]): Exercise[] {
  return sortExercisesAnatomically(list.map(withAutoDetectedMuscle));
}

export async function saveLibraryExercise(
  rawGymCode: string,
  exercise: Exercise
): Promise<{ syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || !exercise.id || isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  const docId = getLibraryDocId(cleanCode, exercise.id);
  const payload = sanitizeForFirestore({
    ...exercise,
    gymCode: cleanCode,
    updatedAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, 'fittrack_library', docId), payload);
    trackLibraryDocId(cleanCode, exercise.id, docId);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.WRITE,
      `fittrack_library/${docId}`
    );
    return { syncedToCloud: false };
  }
}

export async function deleteLibraryExercise(
  rawGymCode: string,
  exerciseId: string,
  exerciseMeta?: Pick<Exercise, 'name' | 'muscle'>
): Promise<{ syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || !exerciseId || isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  const canonicalDocId = getLibraryDocId(cleanCode, exerciseId);
  const refsToDelete = new Map<string, ReturnType<typeof doc>>();
  refsToDelete.set(canonicalDocId, doc(db, 'fittrack_library', canonicalDocId));
  refsToDelete.set(exerciseId, doc(db, 'fittrack_library', exerciseId));

  const trackedIds = knownLibraryDocIdsByKey.get(`${cleanCode}::${exerciseId}`);
  if (trackedIds) {
    trackedIds.forEach((docId) => {
      if (docId) {
        refsToDelete.set(docId, doc(db, 'fittrack_library', docId));
      }
    });
  }

  try {
    // Also scan current gym docs in case a legacy/duplicate doc uses a non-standard Firestore doc ID
    const gymSnap = await getDocs(
      query(collection(db, 'fittrack_library'), where('gymCode', '==', cleanCode))
    );
    const targetNormName = exerciseMeta
      ? normalizeExerciseNameOnly(exerciseMeta.name)
      : '';

    gymSnap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<Exercise>;
      const sameId =
        docSnap.id === canonicalDocId ||
        docSnap.id === exerciseId ||
        data.id === exerciseId;
      const sameExercise = Boolean(
        exerciseMeta &&
          data.name &&
          normalizeExerciseNameOnly(data.name) === targetNormName &&
          data.muscle === exerciseMeta.muscle
      );
      if (sameId || sameExercise) {
        refsToDelete.set(docSnap.id, docSnap.ref);
      }
    });

    await Promise.all(
      Array.from(refsToDelete.values()).map((ref) => deleteDoc(ref))
    );

    knownLibraryDocIdsByKey.delete(`${cleanCode}::${exerciseId}`);

    if (cleanCode !== GALLERY_GYM_CODE) {
      await setDoc(doc(db, 'fittrack_library', getLibrarySeedMarkerDocId(cleanCode)), {
        id: '__SEEDED__',
        gymCode: `${cleanCode}::META`,
        seeded: true,
        updatedAt: new Date().toISOString(),
      }).catch(() => undefined);
    }

    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.DELETE,
      `fittrack_library/${canonicalDocId}`
    );
    return { syncedToCloud: false };
  }
}

export function subscribeLibraryByGym(
  rawGymCode: string,
  defaults: Exercise[],
  onUpdate: (exercises: Exercise[]) => void
): Unsubscribe {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode) {
    onUpdate([]);
    return () => undefined;
  }

  let initialSeedChecked = false;
  let cancelled = false;
  const q = query(
    collection(db, 'fittrack_library'),
    where('gymCode', '==', cleanCode)
  );

  const unsub = onSnapshot(
    q,
    (snap) => {
      if (snap.empty && !initialSeedChecked && !snap.metadata.fromCache) {
        initialSeedChecked = true;
        const shouldSeed = cleanCode !== GALLERY_GYM_CODE && defaults.length > 0;
        if (!shouldSeed) {
          onUpdate([]);
          return;
        }

        if (isBrowserOffline()) {
          onUpdate(
            sortLibraryExercises(
              defaults.map((ex) => ({ ...ex, gymCode: cleanCode }))
            )
          );
          return;
        }

        const markerRef = doc(
          db,
          'fittrack_library',
          getLibrarySeedMarkerDocId(cleanCode)
        );
        void getDoc(markerRef)
          .then((markerSnap) => {
            if (cancelled) return;
            if (markerSnap.exists()) {
              onUpdate([]);
              return;
            }
            const nowIso = new Date().toISOString();
            const batch = writeBatch(db);
            defaults.forEach((ex) => {
              const docId = getLibraryDocId(cleanCode, ex.id);
              batch.set(
                doc(db, 'fittrack_library', docId),
                sanitizeForFirestore({
                  ...ex,
                  gymCode: cleanCode,
                  updatedAt: nowIso,
                })
              );
            });
            batch.set(markerRef, {
              id: '__SEEDED__',
              gymCode: `${cleanCode}::META`,
              seeded: true,
              updatedAt: nowIso,
            });
            void batch.commit().catch((error) => {
              logFirestoreError(error, OperationType.WRITE, 'fittrack_library');
            });
            onUpdate(
              sortLibraryExercises(
                defaults.map((ex) => ({ ...ex, gymCode: cleanCode }))
              )
            );
          })
          .catch(() => {
            if (!cancelled) onUpdate([]);
          });
        return;
      }

      if (!snap.metadata.fromCache) {
        initialSeedChecked = true;
      }
      const entries: Array<{ docId: string; data: Exercise }> = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Exercise;
        if (data && data.id) {
          entries.push({ docId: docSnap.id, data });
        }
      });
      onUpdate(collectDedupedSnapshotExercises(cleanCode, entries));
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_library');
    }
  );

  return () => {
    cancelled = true;
    unsub();
  };
}

export function subscribeGlobalGallery(
  onUpdate: (exercises: Exercise[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'fittrack_library'),
    where('gymCode', '==', GALLERY_GYM_CODE)
  );

  return onSnapshot(
    q,
    (snap) => {
      const entries: Array<{ docId: string; data: Exercise }> = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Exercise;
        if (data && data.id) {
          entries.push({ docId: docSnap.id, data });
        }
      });
      onUpdate(collectDedupedSnapshotExercises(GALLERY_GYM_CODE, entries));
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_library');
    }
  );
}

export function buildImportedGalleryExercise(
  galEx: Exercise,
  cleanCode: string,
  nowIso: string
): Exercise {
  return {
    id: `gal-${galEx.id}`,
    name: galEx.name,
    muscle: galEx.muscle,
    setsReps: galEx.setsReps,
    weight: galEx.weight,
    durationSeconds: galEx.durationSeconds,
    completed: false,
    imageUrl: galEx.imageUrl,
    notes: galEx.notes,
    executionInstructions: galEx.executionInstructions,
    videoUrl: galEx.videoUrl,
    videoFileId: galEx.videoFileId,
    videoFileName: galEx.videoFileName,
    videoDurationLabel: galEx.videoDurationLabel,
    videoDataUrl: galEx.videoDataUrl,
    videoChunkCount: galEx.videoChunkCount,
    videoMimeType: galEx.videoMimeType,
    videoSizeBytes: galEx.videoSizeBytes,
    isConjugated: galEx.isConjugated,
    gymCode: cleanCode,
    updatedAt: nowIso,
  };
}

export async function saveBulkLibraryExercises(
  rawGymCode: string,
  exercises: Exercise[]
): Promise<{ syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || exercises.length === 0 || isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  const nowIso = new Date().toISOString();
  try {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < exercises.length; i += CHUNK_SIZE) {
      const chunk = exercises.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((ex) => {
        const docId = getLibraryDocId(cleanCode, ex.id);
        trackLibraryDocId(cleanCode, ex.id, docId);
        batch.set(
          doc(db, 'fittrack_library', docId),
          sanitizeForFirestore({
            ...ex,
            gymCode: cleanCode,
            updatedAt: nowIso,
          })
        );
      });
      await batch.commit();
    }
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'fittrack_library');
    return { syncedToCloud: false };
  }
}

export async function importGalleryExercisesToGym(
  rawGymCode: string,
  galleryExercises: Exercise[],
  existingExercises: Exercise[],
  muscleOverrides?: Record<string, ExerciseMuscle>
): Promise<{ addedExercises: Exercise[]; syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || cleanCode === GALLERY_GYM_CODE || galleryExercises.length === 0) {
    return { addedExercises: [], syncedToCloud: false };
  }

  const existingIds = new Set(existingExercises.map((ex) => ex.id));
  const existingKeys = new Set(existingExercises.map(normalizeGalleryMatchKey));
  const existingNames = new Set(
    existingExercises.map((ex) => normalizeExerciseNameOnly(ex.name))
  );
  const nowIso = new Date().toISOString();

  const toAdd: Exercise[] = [];
  galleryExercises.forEach((galEx) => {
    const chosenMuscle =
      muscleOverrides?.[galEx.id] ?? resolveExerciseMuscle(galEx);
    const targetId = `gal-${galEx.id}`;
    const overrideEx: Exercise =
      chosenMuscle !== galEx.muscle
        ? {
            ...galEx,
            muscle: chosenMuscle,
            setsReps:
              chosenMuscle === 'Cardio'
                ? ''
                : galEx.setsReps || '4 × 10–12',
            durationSeconds:
              chosenMuscle === 'Cardio'
                ? galEx.durationSeconds || 1200
                : galEx.durationSeconds,
          }
        : galEx;
    const key = normalizeGalleryMatchKey(overrideEx);
    const normName = normalizeExerciseNameOnly(overrideEx.name);
    if (
      existingIds.has(galEx.id) ||
      existingIds.has(targetId) ||
      existingKeys.has(key) ||
      existingNames.has(normName)
    ) {
      return;
    }
    existingIds.add(targetId);
    existingKeys.add(key);
    existingNames.add(normName);
    toAdd.push(buildImportedGalleryExercise(overrideEx, cleanCode, nowIso));
  });

  if (toAdd.length === 0) {
    return { addedExercises: [], syncedToCloud: true };
  }

  if (isBrowserOffline()) {
    return { addedExercises: toAdd, syncedToCloud: false };
  }

  const res = await saveBulkLibraryExercises(cleanCode, toAdd);
  return { addedExercises: toAdd, syncedToCloud: res.syncedToCloud };
}

/* ==================== fittrack_student_workouts (Treinos Liberados) ==================== */

const FIRESTORE_SAFE_DOC_BYTES = 850_000;
const LIBRARY_HYDRATION_TTL_MS = 60_000;

interface LibraryMediaIndex {
  fetchedAt: number;
  byId: Map<string, Partial<Exercise>>;
  byName: Map<string, Partial<Exercise>>;
}

const libraryMediaCacheByGym = new Map<string, LibraryMediaIndex>();

function estimateUtf8Bytes(value: unknown): number {
  try {
    const json = JSON.stringify(value);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length * 2;
  } catch {
    return 0;
  }
}

function isDocumentTooLargeError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('exceeds the maximum allowed size') ||
    msg.includes('longer than') ||
    msg.includes('1048') ||
    msg.includes('maximum document size') ||
    msg.includes('payload size') ||
    msg.includes('resource-exhausted')
  );
}

function formatFirestoreWriteError(error: unknown, fallback: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  const lowerMsg = msg.toLowerCase();

  if (isDocumentTooLargeError(error)) {
    return 'O treino ficou grande demais para um único documento do Firebase (limite de 1 MB). Tente remover vídeos pesados ou reduzir o número de exercícios com fotos grandes.';
  }
  if (code.includes('permission-denied') || lowerMsg.includes('permission')) {
    return 'Sem permissão no Firebase para salvar este treino. Verifique as regras do Firestore.';
  }
  if (code.includes('unavailable') || lowerMsg.includes('offline') || lowerMsg.includes('network')) {
    return 'O servidor do Firebase está temporariamente indisponível. Tente novamente em instantes.';
  }
  if (code.includes('invalid-argument') || lowerMsg.includes('invalid data')) {
    return 'Algum campo do exercício está em formato inválido para o Firebase. Revise os dados e tente novamente.';
  }
  return `${fallback} (${code || 'erro ao gravar'})`;
}

function sanitizeExerciseNumbers(ex: Exercise): Exercise {
  const safeWeight = Number.isFinite(ex.weight) ? ex.weight : 0;
  const safeDuration =
    ex.durationSeconds !== undefined && Number.isFinite(ex.durationSeconds)
      ? Math.max(0, Math.round(ex.durationSeconds))
      : undefined;
  return {
    ...ex,
    weight: safeWeight,
    durationSeconds: safeDuration,
  };
}

function stripInlineVideoData(ex: Exercise): Exercise {
  if (!ex.videoDataUrl) return ex;
  const copy = { ...ex };
  delete copy.videoDataUrl;
  return copy;
}

function stripInlineDataImages(ex: Exercise): Exercise {
  if (!ex.imageUrl || !ex.imageUrl.startsWith('data:')) return ex;
  const copy = { ...ex };
  delete copy.imageUrl;
  return copy;
}

async function offloadExerciseVideoDataUrlToChunk(ex: Exercise): Promise<Exercise> {
  if (!ex.videoDataUrl || !ex.videoDataUrl.startsWith('data:')) {
    return ex;
  }
  try {
    const commaIdx = ex.videoDataUrl.indexOf(',');
    if (commaIdx === -1) {
      return stripInlineVideoData(ex);
    }
    const header = ex.videoDataUrl.slice(5, commaIdx);
    const base64Data = ex.videoDataUrl.slice(commaIdx + 1);
    const mimeType = header.split(';')[0] || ex.videoMimeType || 'video/mp4';
    const videoId =
      ex.videoFileId || `vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    const rawBytes = base64ToUint8(base64Data);
    const totalChunks = Math.max(1, Math.ceil(rawBytes.length / SYSTEM_MEDIA_RAW_CHUNK_BYTES));
    const CONCURRENCY = 4;

    for (let startIdx = 0; startIdx < totalChunks; startIdx += CONCURRENCY) {
      const batchIndices: number[] = [];
      for (
        let idx = startIdx;
        idx < Math.min(totalChunks, startIdx + CONCURRENCY);
        idx++
      ) {
        batchIndices.push(idx);
      }
      await Promise.all(
        batchIndices.map(async (i) => {
          const byteStart = i * SYSTEM_MEDIA_RAW_CHUNK_BYTES;
          const byteEnd = Math.min(rawBytes.length, byteStart + SYSTEM_MEDIA_RAW_CHUNK_BYTES);
          const sliceBase64 = uint8ToBase64(rawBytes.subarray(byteStart, byteEnd));
          const chunkDocId = getLibraryDocId(
            EXERCISE_VIDEO_CHUNK_CODE,
            `${videoId}_${i}`
          );
          await setDoc(doc(db, 'fittrack_library', chunkDocId), {
            id: `${videoId}_${i}`,
            parentId: videoId,
            chunkIndex: i,
            data: sliceBase64,
            gymCode: EXERCISE_VIDEO_CHUNK_CODE,
            updatedAt: nowIso,
          });
        })
      );
    }

    const updated = stripInlineVideoData(ex);
    return {
      ...updated,
      videoFileId: videoId,
      videoChunkCount: totalChunks,
      videoMimeType: mimeType,
      videoSizeBytes: rawBytes.length,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'fittrack_library');
    return ex;
  }
}

async function getLibraryMediaIndex(gymCode: string): Promise<LibraryMediaIndex | null> {
  const cleanCode = normalizeAcademyCode(gymCode);
  if (!cleanCode || isBrowserOffline()) return null;

  const cached = libraryMediaCacheByGym.get(cleanCode);
  if (cached && Date.now() - cached.fetchedAt < LIBRARY_HYDRATION_TTL_MS) {
    return cached;
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'fittrack_library'), where('gymCode', '==', cleanCode))
    );
    const byId = new Map<string, Partial<Exercise>>();
    const byName = new Map<string, Partial<Exercise>>();
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Exercise;
      if (!data || !data.id) return;
      const meta: Partial<Exercise> = {
        imageUrl: data.imageUrl,
        videoUrl: data.videoUrl,
        videoFileId: data.videoFileId,
        videoFileName: data.videoFileName,
        videoDurationLabel: data.videoDurationLabel,
        videoChunkCount: data.videoChunkCount,
        videoMimeType: data.videoMimeType,
        videoSizeBytes: data.videoSizeBytes,
      };
      byId.set(data.id, meta);
      if (data.name) {
        byName.set(normalizeExerciseNameOnly(data.name), meta);
      }
    });
    const index: LibraryMediaIndex = { fetchedAt: Date.now(), byId, byName };
    libraryMediaCacheByGym.set(cleanCode, index);
    return index;
  } catch {
    return cached ?? null;
  }
}

async function hydrateWorkoutExercisesFromLibrary(
  gymCode: string,
  exercises: Exercise[],
  forceHydrate = false
): Promise<Exercise[]> {
  if (!gymCode || exercises.length === 0) return exercises;
  const needsHydration =
    forceHydrate ||
    exercises.some(
      (ex) =>
        !ex.imageUrl ||
        (ex.videoFileId && !ex.videoChunkCount && !ex.videoDataUrl)
    );
  if (!needsHydration) return exercises;

  const index = await getLibraryMediaIndex(gymCode);
  if (!index) return exercises;

  return exercises.map((ex) => {
    const match =
      index.byId.get(ex.id) ??
      index.byName.get(normalizeExerciseNameOnly(ex.name));
    if (!match) return ex;
    return {
      ...ex,
      imageUrl: ex.imageUrl || match.imageUrl,
      videoUrl: ex.videoUrl || match.videoUrl,
      videoFileId: ex.videoFileId || match.videoFileId,
      videoFileName: ex.videoFileName || match.videoFileName,
      videoDurationLabel: ex.videoDurationLabel || match.videoDurationLabel,
      videoChunkCount: ex.videoChunkCount ?? match.videoChunkCount,
      videoMimeType: ex.videoMimeType || match.videoMimeType,
      videoSizeBytes: ex.videoSizeBytes ?? match.videoSizeBytes,
    };
  });
}

export async function saveStudentWorkout(
  record: StudentWorkoutRecord
): Promise<{ syncedToCloud: boolean; error?: string }> {
  const cleanCpf = normalizeCpf(record.cpf);
  const cleanCode = normalizeAcademyCode(record.gymCode || record.academyCode);
  if (cleanCpf.length !== 11) {
    return {
      syncedToCloud: false,
      error: 'CPF do aluno inválido. Informe os 11 dígitos antes de liberar o treino.',
    };
  }
  if (!cleanCode) {
    return {
      syncedToCloud: false,
      error: 'Código da academia não identificado. Saia e entre novamente na conta do professor.',
    };
  }

  if (isBrowserOffline()) {
    return {
      syncedToCloud: false,
      error: 'O navegador está informando modo offline. Verifique sua conexão e tente novamente.',
    };
  }

  const normalizedExercises = Array.isArray(record.exercises)
    ? sortExercisesAnatomically(
        record.exercises.map((ex) => sanitizeExerciseNumbers(withAutoDetectedMuscle(ex)))
      )
    : [];

  // Move any inline videoDataUrl into chunk docs so student workout docs stay small and fast
  const exercisesWithChunkedVideos = await Promise.all(
    normalizedExercises.map((ex) => offloadExerciseVideoDataUrlToChunk(ex))
  );

  let compactExercises = exercisesWithChunkedVideos.map(stripInlineVideoData);
  let imagesFromLibrary = false;

  let cleanRecord = sanitizeForFirestore<StudentWorkoutRecord>({
    ...record,
    cpf: cleanCpf,
    gymCode: cleanCode,
    academyCode: cleanCode,
    exercises: compactExercises,
  });

  // Keep document comfortably below Firestore's 1 MiB limit by hydrating base64 images from fittrack_library
  if (estimateUtf8Bytes(cleanRecord) > FIRESTORE_SAFE_DOC_BYTES) {
    compactExercises = compactExercises.map(stripInlineDataImages);
    imagesFromLibrary = true;
    cleanRecord = sanitizeForFirestore<StudentWorkoutRecord>({
      ...cleanRecord,
      exercises: compactExercises,
      imagesFromLibrary: true,
    });
  }

  try {
    await setDoc(doc(db, 'fittrack_student_workouts', cleanCpf), cleanRecord);
    return { syncedToCloud: true };
  } catch (error) {
    // Safety retry: if Firestore still rejects due to document size, strip inline data images & videos
    if (!imagesFromLibrary && isDocumentTooLargeError(error)) {
      try {
        const fallbackRecord = sanitizeForFirestore<StudentWorkoutRecord>({
          ...cleanRecord,
          exercises: cleanRecord.exercises
            .map(stripInlineVideoData)
            .map(stripInlineDataImages),
          imagesFromLibrary: true,
        });
        await setDoc(doc(db, 'fittrack_student_workouts', cleanCpf), fallbackRecord);
        return { syncedToCloud: true };
      } catch (retryError) {
        logFirestoreError(
          retryError,
          OperationType.WRITE,
          `fittrack_student_workouts/${cleanCpf}`
        );
        return {
          syncedToCloud: false,
          error: formatFirestoreWriteError(
            retryError,
            'Não foi possível sincronizar o treino com o Firebase.'
          ),
        };
      }
    }

    logFirestoreError(
      error,
      OperationType.WRITE,
      `fittrack_student_workouts/${cleanCpf}`
    );
    return {
      syncedToCloud: false,
      error: formatFirestoreWriteError(
        error,
        'Não foi possível sincronizar o treino com o Firebase.'
      ),
    };
  }
}

export async function deleteStudentWorkout(rawCpf: string): Promise<void> {
  const cpf = normalizeCpf(rawCpf);
  if (cpf.length !== 11 || isBrowserOffline()) return;

  try {
    await deleteDoc(doc(db, 'fittrack_student_workouts', cpf));
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.DELETE,
      `fittrack_student_workouts/${cpf}`
    );
  }
}

export async function updateStudentWorkoutExercises(
  rawCpf: string,
  exercises: Exercise[],
  lastResetDate?: string
): Promise<void> {
  const cpf = normalizeCpf(rawCpf);
  if (cpf.length !== 11 || isBrowserOffline()) return;

  let cleanExercises = sanitizeForFirestore(
    exercises.map((ex) => stripInlineVideoData(sanitizeExerciseNumbers(ex)))
  );
  let imagesFromLibrary: boolean | undefined;

  if (estimateUtf8Bytes(cleanExercises) > FIRESTORE_SAFE_DOC_BYTES) {
    cleanExercises = cleanExercises.map(stripInlineDataImages);
    imagesFromLibrary = true;
  }

  const updatePayload: Record<string, unknown> = {
    exercises: cleanExercises,
    lastResetDate: lastResetDate ?? getLocalDateKey(),
    updatedAt: new Date().toISOString(),
  };
  if (imagesFromLibrary) {
    updatePayload.imagesFromLibrary = true;
  }

  try {
    await updateDoc(doc(db, 'fittrack_student_workouts', cpf), updatePayload);
  } catch (error) {
    if (!imagesFromLibrary && isDocumentTooLargeError(error)) {
      try {
        await updateDoc(doc(db, 'fittrack_student_workouts', cpf), {
          ...updatePayload,
          exercises: cleanExercises.map(stripInlineDataImages),
          imagesFromLibrary: true,
        });
        return;
      } catch {
        // Fall through to log error
      }
    }
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `fittrack_student_workouts/${cpf}`
    );
  }
}

export async function fetchStudentWorkoutByCpf(
  rawCpf: string,
  expectedGymCode?: string
): Promise<StudentWorkoutRecord | null> {
  const cpf = normalizeCpf(rawCpf);
  if (cpf.length !== 11 || isBrowserOffline()) return null;

  const cleanExpectedGym = expectedGymCode
    ? normalizeAcademyCode(expectedGymCode)
    : '';

  try {
    const snap = await getDoc(doc(db, 'fittrack_student_workouts', cpf));
    if (snap.exists()) {
      const data = snap.data() as StudentWorkoutRecord;
      const recordGym = normalizeAcademyCode(
        data.gymCode || data.academyCode || ''
      );
      if (cleanExpectedGym && recordGym !== cleanExpectedGym) {
        return null;
      }
      const sorted = Array.isArray(data.exercises)
        ? sortExercisesAnatomically(data.exercises.map(withAutoDetectedMuscle))
        : [];
      const hydrated = await hydrateWorkoutExercisesFromLibrary(
        recordGym,
        sorted,
        Boolean(data.imagesFromLibrary)
      );
      return {
        ...data,
        exercises: hydrated,
      };
    }
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.GET,
      `fittrack_student_workouts/${cpf}`
    );
  }

  return null;
}

export function subscribeStudentWorkout(
  rawCpf: string,
  onUpdate: (record: StudentWorkoutRecord | null) => void,
  expectedGymCode?: string
): Unsubscribe {
  const cpf = normalizeCpf(rawCpf);
  if (cpf.length !== 11) {
    onUpdate(null);
    return () => undefined;
  }

  const cleanExpectedGym = expectedGymCode
    ? normalizeAcademyCode(expectedGymCode)
    : '';

  let latestSnapshotToken = 0;

  return onSnapshot(
    doc(db, 'fittrack_student_workouts', cpf),
    (snap) => {
      const token = ++latestSnapshotToken;
      if (snap.exists()) {
        const data = snap.data() as StudentWorkoutRecord;
        const recordGym = normalizeAcademyCode(
          data.gymCode || data.academyCode || ''
        );
        if (cleanExpectedGym && recordGym !== cleanExpectedGym) {
          onUpdate(null);
          return;
        }
        const sorted = Array.isArray(data.exercises)
          ? sortExercisesAnatomically(data.exercises.map(withAutoDetectedMuscle))
          : [];
        onUpdate({
          ...data,
          exercises: sorted,
        });
        if (
          data.imagesFromLibrary ||
          sorted.some(
            (ex) =>
              !ex.imageUrl ||
              (ex.videoFileId && !ex.videoChunkCount && !ex.videoDataUrl)
          )
        ) {
          void hydrateWorkoutExercisesFromLibrary(
            recordGym,
            sorted,
            Boolean(data.imagesFromLibrary)
          ).then((hydrated) => {
            if (token !== latestSnapshotToken) return;
            onUpdate({
              ...data,
              exercises: hydrated,
            });
          });
        }
      } else {
        onUpdate(null);
      }
    },
    (error) => {
      logFirestoreError(
        error,
        OperationType.GET,
        `fittrack_student_workouts/${cpf}`
      );
    }
  );
}

export function subscribeWorkoutStatusByGym(
  rawGymCode: string,
  onUpdate: (statusMap: Record<string, boolean>) => void
): Unsubscribe {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode) {
    onUpdate({});
    return () => undefined;
  }

  const gymStatus = new Map<string, boolean>();
  const legacyStatus = new Map<string, boolean>();

  const emitMerged = () => {
    const merged: Record<string, boolean> = {};
    legacyStatus.forEach((val, key) => {
      merged[key] = val;
    });
    gymStatus.forEach((val, key) => {
      merged[key] = val;
    });
    onUpdate(merged);
  };

  const unsubGym = onSnapshot(
    query(
      collection(db, 'fittrack_student_workouts'),
      where('gymCode', '==', cleanCode)
    ),
    (snap) => {
      gymStatus.clear();
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<StudentWorkoutRecord>;
        const cpf = normalizeCpf(data.cpf ?? docSnap.id);
        if (cpf.length === 11) {
          gymStatus.set(
            cpf,
            Boolean(Array.isArray(data.exercises) && data.exercises.length > 0)
          );
        }
      });
      emitMerged();
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_student_workouts');
    }
  );

  const unsubLegacy = onSnapshot(
    query(
      collection(db, 'fittrack_student_workouts'),
      where('academyCode', '==', cleanCode)
    ),
    (snap) => {
      legacyStatus.clear();
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<StudentWorkoutRecord>;
        const cpf = normalizeCpf(data.cpf ?? docSnap.id);
        if (cpf.length === 11) {
          legacyStatus.set(
            cpf,
            Boolean(Array.isArray(data.exercises) && data.exercises.length > 0)
          );
        }
      });
      emitMerged();
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_student_workouts');
    }
  );

  return () => {
    unsubGym();
    unsubLegacy();
  };
}

/* ==================== fittrack_assessments (Avaliações Físicas) ==================== */

export async function saveAssessmentRecord(
  item: PhysicalAssessment
): Promise<{ syncedToCloud: boolean }> {
  const cleanCpf = normalizeCpf(item.studentCpf);
  const cleanCode = normalizeAcademyCode(item.gymCode || item.academyCode || '');
  if (cleanCpf.length !== 11 || !cleanCode || !item.id || isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  const clean = sanitizeForFirestore({
    ...item,
    studentCpf: cleanCpf,
    gymCode: cleanCode,
    academyCode: cleanCode,
  });

  try {
    await setDoc(doc(db, 'fittrack_assessments', clean.id), clean);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.WRITE,
      `fittrack_assessments/${clean.id}`
    );
    return { syncedToCloud: false };
  }
}

export async function fetchAssessmentsByAcademy(
  rawGymCode: string
): Promise<PhysicalAssessment[]> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || isBrowserOffline()) return [];

  try {
    const byId = new Map<string, PhysicalAssessment>();
    const [gymSnap, legacySnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'fittrack_assessments'),
          where('gymCode', '==', cleanCode)
        )
      ),
      getDocs(
        query(
          collection(db, 'fittrack_assessments'),
          where('academyCode', '==', cleanCode)
        )
      ),
    ]);

    [gymSnap, legacySnap].forEach((snap) => {
      snap.forEach((d) => {
        const data = d.data() as PhysicalAssessment;
        if (data && data.id) {
          byId.set(data.id, data);
        }
      });
    });

    return Array.from(byId.values()).sort((a, b) => {
      const dateCmp = (b.date ?? '').localeCompare(a.date ?? '');
      return dateCmp !== 0 ? dateCmp : b.id.localeCompare(a.id);
    });
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'fittrack_assessments');
    return [];
  }
}

export function subscribeAssessmentsByGym(
  rawGymCode: string,
  onUpdate: (assessments: PhysicalAssessment[]) => void
): Unsubscribe {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode) {
    onUpdate([]);
    return () => undefined;
  }

  const gymItems = new Map<string, PhysicalAssessment>();
  const legacyItems = new Map<string, PhysicalAssessment>();

  const emitMerged = () => {
    const merged = new Map<string, PhysicalAssessment>();
    legacyItems.forEach((val, key) => merged.set(key, val));
    gymItems.forEach((val, key) => merged.set(key, val));
    const list = Array.from(merged.values()).sort((a, b) => {
      const dateCmp = (b.date ?? '').localeCompare(a.date ?? '');
      return dateCmp !== 0 ? dateCmp : b.id.localeCompare(a.id);
    });
    onUpdate(list);
  };

  const unsubGym = onSnapshot(
    query(
      collection(db, 'fittrack_assessments'),
      where('gymCode', '==', cleanCode)
    ),
    (snap) => {
      gymItems.clear();
      snap.forEach((d) => {
        const data = d.data() as PhysicalAssessment;
        if (data && data.id) {
          gymItems.set(data.id, data);
        }
      });
      emitMerged();
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_assessments');
    }
  );

  const unsubLegacy = onSnapshot(
    query(
      collection(db, 'fittrack_assessments'),
      where('academyCode', '==', cleanCode)
    ),
    (snap) => {
      legacyItems.clear();
      snap.forEach((d) => {
        const data = d.data() as PhysicalAssessment;
        if (data && data.id) {
          legacyItems.set(data.id, data);
        }
      });
      emitMerged();
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_assessments');
    }
  );

  return () => {
    unsubGym();
    unsubLegacy();
  };
}

export async function fetchAssessmentsByStudentCpf(
  rawCpf: string
): Promise<PhysicalAssessment[]> {
  const cleanCpf = normalizeCpf(rawCpf);
  if (cleanCpf.length !== 11 || isBrowserOffline()) return [];

  try {
    const q = query(
      collection(db, 'fittrack_assessments'),
      where('studentCpf', '==', cleanCpf)
    );
    const snap = await getDocs(q);
    const list: PhysicalAssessment[] = [];
    snap.forEach((d) => {
      const data = d.data() as PhysicalAssessment;
      if (data && data.id) {
        list.push(data);
      }
    });
    return list.sort((a, b) => {
      const dateCmp = (b.date ?? '').localeCompare(a.date ?? '');
      return dateCmp !== 0 ? dateCmp : b.id.localeCompare(a.id);
    });
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'fittrack_assessments');
    return [];
  }
}

export function subscribeAssessmentsByStudentCpf(
  rawCpf: string,
  onUpdate: (assessments: PhysicalAssessment[]) => void
): Unsubscribe {
  const cleanCpf = normalizeCpf(rawCpf);
  if (cleanCpf.length !== 11) {
    onUpdate([]);
    return () => undefined;
  }

  const q = query(
    collection(db, 'fittrack_assessments'),
    where('studentCpf', '==', cleanCpf)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: PhysicalAssessment[] = [];
      snap.forEach((d) => {
        const data = d.data() as PhysicalAssessment;
        if (data && data.id) {
          list.push(data);
        }
      });
      list.sort((a, b) => {
        const dateCmp = (b.date ?? '').localeCompare(a.date ?? '');
        return dateCmp !== 0 ? dateCmp : b.id.localeCompare(a.id);
      });
      onUpdate(list);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_assessments');
    }
  );
}

export async function deleteAssessmentRecord(id: string): Promise<void> {
  if (!id || isBrowserOffline()) return;
  try {
    await deleteDoc(doc(db, 'fittrack_assessments', id));
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.DELETE,
      `fittrack_assessments/${id}`
    );
  }
}

/* ==================== fittrack_library (Play do Sistema - Criador) ==================== */

const SYSTEM_MEDIA_RAW_CHUNK_BYTES = 450_000; // divisible by 3 -> 600,000 base64 chars (<1 MB Firestore limit)
export const MAX_SYSTEM_MEDIA_FILE_BYTES = 100 * 1024 * 1024; // 100 MB

function inferMediaMimeType(
  file: File,
  mediaType: SystemPlaylistMediaKind
): string {
  if (file.type) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith('.mp4') || name.endsWith('.m4v')) return 'video/mp4';
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.mov')) return 'video/quicktime';
  if (name.endsWith('.m4a') || name.endsWith('.aac')) return 'audio/mp4';
  if (name.endsWith('.wav')) return 'audio/wav';
  if (name.endsWith('.ogg')) return 'audio/ogg';
  if (name.endsWith('.flac')) return 'audio/flac';
  return mediaType === 'video' ? 'video/mp4' : 'audio/mpeg';
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const BLOCK = 0x8000;
  for (let i = 0; i < bytes.length; i += BLOCK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BLOCK));
  }
  return window.btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(base64);
  const len = binary.length;
  const buffer = new ArrayBuffer(len);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function saveSystemPlaylistFileTrack(
  file: File,
  name: string,
  mediaType: SystemPlaylistMediaKind,
  onProgress?: (percent: number) => void
): Promise<{ syncedToCloud: boolean; track?: SystemPlaylistTrack; error?: string }> {
  if (isBrowserOffline()) {
    return {
      syncedToCloud: false,
      error: 'Você está offline. Conecte-se para publicar na Play do Sistema.',
    };
  }
  if (file.size > MAX_SYSTEM_MEDIA_FILE_BYTES) {
    return {
      syncedToCloud: false,
      error:
        'Arquivo maior que 100 MB. Comprima o vídeo/áudio ou adicione por link direto.',
    };
  }

  try {
    onProgress?.(3);
    const mimeType = inferMediaMimeType(file, mediaType);
    const trackId = `syscloud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const cleanName = name.trim() || file.name.replace(/\.[^/.]+$/, '');
    const subtitle =
      mediaType === 'video'
        ? 'Sistema · Vídeo & Som Offline'
        : 'Sistema · Música Offline';

    await saveCachedSystemTrackBlob(trackId, file);

    // Small file fits directly on a single Firestore document
    if (file.size <= SYSTEM_MEDIA_RAW_CHUNK_BYTES) {
      onProgress?.(45);
      const buf = await file.arrayBuffer();
      const base64 = uint8ToBase64(new Uint8Array(buf));
      const track: SystemPlaylistTrack = {
        id: trackId,
        name: cleanName,
        subtitle,
        mediaType,
        mediaUrl: `data:${mimeType};base64,${base64}`,
        mimeType,
        sizeBytes: file.size,
        chunkCount: 0,
        createdAt: nowIso,
      };
      const docId = getLibraryDocId(SYSTEM_PLAYLIST_GYM_CODE, trackId);
      await setDoc(
        doc(db, 'fittrack_library', docId),
        sanitizeForFirestore({
          ...track,
          gymCode: SYSTEM_PLAYLIST_GYM_CODE,
          updatedAt: nowIso,
        })
      );
      onProgress?.(100);
      return { syncedToCloud: true, track };
    }

    // Stream-slice large files in memory-safe 450 KB binary chunks with bounded concurrency
    const totalChunks = Math.ceil(file.size / SYSTEM_MEDIA_RAW_CHUNK_BYTES);
    const CONCURRENCY = 4;
    let completed = 0;

    for (let startIdx = 0; startIdx < totalChunks; startIdx += CONCURRENCY) {
      const batchIndices: number[] = [];
      for (
        let idx = startIdx;
        idx < Math.min(totalChunks, startIdx + CONCURRENCY);
        idx++
      ) {
        batchIndices.push(idx);
      }

      await Promise.all(
        batchIndices.map(async (i) => {
          const byteStart = i * SYSTEM_MEDIA_RAW_CHUNK_BYTES;
          const byteEnd = Math.min(
            file.size,
            byteStart + SYSTEM_MEDIA_RAW_CHUNK_BYTES
          );
          const sliceBuf = await file.slice(byteStart, byteEnd).arrayBuffer();
          const sliceBase64 = uint8ToBase64(new Uint8Array(sliceBuf));
          const chunkDocId = getLibraryDocId(
            SYSTEM_PLAYLIST_CHUNK_CODE,
            `${trackId}_${i}`
          );
          await setDoc(doc(db, 'fittrack_library', chunkDocId), {
            id: `${trackId}_${i}`,
            parentId: trackId,
            chunkIndex: i,
            data: sliceBase64,
            gymCode: SYSTEM_PLAYLIST_CHUNK_CODE,
            updatedAt: nowIso,
          });
          completed++;
          onProgress?.(
            Math.min(95, Math.round((completed / totalChunks) * 90) + 5)
          );
        })
      );
    }

    const track: SystemPlaylistTrack = {
      id: trackId,
      name: cleanName,
      subtitle,
      mediaType,
      mimeType,
      sizeBytes: file.size,
      chunkCount: totalChunks,
      createdAt: nowIso,
    };
    const metaDocId = getLibraryDocId(SYSTEM_PLAYLIST_GYM_CODE, trackId);
    await setDoc(
      doc(db, 'fittrack_library', metaDocId),
      sanitizeForFirestore({
        ...track,
        gymCode: SYSTEM_PLAYLIST_GYM_CODE,
        updatedAt: nowIso,
      })
    );
    onProgress?.(100);
    return { syncedToCloud: true, track };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'fittrack_library');
    return {
      syncedToCloud: false,
      error: 'Não foi possível enviar o arquivo para o Firebase.',
    };
  }
}

export async function saveSystemPlaylistUrlTrack(
  name: string,
  mediaType: SystemPlaylistMediaKind,
  mediaUrl: string
): Promise<{ syncedToCloud: boolean; track?: SystemPlaylistTrack }> {
  if (isBrowserOffline()) {
    return { syncedToCloud: false };
  }
  const trackId = `sysurl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const track: SystemPlaylistTrack = {
    id: trackId,
    name: name.trim(),
    subtitle:
      mediaType === 'video'
        ? 'Sistema · Vídeo Oficial'
        : 'Sistema · Música Oficial',
    mediaType,
    mediaUrl: mediaUrl.trim(),
    chunkCount: 0,
    createdAt: nowIso,
  };
  const docId = getLibraryDocId(SYSTEM_PLAYLIST_GYM_CODE, trackId);
  try {
    await setDoc(
      doc(db, 'fittrack_library', docId),
      sanitizeForFirestore({
        ...track,
        gymCode: SYSTEM_PLAYLIST_GYM_CODE,
        updatedAt: nowIso,
      })
    );
    return { syncedToCloud: true, track };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.WRITE,
      `fittrack_library/${docId}`
    );
    return { syncedToCloud: false };
  }
}

export async function hideBuiltInSystemTrack(
  builtInId: string
): Promise<{ syncedToCloud: boolean }> {
  if (!builtInId || isBrowserOffline()) return { syncedToCloud: false };
  const docId = getLibraryDocId(SYSTEM_PLAYLIST_GYM_CODE, builtInId);
  try {
    await setDoc(doc(db, 'fittrack_library', docId), {
      id: builtInId,
      name: builtInId,
      subtitle: '',
      mediaType: 'audio',
      hidden: true,
      gymCode: SYSTEM_PLAYLIST_GYM_CODE,
      createdAt: new Date().toISOString(),
    });
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `fittrack_library/${docId}`);
    return { syncedToCloud: false };
  }
}

export async function restoreBuiltInSystemTracks(
  builtInIds: string[]
): Promise<{ syncedToCloud: boolean }> {
  if (builtInIds.length === 0 || isBrowserOffline()) {
    return { syncedToCloud: false };
  }
  try {
    await Promise.all(
      builtInIds.map((id) =>
        deleteDoc(
          doc(
            db,
            'fittrack_library',
            getLibraryDocId(SYSTEM_PLAYLIST_GYM_CODE, id)
          )
        )
      )
    );
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, 'fittrack_library');
    return { syncedToCloud: false };
  }
}

export async function deleteSystemPlaylistTrack(
  track: Pick<SystemPlaylistTrack, 'id' | 'chunkCount'>
): Promise<{ syncedToCloud: boolean }> {
  if (!track.id || isBrowserOffline()) return { syncedToCloud: false };
  const docId = getLibraryDocId(SYSTEM_PLAYLIST_GYM_CODE, track.id);
  try {
    await deleteDoc(doc(db, 'fittrack_library', docId));
    if (track.chunkCount && track.chunkCount > 0) {
      const BATCH_LIMIT = 400;
      for (let start = 0; start < track.chunkCount; start += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const end = Math.min(track.chunkCount, start + BATCH_LIMIT);
        for (let i = start; i < end; i++) {
          const chunkDocId = getLibraryDocId(
            SYSTEM_PLAYLIST_CHUNK_CODE,
            `${track.id}_${i}`
          );
          batch.delete(doc(db, 'fittrack_library', chunkDocId));
        }
        await batch.commit();
      }
    }
    await deleteCachedSystemTrackBlob(track.id);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `fittrack_library/${docId}`);
    return { syncedToCloud: false };
  }
}

export function subscribeSystemPlaylist(
  onUpdate: (data: {
    tracks: SystemPlaylistTrack[];
    hiddenBuiltInIds: string[];
  }) => void
): Unsubscribe {
  const q = query(
    collection(db, 'fittrack_library'),
    where('gymCode', '==', SYSTEM_PLAYLIST_GYM_CODE)
  );

  return onSnapshot(
    q,
    (snap) => {
      const tracks: SystemPlaylistTrack[] = [];
      const hiddenBuiltInIds: string[] = [];

      snap.forEach((docSnap) => {
        const raw = docSnap.data() as SystemPlaylistTrack;
        if (!raw || !raw.id) return;
        if (raw.hidden) {
          hiddenBuiltInIds.push(raw.id);
        } else {
          tracks.push(raw);
        }
      });

      tracks.sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
      onUpdate({ tracks, hiddenBuiltInIds });
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_library');
    }
  );
}

export async function resolveSystemPlaylistTrackPlayableSource(
  track: SystemPlaylistTrack
): Promise<{ objectUrl: string | null; fallbackUrl: string | null }> {
  // 1. Check local IndexedDB offline cache first
  const cachedBlob = await getCachedSystemTrackBlob(track.id);
  if (cachedBlob) {
    return { objectUrl: URL.createObjectURL(cachedBlob), fallbackUrl: null };
  }

  // 2. Inline data URL
  if (track.mediaUrl && track.mediaUrl.startsWith('data:')) {
    try {
      const resp = await fetch(track.mediaUrl);
      const blob = await resp.blob();
      await saveCachedSystemTrackBlob(track.id, blob);
      return { objectUrl: URL.createObjectURL(blob), fallbackUrl: null };
    } catch {
      return { objectUrl: null, fallbackUrl: track.mediaUrl };
    }
  }

  // 3. Chunked file in Firestore (downloaded in memory-safe parallel batches)
  if (track.chunkCount && track.chunkCount > 0 && !isBrowserOffline()) {
    try {
      const CONCURRENCY = 5;
      const chunkStrings: string[] = new Array(track.chunkCount).fill('');

      for (let start = 0; start < track.chunkCount; start += CONCURRENCY) {
        const end = Math.min(track.chunkCount, start + CONCURRENCY);
        const indices = Array.from({ length: end - start }, (_, k) => start + k);
        await Promise.all(
          indices.map(async (i) => {
            const chunkDocId = getLibraryDocId(
              SYSTEM_PLAYLIST_CHUNK_CODE,
              `${track.id}_${i}`
            );
            const snap = await getDoc(doc(db, 'fittrack_library', chunkDocId));
            if (!snap.exists()) {
              throw new Error(`Chunk ${i} missing`);
            }
            const chunkData = snap.data() as { data?: string };
            chunkStrings[i] = chunkData.data ?? '';
          })
        );
      }

      const mime =
        track.mimeType ||
        (track.mediaType === 'video' ? 'video/mp4' : 'audio/mpeg');
      const allAligned = chunkStrings.every(
        (s, idx) => idx === chunkStrings.length - 1 || s.length % 4 === 0
      );

      let blob: Blob;
      if (allAligned) {
        const byteChunks = chunkStrings.map((s) => base64ToUint8(s));
        blob = new Blob(byteChunks, { type: mime });
      } else {
        blob = new Blob([base64ToUint8(chunkStrings.join(''))], { type: mime });
      }

      await saveCachedSystemTrackBlob(track.id, blob);
      return { objectUrl: URL.createObjectURL(blob), fallbackUrl: null };
    } catch (error) {
      logFirestoreError(
        error,
        OperationType.GET,
        `fittrack_library/${track.id}`
      );
      return { objectUrl: null, fallbackUrl: null };
    }
  }

  // 4. Direct external URL
  if (track.mediaUrl) {
    return { objectUrl: null, fallbackUrl: track.mediaUrl };
  }

  return { objectUrl: null, fallbackUrl: null };
}

/* ==================== fittrack_library (Vídeos Explicativos de Exercícios) ==================== */

export async function saveExerciseVideoToCloud(
  videoId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{
  syncedToCloud: boolean;
  videoFileId?: string;
  videoDataUrl?: string;
  videoChunkCount?: number;
  videoMimeType?: string;
  videoSizeBytes?: number;
  error?: string;
}> {
  if (isBrowserOffline()) {
    return {
      syncedToCloud: false,
      error: 'Você está offline. Conecte-se à internet para enviar o vídeo para todos os dispositivos.',
    };
  }
  if (file.size > MAX_SYSTEM_MEDIA_FILE_BYTES) {
    return {
      syncedToCloud: false,
      error:
        'Vídeo maior que 100 MB. Comprima o arquivo ou cole um link do YouTube, Vimeo ou Google Drive.',
    };
  }

  try {
    onProgress?.(4);
    const mimeType = inferMediaMimeType(file, 'video');
    const nowIso = new Date().toISOString();

    // Cache locally on the uploader's device for instant playback
    await saveVideoBlob(videoId, file).catch(() => undefined);

    // Always upload video files as chunk doc(s) so neither library nor student workout docs bloat past 1 MB
    const totalChunks = Math.max(1, Math.ceil(file.size / SYSTEM_MEDIA_RAW_CHUNK_BYTES));
    const CONCURRENCY = 4;
    let completed = 0;

    for (let startIdx = 0; startIdx < totalChunks; startIdx += CONCURRENCY) {
      const batchIndices: number[] = [];
      for (
        let idx = startIdx;
        idx < Math.min(totalChunks, startIdx + CONCURRENCY);
        idx++
      ) {
        batchIndices.push(idx);
      }

      await Promise.all(
        batchIndices.map(async (i) => {
          const byteStart = i * SYSTEM_MEDIA_RAW_CHUNK_BYTES;
          const byteEnd = Math.min(
            file.size,
            byteStart + SYSTEM_MEDIA_RAW_CHUNK_BYTES
          );
          const sliceBuf = await file.slice(byteStart, byteEnd).arrayBuffer();
          const sliceBase64 = uint8ToBase64(new Uint8Array(sliceBuf));
          const chunkDocId = getLibraryDocId(
            EXERCISE_VIDEO_CHUNK_CODE,
            `${videoId}_${i}`
          );
          await setDoc(doc(db, 'fittrack_library', chunkDocId), {
            id: `${videoId}_${i}`,
            parentId: videoId,
            chunkIndex: i,
            data: sliceBase64,
            gymCode: EXERCISE_VIDEO_CHUNK_CODE,
            updatedAt: nowIso,
          });
          completed++;
          onProgress?.(
            Math.min(98, Math.round((completed / totalChunks) * 92) + 4)
          );
        })
      );
    }

    onProgress?.(100);
    return {
      syncedToCloud: true,
      videoFileId: videoId,
      videoChunkCount: totalChunks,
      videoMimeType: mimeType,
      videoSizeBytes: file.size,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'fittrack_library');
    return {
      syncedToCloud: false,
      error:
        'Não foi possível enviar o vídeo para o Firebase. Tente um arquivo menor ou use um link do YouTube, Vimeo ou Google Drive.',
    };
  }
}

export async function resolveExerciseVideoPlayableUrl(
  exercise: Pick<
    Exercise,
    'videoFileId' | 'videoDataUrl' | 'videoChunkCount' | 'videoMimeType'
  >,
  onProgress?: (percent: number) => void
): Promise<{
  objectUrl: string | null;
  status: 'ok' | 'missing_local_only' | 'error' | 'none';
}> {
  if (!exercise.videoFileId && !exercise.videoDataUrl) {
    return { objectUrl: null, status: 'none' };
  }

  // 1. Check local IndexedDB cache first (instant & offline)
  if (exercise.videoFileId) {
    try {
      const cached = await getVideoBlob(exercise.videoFileId);
      if (cached) {
        return { objectUrl: URL.createObjectURL(cached), status: 'ok' };
      }
    } catch {
      // Proceed to cloud fallback
    }
  }

  // 2. Inline data URL stored directly on the exercise
  if (exercise.videoDataUrl && exercise.videoDataUrl.startsWith('data:')) {
    try {
      const resp = await fetch(exercise.videoDataUrl);
      const blob = await resp.blob();
      if (exercise.videoFileId) {
        await saveVideoBlob(exercise.videoFileId, blob).catch(() => undefined);
      }
      return { objectUrl: URL.createObjectURL(blob), status: 'ok' };
    } catch {
      return { objectUrl: exercise.videoDataUrl, status: 'ok' };
    }
  }

  // 3. Chunked video stored in Firestore (works across PC and mobile)
  if (exercise.videoFileId && exercise.videoChunkCount && exercise.videoChunkCount > 0) {
    if (isBrowserOffline()) {
      return { objectUrl: null, status: 'error' };
    }
    try {
      const totalChunks = exercise.videoChunkCount;
      const CONCURRENCY = 5;
      const chunkStrings: string[] = new Array(totalChunks).fill('');
      let loaded = 0;
      onProgress?.(5);

      for (let start = 0; start < totalChunks; start += CONCURRENCY) {
        const end = Math.min(totalChunks, start + CONCURRENCY);
        const indices = Array.from({ length: end - start }, (_, k) => start + k);
        await Promise.all(
          indices.map(async (i) => {
            const chunkDocId = getLibraryDocId(
              EXERCISE_VIDEO_CHUNK_CODE,
              `${exercise.videoFileId}_${i}`
            );
            const snap = await getDoc(doc(db, 'fittrack_library', chunkDocId));
            if (!snap.exists()) {
              throw new Error(`Video chunk ${i} missing`);
            }
            const chunkData = snap.data() as { data?: string };
            chunkStrings[i] = chunkData.data ?? '';
            loaded++;
            onProgress?.(Math.min(98, Math.round((loaded / totalChunks) * 92) + 5));
          })
        );
      }

      const mime = exercise.videoMimeType || 'video/mp4';
      const allAligned = chunkStrings.every(
        (s, idx) => idx === chunkStrings.length - 1 || s.length % 4 === 0
      );
      const blob = allAligned
        ? new Blob(
            chunkStrings.map((s) => base64ToUint8(s)),
            { type: mime }
          )
        : new Blob([base64ToUint8(chunkStrings.join(''))], { type: mime });

      await saveVideoBlob(exercise.videoFileId, blob).catch(() => undefined);
      onProgress?.(100);
      return { objectUrl: URL.createObjectURL(blob), status: 'ok' };
    } catch (error) {
      logFirestoreError(
        error,
        OperationType.GET,
        `fittrack_library/${exercise.videoFileId}`
      );
      return { objectUrl: null, status: 'error' };
    }
  }

  // 4. Legacy videoFileId uploaded before cloud sync (exists only on the original device)
  return { objectUrl: null, status: 'missing_local_only' };
}

/* ==================== fittrack_library (Banners & Promoções da Academia) ==================== */

function getBannerGymKey(rawGymCode: string): string {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  return cleanCode ? `${cleanCode}::BANNER` : '';
}

function getBannerDocId(rawGymCode: string, bannerId: string): string {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  return `${cleanCode}__BANNER_${bannerId}`;
}

export async function saveAcademyBanner(
  rawGymCode: string,
  banner: AcademyBanner
): Promise<{ syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  const bannerGymKey = getBannerGymKey(cleanCode);
  if (!cleanCode || !bannerGymKey || !banner.id || isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  const docId = getBannerDocId(cleanCode, banner.id);
  const payload = sanitizeForFirestore({
    ...banner,
    title: typeof banner.title === 'string' ? banner.title : '',
    imageOnly: Boolean(banner.imageOnly),
    gymCode: bannerGymKey,
    academyCode: cleanCode,
    updatedAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, 'fittrack_library', docId), payload);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `fittrack_library/${docId}`);
    return { syncedToCloud: false };
  }
}

export async function deleteAcademyBanner(
  rawGymCode: string,
  bannerId: string
): Promise<{ syncedToCloud: boolean }> {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  if (!cleanCode || !bannerId || isBrowserOffline()) {
    return { syncedToCloud: false };
  }

  const docId = getBannerDocId(cleanCode, bannerId);
  try {
    await deleteDoc(doc(db, 'fittrack_library', docId));
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `fittrack_library/${docId}`);
    return { syncedToCloud: false };
  }
}

export function subscribeAcademyBanners(
  rawGymCode: string,
  onUpdate: (banners: AcademyBanner[]) => void
): Unsubscribe {
  const cleanCode = normalizeAcademyCode(rawGymCode);
  const bannerGymKey = getBannerGymKey(cleanCode);
  if (!cleanCode || !bannerGymKey) {
    onUpdate([]);
    return () => undefined;
  }

  const q = query(
    collection(db, 'fittrack_library'),
    where('gymCode', '==', bannerGymKey)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: AcademyBanner[] = [];
      snap.forEach((docSnap) => {
        const raw = docSnap.data() as AcademyBanner & { academyCode?: string };
        if (raw && raw.id && raw.imageUrl) {
          list.push({
            id: raw.id,
            gymCode: raw.academyCode || cleanCode,
            tag: raw.tag || 'Promoção',
            title: typeof raw.title === 'string' ? raw.title : '',
            description: raw.description,
            imageUrl: raw.imageUrl,
            linkUrl: raw.linkUrl,
            imageOnly: Boolean(raw.imageOnly),
            createdAt: raw.createdAt || '',
          });
        }
      });
      list.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
      onUpdate(list);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'fittrack_library');
    }
  );
}

