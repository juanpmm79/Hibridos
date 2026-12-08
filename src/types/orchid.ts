export interface HybridRecord {
  id: number;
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
}

export interface LinkedGenusData extends GenusValidationEntry {
  /** Conteo activo que rige el radio de la burbuja (vinculado al Excel si está cargado, o al diccionario validado en inicio) */
  displayCount: number;
  excelSheet2Count?: number;
  linkedHybrids: HybridRecord[];
  participationPct: number;
  isCountMatched: boolean;
  hasExcelRecords: boolean;
}

export interface DatasetValidationReport {
  totalHybrids: number;
  totalGenera: number;
  isExactMatch: boolean;
  mismatches: string[];
  sheetNames: string[];
  sourceMode: 'embedded' | 'baseline' | 'auto-fetch' | 'file-upload';
  fileName: string;
  trimmedCorrections: number;
}
