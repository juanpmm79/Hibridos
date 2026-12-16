export interface HybridRecord {
  id: number | string;
  /** ID de documento en Firestore cuando fue añadido en la nube */
  cloudId?: string;
  isCloud?: boolean;
  genus: string;
  grexName: string;
  seedParent: string;
  pollenParent: string;
  crossFormula: string;
  year: number | null;
  registrant: string;
  observations: string;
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
