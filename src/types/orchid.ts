export interface HybridRecord {
  id: number | string;
  /** Índice estable (1..757) cuando proviene del catálogo histórico embebido */
  baseId?: number;
  /** ID de documento en Firestore cuando fue añadido en la nube */
  cloudId?: string;
  isCloud?: boolean;
  /** True si este registro histórico posee una corrección guardada en hybrid_overrides */
  isEdited?: boolean;
  /** True si el registro histórico fue ocultado (borrado lógico reversible) */
  isDeleted?: boolean;
  genus: string;
  grexName: string;
  seedParent: string;
  pollenParent: string;
  crossFormula: string;
  year: number | null;
  registrant: string;
  observations: string;
}

export interface HybridOverrideRecord {
  overrideId: string;
  baseId: number;
  deleted: boolean;
  genus: string;
  grexName: string;
  seedParent: string;
  pollenParent: string;
  year: number;
  registrant: string;
  observations: string;
}

export interface TaxonomyOverrideRecord {
  overrideId: string;
  sourceGenero: string;
  targetGenero: string;
  subfamilia: 'Epidendroideae' | 'Cypripedioideae';
  tribu: string;
  subtribu: string;
  convergencia: boolean;
  subtribusParentales?: [string, string];
}

export interface TaxonomyOverrideInput {
  sourceGenero: string;
  targetGenero: string;
  subfamilia: 'Epidendroideae' | 'Cypripedioideae';
  tribu: string;
  subtribu: string;
  convergencia: boolean;
  subtribusParentales?: [string, string];
}

export interface GenusValidationEntry {
  genero: string;
  subfamilia: 'Epidendroideae' | 'Cypripedioideae';
  tribu: string;
  subtribu: string;
  convergencia: boolean;
  hibridos: number;
  /** Subtribus parentales [izquierda, derecha] para géneros en zonas de convergencia */
  subtribusParentales?: [string, string];
  /** Indica si es un género grex nuevo registrado posteriormente en la nube */
  isCustomGenus?: boolean;
  /** Indica si posee una reclasificación o renombramiento taxonómico activo */
  hasTaxonomyOverride?: boolean;
  /** ID del documento en taxonomy_overrides que afecta directamente a este género */
  taxonomyOverrideId?: string;
  /** Nombre original si fue renombrado desde otro género */
  renamedFrom?: string;
  /** Géneros sinónimos fusionados hacia este género */
  mergedFrom?: string[];
}

export interface LinkedGenusData extends GenusValidationEntry {
  /** Conteo activo que rige el radio de la burbuja */
  displayCount: number;
  excelSheet2Count?: number;
  linkedHybrids: HybridRecord[];
  participationPct: number;
  isCountMatched: boolean;
  hasExcelRecords: boolean;
}

export interface CloudHybridInput {
  genus: string;
  grexName: string;
  seedParent: string;
  pollenParent: string;
  year: number;
  registrant: string;
  observations: string;
}

export interface CustomGenusInput {
  genero: string;
  subfamilia: 'Epidendroideae' | 'Cypripedioideae';
  tribu: string;
  subtribu: string;
  convergencia: boolean;
  subtribusParentales?: [string, string];
}

export interface CatalogStats {
  totalHybrids: number;
  totalGenera: number;
  cloudHybridsCount: number;
  customGeneraCount: number;
  editedHybridsCount: number;
  taxonomyOverridesCount: number;
  minYear: number;
  maxYear: number;
  subfamilies: Record<string, { hybrids: number; genera: number; pct: number }>;
  tribes: Record<string, { hybrids: number; genera: number; pct: number }>;
  subtribes: Record<string, { hybrids: number; genera: number }>;
}

export interface DatasetValidationReport {
  totalHybrids: number;
  totalGenera: number;
  isExactMatch: boolean;
  mismatches: string[];
  sheetNames: string[];
  sourceMode: 'embedded' | 'live-cloud' | 'baseline' | 'auto-fetch' | 'file-upload';
  fileName: string;
  trimmedCorrections: number;
}
