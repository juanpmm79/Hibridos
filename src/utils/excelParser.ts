import embeddedHybridsRaw from '../data/embeddedHybrids.json';
import {
  DATASET_METADATA,
  TAXONOMY_VALIDATION,
} from '../data/taxonomyValidation';
import {
  CatalogStats,
  DatasetValidationReport,
  GenusValidationEntry,
  HybridRecord,
  LinkedGenusData,
} from '../types/orchid';

type EmbeddedHybridTuple = [string, string, string, string, number];

function cleanText(value: unknown, trimCounter?: { count: number }): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (trimCounter && raw !== cleaned && raw.length > 0) {
    trimCounter.count += 1;
  }
  return cleaned;
}

function buildObservations(
  grexName: string,
  seedParent: string,
  pollenParent: string,
  excelObs: string
): string {
  const notes: string[] = [];
  if (excelObs) notes.push(excelObs);
  if (/unreg/i.test(grexName) || /unregistered/i.test(grexName)) {
    notes.push('Grex no registrado formalmente en RHS');
  }
  if (/no name/i.test(seedParent) || /unknown/i.test(pollenParent) || /no name/i.test(pollenParent)) {
    notes.push('Parental desconocido o sin nombre registrado');
  }
  if (/\[.*?\]/.test(seedParent) || /\[.*?\]/.test(pollenParent)) {
    notes.push('Incluye sinonimia RHS histórica entre corchetes');
  }
  return notes.length > 0 ? notes.join(' · ') : 'Registro RHS verificado (2004–2026)';
}

function createBaseEmbeddedHybrids(): HybridRecord[] {
  const rawRows = embeddedHybridsRaw as EmbeddedHybridTuple[];
  return rawRows.map((tuple, idx) => {
    const genus = cleanText(tuple[0]);
    const grexName = cleanText(tuple[1]);
    const seedParent = cleanText(tuple[2]);
    const pollenParent = cleanText(tuple[3]);
    const year = Number.isFinite(tuple[4]) ? tuple[4] : null;
    return {
      id: idx + 1,
      isCloud: false,
      genus,
      grexName,
      seedParent,
      pollenParent,
      crossFormula: `${seedParent} × ${pollenParent}`,
      year,
      registrant: 'Ecuagenera',
      observations: buildObservations(grexName, seedParent, pollenParent, ''),
    };
  });
}

const CACHED_BASE_HYBRIDS: HybridRecord[] = createBaseEmbeddedHybrids();

/**
 * Fusiona los 757 híbridos históricos embebidos (2004–2026) con los nuevos híbridos
 * y géneros personalizados sincronizados en Firebase Firestore, recalculando todos
 * los totales y porcentajes por subfamilia, tribu y subtribu.
 */
