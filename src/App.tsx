import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { AddHybridsModal } from './components/AddHybridsModal';
import { CatalogManagerModal } from './components/CatalogManagerModal';
import { EditGenusTaxonomyModal } from './components/EditGenusTaxonomyModal';
import { EditHybridModal } from './components/EditHybridModal';
import { GenusDetailModal } from './components/GenusDetailModal';
import {
  HomeNameSearch,
  SearchScope,
  filterHybridsByName,
  tokenizeSearchQuery,
} from './components/HomeNameSearch';
import { OrchidBubbleChart } from './components/OrchidBubbleChart';
import { auth, googleProvider } from './firebase';
import {
  CloudCatalogSnapshot,
  checkUserIsAdmin,
  deleteCloudHybrid,
  revertBaseHybridOverride,
  revertTaxonomyOverride,
  saveBaseHybridOverride,
  saveNewHybridsBatch,
  saveTaxonomyOverride,
  subscribePublicCatalog,
  updateCloudHybrid,
} from './services/catalogService';
import {
  CloudHybridInput,
  CustomGenusInput,
  HybridRecord,
  LinkedGenusData,
  TaxonomyOverrideInput,
} from './types/orchid';
import { buildMergedCatalog } from './utils/excelParser';
import { exportPngFromSvg, exportSvgElement } from './utils/exportChart';

const DEFAULT_LAST_UPDATED_LABEL = '16 dic 2026';

function formatSpanishShortDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return DEFAULT_LAST_UPDATED_LABEL;
  const formatted = new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return formatted.replace(/\./g, '').replace(/\s+/g, ' ').trim();
}

