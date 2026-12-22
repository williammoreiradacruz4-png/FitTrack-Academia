import { useEffect, useMemo, useState } from 'react';
import { Check, Images, Search, X } from 'lucide-react';
import {
  Exercise,
  ExerciseMuscle,
  MUSCLE_GROUPS,
  UNASSIGNED_MUSCLE,
} from '../types/workout';
import {
  sortExercisesAnatomically,
  withAutoDetectedMuscle,
} from '../utils/muscleOrganization';
import { resolveExerciseImageUrl } from '../utils/imageCompression';

interface GalleryImagePickerModalProps {
  isOpen: boolean;
  galleryExercises: Exercise[];
  currentImageUrl?: string;
  targetExerciseName?: string;
  onClose: () => void;
  onSelectImage: (galleryExercise: Exercise) => void;
}

export function GalleryImagePickerModal({
  isOpen,
  galleryExercises,
  currentImageUrl,
  targetExerciseName,
  onClose,
  onSelectImage,
}: GalleryImagePickerModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'Todos' | ExerciseMuscle>('Todos');

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setActiveFilter('Todos');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const exercisesWithImages = useMemo(
    () =>
      galleryExercises
        .filter((ex) => Boolean(ex.imageUrl?.trim()))
        .map(withAutoDetectedMuscle),
    [galleryExercises]
  );

  const availableFilters = useMemo<Array<'Todos' | ExerciseMuscle>>(() => {
    const presentMuscles = new Set(exercisesWithImages.map((ex) => ex.muscle));
    const list: Array<'Todos' | ExerciseMuscle> = ['Todos'];
    if (presentMuscles.has(UNASSIGNED_MUSCLE)) {
      list.push(UNASSIGNED_MUSCLE);
    }
    MUSCLE_GROUPS.forEach((group) => {
      if (presentMuscles.has(group)) {
        list.push(group);
      }
    });
    return list;
  }, [exercisesWithImages]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortExercisesAnatomically(
      exercisesWithImages.filter((ex) => {
        const matchesFilter = activeFilter === 'Todos' || ex.muscle === activeFilter;
        const matchesSearch =
          !q ||
          ex.name.toLowerCase().includes(q) ||
          ex.muscle.toLowerCase().includes(q);
        return matchesFilter && matchesSearch;
      })
    );
  }, [exercisesWithImages, activeFilter, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gallery-image-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl bg-[#14161a] border border-zinc-800 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-h-[90vh] flex flex-col">
        <div
          className="w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden shrink-0"
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-4 mb-4 shrink-0">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-400">
              <Images className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Galeria do App</span>
            </div>
            <h2
              id="gallery-image-picker-title"
              className="font-display text-2xl font-bold text-zinc-50 mt-0.5"
            >
              Escolher Imagem da Galeria
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {targetExerciseName
                ? `Selecione uma imagem da galeria do aplicativo para "${targetExerciseName}".`
                : 'Selecione uma imagem cadastrada na Galeria Global do aplicativo.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor da galeria"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5 mb-4 shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar imagem por nome do exercício..."
              aria-label="Buscar imagem na galeria do app"
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl bg-[#0b0c0e] border border-zinc-700 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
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

          {availableFilters.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {availableFilters.map((option) => {
                const active = activeFilter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setActiveFilter(option)}
                    className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-orange-500 text-zinc-950 font-bold'
                        : 'bg-[#0b0c0e] text-zinc-300 border border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {filteredItems.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filteredItems.map((item) => {
                const isSelected = Boolean(
                  currentImageUrl && item.imageUrl === currentImageUrl
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectImage(item);
                      onClose();
                    }}
                    className={`group text-left rounded-2xl border overflow-hidden bg-[#0b0c0e] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                      isSelected
                        ? 'border-orange-500 ring-1 ring-orange-500/60'
                        : 'border-zinc-800 hover:border-orange-500/60'
                    }`}
                  >
                    <div className="relative aspect-square w-full bg-[#14161a] overflow-hidden">
                      <img
                        src={resolveExerciseImageUrl(item.imageUrl)}
                        alt={item.name}
                        referrerPolicy={
                          item.imageUrl?.startsWith('data:') ? undefined : 'no-referrer'
                        }
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      {isSelected && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-orange-500 text-zinc-950 flex items-center justify-center shadow">
                          <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-zinc-100 truncate group-hover:text-orange-300 transition-colors">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                        {item.muscle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-[#0b0c0e] border border-zinc-800 rounded-2xl p-8 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#14161a] border border-zinc-800 flex items-center justify-center mx-auto mb-3 text-zinc-400">
                <Images className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-zinc-100">
                {exercisesWithImages.length === 0
                  ? 'Nenhuma imagem na Galeria do App ainda'
                  : 'Nenhuma imagem encontrada para essa busca'}
              </p>
              <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
                {exercisesWithImages.length === 0
                  ? 'Assim que o criador do aplicativo publicar imagens na Galeria Global, todas aparecerão aqui para você escolher.'
                  : 'Tente limpar a busca ou selecionar outro grupo muscular.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
