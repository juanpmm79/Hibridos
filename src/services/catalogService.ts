import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from '../firebase';
import {
  CloudHybridInput,
  CustomGenusInput,
  GenusValidationEntry,
  HybridOverrideRecord,
  HybridRecord,
  TaxonomyOverrideInput,
  TaxonomyOverrideRecord,
} from '../types/orchid';

export interface CloudCatalogSnapshot {
  cloudHybrids: HybridRecord[];
  customGenera: GenusValidationEntry[];
  hybridOverrides: HybridOverrideRecord[];
  taxonomyOverrides: TaxonomyOverrideRecord[];
  lastUpdatedAt: Date | null;
  addedCount: number;
}

function sanitizeText(value: string, maxLen: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function makeSlug(seed: string, maxLen = 64): string {
  return seed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
}

function makeSafeDocId(prefix: string, seed: string): string {
  const slug = makeSlug(seed, 64);
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${slug || 'item'}_${ts}_${rand}`.slice(0, 120);
}

export function makeTaxonomyOverrideDocId(sourceGenero: string): string {
  const slug = makeSlug(sourceGenero.toLowerCase(), 100);
  return `tax_${slug || 'genus'}`.slice(0, 120);
}

export function makeBaseOverrideDocId(baseId: number): string {
  return `base_${Math.round(baseId)}`;
}

export async function checkUserIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePublicCatalog(
  onUpdate: (data: CloudCatalogSnapshot) => void,
  onError: (err: Error) => void
): () => void {
  let cloudHybrids: HybridRecord[] = [];
  let customGenera: GenusValidationEntry[] = [];
  let hybridOverrides: HybridOverrideRecord[] = [];
  let taxonomyOverrides: TaxonomyOverrideRecord[] = [];
  let lastUpdatedAt: Date | null = null;
  let addedCount = 0;

  const emit = () => {
    onUpdate({
      cloudHybrids,
      customGenera,
      hybridOverrides,
      taxonomyOverrides,
      lastUpdatedAt,
      addedCount,
    });
  };

  const hybridsQuery = query(
    collection(db, 'hybrids'),
    where('isPublic', '==', true),
    limit(500)
  );

  const unsubHybrids = onSnapshot(
    hybridsQuery,
    (snapshot) => {
      cloudHybrids = snapshot.docs.map((d) => {
        const data = d.data();
        const seedParent = String(data.seedParent ?? '—').trim();
        const pollenParent = String(data.pollenParent ?? '—').trim();
        return {
          id: `cloud_${d.id}`,
          cloudId: d.id,
          isCloud: true,
          genus: String(data.genus ?? '').trim(),
          grexName: String(data.grexName ?? '').trim(),
          seedParent,
          pollenParent,
          crossFormula: `${seedParent} × ${pollenParent}`,
          year: typeof data.year === 'number' ? data.year : null,
          registrant: String(data.registrant ?? 'Ecuagenera').trim(),
          observations: String(data.observations ?? 'Registro añadido en línea').trim(),
        };
      });
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'hybrids');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const customGeneraQuery = query(
    collection(db, 'custom_genera'),
    where('isPublic', '==', true),
    limit(200)
  );

  const unsubGenera = onSnapshot(
    customGeneraQuery,
    (snapshot) => {
      customGenera = snapshot.docs.map((d) => {
        const data = d.data();
        const rawParentales = Array.isArray(data.subtribusParentales)
          ? data.subtribusParentales
          : undefined;
        return {
          genero: String(data.genero ?? '').trim(),
          subfamilia:
            data.subfamilia === 'Cypripedioideae' ? 'Cypripedioideae' : 'Epidendroideae',
          tribu: String(data.tribu ?? 'Sin tribu').trim(),
          subtribu: String(data.subtribu ?? 'Sin subtribu').trim(),
          convergencia: Boolean(data.convergencia),
          hibridos: 0,
          subtribusParentales:
            rawParentales && rawParentales.length === 2
              ? [String(rawParentales[0]), String(rawParentales[1])]
              : undefined,
          isCustomGenus: true,
        };
      });
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'custom_genera');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const hybridOverridesQuery = query(
    collection(db, 'hybrid_overrides'),
    where('isPublic', '==', true),
    limit(500)
  );

  const unsubHybridOverrides = onSnapshot(
    hybridOverridesQuery,
    (snapshot) => {
      hybridOverrides = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          overrideId: d.id,
          baseId: Number(data.baseId),
          deleted: Boolean(data.deleted),
          genus: String(data.genus ?? '').trim(),
          grexName: String(data.grexName ?? '').trim(),
          seedParent: String(data.seedParent ?? '—').trim(),
          pollenParent: String(data.pollenParent ?? '—').trim(),
          year: typeof data.year === 'number' ? data.year : 2026,
          registrant: String(data.registrant ?? 'Ecuagenera').trim(),
          observations: String(data.observations ?? '').trim(),
        };
      });
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'hybrid_overrides');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const taxonomyOverridesQuery = query(
    collection(db, 'taxonomy_overrides'),
    where('isPublic', '==', true),
    limit(200)
  );

  const unsubTaxonomyOverrides = onSnapshot(
    taxonomyOverridesQuery,
    (snapshot) => {
      taxonomyOverrides = snapshot.docs.map((d) => {
        const data = d.data();
        const rawParentales = Array.isArray(data.subtribusParentales)
          ? data.subtribusParentales
          : undefined;
        return {
          overrideId: d.id,
          sourceGenero: String(data.sourceGenero ?? '').trim(),
          targetGenero: String(data.targetGenero ?? '').trim(),
          subfamilia:
            data.subfamilia === 'Cypripedioideae' ? 'Cypripedioideae' : 'Epidendroideae',
          tribu: String(data.tribu ?? 'Sin tribu').trim(),
          subtribu: String(data.subtribu ?? 'Sin subtribu').trim(),
          convergencia: Boolean(data.convergencia),
          subtribusParentales:
            rawParentales && rawParentales.length === 2
              ? [String(rawParentales[0]), String(rawParentales[1])]
              : undefined,
        };
      });
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'taxonomy_overrides');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const metaRef = doc(db, 'metadata', 'catalog');
  const unsubMeta = onSnapshot(
    metaRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const ts = data.updatedAt as Timestamp | undefined;
        lastUpdatedAt = ts && typeof ts.toDate === 'function' ? ts.toDate() : null;
        addedCount = typeof data.addedCount === 'number' ? data.addedCount : 0;
      } else {
        lastUpdatedAt = null;
        addedCount = 0;
      }
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'metadata/catalog');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubHybrids();
    unsubGenera();
    unsubHybridOverrides();
    unsubTaxonomyOverrides();
    unsubMeta();
  };
}

function buildCustomGenusDoc(g: CustomGenusInput, user: User): Record<string, unknown> {
  const cleanGenero = sanitizeText(g.genero, 80);
  const genusDoc: Record<string, unknown> = {
    genero: cleanGenero,
    subfamilia: g.subfamilia,
    tribu: sanitizeText(g.tribu, 60),
    subtribu: sanitizeText(g.subtribu, 80),
    convergencia: Boolean(g.convergencia),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    isPublic: true,
  };
  if (g.convergencia && g.subtribusParentales && g.subtribusParentales.length === 2) {
    genusDoc.subtribusParentales = [
      sanitizeText(g.subtribusParentales[0], 40),
      sanitizeText(g.subtribusParentales[1], 40),
    ];
  }
  return genusDoc;
}

function buildMetadataDoc(user: User, addedCount: number): Record<string, unknown> {
  return {
    updatedAt: serverTimestamp(),
    updatedBy: user.uid,
    addedCount: Math.min(50000, Math.max(0, Math.round(addedCount))),
    isPublic: true,
  };
}

export async function saveNewHybridsBatch(params: {
  hybrids: CloudHybridInput[];
  customGenera: CustomGenusInput[];
  currentCloudCount: number;
  user: User;
}): Promise<number> {
  const { hybrids, customGenera, currentCloudCount, user } = params;
  if (hybrids.length === 0) return 0;

  const batch = writeBatch(db);

  for (const g of customGenera) {
    const cleanGenero = sanitizeText(g.genero, 80);
    const genusId = makeSafeDocId('gen', cleanGenero);
    batch.set(doc(db, 'custom_genera', genusId), buildCustomGenusDoc(g, user));
  }

  for (const h of hybrids) {
    const cleanGenus = sanitizeText(h.genus, 80);
    const cleanGrex = sanitizeText(h.grexName, 120);
    const cleanSeed = sanitizeText(h.seedParent, 160);
    const cleanPollen = sanitizeText(h.pollenParent, 160);
    const cleanYear = Math.min(2100, Math.max(1990, Math.round(h.year)));
    const hybridId = makeSafeDocId('hyb', `${cleanGenus}_${cleanGrex}`);

    batch.set(doc(db, 'hybrids', hybridId), {
      genus: cleanGenus,
      grexName: cleanGrex,
      seedParent: cleanSeed,
      pollenParent: cleanPollen,
      year: cleanYear,
      registrant: sanitizeText(h.registrant || 'Ecuagenera', 80),
      observations: sanitizeText(
        h.observations || 'Registro incorporado en línea (RHS / Ecuagenera)',
        240
      ),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      isPublic: true,
    });
  }

  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount + hybrids.length));

  try {
    await batch.commit();
    return hybrids.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'hybrids');
  }
}

export async function updateCloudHybrid(params: {
  cloudId: string;
  data: CloudHybridInput;
  newGenus?: CustomGenusInput | null;
  currentCloudCount: number;
  user: User;
}): Promise<void> {
  const { cloudId, data, newGenus, currentCloudCount, user } = params;
  const batch = writeBatch(db);

  if (newGenus) {
    const genusId = makeSafeDocId('gen', newGenus.genero);
    batch.set(doc(db, 'custom_genera', genusId), buildCustomGenusDoc(newGenus, user));
  }

  batch.update(doc(db, 'hybrids', cloudId), {
    genus: sanitizeText(data.genus, 80),
    grexName: sanitizeText(data.grexName, 120),
    seedParent: sanitizeText(data.seedParent, 160),
    pollenParent: sanitizeText(data.pollenParent, 160),
    year: Math.min(2100, Math.max(1990, Math.round(data.year))),
    registrant: sanitizeText(data.registrant || 'Ecuagenera', 80),
    observations: sanitizeText(data.observations || '', 240),
  });

  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `hybrids/${cloudId}`);
  }
}

export async function deleteCloudHybrid(params: {
  cloudId: string;
  currentCloudCount: number;
  user: User;
}): Promise<void> {
  const { cloudId, currentCloudCount, user } = params;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'hybrids', cloudId));
  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount - 1));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hybrids/${cloudId}`);
  }
}

