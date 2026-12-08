import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Dumbbell,
  Lock,
  Moon,
  RotateCcw,
} from 'lucide-react';
import {
  DayOfWeek,
  Exercise,
  TrainingSplit3x,
  WeekCalendarDay,
  getCurrentWeekDates,
} from '../types/workout';

interface SmartWorkoutCalendarProps {
  exercises: Exercise[];
  todayId: DayOfWeek;
  todayDateKey: string;
  trainingSplit?: TrainingSplit3x;
}

export function getExercisesForCalendarDay(
  exercises: Exercise[],
  dayId: DayOfWeek
): Exercise[] {
  return exercises.filter(
    (ex) => !ex.days || ex.days.length === 0 || ex.days.includes(dayId)
  );
}

export function SmartWorkoutCalendar({
  exercises,
  todayId,
  todayDateKey,
  trainingSplit,
}: SmartWorkoutCalendarProps) {
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const weekDays = useMemo<WeekCalendarDay[]>(() => {
    const parts = todayDateKey.split('-').map(Number);
    const refDate =
      parts.length === 3 && !parts.some((n) => Number.isNaN(n))
        ? new Date(parts[0], parts[1] - 1, parts[2])
        : new Date();
    return getCurrentWeekDates(refDate);
  }, [todayDateKey]);

  const dayStats = useMemo(() => {
    return weekDays.map((day) => {
      const dayExercises = getExercisesForCalendarDay(exercises, day.id);
      const count = dayExercises.length;
      const doneCount = dayExercises.filter((ex) => ex.completed).length;
      const isCompleted = count > 0 && doneCount === count;
      return {
        ...day,
        exercises: dayExercises,
        count,
        doneCount,
        isCompleted,
      };
    });
  }, [weekDays, exercises]);

  const trainingDaysPerWeek = useMemo(
    () => dayStats.filter((d) => d.count > 0).length,
    [dayStats]
  );

  const todayInfo = dayStats.find((d) => d.id === todayId) ?? dayStats[0];

  const nextTrainingDay = useMemo(() => {
    if (!todayInfo) return null;
    const currentIdx = dayStats.findIndex((d) => d.id === todayInfo.id);
    if (currentIdx === -1) return null;
    for (let offset = 1; offset <= 7; offset++) {
      const candidate = dayStats[(currentIdx + offset) % 7];
      if (candidate && candidate.count > 0) {
        return candidate;
      }
    }
    return null;
  }, [dayStats, todayInfo]);

  const frequencyLabel =
    trainingDaysPerWeek > 0
      ? `${
          trainingDaysPerWeek === 3 && trainingSplit
            ? `${trainingSplit} · `
            : ''
        }Treino ${trainingDaysPerWeek}x/semana`
      : 'Sem dias definidos';

  return (
    <section
      aria-label="Calendário Inteligente da semana"
      className="bg-[#14161a] border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/35 flex items-center justify-center text-orange-400 shrink-0">
            <CalendarDays className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-zinc-100">
                Calendário Inteligente
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/30 text-orange-300">
                {frequencyLabel}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              {todayInfo
                ? `Hoje: ${todayInfo.label} (${todayInfo.dayNumber}/${todayInfo.monthNumber}) · Liberação diária`
                : 'Liberação automática diária'}
            </p>
          </div>
        </div>
      </div>

      {/* 7-Day Smart Week Grid (Only Today is unlocked; other days stay locked) */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {dayStats.map((day) => {
          const isRest = day.count === 0;
          const isToday = day.isToday;

          if (isToday) {
            return (
              <div
                key={day.id}
                aria-current="date"
                aria-label={`Hoje, ${day.label} dia ${day.dayNumber}/${day.monthNumber} — ${
                  isRest
                    ? 'Dia de descanso'
                    : `${day.count} exercício${day.count === 1 ? '' : 's'} liberado${day.count === 1 ? '' : 's'}`
                }`}
                className={`relative flex flex-col items-center justify-between py-2 px-1 rounded-xl border shadow-md ${
                  isRest
                    ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                    : 'bg-orange-500 border-orange-400 text-zinc-950 shadow-orange-500/20'
                }`}
              >
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide">
                  {day.short}
                </span>

                <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums my-0.5">
                  {day.dayNumber}
                </span>

                <div className="h-4 flex items-center justify-center">
                  {isRest ? (
                    <span className="text-[9px] font-bold uppercase text-zinc-300">
                      Desc.
                    </span>
                  ) : day.isCompleted ? (
                    <span className="w-4 h-4 rounded-full bg-zinc-950 text-emerald-400 flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="text-[9px] font-extrabold uppercase tracking-tight">
                      Hoje
                    </span>
                  )}
                </div>
              </div>
            );
          }

          return (
            <button
              key={day.id}
              type="button"
              onClick={() => {
                setLockedNotice(
                  isRest
                    ? `${day.label} (${day.dayNumber}/${day.monthNumber}) é dia de descanso programado.`
                    : `Treino de ${day.label} (${day.dayNumber}/${day.monthNumber}) bloqueado — será liberado automaticamente somente no dia.`
                );
              }}
              aria-label={`${day.label} dia ${day.dayNumber}/${day.monthNumber} — ${
                isRest ? 'Descanso' : 'Bloqueado até o dia'
              }`}
              title={
                isRest
                  ? `${day.label}: Descanso`
                  : `${day.label}: Liberado somente no dia`
              }
              className={`relative flex flex-col items-center justify-between py-2 px-1 rounded-xl border transition-colors cursor-not-allowed ${
                isRest
                  ? 'bg-[#0b0c0e]/45 border-zinc-800/60 text-zinc-600'
                  : 'bg-[#0b0c0e]/85 border-zinc-800 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide">
                {day.short}
              </span>

              <span className="text-xs sm:text-sm font-bold font-mono tabular-nums my-0.5">
                {day.dayNumber}
              </span>

              <div className="h-4 flex items-center justify-center">
                {isRest ? (
                  <span className="text-[9px] font-medium text-zinc-600">
                    Desc.
                  </span>
                ) : (
                  <Lock className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {lockedNotice && (
        <div
          role="status"
          className="rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-zinc-300"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Lock className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{lockedNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setLockedNotice(null)}
            className="text-zinc-400 hover:text-zinc-100 font-semibold shrink-0 cursor-pointer"
          >
            Ok
          </button>
        </div>
      )}

      {/* Today's Locked-Scope Focus Banner */}
      {todayInfo && (
        <div className="rounded-xl bg-[#0b0c0e] border border-zinc-800/90 px-3.5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-zinc-200">
                {todayInfo.label} · {todayInfo.dayNumber}/{todayInfo.monthNumber}
              </span>

              {todayInfo.count > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
                  <Dumbbell className="w-3 h-3" aria-hidden="true" />
                  Liberado hoje
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-800/90 border border-zinc-700 text-[10px] font-semibold text-zinc-400">
                  <Moon className="w-3 h-3" aria-hidden="true" />
                  Descanso hoje
                </span>
              )}
            </div>

            <p className="text-sm sm:text-base font-bold text-orange-400 mt-1 truncate">
              {todayInfo.count > 0
                ? Array.from(new Set(todayInfo.exercises.map((e) => e.muscle))).join(' + ')
                : 'Dia de descanso e recuperação muscular'}
            </p>

            <p className="text-[11px] text-zinc-500 mt-1 flex items-center gap-1.5">
              <RotateCcw className="w-3 h-3 shrink-0 text-zinc-500" aria-hidden="true" />
              <span>
                {todayInfo.count === 0 && nextTrainingDay
                  ? `Próximo treino: ${nextTrainingDay.label} (${nextTrainingDay.dayNumber}/${nextTrainingDay.monthNumber}) · Na virada do dia o treino zera automaticamente.`
                  : 'Um treino liberado por dia · Na virada do dia (00h) o treino zera automaticamente.'}
              </span>
            </p>
          </div>

          {todayInfo.count > 0 && (
            <div className="shrink-0 text-right">
              <p className="text-xs font-mono tabular-nums font-bold text-zinc-100">
                {todayInfo.doneCount}/{todayInfo.count}
              </p>
              <p className="text-[10px] text-zinc-400">concluídos</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
