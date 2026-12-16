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
} from 'lucide-react';
import { AddHybridsModal } from './components/AddHybridsModal';
import { GenusDetailModal } from './components/GenusDetailModal';
import { OrchidBubbleChart } from './components/OrchidBubbleChart';
import { auth, googleProvider } from './firebase';
import {
  CloudCatalogSnapshot,
  checkUserIsAdmin,
  deleteCloudHybrid,
  saveNewHybridsBatch,
  subscribePublicCatalog,
} from './services/catalogService';
import { CloudHybridInput, CustomGenusInput } from './types/orchid';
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
  const [exportingPng, setExportingPng] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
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
    () => buildMergedCatalog(cloudSnapshot.cloudHybrids, cloudSnapshot.customGenera),
    [cloudSnapshot.cloudHybrids, cloudSnapshot.customGenera]
  );

  const lastUpdatedLabel = useMemo(
    () => formatSpanishShortDate(cloudSnapshot.lastUpdatedAt),
    [cloudSnapshot.lastUpdatedAt]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          'Este dominio aún no está autorizado en Firebase Auth. Puedes agregar nuevos híbridos iniciando sesión desde la app en AI Studio (ambas comparten la misma base de datos) o añadiendo este dominio en Firebase Console → Authentication → Authorized domains.'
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

  const handleDeleteCloudHybrid = useCallback(
    async (cloudId: string): Promise<void> => {
      if (!user || !isAdmin) {
        throw new Error('Permisos de administrador requeridos para eliminar registros.');
      }
      await deleteCloudHybrid({
        cloudId,
        currentCloudCount: cloudSnapshot.cloudHybrids.length,
        user,
      });
      setFeedbackBanner('Registro en línea eliminado y gráfico actualizado automáticamente.');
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

              <div className="hidden items-center gap-4 text-xs text-slate-500 xl:flex">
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

              <div className="flex items-center gap-2 shrink-0">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar híbridos
                  </button>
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
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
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
                      (+{catalog.stats.cloudHybridsCount} en línea)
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
                Haz clic en cualquier burbuja o etiqueta en cursiva para explorar sus cruces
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

      {/* Área principal del diagrama SVG proporcional */}
      <main
        className={`mx-auto w-full max-w-[1640px] flex-1 ${
          isEmbedMode ? 'p-2 sm:p-3' : 'p-4 sm:px-6 sm:py-5'
        }`}
      >
        <OrchidBubbleChart
          svgRef={svgRef}
          generaMap={catalog.generaMap}
          stats={catalog.stats}
          lastUpdatedLabel={lastUpdatedLabel}
          selectedGenus={selectedGenus}
          highlightedSubtribe={highlightedSubtribe}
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
        onDeleteCloudHybrid={!isEmbedMode && isAdmin ? handleDeleteCloudHybrid : undefined}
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
    </div>
  );
}

export default App;