export async function saveBaseHybridOverride(params: {
  baseId: number;
  deleted: boolean;
  data: CloudHybridInput;
  newGenus?: CustomGenusInput | null;
  currentCloudCount: number;
  user: User;
}): Promise<void> {
  const { baseId, deleted, data, newGenus, currentCloudCount, user } = params;
  const overrideId = makeBaseOverrideDocId(baseId);
  const batch = writeBatch(db);

  if (newGenus && !deleted) {
    const genusId = makeSafeDocId('gen', newGenus.genero);
    batch.set(doc(db, 'custom_genera', genusId), buildCustomGenusDoc(newGenus, user));
  }

  batch.set(doc(db, 'hybrid_overrides', overrideId), {
    baseId: Math.round(baseId),
    deleted: Boolean(deleted),
    genus: sanitizeText(data.genus, 80),
    grexName: sanitizeText(data.grexName, 120),
    seedParent: sanitizeText(data.seedParent, 160),
    pollenParent: sanitizeText(data.pollenParent, 160),
    year: Math.min(2100, Math.max(1990, Math.round(data.year))),
    registrant: sanitizeText(data.registrant || 'Ecuagenera', 80),
    observations: sanitizeText(data.observations || '', 240),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
    isPublic: true,
  });

  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hybrid_overrides/${overrideId}`);
  }
}

export async function revertBaseHybridOverride(params: {
  baseId: number;
  currentCloudCount: number;
  user: User;
}): Promise<void> {
  const { baseId, currentCloudCount, user } = params;
  const overrideId = makeBaseOverrideDocId(baseId);
  const batch = writeBatch(db);

  batch.delete(doc(db, 'hybrid_overrides', overrideId));
  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hybrid_overrides/${overrideId}`);
  }
}

