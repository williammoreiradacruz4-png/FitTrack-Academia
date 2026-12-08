import { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { ExerciseMuscle, UNASSIGNED_MUSCLE } from '../types/workout';

interface MuscleGroupSectionProps {
  muscle: ExerciseMuscle;
  totalCount: number;
  completedCount?: number;
  importedCount?: number;
  mode: 'student' | 'professor' | 'gallery';
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export function MuscleGroupSection({
  muscle,
  totalCount,
  completedCount = 0,
  importedCount = 0,
  mode,
  isOpen,
  onToggle,
  children,
}: MuscleGroupSectionProps) {
  const isUnassigned = muscle === UNASSIGNED_MUSCLE;
  const allDoneStudent = mode === 'student' && totalCount > 0 && completedCount === totalCount;
  const allImportedGallery =
    mode === 'gallery' && totalCount > 0 && importedCount === totalCount;

  const progressRatio =
    mode === 'student' && totalCount > 0
      ? Math.min(100, Math.round((completedCount / totalCount) * 100))
      : mode === 'gallery' && totalCount > 0
        ? Math.min(100, Math.round((importedCount / totalCount) * 100))
        : 0;

  const counterText =
    mode === 'student'
      ? `${completedCount}/${totalCount} feitos`
      : mode === 'gallery'
        ? `${importedCount}/${totalCount} na academia`
        : `${totalCount} ${totalCount === 1 ? 'exercício' : 'exercícios'}`;

  const counterColorClass = isUnassigned
    ? 'text-amber-300'
    : allDoneStudent || allImportedGallery
      ? 'text-emerald-400'
      : (mode === 'student' && completedCount > 0) ||
          (mode === 'gallery' && importedCount > 0)
        ? 'text-orange-400'
        : 'text-zinc-400';

  return (
    <details
      open={isOpen}
      className="rounded-2xl border border-zinc-800 bg-[#0e1014] overflow-hidden transition-colors"
    >
      <summary
        onClick={(e) => {
          e.preventDefault();
          onToggle();
        }}
        aria-expanded={isOpen}
        className="list-none [&::-webkit-details-marker]:hidden min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none bg-[#14161a] hover:bg-[#191c21] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <span
            className={`font-display text-sm sm:text-[15px] font-bold tracking-wider uppercase truncate ${
              isUnassigned ? 'text-amber-300' : 'text-zinc-100'
            }`}
          >
            {muscle}
          </span>
          <span aria-hidden="true" className="text-zinc-600 text-xs">
            •
          </span>
          <span
            className={`font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${counterColorClass}`}
          >
            {counterText}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {(mode === 'student' || mode === 'gallery') && totalCount > 0 && (
            <div
              className="hidden sm:block w-16 h-1.5 rounded-full bg-zinc-800 overflow-hidden"
              aria-hidden="true"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-200 ${
                  allDoneStudent || allImportedGallery
                    ? 'bg-emerald-400'
                    : 'bg-orange-500'
                }`}
                style={{ width: `${progressRatio}%` }}
              />
            </div>
          )}

          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-orange-400' : 'text-zinc-400'
            }`}
            aria-hidden="true"
          />
        </div>
      </summary>

      {isOpen && (
        <div className="p-3 sm:p-3.5 border-t border-zinc-800/80">
          {children}
        </div>
      )}
    </details>
  );
}