export function App() {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const isEmbedMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('embed') === '1';
  }, []);

  // Estado sincronizado en la nube (solo lectura pública + escritura admin)
  const [cloudSnapshot, setCloudSnapshot] = useState<CloudCatalogSnapshot>({
    cloudHybrids: [],
    customGenera: [],
    hybridOverrides: [],
    taxonomyOverrides: [],
    lastUpdatedAt: null,
    addedCount: 0,
  });
  const [cloudError, setCloudError] = useState<string | null>(null);

  // Autenticación Google y verificación de administrador
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Interacción del diagrama y modales
  const [selectedGenus, setSelectedGenus] = useState<string | null>(null);
  const [highlightedSubtribe, setHighlightedSubtribe] = useState<string | null>(null);
  const [nameSearchQuery, setNameSearchQuery] = useState('');
  const [nameSearchScope, setNameSearchScope] = useState<SearchScope>('ALL');
  const [exportingPng, setExportingPng] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [catalogManagerOpen, setCatalogManagerOpen] = useState(false);
  const [editingHybrid, setEditingHybrid] = useState<HybridRecord | null>(null);
  const [editingGenusTaxonomy, setEditingGenusTaxonomy] = useState<LinkedGenusData | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Suscripción en tiempo real al catálogo público de Firestore
  useEffect(() => {
    const unsubscribe = subscribePublicCatalog(
      (snapshot) => {
        setCloudSnapshot(snapshot);
        setCloudError(null);
      },
      () => {
        setCloudError(
          'Mostrando el catálogo base embebido (757 híbridos); la sincronización en la nube no respondió.'
        );
      }
    );
    return unsubscribe;
  }, []);

  // Suscripción al estado de autenticación Firebase
  useEffect(() => {
    if (isEmbedMode) return;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthNotice(null);
      if (!currentUser) {
        setIsAdmin(false);
        return;
      }
      try {
        const adminStatus = await checkUserIsAdmin(currentUser);
        setIsAdmin(adminStatus);
        if (!adminStatus) {
          setAuthNotice(
            `Sesión iniciada como ${currentUser.email ?? 'usuario'}, sin permisos de editor autorizados.`
          );
        }
      } catch {
        setIsAdmin(false);
      }
    });
    return unsubscribe;
  }, [isEmbedMode]);

  const catalog = useMemo(
    () =>
      buildMergedCatalog(
        cloudSnapshot.cloudHybrids,
        cloudSnapshot.customGenera,
        cloudSnapshot.hybridOverrides,
        cloudSnapshot.taxonomyOverrides
      ),
    [
      cloudSnapshot.cloudHybrids,
      cloudSnapshot.customGenera,
      cloudSnapshot.hybridOverrides,
      cloudSnapshot.taxonomyOverrides,
    ]
  );

  const lastUpdatedLabel = useMemo(
    () => formatSpanishShortDate(cloudSnapshot.lastUpdatedAt),
    [cloudSnapshot.lastUpdatedAt]
  );

  const searchMatchingGenera = useMemo(() => {
    if (tokenizeSearchQuery(nameSearchQuery).length === 0) return null;
    const matches = filterHybridsByName(catalog.allHybrids, nameSearchQuery, nameSearchScope);
    const set = new Set<string>();
    for (const h of matches) set.add(h.genus);
    return set;
  }, [catalog.allHybrids, nameSearchQuery, nameSearchScope]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          'Este dominio aún no está autorizado en Firebase Auth. Puedes agregar o editar híbridos iniciando sesión desde la app en AI Studio (ambas comparten la misma base de datos) o añadiendo este dominio en Firebase Console → Authentication → Authorized domains.'
        );
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthNotice('No se pudo completar el inicio de sesión con Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setIsAdmin(false);
      setAddModalOpen(false);
      setCatalogManagerOpen(false);
      setEditingHybrid(null);
      setEditingGenusTaxonomy(null);
      setAuthNotice(null);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSaveNewHybrids = useCallback(
    async (payload: {
      hybrids: CloudHybridInput[];
      customGenera: CustomGenusInput[];
    }): Promise<number> => {
      if (!user || !isAdmin) {
        throw new Error('Debes iniciar sesión con una cuenta de administrador autorizada.');
      }
      const savedCount = await saveNewHybridsBatch({
        hybrids: payload.hybrids,
        customGenera: payload.customGenera,
        currentCloudCount: cloudSnapshot.cloudHybrids.length,
        user,
      });
      setFeedbackBanner(
        `Se integraron ${savedCount} ${savedCount === 1 ? 'nuevo híbrido' : 'nuevos híbridos'} al diagrama y la fecha de actualización quedó sincronizada.`
      );
      return savedCount;
    },
    [user, isAdmin, cloudSnapshot.cloudHybrids.length]
  );

  const handleSaveEditedHybrid = useCallback(
    async (payload: {
      hybrid: HybridRecord;
      updatedData: CloudHybridInput;
      newGenus?: CustomGenusInput | null;
    }): Promise<void> => {
      if (!user || !isAdmin) {
        throw new Error('Permisos de administrador requeridos para editar registros.');
      }
      const { hybrid, updatedData, newGenus } = payload;

      if (hybrid.isCloud && hybrid.cloudId) {
        await updateCloudHybrid({
          cloudId: hybrid.cloudId,
          data: updatedData,
          newGenus,
          currentCloudCount: cloudSnapshot.cloudHybrids.length,
          user,
        });
      } else if (hybrid.baseId) {
        await saveBaseHybridOverride({
          baseId: hybrid.baseId,
          deleted: false,
          data: updatedData,
          newGenus,
          currentCloudCount: cloudSnapshot.cloudHybrids.length,
          user,
        });
      }

      setFeedbackBanner(
        `Se actualizó «${updatedData.genus} ${updatedData.grexName}» y se sincronizó el gráfico.`
      );
    },
    [user, isAdmin, cloudSnapshot.cloudHybrids.length]
  );

  const handleDeleteHybrid = useCallback(
    async (hybrid: HybridRecord): Promise<void> => {
      if (!user || !isAdmin) {
        throw new Error('Permisos de administrador requeridos para eliminar registros.');
      }

      if (hybrid.isCloud && hybrid.cloudId) {
        await deleteCloudHybrid({
          cloudId: hybrid.cloudId,
          currentCloudCount: cloudSnapshot.cloudHybrids.length,
          user,
        });
        setFeedbackBanner(
          `Se eliminó «${hybrid.genus} ${hybrid.grexName}» y se actualizó el gráfico.`
        );
      } else if (hybrid.baseId) {
        await saveBaseHybridOverride({
          baseId: hybrid.baseId,
          deleted: true,
          data: {
            genus: hybrid.genus,
            grexName: hybrid.grexName,
            seedParent: hybrid.seedParent,
            pollenParent: hybrid.pollenParent,
            year: hybrid.year ?? 2026,
            registrant: hybrid.registrant || 'Ecuagenera',
            observations: hybrid.observations || '',
          },
          currentCloudCount: cloudSnapshot.cloudHybrids.length,
          user,
        });
        setFeedbackBanner(
          `Se ocultó «${hybrid.genus} ${hybrid.grexName}» del catálogo (puedes restaurarlo en Gestionar catálogo → Ocultos).`
        );
      }
    },
    [user, isAdmin, cloudSnapshot.cloudHybrids.length]
  );

  const handleRevertBaseHybrid = useCallback(
    async (baseId: number): Promise<void> => {
      if (!user || !isAdmin) {
        throw new Error('Permisos de administrador requeridos para restaurar registros.');
      }
      await revertBaseHybridOverride({
        baseId,
        currentCloudCount: cloudSnapshot.cloudHybrids.length,
        user,
      });
      setFeedbackBanner('Registro histórico restaurado a su valor original RHS.');
    },
    [user, isAdmin, cloudSnapshot.cloudHybrids.length]
  );

  const handleSaveTaxonomyOverride = useCallback(
    async (override: TaxonomyOverrideInput): Promise<void> => {
      if (!user || !isAdmin) {
        throw new Error('Permisos de administrador requeridos para actualizar taxonomía.');
      }
      await saveTaxonomyOverride({
        override,
        currentCloudCount: cloudSnapshot.cloudHybrids.length,
        user,
      });
      if (
        selectedGenus &&
        (selectedGenus.toLowerCase() === override.sourceGenero.toLowerCase() ||
          selectedGenus.toLowerCase() === (editingGenusTaxonomy?.genero.toLowerCase() ?? ''))
      ) {
        setSelectedGenus(override.targetGenero);
      }
      const isRenameOrMerge =
        override.sourceGenero.toLowerCase() !== override.targetGenero.toLowerCase();
      setFeedbackBanner(
        isRenameOrMerge
          ? `Taxonomía actualizada: ${override.sourceGenero} → ${override.targetGenero} (${override.subtribu}).`
          : `Taxonomía de ${override.targetGenero} actualizada a ${override.subfamilia} · ${override.tribu} · ${override.subtribu}.`
      );
    },
    [user, isAdmin, cloudSnapshot.cloudHybrids.length, selectedGenus, editingGenusTaxonomy]
  );

  const handleRevertTaxonomyOverride = useCallback(
    async (overrideId: string): Promise<void> => {
      if (!user || !isAdmin) {
        throw new Error('Permisos de administrador requeridos para restaurar taxonomía.');
      }
      await revertTaxonomyOverride({
        overrideId,
        currentCloudCount: cloudSnapshot.cloudHybrids.length,
        user,
      });
      setFeedbackBanner('Taxonomía del género restaurada a la clasificación base Chase et al. (2015).');
    },
    [user, isAdmin, cloudSnapshot.cloudHybrids.length]
  );

  const exportFileBase = `ecuagenera-hibridos-${catalog.stats.minYear}-${catalog.stats.maxYear}`;

  const handleExportSvg = useCallback(() => {
    if (!svgRef.current) return;
    exportSvgElement(svgRef.current, exportFileBase);
  }, [exportFileBase]);

  const handleExportPng = useCallback(async () => {
    if (!svgRef.current) return;
    try {
      setExportingPng(true);
      await exportPngFromSvg(svgRef.current, exportFileBase, 3);
    } finally {
      setExportingPng(false);
    }
  }, [exportFileBase]);

  const selectedGenusData = selectedGenus
    ? catalog.generaMap.get(selectedGenus) ?? null
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Cabecera: ultra-limpia en modo Google Sites (?embed=1) o escritorio científico completo */}
      {isEmbedMode ? (
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-3 py-2 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span className="font-mono font-semibold tabular-nums text-slate-800">
                n = {catalog.stats.totalHybrids} híbridos · {catalog.stats.totalGenera} géneros grex
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-500">
                Haz clic en cualquier burbuja para ver los cruces
              </span>
              {highlightedSubtribe && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setHighlightedSubtribe(null)}
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Limpiar filtro (
                    {highlightedSubtribe === 'CONVERGENCIA'
                      ? 'Cruce intersubtribal'
                      : highlightedSubtribe}
                    )
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportSvg}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                SVG
              </button>
              <button
                type="button"
                disabled={exportingPng}
                onClick={handleExportPng}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {exportingPng ? 'Generando...' : 'PNG (3×)'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
              <div className="min-w-0 truncate text-base font-bold tracking-tight text-slate-900">
                Ecuagenera · Atlas Taxonómico de Híbridos ({catalog.stats.minYear}–{catalog.stats.maxYear})
              </div>

              <div className="hidden items-center gap-4 text-xs text-slate-500 2xl:flex">
                <span className="font-mono tabular-nums text-slate-700">
                  n = {catalog.stats.totalHybrids} híbridos
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {catalog.stats.totalGenera} géneros grex
                </span>
                <span aria-hidden="true">·</span>
                <span>Chase et al. (2015) / RHS</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAddModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Agregar híbridos
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatalogManagerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Gestionar catálogo
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar SVG
                </button>

                <button
                  type="button"
                  disabled={exportingPng}
                  onClick={handleExportPng}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                    isAdmin
                      ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  {exportingPng ? 'Generando PNG...' : 'Exportar PNG (3×)'}
                </button>

                {!user ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Acceso editor
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleSignOut}
                    title={user.email ?? 'Cerrar sesión'}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Salir
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Barra secundaria de contexto, notificaciones y filtro activo */}
          <div className="border-b border-slate-200 bg-slate-50">
            <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Catálogo sincronizado: {catalog.stats.totalHybrids} híbridos en{' '}
                  {catalog.stats.totalGenera} géneros grex
                  {catalog.stats.cloudHybridsCount > 0 && (
                    <span className="font-mono text-slate-600">
                      · +{catalog.stats.cloudHybridsCount} en línea
                    </span>
                  )}
                  {(catalog.stats.editedHybridsCount > 0 ||
                    catalog.stats.taxonomyOverridesCount > 0) && (
                    <span className="font-mono text-slate-600">
                      · {catalog.stats.editedHybridsCount + catalog.stats.taxonomyOverridesCount}{' '}
                      ajuste(s)
                    </span>
                  )}
                </span>

                {highlightedSubtribe && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setHighlightedSubtribe(null)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Limpiar filtro (
                      {highlightedSubtribe === 'CONVERGENCIA'
                        ? 'Cruce intersubtribal'
                        : highlightedSubtribe}
                      )
                    </button>
                  </>
                )}
              </div>

              <div className="text-xs text-slate-500">
                {isAdmin
                  ? 'Haz clic en cualquier burbuja para editar sus híbridos o taxonomía, o usa Gestionar catálogo'
                  : 'Haz clic en cualquier burbuja o etiqueta en cursiva para explorar sus cruces'}
              </div>
            </div>
          </div>

          {(feedbackBanner || authNotice || cloudError) && (
            <div className="border-b border-slate-200 bg-white">
              <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
                {feedbackBanner && (
                  <span className="font-medium text-emerald-700">{feedbackBanner}</span>
                )}
                {authNotice && (
                  <span className="font-medium text-amber-700">{authNotice}</span>
                )}
                {cloudError && (
                  <span className="font-medium text-amber-700">{cloudError}</span>
                )}
                {feedbackBanner && (
                  <button
                    type="button"
                    onClick={() => setFeedbackBanner(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Ocultar
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Área principal: buscador de nombres + diagrama SVG proporcional */}
      <main
        className={`mx-auto w-full max-w-[1640px] flex-1 ${
          isEmbedMode ? 'p-2 sm:p-3' : 'p-4 sm:px-6 sm:py-5'
        }`}
      >
        <HomeNameSearch
          query={nameSearchQuery}
          scope={nameSearchScope}
          allHybrids={catalog.allHybrids}
          generaMap={catalog.generaMap}
          isAdmin={!isEmbedMode && isAdmin}
          onQueryChange={setNameSearchQuery}
          onScopeChange={setNameSearchScope}
          onSelectGenus={(genus) => setSelectedGenus(genus)}
          onEditHybrid={!isEmbedMode && isAdmin ? (h) => setEditingHybrid(h) : undefined}
        />

        <OrchidBubbleChart
          svgRef={svgRef}
          generaMap={catalog.generaMap}
          stats={catalog.stats}
          lastUpdatedLabel={lastUpdatedLabel}
          selectedGenus={selectedGenus}
          highlightedSubtribe={highlightedSubtribe}
          searchMatchingGenera={searchMatchingGenera}
          onSelectGenus={(genus) => setSelectedGenus(genus)}
          onToggleLegendSubtribe={(subKey) =>
            setHighlightedSubtribe((prev) => (prev === subKey ? null : subKey))
          }
        />
      </main>

      {/* Ventana modal centrada con tabla amplia al hacer clic en un género */}
      <GenusDetailModal
        genusData={selectedGenusData}
        exportingPng={exportingPng}
        isAdmin={!isEmbedMode && isAdmin}
        onClose={() => setSelectedGenus(null)}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
        onEditHybrid={!isEmbedMode && isAdmin ? (h) => setEditingHybrid(h) : undefined}
        onEditTaxonomy={!isEmbedMode && isAdmin ? (g) => setEditingGenusTaxonomy(g) : undefined}
      />

      {/* Ventana modal de administración para pegar 3 o 4 columnas */}
      {!isEmbedMode && isAdmin && user && (
        <AddHybridsModal
          isOpen={addModalOpen}
          generaMap={catalog.generaMap}
          existingHybrids={catalog.allHybrids}
          adminEmail={user.email ?? ''}
          onClose={() => setAddModalOpen(false)}
          onSave={handleSaveNewHybrids}
        />
      )}

      {/* Ventana modal de buscador global y gestión taxonómica */}
      {!isEmbedMode && isAdmin && user && (
        <CatalogManagerModal
          isOpen={catalogManagerOpen}
          allHybrids={catalog.allHybrids}
          deletedBaseHybrids={catalog.deletedBaseHybrids}
          generaMap={catalog.generaMap}
          taxonomyOverrides={cloudSnapshot.taxonomyOverrides}
          onClose={() => setCatalogManagerOpen(false)}
          onEditHybrid={(h) => setEditingHybrid(h)}
          onEditGenusTaxonomy={(g) => setEditingGenusTaxonomy(g)}
          onRevertBaseHybrid={handleRevertBaseHybrid}
          onRevertTaxonomyOverride={handleRevertTaxonomyOverride}
        />
      )}

      {/* Modal de edición individual de cualquier híbrido (histórico o en línea) */}
      {!isEmbedMode && isAdmin && user && (
        <EditHybridModal
          hybrid={editingHybrid}
          generaMap={catalog.generaMap}
          onClose={() => setEditingHybrid(null)}
          onSave={handleSaveEditedHybrid}
          onDelete={handleDeleteHybrid}
          onRevertBase={handleRevertBaseHybrid}
        />
      )}

      {/* Modal de actualización taxonómica, renombramiento y fusión de género */}
      {!isEmbedMode && isAdmin && user && (
        <EditGenusTaxonomyModal
          genusData={editingGenusTaxonomy}
          generaMap={catalog.generaMap}
          onClose={() => setEditingGenusTaxonomy(null)}
          onSave={handleSaveTaxonomyOverride}
          onRevert={handleRevertTaxonomyOverride}
        />
      )}
    </div>
  );
}

export default App;