export async function saveTaxonomyOverride(params: {
  override: TaxonomyOverrideInput;
  currentCloudCount: number;
  user: User;
}): Promise<void> {
  const { override, currentCloudCount, user } = params;
  const cleanSource = sanitizeText(override.sourceGenero, 80);
  const cleanTarget = sanitizeText(override.targetGenero, 80);
  const overrideId = makeTaxonomyOverrideDocId(cleanSource);

  const payload: Record<string, unknown> = {
    sourceGenero: cleanSource,
    targetGenero: cleanTarget,
    subfamilia: override.subfamilia,
    tribu: sanitizeText(override.tribu, 60),
    subtribu: sanitizeText(override.subtribu, 80),
    convergencia: Boolean(override.convergencia),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
    isPublic: true,
  };

  if (
    override.convergencia &&
    override.subtribusParentales &&
    override.subtribusParentales.length === 2
  ) {
    payload.subtribusParentales = [
      sanitizeText(override.subtribusParentales[0], 40),
      sanitizeText(override.subtribusParentales[1], 40),
    ];
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'taxonomy_overrides', overrideId), payload);
  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `taxonomy_overrides/${overrideId}`);
  }
}

export async function revertTaxonomyOverride(params: {
  overrideId: string;
  currentCloudCount: number;
  user: User;
}): Promise<void> {
  const { overrideId, currentCloudCount, user } = params;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'taxonomy_overrides', overrideId));
  batch.set(doc(db, 'metadata', 'catalog'), buildMetadataDoc(user, currentCloudCount));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `taxonomy_overrides/${overrideId}`);
  }
}
