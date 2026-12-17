import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { FilterOption } from '../types/workout';
import { MascotMuscleMap } from './MascotMuscleMap';

interface MascotMuscleMapModalProps {
  isOpen: boolean;
  activeFilter: FilterOption;
  matchingCount: number;
  onSelectFilter: (filter: FilterOption) => void;
  onClose: () => void;
}

export function MascotMuscleMapModal({
  isOpen,
  activeFilter,
  matchingCount,
  onSelectFilter,
  onClose,
}: MascotMuscleMapModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasActiveFilter = activeFilter !== 'Todos';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mascot-map-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl bg-[#14161a] border border-zinc-800 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-h-[94vh] overflow-y-auto space-y-4">
        <div className="w-10 h-1.5 bg-zinc-700 rounded-full mx-auto sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="mascot-map-modal-title"
              className="font-display text-2xl sm:text-3xl font-bold text-zinc-50 tracking-tight"
            >
              Mapa Muscular Interativo
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
              Toque em qualquer grupo muscular na frente ou nas costas do mascote para filtrar seu treino.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar mapa muscular"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <MascotMuscleMap
          activeMuscle={activeFilter}
          interactive
          onSelectMuscle={(muscle) => {
            onSelectFilter(activeFilter === muscle ? 'Todos' : muscle);
          }}
        />

        <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-zinc-300 font-medium tabular-nums">
            {matchingCount === 0
              ? 'Nenhum exercício neste grupo para o treino de hoje.'
              : `${matchingCount} exercício${matchingCount === 1 ? '' : 's'} ${
                  hasActiveFilter ? `em ${activeFilter}` : 'no treino de hoje'
                }`}
          </span>

          <div className="flex items-center gap-2 ml-auto">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => onSelectFilter('Todos')}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-700 hover:border-zinc-500 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mostrar todos</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              {hasActiveFilter ? `Ver exercícios (${matchingCount})` : 'Fechar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
