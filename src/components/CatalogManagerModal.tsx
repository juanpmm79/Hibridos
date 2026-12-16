import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, RotateCcw, Search, Settings2, X } from 'lucide-react';
import {
  HybridRecord,
  LinkedGenusData,
  TaxonomyOverrideRecord,
} from '../types/orchid';

interface CatalogManagerModalProps {
  isOpen: boolean;
  allHybrids: HybridRecord[];
  deletedBaseHybrids: HybridRecord[];
  generaMap: Map<string, LinkedGenusData>;
  taxonomyOverrides: TaxonomyOverrideRecord[];
  onClose: () => void;
  onEditHybrid: (hybrid: HybridRecord) => void;
  onEditGenusTaxonomy: (genusData: LinkedGenusData) => void;
  onRevertBaseHybrid: (baseId: number) => Promise<void>;
  onRevertTaxonomyOverride: (overrideId: string) => Promise<void>;
}

type ActiveTab = 'hybrids' | 'genera';
type HybridStatusFilter = 'ALL' | 'EDITED' | 'CLOUD' | 'DELETED';

const MAX_RENDERED_ROWS = 80;

export const CatalogManagerModal: React.FC<CatalogManagerModalProps> = ({
  isOpen,
  allHybrids,
  deletedBaseHybrids,
  generaMap,
  taxonomyOverrides,
  onClose,
  onEditHybrid,
  onEditGenusTaxonomy,
  onRevertBaseHybrid,
  onRevertTaxonomyOverride,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('hybrids');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HybridStatusFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const editedCount = useMemo(
    () => allHybrids.filter((h) => h.isEdited && !h.isCloud).length,
    [allHybrids]
  );
  const cloudCount = useMemo(
    () => allHybrids.filter((h) => h.isCloud).length,
    [allHybrids]
  );

  const filteredHybrids = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source =
      statusFilter === 'DELETED'
        ? deletedBaseHybrids
        : statusFilter === 'EDITED'
          ? allHybrids.filter((h) => h.isEdited && !h.isCloud)
          : statusFilter === 'CLOUD'
            ? allHybrids.filter((h) => h.isCloud)
            : allHybrids;

    if (!q) return source;
    return source.filter((h) => {
      const fullName = `${h.genus} ${h.grexName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        h.seedParent.toLowerCase().includes(q) ||
        h.pollenParent.toLowerCase().includes(q) ||
        h.registrant.toLowerCase().includes(q) ||
        h.observations.toLowerCase().includes(q) ||
        String(h.year ?? '').includes(q)
      );
    });
  }, [allHybrids, deletedBaseHybrids, searchQuery, statusFilter]);

  const sortedGenera = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = Array.from(generaMap.values()).sort(
      (a, b) => b.displayCount - a.displayCount || a.genero.localeCompare(b.genero)
    );
    if (!q) return list;
    return list.filter(
      (g) =>
        g.genero.toLowerCase().includes(q) ||
        g.subfamilia.toLowerCase().includes(q) ||
        g.tribu.toLowerCase().includes(q) ||
        g.subtribu.toLowerCase().includes(q) ||
        (g.renamedFrom && g.renamedFrom.toLowerCase().includes(q)) ||
        (g.mergedFrom && g.mergedFrom.some((s) => s.toLowerCase().includes(q)))
    );
  }, [generaMap, searchQuery]);

  const handleRestoreHybrid = async (baseId: number) => {
    setErrorMsg(null);
    setBusyId(`base_${baseId}`);
    try {
      await onRevertBaseHybrid(baseId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo restaurar el híbrido.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreTaxonomy = async (overrideId: string) => {
    setErrorMsg(null);
    setBusyId(overrideId);
    try {
      await onRevertTaxonomyOverride(overrideId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo restaurar la taxonomía original.'
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!isOpen) return null;

  const visibleHybrids = filteredHybrids.slice(0, MAX_RENDERED_ROWS);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-manager-title"
      >
        {/* Encabezado */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h2
              id="catalog-manager-title"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              Buscador global y gestión taxonómica
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Corrige cualquier híbrido (histórico o en línea) o actualiza la taxonomía, nombre o
              fusión de cualquier género grex.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <X className="h-3.5 w-3.5" />
            Cerrar
          </button>
        </div>

        {/* Pestañas interactivas y barra de búsqueda */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('hybrids')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'hybrids'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Híbridos ({allHybrids.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('genera')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'genera'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Géneros y Taxonomía ({generaMap.size})
            </button>
          </div>

          <div className="relative min-w-[260px] flex-1 max-w-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'hybrids'
                  ? 'Buscar por género, grex, parental o año en todo el catálogo...'
                  : 'Buscar por género, subfamilia, tribu o subtribu...'
              }
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-auto px-6 py-4">
          {errorMsg && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {activeTab === 'hybrids' ? (
            <div className="space-y-3">
              {/* Filtros funcionales por origen/estado */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
                  {(
                    [
                      { key: 'ALL', label: `Todos (${allHybrids.length})` },
                      { key: 'EDITED', label: `Editados (${editedCount})` },
                      { key: 'CLOUD', label: `En línea (${cloudCount})` },
                      { key: 'DELETED', label: `Ocultos (${deletedBaseHybrids.length})` },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setStatusFilter(item.key)}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        statusFilter === item.key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <span className="font-mono text-xs tabular-nums text-slate-500">
                  Mostrando {visibleHybrids.length} de {filteredHybrids.length} resultados
                </span>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Híbrido (Género + Grex)</th>
                      <th className="px-3.5 py-2.5">Parental 1 × Parental 2</th>
                      <th className="px-3.5 py-2.5 text-right">Año</th>
                      <th className="px-3.5 py-2.5">Origen / Notas</th>
                      <th className="w-36 px-3.5 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {visibleHybrids.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                          No se encontraron híbridos para los filtros actuales.
                        </td>
                      </tr>
                    ) : (
                      visibleHybrids.map((h) => (
                        <tr key={h.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 text-sm font-medium text-slate-900">
                            <span className="italic text-slate-600">{h.genus}</span>{' '}
                            <span>{h.grexName}</span>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            <span>{h.seedParent}</span>
                            <span className="mx-1.5 font-semibold text-blue-700">×</span>
                            <span>{h.pollenParent}</span>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-800">
                            {h.year ?? '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            <span className="font-semibold text-slate-800">{h.registrant}</span>
                            {h.isCloud && (
                              <span className="ml-1.5 font-mono text-[10px] font-semibold uppercase text-blue-700">
                                · En línea
                              </span>
                            )}
                            {h.isEdited && !h.isCloud && !h.isDeleted && (
                              <span className="ml-1.5 font-mono text-[10px] font-semibold uppercase text-amber-700">
                                · Editado
                              </span>
                            )}
                            {h.isDeleted && (
                              <span className="ml-1.5 font-mono text-[10px] font-semibold uppercase text-red-700">
                                · Oculto
                              </span>
                            )}
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                              {h.observations}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {h.isDeleted && h.baseId ? (
                                <button
                                  type="button"
                                  disabled={busyId === `base_${h.baseId}`}
                                  onClick={() => handleRestoreHybrid(h.baseId!)}
                                  className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Restaurar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onEditHybrid(h)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Editar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredHybrids.length > MAX_RENDERED_ROWS && (
                <p className="text-center text-xs text-slate-500">
                  Mostrando los primeros {MAX_RENDERED_ROWS} de {filteredHybrids.length} registros.
                  Escribe en el buscador para encontrar un híbrido específico al instante.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Lista de cambios taxonómicos activos (incluye fusiones/renombramientos) */}
              {taxonomyOverrides.length > 0 && (
                <div className="rounded-md border border-blue-200 bg-blue-50/50 p-4">
                  <div className="mb-2 text-xs font-bold text-slate-900">
                    Actualizaciones taxonómicas activas ({taxonomyOverrides.length})
                  </div>
                  <div className="divide-y divide-blue-100">
                    {taxonomyOverrides.map((ov) => {
                      const isRenameOrMerge =
                        ov.sourceGenero.toLowerCase() !== ov.targetGenero.toLowerCase();
                      return (
                        <div
                          key={ov.overrideId}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="text-slate-700">
                            <span className="font-semibold italic text-slate-900">
                              {ov.sourceGenero}
                            </span>
                            {isRenameOrMerge && (
                              <>
                                {' → '}
                                <span className="font-semibold italic text-blue-800">
                                  {ov.targetGenero}
                                </span>
                              </>
                            )}
                            <span className="mx-2 text-slate-300">·</span>
                            <span>
                              {ov.subfamilia} / {ov.tribu} / {ov.subtribu}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === ov.overrideId}
                            onClick={() => handleRestoreTaxonomy(ov.overrideId)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restaurar original
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Género grex</th>
                      <th className="px-3.5 py-2.5">Subfamilia</th>
                      <th className="px-3.5 py-2.5">Tribu</th>
                      <th className="px-3.5 py-2.5">Subtribu</th>
                      <th className="px-3.5 py-2.5 text-right">Híbridos</th>
                      <th className="w-40 px-3.5 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {sortedGenera.map((g) => (
                      <tr key={g.genero} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 text-sm font-semibold italic text-slate-900">
                          {g.genero}
                          {g.hasTaxonomyOverride && (
                            <span className="ml-2 font-mono text-[10px] font-semibold not-italic uppercase text-blue-700">
                              · Actualizado
                            </span>
                          )}
                          {g.mergedFrom && g.mergedFrom.length > 0 && (
                            <div className="mt-0.5 text-[11px] font-normal not-italic text-slate-500">
                              Incluye: <span className="italic">{g.mergedFrom.join(', ')}</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">{g.subfamilia}</td>
                        <td className="px-3.5 py-2.5 text-slate-700">{g.tribu}</td>
                        <td className="px-3.5 py-2.5 text-slate-700">
                          {g.subtribu}
                          {g.convergencia && (
                            <span className="ml-1.5 text-[11px] font-medium text-amber-700">
                              · Convergencia
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {g.displayCount}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onEditGenusTaxonomy(g)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Settings2 className="h-3 w-3" />
                            Editar taxonomía
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
