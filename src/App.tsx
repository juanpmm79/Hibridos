import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Image as ImageIcon,
  RotateCcw,
} from 'lucide-react';
import { GenusDetailModal } from './components/GenusDetailModal';
import { OrchidBubbleChart } from './components/OrchidBubbleChart';
import { createEmbeddedDataset } from './utils/excelParser';
import { exportPngFromSvg, exportSvgElement } from './utils/exportChart';

export function App() {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const dataset = useMemo(() => createEmbeddedDataset(), []);

  const [selectedGenus, setSelectedGenus] = useState<string | null>(null);
  const [highlightedSubtribe, setHighlightedSubtribe] = useState<string | null>(null);
  const [exportingPng, setExportingPng] = useState(false);

  const handleExportSvg = useCallback(() => {
    if (!svgRef.current) return;
    exportSvgElement(svgRef.current, 'ecuagenera-hibridos-2004-2026');
  }, []);

  const handleExportPng = useCallback(async () => {
    if (!svgRef.current) return;
    try {
      setExportingPng(true);
      await exportPngFromSvg(svgRef.current, 'ecuagenera-hibridos-2004-2026', 3);
    } finally {
      setExportingPng(false);
    }
  }, []);

  const selectedGenusData = selectedGenus
    ? dataset.generaMap.get(selectedGenus) ?? null
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Cabecera técnica limpia */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1640px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
          <div className="min-w-0 truncate text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Ecuagenera · Atlas Taxonómico de Híbridos (2004–2026)
          </div>

          <div className="hidden items-center gap-4 text-xs text-slate-500 lg:flex">
            <span className="font-mono tabular-nums text-slate-700">
              n = {dataset.report.totalHybrids} híbridos
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {dataset.report.totalGenera} géneros grex
            </span>
            <span aria-hidden="true">·</span>
            <span>Chase et al. (2015) / RHS</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {exportingPng ? 'Generando PNG...' : 'Exportar PNG (3×)'}
            </button>
          </div>
        </div>
      </header>

      {/* Barra secundaria de contexto y filtro activo */}
      <div className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Base de datos completa integrada: {dataset.report.totalHybrids} híbridos vinculados en{' '}
              {dataset.report.totalGenera} géneros grex (2004–2026)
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

      {/* Área principal del diagrama SVG proporcional */}
      <main className="mx-auto w-full max-w-[1640px] flex-1 p-4 sm:px-6 sm:py-5">
        <OrchidBubbleChart
          svgRef={svgRef}
          generaMap={dataset.generaMap}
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
        onClose={() => setSelectedGenus(null)}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
      />
    </div>
  );
}

export default App;
