import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Globe,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CloudHybridInput,
  CustomGenusInput,
  HybridRecord,
  LinkedGenusData,
} from '../types/orchid';

const GOOGLE_SITES_URL = 'https://sites.google.com/view/hibridos-ecuagenera/home';

const TRIBES_BY_SUBFAMILY: Record<'Epidendroideae' | 'Cypripedioideae', string[]> = {
  Epidendroideae: [
    'Epidendreae',
    'Cymbidieae',
    'Malaxideae',
    'Vandeae',
    'Sobralieae',
    'Collabieae',
  ],
  Cypripedioideae: ['Sin tribu'],
};

const SUBTRIBES_BY_TRIBE: Record<string, string[]> = {
  Epidendreae: ['Laeliinae', 'Pleurothallidinae', 'Chysinae'],
  Cymbidieae: [
    'Oncidiinae',
    'Maxillariinae',
    'Stanhopeinae',
    'Zygopetalinae',
    'Cymbidiinae',
    'Catasetinae',
    'Cyrtopodiinae',
    'Coeliopsidinae',
  ],
  Malaxideae: ['Dendrobiinae'],
  Vandeae: ['Aeridinae', 'Angraecinae'],
  Sobralieae: ['Sin subtribu'],
  Collabieae: ['Sin subtribu'],
  'Sin tribu': ['Sin subtribu'],
};

const CONVERGENCE_SUBTRIBES = [
  'Oncidiinae',
  'Maxillariinae',
  'Stanhopeinae',
  'Coeliopsidinae',
  'Cyrtopodiinae',
  'Laeliinae',
  'Pleurothallidinae',
  'Zygopetalinae',
  'Cymbidiinae',
  'Catasetinae',
  'Dendrobiinae',
  'Aeridinae',
  'Angraecinae',
  'Chysinae',
];

interface StagedHybridRow {
  localId: string;
  genus: string;
  grexName: string;
  seedParent: string;
  pollenParent: string;
  year: number;
  hasExplicitYear: boolean;
}

interface NewGenusDraft {
  subfamilia: 'Epidendroideae' | 'Cypripedioideae';
  tribu: string;
  subtribu: string;
  convergencia: boolean;
  parentalSub1: string;
  parentalSub2: string;
}

interface AddHybridsModalProps {
  isOpen: boolean;
  generaMap: Map<string, LinkedGenusData>;
  existingHybrids: HybridRecord[];
  adminEmail: string;
  onClose: () => void;
  onSave: (payload: {
    hybrids: CloudHybridInput[];
    customGenera: CustomGenusInput[];
  }) => Promise<number>;
}

function normalizeSpace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function splitPasteLine(line: string): string[] {
  if (line.includes('\t')) {
    return line.split('\t').map((cell) => normalizeSpace(cell));
  }
  if (line.includes(';')) {
    return line.split(';').map((cell) => normalizeSpace(cell));
  }
  if (line.includes('|')) {
    return line.split('|').map((cell) => normalizeSpace(cell));
  }
  // Respaldo: separar por 2+ espacios consecutivos
  return line.split(/\s{2,}/).map((cell) => normalizeSpace(cell));
}

function isLikelyHeaderRow(cols: string[]): boolean {
  const c0 = (cols[0] ?? '').toLowerCase();
  const c1 = (cols[1] ?? '').toLowerCase();
  const c2 = (cols[2] ?? '').toLowerCase();
  const col0Header =
    /^(h[ií]brido|nombre|grex|g[eé]nero|orchid|hybrid|name)/.test(c0);
  const col1Header =
    /^(parental|madre|semilla|seed|padre|pollen|pod|progenitor)/.test(c1) ||
    /^(parental|padre|polen|pollen|progenitor)/.test(c2);
  return col0Header && col1Header;
}