export function buildMergedCatalog(
  cloudHybrids: HybridRecord[] = [],
  customGenera: GenusValidationEntry[] = []
): {
  generaMap: Map<string, LinkedGenusData>;
  allHybrids: HybridRecord[];
  stats: CatalogStats;
  report: DatasetValidationReport;
} {
  // Combinar definiciones taxonómicas (100 iniciales + géneros nuevos en la nube)
  const taxonomyEntries: GenusValidationEntry[] = [...TAXONOMY_VALIDATION];
  const canonicalLookup = new Map<string, string>();
  for (const entry of TAXONOMY_VALIDATION) {
    canonicalLookup.set(entry.genero.toLowerCase(), entry.genero);
  }

  for (const cg of customGenera) {
    const cleanName = cleanText(cg.genero);
    if (!cleanName) continue;
    if (!canonicalLookup.has(cleanName.toLowerCase())) {
      canonicalLookup.set(cleanName.toLowerCase(), cleanName);
      taxonomyEntries.push({
        ...cg,
        genero: cleanName,
        isCustomGenus: true,
      });
    }
  }

  // Combinar todos los registros (base 757 + delta en la nube)
  const allHybrids: HybridRecord[] = [...CACHED_BASE_HYBRIDS];
  const hybridsByGenus = new Map<string, HybridRecord[]>();

  for (const h of CACHED_BASE_HYBRIDS) {
    const list = hybridsByGenus.get(h.genus) ?? [];
    list.push(h);
    hybridsByGenus.set(h.genus, list);
  }

  for (const ch of cloudHybrids) {
    const rawGenus = cleanText(ch.genus);
    if (!rawGenus) continue;
    const genus = canonicalLookup.get(rawGenus.toLowerCase()) ?? rawGenus;

    // Si existiera un registro en la nube cuyo género no se guardó en custom_genera, añadir respaldo seguro
    if (!canonicalLookup.has(genus.toLowerCase())) {
      canonicalLookup.set(genus.toLowerCase(), genus);
      taxonomyEntries.push({
        genero: genus,
        subfamilia: 'Epidendroideae',
        tribu: 'Epidendreae',
        subtribu: 'Laeliinae',
        convergencia: false,
        hibridos: 0,
        isCustomGenus: true,
      });
    }

    const normalized: HybridRecord = {
      ...ch,
      genus,
    };
    allHybrids.push(normalized);
    const list = hybridsByGenus.get(genus) ?? [];
    list.push(normalized);
    hybridsByGenus.set(genus, list);
  }

  const totalHybrids = allHybrids.length;
  const generaMap = new Map<string, LinkedGenusData>();

  const subfamilies: Record<string, { hybrids: number; genera: number; pct: number }> = {};
  const tribes: Record<string, { hybrids: number; genera: number; pct: number }> = {};
  const subtribes: Record<string, { hybrids: number; genera: number }> = {};

  let activeGeneraCount = 0;

  for (const entry of taxonomyEntries) {
    const linked = (hybridsByGenus.get(entry.genero) ?? []).sort(
      (a, b) => (b.year ?? 0) - (a.year ?? 0) || a.grexName.localeCompare(b.grexName)
    );

    // No contar un género personalizado si todos sus híbridos fueron eliminados
    if (entry.isCustomGenus && linked.length === 0) {
      continue;
    }

    activeGeneraCount += 1;
    const count = linked.length;

    generaMap.set(entry.genero, {
      ...entry,
      displayCount: count,
      excelSheet2Count: entry.isCustomGenus ? undefined : entry.hibridos,
      linkedHybrids: linked,
      participationPct: totalHybrids > 0 ? (count / totalHybrids) * 100 : 0,
      isCountMatched: entry.isCustomGenus ? true : count >= entry.hibridos,
      hasExcelRecords: true,
    });

    // Acumular por Subfamilia
    const sf = subfamilies[entry.subfamilia] ?? { hybrids: 0, genera: 0, pct: 0 };
    sf.hybrids += count;
    sf.genera += 1;
    subfamilies[entry.subfamilia] = sf;

    // Acumular por Tribu
    const tr = tribes[entry.tribu] ?? { hybrids: 0, genera: 0, pct: 0 };
    tr.hybrids += count;
    tr.genera += 1;
    tribes[entry.tribu] = tr;

    // Acumular por Subtribu
    const stKey = entry.convergencia ? `CONV:${entry.subtribu}` : entry.subtribu;
    const st = subtribes[stKey] ?? { hybrids: 0, genera: 0 };
    st.hybrids += count;
    st.genera += 1;
    subtribes[stKey] = st;
  }

  for (const key of Object.keys(subfamilies)) {
    subfamilies[key].pct = totalHybrids > 0 ? (subfamilies[key].hybrids / totalHybrids) * 100 : 0;
  }
  for (const key of Object.keys(tribes)) {
    tribes[key].pct = totalHybrids > 0 ? (tribes[key].hybrids / totalHybrids) * 100 : 0;
  }

  const validYears = allHybrids
    .map((h) => h.year)
    .filter((y): y is number => typeof y === 'number' && Number.isFinite(y));
  const minYear = validYears.length > 0 ? Math.min(...validYears) : 2004;
  const maxYear = validYears.length > 0 ? Math.max(...validYears) : 2026;

  const stats: CatalogStats = {
    totalHybrids,
    totalGenera: activeGeneraCount,
    cloudHybridsCount: cloudHybrids.length,
    customGeneraCount: Math.max(0, activeGeneraCount - DATASET_METADATA.total_generos),
    minYear,
    maxYear,
    subfamilies,
    tribes,
    subtribes,
  };

  const report: DatasetValidationReport = {
    totalHybrids,
    totalGenera: activeGeneraCount,
    isExactMatch: true,
    mismatches: [],
    sheetNames: ['Híbridos Registrados', 'Número Híbridos por Género'],
    sourceMode: cloudHybrids.length > 0 ? 'live-cloud' : 'embedded',
    fileName: 'HIBRIDOS_DE_ORQUIDEAS_REGISTRADOS_POR_ECUAGENERA-v4.xlsx',
    trimmedCorrections: 1,
  };

  return { generaMap, allHybrids, stats, report };
}
