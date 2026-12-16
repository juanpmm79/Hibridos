import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Search, X } from 'lucide-react';
import { HybridRecord, LinkedGenusData } from '../types/orchid';

export type SearchScope = 'ALL' | 'GREX' | 'PARENTS';

interface HomeNameSearchProps {
  query: string;
  scope: SearchScope;
  allHybrids: HybridRecord[];
  generaMap: Map<string, LinkedGenusData>;
  isAdmin?: boolean;
  onQueryChange: (next: string) => void;
  onScopeChange: (next: SearchScope) => void;
  onSelectGenus: (genus: string) => void;
  onEditHybrid?: (hybrid: HybridRecord) => void;
}

export function normalizeBotanicalText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function tokenizeSearchQuery(query: string): string[] {
  return normalizeBotanicalText(query)
    .split(/[\s×]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t !== 'x');
}

export function filterHybridsByName(
  allHybrids: HybridRecord[],
  query: string,
  scope: SearchScope
): HybridRecord[] {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return [];

  return allHybrids.filter((h) => {
    const grexText = normalizeBotanicalText(`${h.genus} ${h.grexName}`);
    const parentsText = normalizeBotanicalText(`${h.seedParent} ${h.pollenParent}`);

    if (scope === 'GREX') {
      return tokens.every((tok) => grexText.includes(tok));
    }
    if (scope === 'PARENTS') {
      return tokens.every((tok) => parentsText.includes(tok));
    }
    const combined = `${grexText} ${parentsText}`;
    return tokens.every((tok) => combined.includes(tok));
  });
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HighlightedText: React.FC<{ text: string; tokens: string[] }> = ({ text, tokens }) => {
  if (tokens.length === 0 || !text) return <>{text}</>;
  const sorted = Array.from(new Set(tokens)).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${sorted.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, idx) => {
        const normPart = normalizeBotanicalText(part);
        const isMatch = sorted.some((tok) => normPart === tok);
        return isMatch ? (
          <mark key={idx} className="rounded-xs bg-blue-100 px-0.5 text-slate-900">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
};

const MAX_VISIBLE_RESULTS = 100;

export const HomeNameSearch: React.FC<HomeNameSearchProps> = ({
  query,
  scope,
  allHybrids,
  generaMap,
  isAdmin = false,
  onQueryChange,
  onScopeChange,
  onSelectGenus,
  onEditHybrid,
}) => {
  const [resultsCollapsed, setResultsCollapsed] = useState(false);

  const tokens = useMemo(() => tokenizeSearchQuery(query), [query]);
  const hasActiveSearch = tokens.length > 0;

  const matchedHybrids = useMemo(
    () => filterHybridsByName(allHybrids, query, scope),
    [allHybrids, query, scope]
  );

  const matchedGeneraCount = useMemo(() => {
    const set = new Set<string>();
    for (const h of matchedHybrids) set.add(h.genus);
    return set.size;
  }, [matchedHybrids]);

  const visibleResults = matchedHybrids.slice(0, MAX_VISIBLE_RESULTS);

  const getMatchContext = (h: HybridRecord): string => {
    const inGrex = tokens.some((tok) =>
      normalizeBotanicalText(`${h.genus} ${h.grexName}`).includes(tok)
    );
    const inSeed = tokens.some((tok) => normalizeBotanicalText(h.seedParent).includes(tok));
    const inPollen = tokens.some((tok) => normalizeBotanicalText(h.pollenParent).includes(tok));

    const parts: string[] = [];
    if (inGrex) parts.push('Grex');
    if (inSeed && inPollen) parts.push('Ambos padres');
    else if (inSeed) parts.push('Parental 1');
    else if (inPollen) parts.push('Parental 2');
    return parts.join(' · ');
  };

  return (
    <section
      aria-label="Buscador de nombres de híbridos y parentales"
      className="mb-3 rounded-lg border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 sm:px-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setResultsCollapsed(false);
            }}
            placeholder="Buscar por nombre del grex (género o epíteto) o por padres (género o epíteto)..."
            aria-label="Buscar híbridos por género, epíteto del grex o parentales"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Filtros de alcance de búsqueda (controles segmentados interactivos) */}
        <div
          className="flex items-center gap-1 rounded-md bg-slate-100 p-1 shrink-0"
          role="group"
          aria-label="Ámbito de búsqueda"
        >
          {(
            [
              { key: 'ALL', label: 'Grex y padres' },
              { key: 'GREX', label: 'Solo grex' },
              { key: 'PARENTS', label: 'Solo padres' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onScopeChange(item.key)}
              className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                scope === item.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {hasActiveSearch && (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {matchedHybrids.length}{' '}
              {matchedHybrids.length === 1 ? 'resultado' : 'resultados'}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-600">
              {matchedGeneraCount} {matchedGeneraCount === 1 ? 'género' : 'géneros'}
            </span>
            <button
              type="button"
              onClick={() => setResultsCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {resultsCollapsed ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Mostrar lista
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Ocultar lista
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Panel de resultados desplegado al buscar */}
      {hasActiveSearch && !resultsCollapsed && (
        <div className="border-t border-slate-200 bg-slate-50/50">
          {matchedHybrids.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-slate-500">
              No se encontraron híbridos que coincidan con “{query.trim()}” en{' '}
              {scope === 'GREX'
                ? 'nombres del grex'
                : scope === 'PARENTS'
                  ? 'parentales'
                  : 'nombres del grex ni parentales'}
              .
            </div>
          ) : (
            <>
              <div className="max-h-[300px] overflow-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">
                        Nombre del Grex (Género + Epíteto)
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Padres (Parental 1 × Parental 2)
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right">
                        Año
                      </th>
                      <th scope="col" className="px-3 py-2.5">
                        Subtribu / Coincidencia
                      </th>
                      <th scope="col" className="w-32 px-3 py-2.5 text-right">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {visibleResults.map((h) => {
                      const genusInfo = generaMap.get(h.genus);
                      const matchContext = getMatchContext(h);
                      return (
                        <tr
                          key={h.id}
                          onClick={() => onSelectGenus(h.genus)}
                          className="cursor-pointer transition-colors hover:bg-blue-50/40"
                        >
                          <td className="px-4 py-2.5 text-sm font-medium text-slate-900">
                            <span className="italic text-slate-600">
                              <HighlightedText text={h.genus} tokens={tokens} />
                            </span>{' '}
                            <span>
                              <HighlightedText text={h.grexName} tokens={tokens} />
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            <span className="font-medium text-slate-800">
                              <HighlightedText text={h.seedParent} tokens={tokens} />
                            </span>
                            <span className="mx-1.5 font-semibold text-blue-700">×</span>
                            <span className="font-medium text-slate-800">
                              <HighlightedText text={h.pollenParent} tokens={tokens} />
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-800">
                            {h.year ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            <div className="font-medium text-slate-800">
                              {genusInfo?.subtribu ?? '—'}
                            </div>
                            {matchContext && (
                              <div className="text-[11px] text-blue-700">{matchContext}</div>
                            )}
                          </td>
                          <td
                            className="whitespace-nowrap px-3 py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectGenus(h.genus)}
                                className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                              >
                                Ver género
                              </button>
                              {isAdmin && onEditHybrid && (
                                <button
                                  type="button"
                                  onClick={() => onEditHybrid(h)}
                                  title="Editar híbrido"
                                  className="inline-flex items-center rounded border border-slate-200 bg-white p-1 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
                <span>
                  {matchedHybrids.length > MAX_VISIBLE_RESULTS
                    ? `Mostrando los primeros ${MAX_VISIBLE_RESULTS} de ${matchedHybrids.length} resultados. Los ${matchedGeneraCount} géneros coincidentes aparecen resaltados en el diagrama.`
                    : `Los ${matchedGeneraCount} ${matchedGeneraCount === 1 ? 'género coincidente aparece resaltado' : 'géneros coincidentes aparecen resaltados'} en el diagrama inferior.`}
                </span>
                <button
                  type="button"
                  onClick={() => onQueryChange('')}
                  className="font-semibold text-blue-700 hover:text-blue-800"
                >
                  Limpiar búsqueda
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
