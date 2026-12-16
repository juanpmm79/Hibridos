import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, GitMerge, RotateCcw, Save, X } from 'lucide-react';
import {
  CONVERGENCE_SUBTRIBES,
  SUBTRIBES_BY_TRIBE,
  TRIBES_BY_SUBFAMILY,
} from '../data/taxonomyOptions';
import { LinkedGenusData, TaxonomyOverrideInput } from '../types/orchid';

interface EditGenusTaxonomyModalProps {
  genusData: LinkedGenusData | null;
  generaMap: Map<string, LinkedGenusData>;
  onClose: () => void;
  onSave: (override: TaxonomyOverrideInput) => Promise<void>;
  onRevert?: (overrideId: string) => Promise<void>;
}

function normalizeSpace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export const EditGenusTaxonomyModal: React.FC<EditGenusTaxonomyModalProps> = ({
  genusData,
  generaMap,
  onClose,
  onSave,
  onRevert,
}) => {
  const [targetGenero, setTargetGenero] = useState('');
  const [subfamilia, setSubfamilia] = useState<'Epidendroideae' | 'Cypripedioideae'>(
    'Epidendroideae'
  );
  const [tribu, setTribu] = useState('Epidendreae');
  const [subtribu, setSubtribu] = useState('Laeliinae');
  const [convergencia, setConvergencia] = useState(false);
  const [parentalSub1, setParentalSub1] = useState('Oncidiinae');
  const [parentalSub2, setParentalSub2] = useState('Maxillariinae');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!genusData) return;
    setTargetGenero(genusData.genero);
    setSubfamilia(genusData.subfamilia);
    setTribu(genusData.tribu);
    setSubtribu(genusData.convergencia ? 'Sin subtribu' : genusData.subtribu);
    setConvergencia(Boolean(genusData.convergencia));
    if (genusData.subtribusParentales && genusData.subtribusParentales.length === 2) {
      setParentalSub1(genusData.subtribusParentales[0]);
      setParentalSub2(genusData.subtribusParentales[1]);
    } else {
      setParentalSub1('Oncidiinae');
      setParentalSub2('Maxillariinae');
    }
    setErrorMsg(null);
  }, [genusData]);

  useEffect(() => {
    if (!genusData) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [genusData, saving, onClose]);

  const sortedOtherGenera = useMemo(() => {
    if (!genusData) return [];
    return Array.from(generaMap.keys())
      .filter((k) => k.toLowerCase() !== genusData.genero.toLowerCase())
      .sort((a, b) => a.localeCompare(b));
  }, [generaMap, genusData]);

  if (!genusData) return null;

  const cleanTarget = normalizeSpace(targetGenero);
  const canonicalSource = genusData.renamedFrom ?? genusData.genero;

  // Comprobar si el nombre destino coincide con otro género existente (fusión)
  const existingTargetEntry = Array.from(generaMap.values()).find(
    (entry) =>
      entry.genero.toLowerCase() === cleanTarget.toLowerCase() &&
      entry.genero.toLowerCase() !== genusData.genero.toLowerCase()
  );

  const isMerge = Boolean(existingTargetEntry);
  const isRename =
    !isMerge &&
    cleanTarget.length >= 2 &&
    cleanTarget.toLowerCase() !== genusData.genero.toLowerCase();

  const availableTribes = TRIBES_BY_SUBFAMILY[subfamilia];
  const availableSubtribes = SUBTRIBES_BY_TRIBE[tribu] ?? ['Sin subtribu'];

  const handleSubfamiliaChange = (next: 'Epidendroideae' | 'Cypripedioideae') => {
    setSubfamilia(next);
    const tribes = TRIBES_BY_SUBFAMILY[next];
    const nextTribu = tribes.includes(tribu) ? tribu : tribes[0];
    setTribu(nextTribu);
    const subs = SUBTRIBES_BY_TRIBE[nextTribu] ?? ['Sin subtribu'];
    setSubtribu(subs[0]);
    if (next === 'Cypripedioideae') setConvergencia(false);
  };

  const handleTribuChange = (nextTribu: string) => {
    setTribu(nextTribu);
    const subs = SUBTRIBES_BY_TRIBE[nextTribu] ?? ['Sin subtribu'];
    if (!subs.includes(subtribu)) {
      setSubtribu(subs[0]);
    }
  };

  const handleSelectMergeTarget = (nextName: string) => {
    setTargetGenero(nextName);
    const match = Array.from(generaMap.values()).find(
      (entry) =>
        entry.genero.toLowerCase() === normalizeSpace(nextName).toLowerCase() &&
        entry.genero.toLowerCase() !== genusData.genero.toLowerCase()
    );
    if (match) {
      setSubfamilia(match.subfamilia);
      setTribu(match.tribu);
      setConvergencia(Boolean(match.convergencia));
      if (match.convergencia && match.subtribusParentales?.length === 2) {
        setParentalSub1(match.subtribusParentales[0]);
        setParentalSub2(match.subtribusParentales[1]);
      } else {
        setSubtribu(match.subtribu);
      }
    }
  };

  const invalidConvergence = convergencia && parentalSub1 === parentalSub2;
  const isValid =
    cleanTarget.length >= 2 &&
    cleanTarget.length <= 80 &&
    tribu.length >= 2 &&
    !invalidConvergence;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const effectiveTarget = existingTargetEntry ? existingTargetEntry.genero : cleanTarget;
      const effectiveSubtribu = convergencia
        ? `${parentalSub1} × ${parentalSub2}`
        : availableSubtribes.includes(subtribu)
          ? subtribu
          : availableSubtribes[0];

      await onSave({
        sourceGenero: canonicalSource,
        targetGenero: effectiveTarget,
        subfamilia,
        tribu,
        subtribu: effectiveSubtribu,
        convergencia,
        subtribusParentales: convergencia ? [parentalSub1, parentalSub2] : undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la actualización taxonómica del género.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = async () => {
    if (!onRevert || !genusData.taxonomyOverrideId || saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      await onRevert(genusData.taxonomyOverrideId);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo restaurar la taxonomía original.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 sm:p-6"
      onClick={() => !saving && onClose()}
      role="presentation"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-taxonomy-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h2
              id="edit-taxonomy-modal-title"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              Actualizar taxonomía de <span className="italic">{genusData.genero}</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Reclasifica Subfamilia, Tribu o Subtribu, o renombra/fusiona este género grex (
              <span className="font-mono tabular-nums">{genusData.displayCount}</span>{' '}
              {genusData.displayCount === 1 ? 'híbrido' : 'híbridos'}).
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            Cerrar
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-auto px-6 py-5">
          {/* Renombrar o fusionar género */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Nombre aceptado del género grex (edita para renombrar o elige otro género para
              fusionar)
            </label>
            <input
              type="text"
              list="ecuagenera-merge-genera"
              value={targetGenero}
              onChange={(e) => handleSelectMergeTarget(e.target.value)}
              maxLength={80}
              required
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold italic text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <datalist id="ecuagenera-merge-genera">
              {sortedOtherGenera.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            {genusData.renamedFrom && (
              <p className="mt-1 text-[11px] text-slate-500">
                Nombre histórico original en el catálogo base:{' '}
                <span className="italic text-slate-700">{genusData.renamedFrom}</span>
              </p>
            )}
          </div>

          {isMerge && existingTargetEntry && (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
              <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <strong>Fusión taxonómica detectada:</strong> los{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {genusData.displayCount}
                </span>{' '}
                híbridos de <span className="italic">{genusData.genero}</span> se integrarán dentro
                de <span className="font-semibold italic">{existingTargetEntry.genero}</span>{' '}
                (total resultante:{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {existingTargetEntry.displayCount + genusData.displayCount}
                </span>{' '}
                híbridos) y la burbuja de <span className="italic">{genusData.genero}</span> se
                retirará del gráfico.
              </div>
            </div>
          )}

          {isRename && (
            <div className="flex items-start gap-2.5 rounded-md border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-slate-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <strong>Renombramiento nomenclatural:</strong> todos los híbridos de{' '}
                <span className="italic">{genusData.genero}</span> pasarán a mostrarse bajo{' '}
                <span className="font-semibold italic">{cleanTarget}</span> en el diagrama y en la
                tabla de cruces.
              </div>
            </div>
          )}

          {/* Clasificación jerárquica */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 text-xs font-semibold text-slate-800">
              Ubicación taxonómica en el diagrama (Chase et al., 2015 / RHS)
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Subfamilia
                <select
                  value={subfamilia}
                  onChange={(e) =>
                    handleSubfamiliaChange(
                      e.target.value as 'Epidendroideae' | 'Cypripedioideae'
                    )
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Epidendroideae">Epidendroideae</option>
                  <option value="Cypripedioideae">Cypripedioideae</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Tribu
                <select
                  value={tribu}
                  onChange={(e) => handleTribuChange(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {availableTribes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              {!convergencia ? (
                <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 sm:col-span-2">
                  Subtribu
                  <select
                    value={availableSubtribes.includes(subtribu) ? subtribu : availableSubtribes[0]}
                    onChange={(e) => setSubtribu(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {availableSubtribes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                    Subtribu parental 1
                    <select
                      value={parentalSub1}
                      onChange={(e) => setParentalSub1(e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {CONVERGENCE_SUBTRIBES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                    Subtribu parental 2
                    <select
                      value={parentalSub2}
                      onChange={(e) => setParentalSub2(e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {CONVERGENCE_SUBTRIBES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>

            {subfamilia === 'Epidendroideae' && (
              <label className="mt-3.5 inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={convergencia}
                  onChange={(e) => setConvergencia(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                Cruce intersubtribal (burbuja bicolor en zona de convergencia)
              </label>
            )}

            {invalidConvergence && (
              <p className="mt-2 text-xs font-medium text-red-700">
                Selecciona dos subtribus parentales distintas para una zona de convergencia.
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Pie de acciones */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div>
              {genusData.hasTaxonomyOverride && genusData.taxonomyOverrideId && onRevert && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRevert}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar taxonomía original
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!isValid || saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving
                  ? 'Actualizando...'
                  : isMerge
                    ? 'Confirmar fusión y actualizar gráfico'
                    : 'Guardar taxonomía y actualizar gráfico'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
