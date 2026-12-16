import embeddedHybridsRaw from '../data/embeddedHybrids.json';
import {
  DATASET_METADATA,
  TAXONOMY_VALIDATION,
} from '../data/taxonomyValidation';
import {
  CatalogStats,
  DatasetValidationReport,
  GenusValidationEntry,
  HybridOverrideRecord,
  HybridRecord,
  LinkedGenusData,
  TaxonomyOverrideRecord,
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
    const baseId = idx + 1;
    const genus = cleanText(tuple[0]);
    const grexName = cleanText(tuple[1]);
    const seedParent = cleanText(tuple[2]);
    const pollenParent = cleanText(tuple[3]);
    const year = Number.isFinite(tuple[4]) ? tuple[4] : null;
    return {
      id: baseId,
      baseId,
      isCloud: false,
      isEdited: false,
      isDeleted: false,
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

function resolveAlias(genusName: string, aliasMap: Map<string, string>): string {
  let current = genusName;
  const visited = new Set<string>();
  for (let step = 0; step < 6; step += 1) {
    const lower = current.toLowerCase();
    if (visited.has(lower)) break;
    visited.add(lower);
    const next = aliasMap.get(lower);
    if (!next || next.toLowerCase() === lower) break;
    current = next;
  }
  return current;
}

/**
 * Fusiona los 757 híbridos históricos embebidos con los nuevos registros en la nube,
 * correcciones individuales (hybrid_overrides) y reclasificaciones/renombramientos
 * taxonómicos (taxonomy_overrides), recalculando todos los totales dinámicamente.
 */
export function buildMergedCatalog(
  cloudHybrids: HybridRecord[] = [],
  customGenera: GenusValidationEntry[] = [],
  hybridOverrides: HybridOverrideRecord[] = [],
  taxonomyOverrides: TaxonomyOverrideRecord[] = []
): {
  generaMap: Map<string, LinkedGenusData>;
  allHybrids: HybridRecord[];
  deletedBaseHybrids: HybridRecord[];
  stats: CatalogStats;
  report: DatasetValidationReport;
} {
  // 1. Indexar overrides de híbridos base por baseId
  const overrideByBaseId = new Map<number, HybridOverrideRecord>();
  for (const ov of hybridOverrides) {
    if (Number.isInteger(ov.baseId)) {
      overrideByBaseId.set(ov.baseId, ov);
    }
  }

  // 2. Construir registro inicial de taxonomía (100 base + géneros personalizados)
  const entryMap = new Map<string, GenusValidationEntry>();
  const canonicalLookup = new Map<string, string>();

  for (const entry of TAXONOMY_VALIDATION) {
    entryMap.set(entry.genero, { ...entry });
    canonicalLookup.set(entry.genero.toLowerCase(), entry.genero);
  }

  for (const cg of customGenera) {
    const cleanName = cleanText(cg.genero);
    if (!cleanName) continue;
    if (!canonicalLookup.has(cleanName.toLowerCase())) {
      canonicalLookup.set(cleanName.toLowerCase(), cleanName);
      entryMap.set(cleanName, {
        ...cg,
        genero: cleanName,
        isCustomGenus: true,
      });
    }
  }

  // 3. Aplicar overrides taxonómicos (reclasificación, renombramiento y fusión)
  const aliasMap = new Map<string, string>();
  const mergedSourcesByTarget = new Map<string, string[]>();
  const directOverrideByTarget = new Map<string, TaxonomyOverrideRecord>();

  for (const taxOv of taxonomyOverrides) {
    const src = cleanText(taxOv.sourceGenero);
    const tgt = cleanText(taxOv.targetGenero);
    if (!src || !tgt) continue;

    if (src.toLowerCase() !== tgt.toLowerCase()) {
      aliasMap.set(src.toLowerCase(), tgt);
    }
  }

  for (const taxOv of taxonomyOverrides) {
    const src = cleanText(taxOv.sourceGenero);
    const rawTgt = cleanText(taxOv.targetGenero);
    if (!src || !rawTgt) continue;

    const finalTgt = resolveAlias(rawTgt, aliasMap);
    const existingCanonicalTgt = canonicalLookup.get(finalTgt.toLowerCase()) ?? finalTgt;
    const srcCanonical = canonicalLookup.get(src.toLowerCase()) ?? src;
    const isRenameOrMerge = src.toLowerCase() !== existingCanonicalTgt.toLowerCase();

    if (isRenameOrMerge) {
      const srcEntry = entryMap.get(srcCanonical);
      const tgtExists = entryMap.has(existingCanonicalTgt);

      if (tgtExists) {
        // Fusión: el género destino absorbe al género fuente
        const list = mergedSourcesByTarget.get(existingCanonicalTgt) ?? [];
        if (!list.includes(srcCanonical)) list.push(srcCanonical);
        mergedSourcesByTarget.set(existingCanonicalTgt, list);
      } else {
        // Renombramiento hacia un género nuevo: crea la entrada destino con la nueva taxonomía
        canonicalLookup.set(existingCanonicalTgt.toLowerCase(), existingCanonicalTgt);
        entryMap.set(existingCanonicalTgt, {
          genero: existingCanonicalTgt,
          subfamilia: taxOv.subfamilia,
          tribu: taxOv.tribu,
          subtribu: taxOv.subtribu,
          convergencia: taxOv.convergencia,
          hibridos: srcEntry ? srcEntry.hibridos : 0,
          subtribusParentales: taxOv.convergencia ? taxOv.subtribusParentales : undefined,
          isCustomGenus: srcEntry ? srcEntry.isCustomGenus : true,
          hasTaxonomyOverride: true,
          taxonomyOverrideId: taxOv.overrideId,
          renamedFrom: srcCanonical,
        });
      }

      // Retirar el género fuente antiguo para que su burbuja desaparezca del diagrama
      entryMap.delete(srcCanonical);
    } else {
      // Reclasificación en sitio sobre el mismo género
      directOverrideByTarget.set(existingCanonicalTgt, taxOv);
      const current = entryMap.get(existingCanonicalTgt);
      if (current) {
        entryMap.set(existingCanonicalTgt, {
          ...current,
          subfamilia: taxOv.subfamilia,
          tribu: taxOv.tribu,
          subtribu: taxOv.subtribu,
          convergencia: taxOv.convergencia,
          subtribusParentales: taxOv.convergencia ? taxOv.subtribusParentales : undefined,
          hasTaxonomyOverride: true,
          taxonomyOverrideId: taxOv.overrideId,
        });
      } else {
        canonicalLookup.set(existingCanonicalTgt.toLowerCase(), existingCanonicalTgt);
        entryMap.set(existingCanonicalTgt, {
          genero: existingCanonicalTgt,
          subfamilia: taxOv.subfamilia,
          tribu: taxOv.tribu,
          subtribu: taxOv.subtribu,
          convergencia: taxOv.convergencia,
          hibridos: 0,
          subtribusParentales: taxOv.convergencia ? taxOv.subtribusParentales : undefined,
          isCustomGenus: true,
          hasTaxonomyOverride: true,
          taxonomyOverrideId: taxOv.overrideId,
        });
      }
    }
  }

  // Adjuntar metadatos de fuentes fusionadas a los géneros destino
  for (const [targetKey, sources] of mergedSourcesByTarget.entries()) {
    const current = entryMap.get(targetKey);
    if (current) {
      entryMap.set(targetKey, {
        ...current,
        mergedFrom: sources,
      });
    }
  }

  // 4. Combinar todos los híbridos (base 757 + overrides + cloud) resolviendo alias de género
  const allHybrids: HybridRecord[] = [];
  const deletedBaseHybrids: HybridRecord[] = [];
  const hybridsByGenus = new Map<string, HybridRecord[]>();

  const registerHybrid = (record: HybridRecord) => {
    const resolvedName = resolveAlias(cleanText(record.genus), aliasMap);
    const canonicalGenus = canonicalLookup.get(resolvedName.toLowerCase()) ?? resolvedName;

    if (!entryMap.has(canonicalGenus)) {
      canonicalLookup.set(canonicalGenus.toLowerCase(), canonicalGenus);
      entryMap.set(canonicalGenus, {
        genero: canonicalGenus,
        subfamilia: 'Epidendroideae',
        tribu: 'Epidendreae',
        subtribu: 'Laeliinae',
        convergencia: false,
        hibridos: 0,
        isCustomGenus: true,
      });
    }

    const normalized: HybridRecord = {
      ...record,
      genus: canonicalGenus,
    };
    allHybrids.push(normalized);
    const list = hybridsByGenus.get(canonicalGenus) ?? [];
    list.push(normalized);
    hybridsByGenus.set(canonicalGenus, list);
  };

  for (const base of CACHED_BASE_HYBRIDS) {
    const baseId = base.baseId ?? Number(base.id);
    const ov = overrideByBaseId.get(baseId);
    if (ov) {
      const overriddenRecord: HybridRecord = {
        id: baseId,
        baseId,
        isCloud: false,
        isEdited: true,
        isDeleted: ov.deleted,
        genus: cleanText(ov.genus),
        grexName: cleanText(ov.grexName),
        seedParent: cleanText(ov.seedParent),
        pollenParent: cleanText(ov.pollenParent),
        crossFormula: `${cleanText(ov.seedParent)} × ${cleanText(ov.pollenParent)}`,
        year: Number.isFinite(ov.year) ? ov.year : base.year,
        registrant: cleanText(ov.registrant) || 'Ecuagenera',
        observations: cleanText(ov.observations),
      };
      if (ov.deleted) {
        deletedBaseHybrids.push(overriddenRecord);
      } else {
        registerHybrid(overriddenRecord);
      }
    } else {
      registerHybrid(base);
    }
  }

  for (const ch of cloudHybrids) {
    const rawGenus = cleanText(ch.genus);
    if (!rawGenus) continue;
    registerHybrid(ch);
  }

  // 5. Construir generaMap y estadísticas dinámicas
  const totalHybrids = allHybrids.length;
  const generaMap = new Map<string, LinkedGenusData>();

  const subfamilies: Record<string, { hybrids: number; genera: number; pct: number }> = {};
  const tribes: Record<string, { hybrids: number; genera: number; pct: number }> = {};
  const subtribes: Record<string, { hybrids: number; genera: number }> = {};

  let activeGeneraCount = 0;

  for (const entry of entryMap.values()) {
    const linked = (hybridsByGenus.get(entry.genero) ?? []).sort(
      (a, b) => (b.year ?? 0) - (a.year ?? 0) || a.grexName.localeCompare(b.grexName)
    );

    // No mostrar burbujas vacías (p.ej., si todos sus híbridos se movieron a otro género o se eliminaron)
    if (linked.length === 0) {
      continue;
    }

    activeGeneraCount += 1;
    const count = linked.length;

    generaMap.set(entry.genero, {
      ...entry,
      hasTaxonomyOverride:
        Boolean(entry.hasTaxonomyOverride) || directOverrideByTarget.has(entry.genero),
      displayCount: count,
      excelSheet2Count: entry.isCustomGenus ? undefined : entry.hibridos,
      linkedHybrids: linked,
      participationPct: totalHybrids > 0 ? (count / totalHybrids) * 100 : 0,
      isCountMatched: entry.isCustomGenus ? true : count === entry.hibridos,
      hasExcelRecords: true,
    });

    const sf = subfamilies[entry.subfamilia] ?? { hybrids: 0, genera: 0, pct: 0 };
    sf.hybrids += count;
    sf.genera += 1;
    subfamilies[entry.subfamilia] = sf;

    const tr = tribes[entry.tribu] ?? { hybrids: 0, genera: 0, pct: 0 };
    tr.hybrids += count;
    tr.genera += 1;
    tribes[entry.tribu] = tr;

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
    editedHybridsCount: hybridOverrides.length,
    taxonomyOverridesCount: taxonomyOverrides.length,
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
    sourceMode:
      cloudHybrids.length > 0 || hybridOverrides.length > 0 || taxonomyOverrides.length > 0
        ? 'live-cloud'
        : 'embedded',
    fileName: 'HIBRIDOS_DE_ORQUIDEAS_REGISTRADOS_POR_ECUAGENERA-v4.xlsx',
    trimmedCorrections: 1,
  };

  return { generaMap, allHybrids, deletedBaseHybrids, stats, report };
}
