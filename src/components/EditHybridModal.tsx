import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
  CONVERGENCE_SUBTRIBES,
  SUBTRIBES_BY_TRIBE,
  TRIBES_BY_SUBFAMILY,
} from '../data/taxonomyOptions';
import {
  CloudHybridInput,
  CustomGenusInput,
  HybridRecord,
  LinkedGenusData,
} from '../types/orchid';

interface EditHybridModalProps {
  hybrid: HybridRecord | null;
  generaMap: Map<string, LinkedGenusData>;
  onClose: () => void;
  onSave: (payload: {
    hybrid: HybridRecord;
    updatedData: CloudHybridInput;
    newGenus?: CustomGenusInput | null;
  }) => Promise<void>;
  onDelete: (hybrid: HybridRecord) => Promise<void>;
  onRevertBase?: (baseId: number) => Promise<void>;
}

function normalizeSpace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export const EditHybridModal: React.FC<EditHybridModalProps> = ({
  hybrid,
  generaMap,
  onClose,
  onSave,
  onDelete,
  onRevertBase,
}) => {
  const [genus, setGenus] = useState('');
  const [grexName, setGrexName] = useState('');
  const [seedParent, setSeedParent] = useState('');
  const [pollenParent, setPollenParent] = useState('');
  const [year, setYear] = useState<number>(2026);
  const [registrant, setRegistrant] = useState('Ecuagenera');
  const [observations, setObservations] = useState('');

  // Clasificación si el administrador asigna un género grex completamente nuevo
  const [subfamilia, setSubfamilia] = useState<'Epidendroideae' | 'Cypripedioideae'>(
    'Epidendroideae'
  );
  const [tribu, setTribu] = useState('Epidendreae');
  const [subtribu, setSubtribu] = useState('Laeliinae');
  const [convergencia, setConvergencia] = useState(false);
  const [parentalSub1, setParentalSub1] = useState('Oncidiinae');
  const [parentalSub2, setParentalSub2] = useState('Maxillariinae');

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!hybrid) return;
    setGenus(hybrid.genus);
    setGrexName(hybrid.grexName);
    setSeedParent(hybrid.seedParent);
    setPollenParent(hybrid.pollenParent);
    setYear(hybrid.year ?? 2026);
    setRegistrant(hybrid.registrant || 'Ecuagenera');
    setObservations(hybrid.observations || '');
    setSubfamilia('Epidendroideae');
    setTribu('Epidendreae');
    setSubtribu('Laeliinae');
    setConvergencia(false);
    setParentalSub1('Oncidiinae');
    setParentalSub2('Maxillariinae');
    setConfirmDelete(false);
    setErrorMsg(null);
  }, [hybrid]);

  useEffect(() => {
    if (!hybrid) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hybrid, saving, onClose]);

  const sortedGenera = useMemo(
    () => Array.from(generaMap.keys()).sort((a, b) => a.localeCompare(b)),
    [generaMap]
  );

  const canonicalLookup = useMemo(() => {
    const map = new Map<string, string>();
    generaMap.forEach((_, key) => map.set(key.toLowerCase(), key));
    return map;
  }, [generaMap]);

  if (!hybrid) return null;

  const cleanGenus = normalizeSpace(genus);
  const canonicalGenus = canonicalLookup.get(cleanGenus.toLowerCase()) ?? cleanGenus;
  const isNewGenus = cleanGenus.length >= 2 && !canonicalLookup.has(cleanGenus.toLowerCase());

  const availableTribes = TRIBES_BY_SUBFAMILY[subfamilia];
  const availableSubtribes = SUBTRIBES_BY_TRIBE[tribu] ?? ['Sin subtribu'];

  const handleSubfamiliaChange = (next: 'Epidendroideae' | 'Cypripedioideae') => {
    setSubfamilia(next);
    const nextTribes = TRIBES_BY_SUBFAMILY[next];
    const nextTribu = nextTribes.includes(tribu) ? tribu : nextTribes[0];
    setTribu(nextTribu);
    const nextSubs = SUBTRIBES_BY_TRIBE[nextTribu] ?? ['Sin subtribu'];
    setSubtribu(nextSubs[0]);
    if (next === 'Cypripedioideae') setConvergencia(false);
  };

  const handleTribuChange = (nextTribu: string) => {
    setTribu(nextTribu);
    const nextSubs = SUBTRIBES_BY_TRIBE[nextTribu] ?? ['Sin subtribu'];
    if (!nextSubs.includes(subtribu)) {
      setSubtribu(nextSubs[0]);
    }
  };

  const cleanGrex = normalizeSpace(grexName);
  const cleanSeed = normalizeSpace(seedParent);
  const cleanPollen = normalizeSpace(pollenParent);
  const cleanReg = normalizeSpace(registrant);
  const cleanObs = normalizeSpace(observations);
  const isValidYear = Number.isInteger(year) && year >= 1990 && year <= 2100;
  const invalidConv = isNewGenus && convergencia && parentalSub1 === parentalSub2;

  const isFormValid =
    canonicalGenus.length >= 2 &&
    canonicalGenus.length <= 80 &&
    cleanGrex.length >= 1 &&
    cleanGrex.length <= 120 &&
    cleanSeed.length >= 1 &&
    cleanSeed.length <= 160 &&
    cleanPollen.length >= 1 &&
    cleanPollen.length <= 160 &&
    cleanReg.length >= 1 &&
    cleanReg.length <= 80 &&
    cleanObs.length <= 240 &&
    isValidYear &&
    !invalidConv;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      let newGenusPayload: CustomGenusInput | null = null;
      if (isNewGenus) {
        newGenusPayload = convergencia
          ? {
              genero: canonicalGenus,
              subfamilia,
              tribu,
              subtribu: `${parentalSub1} × ${parentalSub2}`,
              convergencia: true,
              subtribusParentales: [parentalSub1, parentalSub2],
            }
          : {
              genero: canonicalGenus,
              subfamilia,
              tribu,
              subtribu,
              convergencia: false,
            };
      }

      await onSave({
        hybrid,
        updatedData: {
          genus: canonicalGenus,
          grexName: cleanGrex,
          seedParent: cleanSeed,
          pollenParent: cleanPollen,
          year,
          registrant: cleanReg,
          observations: cleanObs,
        },
        newGenus: newGenusPayload,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios del híbrido.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      await onDelete(hybrid);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = async () => {
    if (!onRevertBase || !hybrid.baseId || saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      await onRevertBase(hybrid.baseId);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo restaurar el registro original.'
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
        aria-labelledby="edit-hybrid-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h2
              id="edit-hybrid-modal-title"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              Editar híbrido
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {hybrid.isCloud
                ? 'Registro incorporado en línea'
                : `Registro histórico base #${hybrid.baseId ?? hybrid.id}`}
              {hybrid.isEdited && !hybrid.isCloud && ' · Con corrección manual activa'}
              {hybrid.isDeleted && ' · Oculto del catálogo público'}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Género grex
              </label>
              <input
                type="text"
                list="ecuagenera-genera-datalist"
                value={genus}
                onChange={(e) => setGenus(e.target.value)}
                maxLength={80}
                required
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm italic text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <datalist id="ecuagenera-genera-datalist">
                {sortedGenera.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nombre del Grex
              </label>
              <input
                type="text"
                value={grexName}
                onChange={(e) => setGrexName(e.target.value)}
                maxLength={120}
                required
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {isNewGenus && (
            <div className="rounded-md border border-amber-300 bg-amber-50/70 p-3.5 text-xs">
              <div className="flex items-start gap-2 font-semibold text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  “<span className="italic">{canonicalGenus}</span>” es un género grex nuevo en el
                  atlas. Asigna su clasificación taxonómica:
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-700">
                  Subfamilia
                  <select
                    value={subfamilia}
                    onChange={(e) =>
                      handleSubfamiliaChange(
                        e.target.value as 'Epidendroideae' | 'Cypripedioideae'
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    <option value="Epidendroideae">Epidendroideae</option>
                    <option value="Cypripedioideae">Cypripedioideae</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-700">
                  Tribu
                  <select
                    value={tribu}
                    onChange={(e) => handleTribuChange(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    {availableTribes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                {!convergencia ? (
                  <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-700">
                    Subtribu
                    <select
                      value={subtribu}
                      onChange={(e) => setSubtribu(e.target.value)}
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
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
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-700">
                      Subtribu parental 1
                      <select
                        value={parentalSub1}
                        onChange={(e) => setParentalSub1(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                      >
                        {CONVERGENCE_SUBTRIBES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-700">
                      Subtribu parental 2
                      <select
                        value={parentalSub2}
                        onChange={(e) => setParentalSub2(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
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

                {subfamilia === 'Epidendroideae' && (
                  <label className="inline-flex items-center gap-1.5 pb-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={convergencia}
                      onChange={(e) => setConvergencia(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    Cruce intersubtribal
                  </label>
                )}
              </div>
              {invalidConv && (
                <p className="mt-1.5 text-[11px] font-medium text-red-700">
                  Selecciona dos subtribus parentales distintas.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Parental 1 (Semilla)
              </label>
              <input
                type="text"
                value={seedParent}
                onChange={(e) => setSeedParent(e.target.value)}
                maxLength={160}
                required
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Parental 2 (Polen)
              </label>
              <input
                type="text"
                value={pollenParent}
                onChange={(e) => setPollenParent(e.target.value)}
                maxLength={160}
                required
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Año de registro
              </label>
              <input
                type="number"
                min={1990}
                max={2100}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                required
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Registrante
              </label>
              <input
                type="text"
                value={registrant}
                onChange={(e) => setRegistrant(e.target.value)}
                maxLength={80}
                required
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Observaciones / Notas RHS
            </label>
            <textarea
              rows={2}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              maxLength={240}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Barra inferior de acciones */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {!hybrid.isDeleted ? (
                confirmDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmDelete}
                      className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Confirmar eliminación
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {hybrid.isCloud ? 'Eliminar registro' : 'Ocultar del catálogo'}
                  </button>
                )
              ) : null}

              {!hybrid.isCloud && hybrid.isEdited && hybrid.baseId && onRevertBase && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRevert}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar original RHS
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
                disabled={!isFormValid || saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving
                  ? 'Guardando...'
                  : hybrid.isDeleted
                    ? 'Guardar y restaurar al catálogo'
                    : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
