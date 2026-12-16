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
  HybridRecord,
} from '../types/orchid';

export interface CloudCatalogSnapshot {
  cloudHybrids: HybridRecord[];
  customGenera: GenusValidationEntry[];
  lastUpdatedAt: Date | null;
  addedCount: number;
}

function sanitizeText(value: string, maxLen: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function makeSafeDocId(prefix: string, seed: string): string {
  const slug = seed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${slug || 'item'}_${ts}_${rand}`.slice(0, 120);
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
  let lastUpdatedAt: Date | null = null;
  let addedCount = 0;

  const emit = () => {
    onUpdate({
      cloudHybrids,
      customGenera,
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
    unsubMeta();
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

  // Firestore batch limit is 500 operations; chunk safely if large paste
  const batch = writeBatch(db);

  for (const g of customGenera) {
    const cleanGenero = sanitizeText(g.genero, 80);
    const genusId = makeSafeDocId('gen', cleanGenero);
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
    batch.set(doc(db, 'custom_genera', genusId), genusDoc);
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

  batch.set(doc(db, 'metadata', 'catalog'), {
    updatedAt: serverTimestamp(),
    updatedBy: user.uid,
    addedCount: Math.min(50000, currentCloudCount + hybrids.length),
    isPublic: true,
  });

  try {
    await batch.commit();
    return hybrids.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'hybrids');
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
  batch.set(doc(db, 'metadata', 'catalog'), {
    updatedAt: serverTimestamp(),
    updatedBy: user.uid,
    addedCount: Math.max(0, currentCloudCount - 1),
    isPublic: true,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hybrids/${cloudId}`);
  }
}
