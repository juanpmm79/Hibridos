import React, { useEffect, useMemo, useState } from 'react';
import { Download, Image as ImageIcon, Search, Trash2, X } from 'lucide-react';
import { SUBTRIBE_COLORS } from '../data/taxonomyValidation';
import { LinkedGenusData } from '../types/orchid';

interface GenusDetailModalProps {
  genusData: LinkedGenusData | null;
  exportingPng: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
  onDeleteCloudHybrid?: (cloudId: string) => Promise<void>;
}

export const GenusDetailModal: React.FC<GenusDetailModalProps> = ({
  genusData,
  exportingPng,
  isAdmin = false,
  onClose,
  onExportSvg,
  onExportPng,
  onDeleteCloudHybrid,
}) => {
  const [query, setQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setQuery('');
    setYearFilter('ALL');
    setConfirmDeleteId(null);
    setDeleteError(null);
  }, [genusData?.genero]);

  useEffect(() => {
    if (!genusData) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [genusData, onClose]);

  const availableYears = useMemo(() => {
    if (!genusData) return [];
    const years = genusData.linkedHybrids
      .map((h) => h.year)
      .filter((y): y is number => y !== null);
    return Array.from(new Set(years)).sort((a, b) => b - a);
  }, [genusData]);

  const filteredHybrids = useMemo(() => {
    if (!genusData) return [];
    const q = query.trim().toLowerCase();
    return genusData.linkedHybrids.filter((h) => {
      if (yearFilter !== 'ALL' && String(h.year ?? '') !== yearFilter) return false;
      if (!q) return true;
      return (
        h.grexName.toLowerCase().includes(q) ||
        h.seedParent.toLowerCase().includes(q) ||
        h.pollenParent.toLowerCase().includes(q) ||
        h.crossFormula.toLowerCase().includes(q) ||
        h.registrant.toLowerCase().includes(q) ||
        h.observations.toLowerCase().includes(q) ||
        String(h.year ?? '').includes(q)
      );
    });
  }, [genusData, query, yearFilter]);

  const handleConfirmDelete = async (cloudId: string) => {
    if (!onDeleteCloudHybrid) return;
    setDeleteError(null);
    setDeletingId(cloudId);
    try {
      await onDeleteCloudHybrid(cloudId);
      setConfirmDeleteId(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'No se pudo eliminar el registro en línea.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  if (!genusData) return null;

  const primarySwatchColor = genusData.subtribusParentales
    ? SUBTRIBE_COLORS[genusData.subtribusParentales[0]]?.fill ?? '#009E73'
    : genusData.subfamilia === 'Cypripedioideae'
      ? SUBTRIBE_COLORS['Sin subtribu (Cyp.)'].fill
      : genusData.subtribu === 'Sin subtribu'
        ? SUBTRIBE_COLORS['Sin subtribu (Epi.)'].fill
        : SUBTRIBE_COLORS[genusData.subtribu]?.fill ?? '#475569';

  const secondarySwatchColor = genusData.subtribusParentales
    ? SUBTRIBE_COLORS[genusData.subtribusParentales[1]]?.fill ?? '#E69F00'
    : null;

  const cloudCountInGenus = genusData.linkedHybrids.filter((h) => h.isCloud).length;
  const showAdminActions = isAdmin && Boolean(onDeleteCloudHybrid) && cloudCountInGenus > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="genus-modal-title"
      >
        {/* Encabezado taxonómico completo */}
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                {secondarySwatchColor ? (
                  <span
                    className="inline-flex h-5 w-5 shrink-0 overflow-hidden rounded-full border border-slate-400"
                    aria-hidden="true"
                  >
                    <span className="h-full w-1/2" style={{ backgroundColor: primarySwatchColor }} />
                    <span className="h-full w-1/2" style={{ backgroundColor: secondarySwatchColor }} />
                  </span>
                ) : (
                  <span
                    className="inline-block h-4 w-4 shrink-0 rounded-xs border border-slate-300"
                    style={{ backgroundColor: primarySwatchColor }}
                    aria-hidden="true"
                  />
                )}
                <h2
                  id="genus-modal-title"
                  className="text-2xl font-bold italic tracking-tight text-slate-900"
                >
                  {genusData.genero}
                </h2>
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-700">
                  {genusData.displayCount}{' '}
                  {genusData.displayCount === 1 ? 'híbrido' : 'híbridos'}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  ({genusData.participationPct.toFixed(1)}% del total)
                </span>
              </div>

              <dl className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <div className="flex items-center gap-1">
                  <dt className="text-slate-400">Subfamilia:</dt>
                  <dd className="font-semibold text-slate-900">{genusData.subfamilia}</dd>
                </div>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <div className="flex items-center gap-1">
                  <dt className="text-slate-400">Tribu:</dt>
                  <dd className="font-semibold text-slate-900">{genusData.tribu}</dd>
                </div>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <div className="flex items-center gap-1">
                  <dt className="text-slate-400">Subtribu:</dt>
                  <dd className="font-semibold text-slate-900">{genusData.subtribu}</dd>
                </div>
                {genusData.convergencia && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <div className="font-semibold text-amber-700">
                      Zona de convergencia intersubtribal
                    </div>
                  </>
                )}
              </dl>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              Volver a vista general
            </button>
          </div>
        </div>

        {/* Barra de búsqueda interna, filtro de año y exportación de gráfico */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3">
          <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre del grex o especie/híbrido parental..."
                className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filtrar por año de registro"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">
                Todos los años ({availableYears.length})
              </option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportSvg}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar SVG
            </button>
            <button
              type="button"
              disabled={exportingPng}
              onClick={onExportPng}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {exportingPng ? 'Exportando...' : 'Exportar PNG (3×)'}
            </button>
          </div>
        </div>

        {/* Tabla estructurada de cruces */}
        <div className="flex-1 overflow-auto px-6 py-4">
          {deleteError && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {deleteError}
            </div>
          )}

          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Mostrando{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {filteredHybrids.length}
              </strong>{' '}
              de{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {genusData.linkedHybrids.length}
              </strong>{' '}
              registros vinculados en <span className="italic">{genusData.genero}</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {genusData.isCustomGenus
                ? `Género incorporado en línea: ${genusData.linkedHybrids.length}`
                : cloudCountInGenus > 0
                  ? `Base RHS: ${genusData.hibridos} + ${cloudCountInGenus} en línea`
                  : `Coincidencia exacta RHS: ${genusData.linkedHybrids.length} / ${genusData.hibridos}`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Nombre del Grex
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Fórmula de Cruce (Parental 1 × Parental 2)
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Año de registro
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Registrante / Observaciones
                  </th>
                  {showAdminActions && (
                    <th scope="col" className="w-32 px-3 py-3 text-right">
                      Edición
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredHybrids.length === 0 ? (
                  <tr>
                    <td
                      colSpan={showAdminActions ? 5 : 4}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No se encontraron híbridos que coincidan con “{query}”.
                    </td>
                  </tr>
                ) : (
                  filteredHybrids.map((hybrid) => (
                    <tr key={hybrid.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <span className="italic text-slate-500">{hybrid.genus}</span>{' '}
                        <span>{hybrid.grexName}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <span className="font-medium text-slate-800">{hybrid.seedParent}</span>
                        <span className="mx-1.5 font-semibold text-blue-700">×</span>
                        <span className="font-medium text-slate-800">{hybrid.pollenParent}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-800">
                        {hybrid.year ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-800">{hybrid.registrant}</span>
                          {hybrid.isCloud && (
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                              · Añadido en línea
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-slate-500">{hybrid.observations}</div>
                      </td>
                      {showAdminActions && (
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          {hybrid.isCloud && hybrid.cloudId ? (
                            confirmDeleteId === hybrid.cloudId ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingId === hybrid.cloudId}
                                  onClick={() => handleConfirmDelete(hybrid.cloudId!)}
                                  className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  {deletingId === hybrid.cloudId ? '...' : 'Confirmar'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === hybrid.cloudId}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(hybrid.cloudId!)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3 w-3" />
                                Eliminar
                              </button>
                            )
                          ) : (
                            <span className="text-[11px] text-slate-400">Base</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