function parseYearToken(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = raw.match(/\b(199\d|20\d\d|2100)\b/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed >= 1990 && parsed <= 2100 ? parsed : null;
}

function createDefaultGenusDraft(): NewGenusDraft {
  return {
    subfamilia: 'Epidendroideae',
    tribu: 'Epidendreae',
    subtribu: 'Laeliinae',
    convergencia: false,
    parentalSub1: 'Oncidiinae',
    parentalSub2: 'Maxillariinae',
  };
}

export const AddHybridsModal: React.FC<AddHybridsModalProps> = ({
  isOpen,
  generaMap,
  existingHybrids,
  adminEmail,
  onClose,
  onSave,
}) => {
  const currentYear = Math.min(2100, Math.max(2026, new Date().getFullYear()));

  const [rawPaste, setRawPaste] = useState('');
  const [defaultYear, setDefaultYear] = useState<number>(currentYear);
  const [registrant, setRegistrant] = useState('Ecuagenera');
  const [stagedRows, setStagedRows] = useState<StagedHybridRow[]>([]);
  const [newGenusDrafts, setNewGenusDrafts] = useState<Record<string, NewGenusDraft>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [showSitesHelp, setShowSitesHelp] = useState(false);

  const isPreviewHost =
    typeof window !== 'undefined' &&
    /^ais-(dev|pre)-/i.test(window.location.hostname);
  const embedUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?embed=1` : '/?embed=1';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  const canonicalGenusLookup = useMemo(() => {
    const map = new Map<string, string>();
    generaMap.forEach((_, key) => {
      map.set(key.toLowerCase(), key);
    });
    return map;
  }, [generaMap]);

  const existingHybridKeys = useMemo(() => {
    const set = new Set<string>();
    for (const h of existingHybrids) {
      set.add(`${h.genus.toLowerCase()}|${h.grexName.toLowerCase()}`);
    }
    return set;
  }, [existingHybrids]);

  const handleParsePaste = (text: string, fallbackYear: number) => {
    setRawPaste(text);
    setErrorMsg(null);

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      setStagedRows([]);
      return;
    }

    const parsed: StagedHybridRow[] = [];
    lines.forEach((line, index) => {
      const cols = splitPasteLine(line);
      if (index === 0 && isLikelyHeaderRow(cols)) {
        return;
      }

      const fullHybrid = cols[0] ?? '';
      const seedParent = cols[1] ?? '';
      const pollenParent = cols[2] ?? '';
      const explicitYear = parseYearToken(cols[3]);

      if (!fullHybrid && !seedParent && !pollenParent) return;

      const firstSpace = fullHybrid.indexOf(' ');
      let rawGenus = firstSpace > 0 ? fullHybrid.slice(0, firstSpace) : fullHybrid;
      let grexName = firstSpace > 0 ? normalizeSpace(fullHybrid.slice(firstSpace + 1)) : '';

      rawGenus = normalizeSpace(rawGenus);
      const canonicalGenus =
        canonicalGenusLookup.get(rawGenus.toLowerCase()) ?? rawGenus;

      parsed.push({
        localId: `row_${index}_${Date.now()}`,
        genus: canonicalGenus,
        grexName,
        seedParent,
        pollenParent,
        year: explicitYear ?? fallbackYear,
        hasExplicitYear: explicitYear !== null,
      });
    });

    setStagedRows(parsed);
  };

  const handleDefaultYearChange = (nextYear: number) => {
    setDefaultYear(nextYear);
    setStagedRows((prev) =>
      prev.map((row) => (row.hasExplicitYear ? row : { ...row, year: nextYear }))
    );
  };

  const handleUpdateRow = (
    localId: string,
    field: keyof Omit<StagedHybridRow, 'localId' | 'hasExplicitYear'>,
    value: string | number
  ) => {
    setStagedRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (field === 'genus' && typeof value === 'string') {
          const clean = value.trim();
          const canonical = canonicalGenusLookup.get(clean.toLowerCase()) ?? value;
          return { ...row, genus: canonical };
        }
        if (field === 'year') {
          return { ...row, year: Number(value) || defaultYear, hasExplicitYear: true };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const handleRemoveRow = (localId: string) => {
    setStagedRows((prev) => prev.filter((r) => r.localId !== localId));
  };

  const handleAddBlankRow = () => {
    setStagedRows((prev) => [
      ...prev,
      {
        localId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        genus: '',
        grexName: '',
        seedParent: '',
        pollenParent: '',
        year: defaultYear,
        hasExplicitYear: false,
      },
    ]);
  };

  // Detectar géneros nuevos fuera de generaMap
  const unknownGenera = useMemo(() => {
    const unique = new Map<string, string>();
    for (const row of stagedRows) {
      const cleanGenus = normalizeSpace(row.genus);
      if (cleanGenus.length < 2) continue;
      const lower = cleanGenus.toLowerCase();
      if (!canonicalGenusLookup.has(lower) && !unique.has(lower)) {
        unique.set(lower, cleanGenus);
      }
    }
    return Array.from(unique.values());
  }, [stagedRows, canonicalGenusLookup]);

  // Inicializar borradores de clasificación para nuevos géneros detectados
  useEffect(() => {
    if (unknownGenera.length === 0) return;
    setNewGenusDrafts((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const g of unknownGenera) {
        if (!next[g]) {
          next[g] = createDefaultGenusDraft();
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [unknownGenera]);

  const updateGenusDraft = (genus: string, patch: Partial<NewGenusDraft>) => {
    setNewGenusDrafts((prev) => {
      const current = prev[genus] ?? createDefaultGenusDraft();
      const updated: NewGenusDraft = { ...current, ...patch };

      if (patch.subfamilia) {
        const tribes = TRIBES_BY_SUBFAMILY[patch.subfamilia];
        if (!tribes.includes(updated.tribu)) {
          updated.tribu = tribes[0];
        }
        if (patch.subfamilia === 'Cypripedioideae') {
          updated.convergencia = false;
          updated.subtribu = 'Sin subtribu';
        }
      }

      if (patch.tribu || patch.subfamilia) {
        const subtribes = SUBTRIBES_BY_TRIBE[updated.tribu] ?? ['Sin subtribu'];
        if (!subtribes.includes(updated.subtribu)) {
          updated.subtribu = subtribes[0];
        }
      }

      return { ...prev, [genus]: updated };
    });
  };

  // Análisis de estado por fila
  const rowDiagnostics = useMemo(() => {
    const seenInPaste = new Set<string>();
    return stagedRows.map((row) => {
      const genus = normalizeSpace(row.genus);
      const grex = normalizeSpace(row.grexName);
      const seed = normalizeSpace(row.seedParent);
      const pollen = normalizeSpace(row.pollenParent);
      const key = `${genus.toLowerCase()}|${grex.toLowerCase()}`;

      const isValidYear = Number.isInteger(row.year) && row.year >= 1990 && row.year <= 2100;
      const isComplete =
        genus.length >= 2 &&
        genus.length <= 80 &&
        grex.length >= 1 &&
        grex.length <= 120 &&
        seed.length >= 1 &&
        seed.length <= 160 &&
        pollen.length >= 1 &&
        pollen.length <= 160 &&
        isValidYear;

      const isDuplicateExisting = isComplete && existingHybridKeys.has(key);
      const isDuplicateInPaste = isComplete && seenInPaste.has(key);
      if (isComplete) seenInPaste.add(key);

      const isNewGenus = genus.length >= 2 && !canonicalGenusLookup.has(genus.toLowerCase());

      return {
        isComplete,
        isDuplicateExisting,
        isDuplicateInPaste,
        isNewGenus,
      };
    });
  }, [stagedRows, existingHybridKeys, canonicalGenusLookup]);

  const invalidCount = rowDiagnostics.filter((d) => !d.isComplete).length;
  const duplicateCount = rowDiagnostics.filter(
    (d) => d.isDuplicateExisting || d.isDuplicateInPaste
  ).length;

  const hasInvalidConvergence = unknownGenera.some((g) => {
    const d = newGenusDrafts[g];
    return d?.convergencia && d.parentalSub1 === d.parentalSub2;
  });

  const canSubmit =
    stagedRows.length > 0 &&
    stagedRows.length <= 400 &&
    invalidCount === 0 &&
    !hasInvalidConvergence &&
    !saving;

  const handleCopyEmbedUrl = async () => {
    try {
      await navigator.clipboard.writeText(embedUrl);
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 2200);
    } catch {
      setErrorMsg('No se pudo copiar al portapapeles automáticamente. Selecciona y copia la URL manualmente.');
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const cleanRegistrant = normalizeSpace(registrant) || 'Ecuagenera';

      const customGeneraPayload: CustomGenusInput[] = unknownGenera.map((g) => {
        const draft = newGenusDrafts[g] ?? createDefaultGenusDraft();
        if (draft.convergencia) {
          return {
            genero: g,
            subfamilia: draft.subfamilia,
            tribu: draft.tribu,
            subtribu: `${draft.parentalSub1} × ${draft.parentalSub2}`,
            convergencia: true,
            subtribusParentales: [draft.parentalSub1, draft.parentalSub2],
          };
        }
        return {
          genero: g,
          subfamilia: draft.subfamilia,
          tribu: draft.tribu,
          subtribu: draft.subtribu,
          convergencia: false,
        };
      });

      const hybridsPayload: CloudHybridInput[] = stagedRows.map((row) => ({
        genus: normalizeSpace(row.genus),
        grexName: normalizeSpace(row.grexName),
        seedParent: normalizeSpace(row.seedParent),
        pollenParent: normalizeSpace(row.pollenParent),
        year: row.year,
        registrant: cleanRegistrant,
        observations: 'Registro incorporado en línea (RHS / Ecuagenera)',
      }));

      await onSave({
        hybrids: hybridsPayload,
        customGenera: customGeneraPayload,
      });

      setRawPaste('');
      setStagedRows([]);
      setNewGenusDrafts({});
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los híbridos. Verifica tu sesión de administrador e intenta de nuevo.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 sm:p-6"
      onClick={() => !saving && onClose()}
      role="presentation"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-hybrids-modal-title"
      >
        {/* Cabecera */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h2
              id="add-hybrids-modal-title"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              Integrar nuevos híbridos registrados
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Pega filas desde Excel o Google Sheets en 3 columnas (Nombre del híbrido, Parental 1,
              Parental 2) o en 4 columnas (incluyendo el año). Sesión activa:{' '}
              <span className="font-mono text-slate-800">{adminEmail}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSitesHelp((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5 text-blue-600" />
              Enlace Google Sites
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
              aria-label="Cerrar ventana"
            >
              <X className="h-3.5 w-3.5" />
              Cerrar
            </button>
          </div>
        </div>

        {/* Panel desplegable de Google Sites */}
        {showSitesHelp && (
          <div className="border-b border-blue-200 bg-blue-50/70 px-6 py-3.5 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="font-semibold text-slate-900">
                  Publicación en vivo en Google Sites (solo lectura para visitantes)
                </div>
                {isPreviewHost ? (
                  <p className="text-slate-600">
                    Las URLs de vista previa de AI Studio (<code>ais-dev-*</code> / <code>ais-pre-*</code>)
                    no se pueden incrustar en Google Sites. Despliega la app con el botón{' '}
                    <strong>Deploy app (Cloud Run)</strong> de AI Studio y usa tu URL pública de
                    Cloud Run seguida de <code>/?embed=1</code> en{' '}
                    <a
                      href={GOOGLE_SITES_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-medium text-blue-700 underline hover:text-blue-800"
                    >
                      sites.google.com/view/hibridos-ecuagenera/home
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    .
                  </p>
                ) : (
                  <p className="text-slate-600">
                    En{' '}
                    <a
                      href={GOOGLE_SITES_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-medium text-blue-700 underline hover:text-blue-800"
                    >
                      sites.google.com/view/hibridos-ecuagenera/home
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    , elige <strong>Insertar → Incorporar → Por URL</strong> y pega la siguiente
                    dirección. Cada nuevo híbrido que guardes aquí actualizará el gráfico y la fecha
                    automáticamente:
                  </p>
                )}
              </div>
              {!isPreviewHost && (
                <div className="flex items-center gap-2">
                  <code className="rounded border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800">
                    {embedUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyEmbedUrl}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                  >
                    {copiedEmbed ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedEmbed ? 'Copiado' : 'Copiar URL'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Contenido con scroll */}
        <div className="flex-1 space-y-5 overflow-auto px-6 py-5">
          {/* Parámetros por defecto y área de pegado */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
            <div className="lg:col-span-3">
              <label
                htmlFor="hybrids-paste-input"
                className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardPaste className="h-3.5 w-3.5 text-blue-600" />
                  Pegar columnas (tabulador desde Excel / Sheets o separadas por «;»)
                </span>
                <span className="font-normal text-slate-500">
                  Col 1: Género + Grex · Col 2: Parental 1 · Col 3: Parental 2 · [Col 4: Año]
                </span>
              </label>
              <textarea
                id="hybrids-paste-input"
                rows={4}
                value={rawPaste}
                onChange={(e) => handleParsePaste(e.target.value, defaultYear)}
                placeholder={
                  'Ejemplo 3 columnas:\nCattleya Ecuagenera Aurora\tCattleya maxima\tCattleya rex\nEjemplo 4 columnas:\nPhragmipedium Andes Gold\tPhragmipedium kovachii\tPhragmipedium besseae\t2026'
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
              <div>
                <label
                  htmlFor="default-year-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Año por defecto (3 col.)
                </label>
                <input
                  id="default-year-input"
                  type="number"
                  min={1990}
                  max={2100}
                  value={defaultYear}
                  onChange={(e) =>
                    handleDefaultYearChange(
                      Math.min(2100, Math.max(1990, Number(e.target.value) || currentYear))
                    )
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="default-registrant-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Registrante
                </label>
                <input
                  id="default-registrant-input"
                  type="text"
                  maxLength={80}
                  value={registrant}
                  onChange={(e) => setRegistrant(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Clasificador taxonómico para nuevos géneros grex */}
          {unknownGenera.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50/70 p-4">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Clasificación taxonómica requerida para {unknownGenera.length}{' '}
                    {unknownGenera.length === 1 ? 'género grex nuevo' : 'géneros grex nuevos'}
                  </h3>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Asigna la Subfamilia, Tribu y Subtribu (Chase et al., 2015) para añadir su
                    burbuja proporcional en el módulo correspondiente del diagrama.
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2.5">
                {unknownGenera.map((genus) => {
                  const draft = newGenusDrafts[genus] ?? createDefaultGenusDraft();
                  const availableTribes = TRIBES_BY_SUBFAMILY[draft.subfamilia];
                  const availableSubtribes = SUBTRIBES_BY_TRIBE[draft.tribu] ?? ['Sin subtribu'];

                  return (
                    <div
                      key={genus}
                      className="rounded-md border border-amber-200 bg-white p-3"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="min-w-[140px] text-sm font-bold italic text-slate-900">
                          {genus}
                        </div>

                        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                          Subfamilia
                          <select
                            value={draft.subfamilia}
                            onChange={(e) =>
                              updateGenusDraft(genus, {
                                subfamilia: e.target.value as
                                  | 'Epidendroideae'
                                  | 'Cypripedioideae',
                              })
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
                          >
                            <option value="Epidendroideae">Epidendroideae</option>
                            <option value="Cypripedioideae">Cypripedioideae</option>
                          </select>
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                          Tribu
                          <select
                            value={draft.tribu}
                            onChange={(e) =>
                              updateGenusDraft(genus, { tribu: e.target.value })
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
                          >
                            {availableTribes.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </label>

                        {!draft.convergencia ? (
                          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                            Subtribu
                            <select
                              value={draft.subtribu}
                              onChange={(e) =>
                                updateGenusDraft(genus, { subtribu: e.target.value })
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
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
                            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                              Subtribu parental 1
                              <select
                                value={draft.parentalSub1}
                                onChange={(e) =>
                                  updateGenusDraft(genus, { parentalSub1: e.target.value })
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
                              >
                                {CONVERGENCE_SUBTRIBES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                              Subtribu parental 2
                              <select
                                value={draft.parentalSub2}
                                onChange={(e) =>
                                  updateGenusDraft(genus, { parentalSub2: e.target.value })
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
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

                        {draft.subfamilia === 'Epidendroideae' && (
                          <label className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              checked={draft.convergencia}
                              onChange={(e) =>
                                updateGenusDraft(genus, { convergencia: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                            />
                            Cruce intersubtribal
                          </label>
                        )}
                      </div>
                      {draft.convergencia && draft.parentalSub1 === draft.parentalSub2 && (
                        <p className="mt-1.5 text-[11px] font-medium text-red-600">
                          Selecciona dos subtribus parentales distintas para una zona de convergencia.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tabla de vista previa editable */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  Filas preparadas:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {stagedRows.length}
                  </strong>
                </span>
                {invalidCount > 0 && (
                  <span className="font-medium text-red-700">
                    · {invalidCount} fila(s) incompleta(s)
                  </span>
                )}
                {duplicateCount > 0 && (
                  <span className="font-medium text-amber-700">
                    · {duplicateCount} posible(s) duplicado(s)
                  </span>
                )}
                {stagedRows.length > 400 && (
                  <span className="font-medium text-red-700">
                    · Máximo 400 filas por lote
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddBlankRow}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir fila manual
              </button>
            </div>

            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-2.5 py-2">Género</th>
                    <th className="px-2.5 py-2">Nombre del Grex</th>
                    <th className="px-2.5 py-2">Parental 1 (Semilla)</th>
                    <th className="px-2.5 py-2">Parental 2 (Polen)</th>
                    <th className="w-20 px-2.5 py-2 text-right">Año</th>
                    <th className="w-36 px-2.5 py-2">Estado</th>
                    <th className="w-10 px-2 py-2 text-center">
                      <span className="sr-only">Eliminar</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {stagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                        Pega arriba una o más filas de Excel / Google Sheets o haz clic en «Añadir
                        fila manual» para comenzar.
                      </td>
                    </tr>
                  ) : (
                    stagedRows.map((row, idx) => {
                      const diag = rowDiagnostics[idx];
                      return (
                        <tr
                          key={row.localId}
                          className={
                            !diag.isComplete
                              ? 'bg-red-50/50'
                              : diag.isDuplicateExisting || diag.isDuplicateInPaste
                                ? 'bg-amber-50/50'
                                : 'hover:bg-slate-50'
                          }
                        >
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={row.genus}
                              onChange={(e) =>
                                handleUpdateRow(row.localId, 'genus', e.target.value)
                              }
                              placeholder="Ej. Cattleya"
                              className="w-full min-w-[115px] rounded border border-slate-200 bg-white px-2 py-1 text-xs italic text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={row.grexName}
                              onChange={(e) =>
                                handleUpdateRow(row.localId, 'grexName', e.target.value)
                              }
                              placeholder="Nombre del grex"
                              className="w-full min-w-[130px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={row.seedParent}
                              onChange={(e) =>
                                handleUpdateRow(row.localId, 'seedParent', e.target.value)
                              }
                              placeholder="Parental 1"
                              className="w-full min-w-[140px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={row.pollenParent}
                              onChange={(e) =>
                                handleUpdateRow(row.localId, 'pollenParent', e.target.value)
                              }
                              placeholder="Parental 2"
                              className="w-full min-w-[140px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min={1990}
                              max={2100}
                              value={row.year}
                              onChange={(e) =>
                                handleUpdateRow(row.localId, 'year', Number(e.target.value))
                              }
                              className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-1.5 text-[11px] font-medium">
                            {!diag.isComplete ? (
                              <span className="text-red-700">Faltan datos</span>
                            ) : diag.isDuplicateExisting ? (
                              <span className="text-amber-700">Ya existe en catálogo</span>
                            ) : diag.isDuplicateInPaste ? (
                              <span className="text-amber-700">Repetido en lote</span>
                            ) : diag.isNewGenus ? (
                              <span className="text-blue-700">Género nuevo</span>
                            ) : (
                              <span className="text-emerald-700">Listo</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.localId)}
                              title="Quitar fila"
                              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Pie de acciones */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="text-xs text-slate-500">
            Al guardar, el diagrama SVG y la fecha de actualización se sincronizarán al instante
            para todos los visitantes y en Google Sites.
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? 'Guardando en la nube...'
                : `Guardar ${stagedRows.length} ${stagedRows.length === 1 ? 'híbrido' : 'híbridos'} y actualizar gráfico`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
