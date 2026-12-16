import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Move, Plus } from 'lucide-react';
import { LEGEND_ITEMS, SUBTRIBE_COLORS } from '../data/taxonomyValidation';
import { CatalogStats, LinkedGenusData } from '../types/orchid';

export const RADIUS_K = 5.8;
const radiusForCount = (n: number) => RADIUS_K * Math.sqrt(Math.max(n, 0));

const MIN_SCALE = 0.7;
const MAX_SCALE = 3.5;

type LabelPlacement = 'inside' | 'bottom' | 'right' | 'bottom-split';

interface BubbleNodeLayout {
  genero: string;
  x: number;
  y: number;
  placement: LabelPlacement;
  insideLines?: string[];
  subtribuKey: string;
  splitSubtribus?: [string, string];
  fontSize?: number;
  isCustom?: boolean;
}

const BASE_BUBBLE_LAYOUTS: BubbleNodeLayout[] = [
  // ================= CYPRIPEDIOIDEAE =================
  { genero: 'Phragmipedium', x: 1415, y: 198, placement: 'inside', insideLines: ['Phragmipedium'], subtribuKey: 'Sin subtribu (Cyp.)' },
  { genero: 'Paphiopedilum', x: 1415, y: 294, placement: 'bottom', subtribuKey: 'Sin subtribu (Cyp.)' },

  // ================= CYMBIDIEAE -> Stanhopeinae =================
  { genero: 'Stanhopea', x: 78, y: 214, placement: 'bottom', subtribuKey: 'Stanhopeinae' },
  { genero: 'Aciopea', x: 154, y: 214, placement: 'bottom', subtribuKey: 'Stanhopeinae' },
  { genero: 'Coryhopea', x: 228, y: 214, placement: 'bottom', subtribuKey: 'Stanhopeinae' },
  { genero: 'Paphinopea', x: 78, y: 268, placement: 'bottom', subtribuKey: 'Stanhopeinae' },
  { genero: 'Coryanthes', x: 52, y: 312, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Gonginia', x: 52, y: 334, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Houhopea', x: 52, y: 356, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Houllinia', x: 52, y: 378, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Houllora', x: 158, y: 312, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Soterocycnis', x: 158, y: 334, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Stanbreea', x: 158, y: 356, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },
  { genero: 'Stanmanneta', x: 158, y: 378, placement: 'right', subtribuKey: 'Stanhopeinae', fontSize: 10.5 },

  // Stanhopeinae × Coeliopsidinae (Convergencia)
  { genero: 'Gongomannia', x: 54, y: 454, placement: 'right', subtribuKey: 'Stanhopeinae', splitSubtribus: ['Stanhopeinae', 'Coeliopsidinae'], fontSize: 10.5 },
  { genero: 'Perihopea', x: 168, y: 454, placement: 'right', subtribuKey: 'Stanhopeinae', splitSubtribus: ['Stanhopeinae', 'Coeliopsidinae'], fontSize: 10.5 },

  // Cymbidiinae & Catasetinae
  { genero: 'Cymbidium', x: 92, y: 540, placement: 'bottom', subtribuKey: 'Cymbidiinae' },
  { genero: 'Cycnoches', x: 172, y: 534, placement: 'right', subtribuKey: 'Catasetinae', fontSize: 10.5 },
  { genero: 'Catanoches', x: 172, y: 564, placement: 'right', subtribuKey: 'Catasetinae', fontSize: 10.5 },

  // ================= CYMBIDIEAE -> Oncidiinae =================
  { genero: 'Oncidium', x: 358, y: 248, placement: 'inside', insideLines: ['Oncidium'], subtribuKey: 'Oncidiinae' },
  { genero: 'Cyrtocidium', x: 452, y: 234, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Brassidium', x: 326, y: 344, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Miltoniopsis', x: 394, y: 344, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Oncostele', x: 460, y: 344, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Miltonidium', x: 326, y: 406, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Trichocentrum', x: 394, y: 406, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Brassia', x: 460, y: 406, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Cyrtochilum', x: 354, y: 468, placement: 'bottom', subtribuKey: 'Oncidiinae' },
  { genero: 'Trichopilia', x: 428, y: 468, placement: 'bottom', subtribuKey: 'Oncidiinae' },

  // Oncidiinae listas (2 y 1)
  { genero: 'Cauchostele', x: 506, y: 204, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Gomesa', x: 506, y: 235, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Miltochilum', x: 506, y: 266, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Trichopogon', x: 506, y: 297, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Aliceara', x: 506, y: 328, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Bramesa', x: 506, y: 359, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Caucaea', x: 506, y: 390, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Caucidium', x: 506, y: 421, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Comparettia', x: 506, y: 452, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Cyrassostele', x: 506, y: 483, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },

  { genero: 'Cyrtoniopsis', x: 614, y: 204, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Lockcidium', x: 614, y: 235, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Oncidesa', x: 614, y: 266, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Oncidoglossum', x: 614, y: 297, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Oncidopsis', x: 614, y: 328, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Otocidium', x: 614, y: 359, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Otohartia', x: 614, y: 390, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Rhynchorettia', x: 614, y: 421, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Scelorettia', x: 614, y: 452, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },
  { genero: 'Solenoncidium', x: 614, y: 483, placement: 'right', subtribuKey: 'Oncidiinae', fontSize: 10.5 },

  // Convergencia Oncidiinae × Maxillariinae
  { genero: 'Cyrtollaria', x: 769, y: 294, placement: 'bottom-split', subtribuKey: 'Oncidiinae', splitSubtribus: ['Oncidiinae', 'Maxillariinae'], fontSize: 10 },

  // Convergencia Oncidiinae × Cyrtopodiinae
  { genero: 'Brassochilum', x: 356, y: 566, placement: 'right', subtribuKey: 'Oncidiinae', splitSubtribus: ['Oncidiinae', 'Cyrtopodiinae'] },
  { genero: 'Cyrtocaucaea', x: 528, y: 566, placement: 'right', subtribuKey: 'Oncidiinae', splitSubtribus: ['Oncidiinae', 'Cyrtopodiinae'] },

  // ================= CYMBIDIEAE -> Maxillariinae =================
  { genero: 'Lycaste', x: 868, y: 238, placement: 'inside', insideLines: ['Lycaste'], subtribuKey: 'Maxillariinae' },
  { genero: 'Maxillaria', x: 966, y: 232, placement: 'bottom', subtribuKey: 'Maxillariinae' },
  { genero: 'Angulocaste', x: 858, y: 318, placement: 'bottom', subtribuKey: 'Maxillariinae' },
  { genero: 'Lycida', x: 956, y: 318, placement: 'bottom', subtribuKey: 'Maxillariinae' },
  { genero: 'Maxiluloa', x: 824, y: 374, placement: 'right', subtribuKey: 'Maxillariinae', fontSize: 10.5 },
  { genero: 'Anglyda', x: 824, y: 402, placement: 'right', subtribuKey: 'Maxillariinae', fontSize: 10.5 },
  { genero: 'Maxcastuloa', x: 916, y: 374, placement: 'right', subtribuKey: 'Maxillariinae', fontSize: 10.5 },
  { genero: 'Maxillacaste', x: 916, y: 402, placement: 'right', subtribuKey: 'Maxillariinae', fontSize: 10.5 },

  // ================= CYMBIDIEAE -> Zygopetalinae =================
  { genero: 'Galeopetalum', x: 830, y: 476, placement: 'right', subtribuKey: 'Zygopetalinae' },
  { genero: 'Kefericzella', x: 830, y: 505, placement: 'right', subtribuKey: 'Zygopetalinae' },
  { genero: 'Pescarhyncha', x: 830, y: 534, placement: 'right', subtribuKey: 'Zygopetalinae' },
  { genero: 'Warczatoria', x: 830, y: 563, placement: 'right', subtribuKey: 'Zygopetalinae' },

  // ================= MALAXIDEAE, SOBRALIEAE, COLLABIEAE =================
  { genero: 'Dendrobium', x: 1150, y: 244, placement: 'bottom', subtribuKey: 'Dendrobiinae' },
  { genero: 'Sobralia', x: 1094, y: 432, placement: 'right', subtribuKey: 'Sin subtribu (Epi.)' },
  { genero: 'Calanthe', x: 1094, y: 564, placement: 'right', subtribuKey: 'Sin subtribu (Epi.)' },

  // ================= EPIDENDREAE -> Pleurothallidinae =================
  { genero: 'Masdevallia', x: 110, y: 740, placement: 'inside', insideLines: ['Masdevallia'], subtribuKey: 'Pleurothallidinae' },
  { genero: 'Lepanthes', x: 110, y: 848, placement: 'inside', insideLines: ['Lepanthes'], subtribuKey: 'Pleurothallidinae' },
  { genero: 'Dracula', x: 204, y: 728, placement: 'bottom', subtribuKey: 'Pleurothallidinae' },
  { genero: 'Dracuvallia', x: 204, y: 804, placement: 'bottom', subtribuKey: 'Pleurothallidinae' },
  { genero: 'Pleurothallis', x: 204, y: 868, placement: 'bottom', subtribuKey: 'Pleurothallidinae' },
  { genero: 'Platystele', x: 260, y: 706, placement: 'right', subtribuKey: 'Pleurothallidinae', fontSize: 10.5 },
  { genero: 'Porroglossum', x: 260, y: 760, placement: 'right', subtribuKey: 'Pleurothallidinae', fontSize: 10.5 },
  { genero: 'Porrovallia', x: 260, y: 814, placement: 'right', subtribuKey: 'Pleurothallidinae', fontSize: 10.5 },
  { genero: 'Trisetella', x: 260, y: 868, placement: 'right', subtribuKey: 'Pleurothallidinae', fontSize: 10.5 },

  // ================= EPIDENDREAE -> Chysinae =================
  { genero: 'Chysis', x: 168, y: 954, placement: 'right', subtribuKey: 'Chysinae' },

  // ================= EPIDENDREAE -> Laeliinae =================
  { genero: 'Rhyncholaeliocattleya', x: 464, y: 750, placement: 'inside', insideLines: ['Rhyncholaelio-', 'cattleya'], subtribuKey: 'Laeliinae' },
  { genero: 'Cattleya', x: 596, y: 750, placement: 'inside', insideLines: ['Cattleya'], subtribuKey: 'Laeliinae' },
  { genero: 'Laeliocattleya', x: 464, y: 860, placement: 'inside', insideLines: ['Laelio-', 'cattleya'], subtribuKey: 'Laeliinae' },
  { genero: 'Rhyncattleanthe', x: 558, y: 854, placement: 'bottom', subtribuKey: 'Laeliinae' },
  { genero: 'Epidendrum', x: 638, y: 854, placement: 'bottom', subtribuKey: 'Laeliinae' },
  { genero: 'Cattlianthe', x: 464, y: 936, placement: 'bottom', subtribuKey: 'Laeliinae' },
  { genero: 'Brassocattleya', x: 558, y: 936, placement: 'bottom', subtribuKey: 'Laeliinae' },
  { genero: 'Rhyncatlaelia', x: 638, y: 936, placement: 'bottom', subtribuKey: 'Laeliinae' },

  { genero: 'Brassocatanthe', x: 708, y: 706, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Catyclia', x: 708, y: 764, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Cahuzacara', x: 708, y: 822, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Cattleychea', x: 708, y: 880, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Encyclia', x: 708, y: 938, placement: 'right', subtribuKey: 'Laeliinae' },

  { genero: 'Encyleyvola', x: 862, y: 706, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Epicattleya', x: 862, y: 764, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Epithechea', x: 862, y: 822, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Prosthechea', x: 862, y: 880, placement: 'right', subtribuKey: 'Laeliinae' },
  { genero: 'Rhynchobrassoleya', x: 862, y: 938, placement: 'right', subtribuKey: 'Laeliinae' },

  // ================= VANDEAE -> Aeridinae & Angraecinae =================
  { genero: 'Phalaenopsis', x: 1084, y: 726, placement: 'right', subtribuKey: 'Aeridinae' },
  { genero: 'Cleisocentron', x: 1084, y: 766, placement: 'right', subtribuKey: 'Aeridinae' },
  { genero: 'Sarcochilus', x: 1084, y: 806, placement: 'right', subtribuKey: 'Aeridinae' },

  { genero: 'Aerangis', x: 1084, y: 908, placement: 'right', subtribuKey: 'Angraecinae' },
  { genero: 'Angraecum', x: 1084, y: 948, placement: 'right', subtribuKey: 'Angraecinae' },
];

/**
 * Ranuras de posicionamiento dinámico para géneros grex nuevos (fuera de los 100 base)
 * dentro de cada módulo de subtribu del diagrama SVG.
 */
const CUSTOM_MODULE_SLOTS: Record<
  string,
  Array<{ x: number; y: number; placement: LabelPlacement }>
> = {
  Laeliinae: [
    { x: 708, y: 735, placement: 'right' },
    { x: 862, y: 735, placement: 'right' },
    { x: 708, y: 793, placement: 'right' },
    { x: 862, y: 793, placement: 'right' },
    { x: 708, y: 851, placement: 'right' },
    { x: 862, y: 851, placement: 'right' },
    { x: 708, y: 909, placement: 'right' },
    { x: 862, y: 909, placement: 'right' },
  ],
  Pleurothallidinae: [
    { x: 260, y: 733, placement: 'right' },
    { x: 260, y: 787, placement: 'right' },
    { x: 260, y: 841, placement: 'right' },
    { x: 260, y: 895, placement: 'right' },
  ],
  Oncidiinae: [
    { x: 506, y: 506, placement: 'right' },
    { x: 614, y: 506, placement: 'right' },
    { x: 326, y: 506, placement: 'right' },
    { x: 418, y: 506, placement: 'right' },
  ],
  Stanhopeinae: [
    { x: 158, y: 268, placement: 'right' },
    { x: 158, y: 290, placement: 'right' },
    { x: 52, y: 396, placement: 'right' },
    { x: 158, y: 396, placement: 'right' },
  ],
  Maxillariinae: [
    { x: 824, y: 350, placement: 'right' },
    { x: 916, y: 350, placement: 'right' },
    { x: 824, y: 418, placement: 'right' },
    { x: 916, y: 418, placement: 'right' },
  ],
  Zygopetalinae: [
    { x: 916, y: 476, placement: 'right' },
    { x: 916, y: 505, placement: 'right' },
    { x: 916, y: 534, placement: 'right' },
    { x: 916, y: 563, placement: 'right' },
  ],
  Cymbidiinae: [{ x: 52, y: 576, placement: 'right' }],
  Catasetinae: [{ x: 172, y: 582, placement: 'right' }],
  Dendrobiinae: [
    { x: 1084, y: 304, placement: 'right' },
    { x: 1170, y: 304, placement: 'right' },
  ],
  Aeridinae: [
    { x: 1084, y: 828, placement: 'right' },
    { x: 1168, y: 726, placement: 'right' },
  ],
  Angraecinae: [
    { x: 1084, y: 970, placement: 'right' },
    { x: 1168, y: 908, placement: 'right' },
  ],
  Chysinae: [{ x: 256, y: 954, placement: 'right' }],
  'Sin subtribu (Cyp.)': [
    { x: 1332, y: 294, placement: 'bottom' },
    { x: 1492, y: 294, placement: 'bottom' },
  ],
  'Sin subtribu (Epi.)': [
    { x: 1094, y: 448, placement: 'right' },
    { x: 1094, y: 580, placement: 'right' },
  ],
};

function fmtPct(pct: number): string {
  return pct.toFixed(1).replace('.', ',');
}

function resolveSubtribeColorKey(data: LinkedGenusData): string {
  if (data.subtribusParentales && data.subtribusParentales.length === 2) {
    return data.subtribusParentales[0];
  }
  if (data.subfamilia === 'Cypripedioideae') return 'Sin subtribu (Cyp.)';
  if (data.subtribu === 'Sin subtribu') return 'Sin subtribu (Epi.)';
  return SUBTRIBE_COLORS[data.subtribu] ? data.subtribu : 'Sin subtribu (Epi.)';
}

interface OrchidBubbleChartProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  generaMap: Map<string, LinkedGenusData>;
  stats: CatalogStats;
  lastUpdatedLabel: string;
  selectedGenus: string | null;
  highlightedSubtribe: string | null;
  searchMatchingGenera?: Set<string> | null;
  onSelectGenus: (genus: string) => void;
  onToggleLegendSubtribe: (subtribeKey: string) => void;
}

export const OrchidBubbleChart: React.FC<OrchidBubbleChartProps> = ({
  svgRef,
  generaMap,
  stats,
  lastUpdatedLabel,
  selectedGenus,
  highlightedSubtribe,
  searchMatchingGenera = null,
  onSelectGenus,
  onToggleLegendSubtribe,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [hoveredGenus, setHoveredGenus] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);

  const [transform, setTransform] = useState({ scale: 1, x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  // Combinar los 100 géneros calibrados + géneros reclasificados, renombrados o nuevos
  const { allLayouts, overflowCustomNodes } = useMemo(() => {
    const baseByName = new Map<string, BubbleNodeLayout>();
    for (const node of BASE_BUBBLE_LAYOUTS) {
      baseByName.set(node.genero, node);
    }

    const activeLayouts: BubbleNodeLayout[] = [];
    const placedGenera = new Set<string>();
    const usedBaseSlots = new Set<string>();

    const matchesBaseSlot = (data: LinkedGenusData, baseNode: BubbleNodeLayout): boolean => {
      const subKey = resolveSubtribeColorKey(data);
      const isConv = Boolean(data.convergencia);
      const baseIsConv = Boolean(baseNode.splitSubtribus);
      if (isConv !== baseIsConv) return false;
      if (isConv && baseNode.splitSubtribus && data.subtribusParentales) {
        return (
          data.subtribusParentales[0] === baseNode.splitSubtribus[0] &&
          data.subtribusParentales[1] === baseNode.splitSubtribus[1]
        );
      }
      return subKey === baseNode.subtribuKey;
    };

    // 1. Mantener en su posición calibrada los géneros base cuya subtribu/convergencia no cambió
    for (const baseNode of BASE_BUBBLE_LAYOUTS) {
      const data = generaMap.get(baseNode.genero);
      if (!data) continue;
      if (matchesBaseSlot(data, baseNode)) {
        activeLayouts.push(baseNode);
        placedGenera.add(data.genero);
        usedBaseSlots.add(baseNode.genero);
      }
    }

    // 2. Si un género base fue renombrado sin cambiar de subtribu, heredar su ranura calibrada
    for (const data of generaMap.values()) {
      if (placedGenera.has(data.genero)) continue;
      if (!data.renamedFrom) continue;
      const prevSlot = baseByName.get(data.renamedFrom);
      if (prevSlot && !usedBaseSlots.has(prevSlot.genero) && matchesBaseSlot(data, prevSlot)) {
        activeLayouts.push({
          ...prevSlot,
          genero: data.genero,
          insideLines: prevSlot.placement === 'inside' ? [data.genero] : undefined,
        });
        placedGenera.add(data.genero);
        usedBaseSlots.add(prevSlot.genero);
      }
    }

    // 3. Ubicar géneros nuevos o reclasificados a otra subtribu en las ranuras del módulo destino
    const slotUsage: Record<string, number> = {};
    const overflow: LinkedGenusData[] = [];

    for (const data of generaMap.values()) {
      if (placedGenera.has(data.genero)) continue;
      const subKey = resolveSubtribeColorKey(data);
      const moduleSlots = CUSTOM_MODULE_SLOTS[subKey] ?? [];
      const usedIdx = slotUsage[subKey] ?? 0;

      if (usedIdx < moduleSlots.length) {
        const slot = moduleSlots[usedIdx];
        slotUsage[subKey] = usedIdx + 1;
        activeLayouts.push({
          genero: data.genero,
          x: slot.x,
          y: slot.y,
          placement: slot.placement,
          subtribuKey: subKey,
          splitSubtribus: data.convergencia ? data.subtribusParentales : undefined,
          fontSize: 10,
          isCustom: true,
        });
      } else {
        overflow.push(data);
      }
    }

    return {
      allLayouts: activeLayouts,
      overflowCustomNodes: overflow,
    };
  }, [generaMap]);

  const svgHeight = overflowCustomNodes.length > 0 ? 1105 : 1040;

  const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

  const zoomAtPoint = useCallback((nextScaleRaw: number, clientX?: number, clientY?: number) => {
    setTransform((prev) => {
      const nextScale = clampScale(nextScaleRaw);
      if (nextScale === prev.scale) return prev;
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { ...prev, scale: nextScale };

      const px = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const py = clientY !== undefined ? clientY - rect.top : rect.height / 2;

      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: px - (px - prev.x) * ratio,
        y: py - (py - prev.y) * ratio,
      };
    });
  }, []);

  const resetView = useCallback(() => {
    setTransform({ scale: 1, x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      setTransform((prev) => {
        const nextScale = clampScale(prev.scale * factor);
        if (nextScale === prev.scale) return prev;
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: px - (px - prev.x) * ratio,
          y: py - (py - prev.y) * ratio,
        };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: transform.x,
      originY: transform.y,
      moved: false,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (rect) {
      setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }

    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      setTransform((prev) => ({
        ...prev,
        x: dragStateRef.current.originX + dx,
        y: dragStateRef.current.originY + dy,
      }));
    }
  };

  const finishPan = () => {
    dragStateRef.current.active = false;
    setIsPanning(false);
  };

  const handleNodeClick = (genus: string) => {
    if (dragStateRef.current.moved) return;
    onSelectGenus(genus);
  };

  const handleLegendClick = (subKey: string) => {
    if (dragStateRef.current.moved) return;
    onToggleLegendSubtribe(subKey);
  };

  const hoveredData = hoveredGenus ? generaMap.get(hoveredGenus) ?? null : null;

  const scaleCircles = useMemo(
    () => [
      { n: 90, label: '90' },
      { n: 50, label: '50' },
      { n: 10, label: '10' },
      { n: 1, label: '1' },
    ],
    []
  );
  const scaleBottomY = 516;
  const scaleCenterX = 1404;

  const isNodeDimmed = (node: BubbleNodeLayout, isConvergence: boolean) => {
    if (searchMatchingGenera && !searchMatchingGenera.has(node.genero)) {
      return true;
    }
    if (!highlightedSubtribe) return false;
    if (highlightedSubtribe === 'CONVERGENCIA') return !isConvergence;
    if (node.splitSubtribus) {
      return !node.splitSubtribus.includes(highlightedSubtribe);
    }
    return node.subtribuKey !== highlightedSubtribe;
  };

  // Estadísticas dinámicas por nivel taxonómico
  const sfEpi = stats.subfamilies.Epidendroideae ?? { hybrids: 0, genera: 0, pct: 0 };
  const sfCyp = stats.subfamilies.Cypripedioideae ?? { hybrids: 0, genera: 0, pct: 0 };
  const trCym = stats.tribes.Cymbidieae ?? { hybrids: 0, genera: 0, pct: 0 };
  const trEpi = stats.tribes.Epidendreae ?? { hybrids: 0, genera: 0, pct: 0 };
  const trMal = stats.tribes.Malaxideae ?? { hybrids: 0, genera: 0, pct: 0 };
  const trVan = stats.tribes.Vandeae ?? { hybrids: 0, genera: 0, pct: 0 };
  const trSob = stats.tribes.Sobralieae ?? { hybrids: 0, genera: 0, pct: 0 };
  const trCol = stats.tribes.Collabieae ?? { hybrids: 0, genera: 0, pct: 0 };

  const stCount = (name: string) => stats.subtribes[name]?.hybrids ?? 0;
  const stGenera = (name: string) => stats.subtribes[name]?.genera ?? 0;

  const fontSans = 'IBM Plex Sans, system-ui, -apple-system, sans-serif';
  const fontMono = 'IBM Plex Mono, ui-monospace, monospace';

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
      {/* Barra flotante de controles de Zoom y Paneo (esquina inferior izquierda para no tapar el recuadro de fecha superior derecho) */}
      <div
        className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 p-1 shadow-xs backdrop-blur-xs"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => zoomAtPoint(transform.scale / 1.25)}
          title="Alejar zoom"
          aria-label="Alejar zoom"
          className="flex h-7 w-7 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[50px] text-center font-mono text-xs font-medium tabular-nums text-slate-700">
          {Math.round(transform.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomAtPoint(transform.scale * 1.25)}
          title="Acercar zoom"
          aria-label="Acercar zoom"
          className="flex h-7 w-7 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-slate-200" />
        <button
          type="button"
          onClick={resetView}
          disabled={transform.scale === 1 && transform.x === 0 && transform.y === 0}
          title="Restablecer vista (100%)"
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Maximize2 className="h-3 w-3" />
          Ajustar
        </button>
      </div>

      {/* Indicación discreta de paneo */}
      <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden items-center gap-1.5 rounded border border-slate-200/80 bg-white/90 px-2 py-1 text-[11px] text-slate-500 sm:flex">
        <Move className="h-3 w-3 text-slate-400" />
        <span>Rueda para zoom · Arrastrar para desplazar</span>
      </div>

      {/* Área interactiva del lienzo */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPan}
        onPointerLeave={() => {
          finishPan();
          setHoveredGenus(null);
        }}
        className={`relative w-full overflow-hidden bg-white select-none ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ touchAction: 'none' }}
      >
        <div
          style={{
            transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
            transformOrigin: '0 0',
            transition: isPanning ? 'none' : 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 1560 ${svgHeight}`}
            className="block h-auto w-full"
            role="img"
            aria-label={`Híbridos de orquídeas registrados por Ecuagenera (${stats.minYear}-${stats.maxYear}) por subfamilia, tribu y subtribu`}
          >
            <defs>
              {allLayouts
                .filter((b) => b.splitSubtribus)
                .map((b) => {
                  const count = generaMap.get(b.genero)?.displayCount ?? 1;
                  const r = radiusForCount(count);
                  return (
                    <React.Fragment key={`clip-${b.genero}`}>
                      <clipPath id={`clip-left-${b.genero}`}>
                        <rect x={b.x - r - 2} y={b.y - r - 2} width={r + 2} height={r * 2 + 4} />
                      </clipPath>
                      <clipPath id={`clip-right-${b.genero}`}>
                        <rect x={b.x} y={b.y - r - 2} width={r + 2} height={r * 2 + 4} />
                      </clipPath>
                    </React.Fragment>
                  );
                })}
              <clipPath id="legend-split-left">
                <rect x={0} y={-10} width={7} height={20} />
              </clipPath>
              <clipPath id="legend-split-right">
                <rect x={7} y={-10} width={7} height={20} />
              </clipPath>
            </defs>

            {/* Fondo blanco clínico */}
            <rect x={0} y={0} width={1560} height={svgHeight} fill="#FFFFFF" />

            {/* Encabezado de lámina */}
            <text x={24} y={36} fontSize={22.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Híbridos de orquídeas registrados por Ecuagenera ({stats.minYear}–{stats.maxYear}) por subfamilia, tribu y subtribu
            </text>
            <text x={24} y={58} fontSize={12.8} fill="#475569" fontFamily={fontSans}>
              Área estrictamente proporcional al número de híbridos (n = {stats.totalHybrids} híbridos en {stats.totalGenera} géneros grex; clasificación Chase et al., 2015 / RHS). Cruces intersubtribales en zonas de convergencia.
            </text>

            {/* Recuadro de fecha de actualización en la esquina superior derecha del SVG */}
            <g aria-label={`Fecha de última actualización: ${lastUpdatedLabel}`}>
              <rect
                x={1324}
                y={14}
                width={214}
                height={52}
                rx={6}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1.1}
              />
              <text
                x={1431}
                y={32}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="#475569"
                fontFamily={fontSans}
              >
                Fecha de actualización
              </text>
              <text
                x={1431}
                y={53}
                textAnchor="middle"
                fontSize={14}
                fontWeight={700}
                fill="#0F172A"
                fontFamily={fontMono}
              >
                {lastUpdatedLabel}
              </text>
            </g>

            {/* Encabezados de Subfamilia (dinámicos) */}
            <text x={640} y={94} textAnchor="middle" fontSize={15.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Subfamilia Epidendroideae
            </text>
            <text x={640} y={114} textAnchor="middle" fontSize={13} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {sfEpi.hybrids} híbridos ({fmtPct(sfEpi.pct)}%) · {sfEpi.genera} géneros
            </text>

            <line x1={1270} y1={84} x2={1270} y2={1000} stroke="#CBD5E1" strokeWidth={1.5} />

            <text x={1415} y={94} textAnchor="middle" fontSize={15.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Subfamilia Cypripedioideae
            </text>
            <text x={1415} y={114} textAnchor="middle" fontSize={13} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {sfCyp.hybrids} híbridos ({fmtPct(sfCyp.pct)}%) · {sfCyp.genera} géneros
            </text>

            {/* ==================== PANELES DE TRIBUS Y SUBTRIBUS ==================== */}
            {/* Tribu Cymbidieae */}
            <rect x={24} y={128} width={1006} height={476} rx={10} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.1} />
            <text x={38} y={152} fontSize={14.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Tribu Cymbidieae
            </text>
            <text x={1016} y={152} textAnchor="end" fontSize={12.5} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {trCym.hybrids} híbridos ({fmtPct(trCym.pct)}%) · {trCym.genera} géneros
            </text>

            {/* Stanhopeinae */}
            <rect x={38} y={168} width={236} height={236} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={48} y={178} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Stanhopeinae.fill} />
            <text x={64} y={187} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Stanhopeinae ({stCount('Stanhopeinae')})
            </text>

            {/* Convergencia Stanhopeinae × Coeliopsidinae */}
            <line x1={156} y1={404} x2={156} y2={414} stroke="#64748B" strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={38} y={414} width={236} height={62} rx={7} fill="#FBF9F1" stroke="#64748B" strokeWidth={1.1} strokeDasharray="5 4" />
            <text x={156} y={432} textAnchor="middle" fontSize={11} fontWeight={600} fill="#334155" fontFamily={fontSans}>
              Stanhopeinae × Coeliopsidinae
            </text>

            {/* Cymbidiinae & Catasetinae */}
            <rect x={38} y={488} width={108} height={102} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={46} y={497} width={9} height={9} rx={1.5} fill={SUBTRIBE_COLORS.Cymbidiinae.fill} />
            <text x={60} y={506} fontSize={11} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Cymbidiinae ({stCount('Cymbidiinae')})
            </text>

            <rect x={154} y={488} width={120} height={102} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={162} y={497} width={9} height={9} rx={1.5} fill={SUBTRIBE_COLORS.Catasetinae.fill} />
            <text x={176} y={506} fontSize={11} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Catasetinae ({stCount('Catasetinae')})
            </text>

            {/* Oncidiinae */}
            <rect x={286} y={168} width={442} height={350} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={296} y={178} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Oncidiinae.fill} />
            <text x={312} y={187} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Oncidiinae ({stCount('Oncidiinae')} híbridos; {stGenera('Oncidiinae')} géneros)
            </text>

            {/* Convergencia Oncidiinae × Maxillariinae */}
            <line x1={728} y1={294} x2={736} y2={294} stroke="#64748B" strokeWidth={1.2} strokeDasharray="3 3" />
            <line x1={802} y1={294} x2={810} y2={294} stroke="#64748B" strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={736} y={242} width={66} height={108} rx={7} fill="#FBF9F1" stroke="#64748B" strokeWidth={1.1} strokeDasharray="5 4" />
            <text x={769} y={260} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#334155" fontFamily={fontSans}>
              Onc. ×
            </text>
            <text x={769} y={274} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#334155" fontFamily={fontSans}>
              Max.
            </text>

            {/* Convergencia Oncidiinae × Cyrtopodiinae */}
            <line x1={507} y1={518} x2={507} y2={530} stroke="#64748B" strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={286} y={530} width={442} height={60} rx={7} fill="#FBF9F1" stroke="#64748B" strokeWidth={1.1} strokeDasharray="5 4" />
            <text x={507} y={547} textAnchor="middle" fontSize={11} fontWeight={600} fill="#334155" fontFamily={fontSans}>
              Convergencia: Oncidiinae × Cyrtopodiinae
            </text>

            {/* Maxillariinae */}
            <rect x={810} y={168} width={206} height={256} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={820} y={178} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Maxillariinae.fill} />
            <text x={836} y={187} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Maxillariinae ({stCount('Maxillariinae')})
            </text>

            {/* Zygopetalinae */}
            <rect x={810} y={436} width={206} height={154} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={820} y={446} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Zygopetalinae.fill} />
            <text x={836} y={455} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Zygopetalinae ({stCount('Zygopetalinae')})
            </text>

            {/* Tribu Malaxideae */}
            <rect x={1044} y={128} width={212} height={210} rx={10} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.1} />
            <text x={1150} y={152} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Tribu Malaxideae
            </text>
            <text x={1150} y={170} textAnchor="middle" fontSize={11.5} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {trMal.hybrids} ({fmtPct(trMal.pct)}%) · {trMal.genera} gén.
            </text>
            <rect x={1058} y={182} width={184} height={142} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={1074} y={193} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Dendrobiinae.fill} />
            <text x={1090} y={202} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Dendrobiinae ({stCount('Dendrobiinae')})
            </text>

            {/* Tribu Sobralieae */}
            <rect x={1044} y={352} width={212} height={118} rx={10} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.1} />
            <text x={1150} y={376} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Tribu Sobralieae
            </text>
            <text x={1150} y={395} textAnchor="middle" fontSize={11.5} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {trSob.hybrids} ({fmtPct(trSob.pct)}%) · sin subtribu
            </text>
            <rect x={1058} y={406} width={184} height={50} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />

            {/* Tribu Collabieae */}
            <rect x={1044} y={484} width={212} height={120} rx={10} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.1} />
            <text x={1150} y={508} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Tribu Collabieae
            </text>
            <text x={1150} y={527} textAnchor="middle" fontSize={11.5} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {trCol.hybrids} ({fmtPct(trCol.pct)}%) · sin subtribu
            </text>
            <rect x={1058} y={538} width={184} height={52} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />

            {/* Tribu Epidendreae */}
            <rect x={24} y={620} width={1006} height={376} rx={10} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.1} />
            <text x={38} y={644} fontSize={14.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Tribu Epidendreae
            </text>
            <text x={1016} y={644} textAnchor="end" fontSize={12.5} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {trEpi.hybrids} híbridos ({fmtPct(trEpi.pct)}%) · {trEpi.genera} géneros
            </text>

            {/* Pleurothallidinae */}
            <rect x={38} y={660} width={336} height={256} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={48} y={670} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Pleurothallidinae.fill} />
            <text x={64} y={679} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Pleurothallidinae ({stCount('Pleurothallidinae')})
            </text>

            {/* Chysinae */}
            <rect x={38} y={928} width={336} height={54} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={48} y={948} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Chysinae.fill} stroke="#64748B" strokeWidth={0.5} />
            <text x={64} y={957} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Chysinae ({stCount('Chysinae')})
            </text>

            {/* Laeliinae */}
            <rect x={386} y={660} width={630} height={322} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={396} y={670} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Laeliinae.fill} />
            <text x={412} y={679} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Laeliinae ({stCount('Laeliinae')} híbridos; {stGenera('Laeliinae')} géneros)
            </text>

            {/* Tribu Vandeae */}
            <rect x={1044} y={620} width={212} height={376} rx={10} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.1} />
            <text x={1150} y={644} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Tribu Vandeae
            </text>
            <text x={1150} y={663} textAnchor="middle" fontSize={11.5} fontWeight={500} fill="#475569" fontFamily={fontMono}>
              {trVan.hybrids} ({fmtPct(trVan.pct)}%) · {trVan.genera} gén.
            </text>

            <rect x={1058} y={676} width={184} height={164} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={1074} y={688} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Aeridinae.fill} />
            <text x={1090} y={697} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Aeridinae ({stCount('Aeridinae')})
            </text>

            <rect x={1058} y={854} width={184} height={128} rx={7} fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x={1074} y={866} width={10} height={10} rx={1.5} fill={SUBTRIBE_COLORS.Angraecinae.fill} />
            <text x={1090} y={875} fontSize={12} fontWeight={700} fill="#1E293B" fontFamily={fontSans}>
              Angraecinae ({stCount('Angraecinae')})
            </text>

            {/* ==================== ESCALA DE ÁREA Y LEYENDA (PANEL DERECHO) ==================== */}
            <line x1={1290} y1={340} x2={1538} y2={340} stroke="#E2E8F0" strokeWidth={1} />
            <text x={1415} y={365} textAnchor="middle" fontSize={13} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Escala de área
            </text>
            <text x={1415} y={383} textAnchor="middle" fontSize={11.5} fill="#475569" fontFamily={fontSans}>
              (N.º de híbridos por género)
            </text>

            {scaleCircles.map((sc) => {
              const r = radiusForCount(sc.n);
              const cy = scaleBottomY - r;
              const topY = scaleBottomY - 2 * r;
              return (
                <g key={`scale-${sc.n}`}>
                  <circle cx={scaleCenterX} cy={cy} r={r} fill="none" stroke="#334155" strokeWidth={1.1} />
                  <line
                    x1={scaleCenterX + (sc.n === 90 ? 22 : sc.n === 50 ? 18 : sc.n === 10 ? 10 : 5)}
                    y1={topY + (sc.n === 1 ? r : 2)}
                    x2={1478}
                    y2={topY + (sc.n === 1 ? r : 2)}
                    stroke="#94A3B8"
                    strokeDasharray="2 2"
                    strokeWidth={1}
                  />
                  <text
                    x={1484}
                    y={topY + (sc.n === 1 ? r + 4 : 6)}
                    fontSize={11.5}
                    fontWeight={600}
                    fill="#1E293B"
                    fontFamily={fontMono}
                  >
                    {sc.label}
                  </text>
                </g>
              );
            })}

            <line x1={1290} y1={538} x2={1538} y2={538} stroke="#E2E8F0" strokeWidth={1} />
            <text x={1296} y={561} fontSize={13} fontWeight={700} fill="#0F172A" fontFamily={fontSans}>
              Subtribu (filtrar al clic)
            </text>

            {LEGEND_ITEMS.map((item, idx) => {
              const y = 577 + idx * 24;
              const isActive = highlightedSubtribe === item.key;
              return (
                <g
                  key={item.key}
                  transform={`translate(1296, ${y})`}
                  className="cursor-pointer"
                  onClick={() => handleLegendClick(item.key)}
                  opacity={highlightedSubtribe && !isActive ? 0.35 : 1}
                >
                  <rect
                    x={-5}
                    y={-4}
                    width={228}
                    height={20}
                    rx={4}
                    fill={isActive ? '#EFF6FF' : 'transparent'}
                    stroke={isActive ? '#2563EB' : 'none'}
                    strokeWidth={1}
                  />
                  {item.isSplit ? (
                    <g transform="translate(3, 0)">
                      <circle cx={7} cy={6} r={6.5} fill={SUBTRIBE_COLORS.Oncidiinae.fill} clipPath="url(#legend-split-left)" />
                      <circle cx={7} cy={6} r={6.5} fill={SUBTRIBE_COLORS.Maxillariinae.fill} clipPath="url(#legend-split-right)" />
                      <circle cx={7} cy={6} r={6.5} fill="none" stroke="#334155" strokeWidth={0.8} />
                    </g>
                  ) : (
                    <rect
                      x={0}
                      y={0}
                      width={20}
                      height={12}
                      rx={2}
                      fill={item.color}
                      stroke={item.key === 'Chysinae' || item.key === 'Coeliopsidinae' ? '#64748B' : 'none'}
                      strokeWidth={0.5}
                    />
                  )}
                  <text
                    x={28}
                    y={10.5}
                    fontSize={12}
                    fontWeight={item.isSplit || isActive ? 700 : 500}
                    fill={isActive ? '#1D4ED8' : '#1E293B'}
                    fontFamily={fontSans}
                  >
                    {item.label}
                  </text>
                </g>
              );
            })}

            {/* ==================== BURBUJAS INTERACTIVAS (100 BASE + NUEVOS GÉNEROS) ==================== */}
            {allLayouts.map((node) => {
              const data = generaMap.get(node.genero);
              const count = data ? data.displayCount : 0;
              if (count <= 0) return null;
              const r = radiusForCount(count);
              const palette = SUBTRIBE_COLORS[node.subtribuKey] ?? { fill: '#64748B', textOnFill: '#FFFFFF' };
              const isSelected = selectedGenus === node.genero;
              const isHovered = hoveredGenus === node.genero;
              const dimmed = isNodeDimmed(node, Boolean(node.splitSubtribus));
              const labelSize = node.fontSize ?? 11;

              return (
                <g
                  key={node.genero}
                  className="cursor-pointer transition-opacity duration-150"
                  opacity={dimmed ? 0.16 : 1}
                  onClick={() => handleNodeClick(node.genero)}
                  onMouseEnter={() => setHoveredGenus(node.genero)}
                  onMouseLeave={() => setHoveredGenus(null)}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.genero}: ${count} híbridos registrados`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectGenus(node.genero);
                    }
                  }}
                >
                  {(isSelected || isHovered) && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={r + 4.5}
                      fill="none"
                      stroke={isSelected ? '#0F172A' : '#2563EB'}
                      strokeWidth={isSelected ? 2.4 : 2}
                    />
                  )}

                  {node.splitSubtribus ? (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={r}
                        fill={SUBTRIBE_COLORS[node.splitSubtribus[0]]?.fill ?? '#009E73'}
                        clipPath={`url(#clip-left-${node.genero})`}
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={r}
                        fill={SUBTRIBE_COLORS[node.splitSubtribus[1]]?.fill ?? '#E69F00'}
                        clipPath={`url(#clip-right-${node.genero})`}
                      />
                      <circle cx={node.x} cy={node.y} r={r} fill="none" stroke="#334155" strokeWidth={0.9} />
                    </g>
                  ) : (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={r}
                      fill={palette.fill}
                      stroke={node.subtribuKey === 'Chysinae' ? '#64748B' : '#FFFFFF'}
                      strokeWidth={0.75}
                    />
                  )}

                  {node.placement === 'inside' && (
                    <g pointerEvents="none">
                      {(node.insideLines ?? [node.genero]).map((line, i, arr) => {
                        const baseFont = count >= 80 ? 12.5 : count >= 40 ? 11.5 : 11;
                        const yOffset = arr.length > 1 ? (i === 0 ? -10 : 4) : -4;
                        return (
                          <text
                            key={line}
                            x={node.x}
                            y={node.y + yOffset}
                            textAnchor="middle"
                            fontSize={baseFont}
                            fontWeight={600}
                            fontStyle="italic"
                            fill={palette.textOnFill}
                            fontFamily={fontSans}
                          >
                            {line}
                          </text>
                        );
                      })}
                      <text
                        x={node.x}
                        y={node.y + ((node.insideLines?.length ?? 1) > 1 ? 21 : 14)}
                        textAnchor="middle"
                        fontSize={12.5}
                        fontWeight={700}
                        fill={palette.textOnFill}
                        fontFamily={fontMono}
                      >
                        {count}
                      </text>
                    </g>
                  )}

                  {node.placement === 'bottom' && (
                    <g>
                      {r >= 9.5 && (
                        <text
                          x={node.x}
                          y={node.y + 4}
                          textAnchor="middle"
                          fontSize={r >= 18 ? 12 : 10.5}
                          fontWeight={700}
                          fill={palette.textOnFill}
                          fontFamily={fontMono}
                          pointerEvents="none"
                        >
                          {count}
                        </text>
                      )}
                      <text
                        x={node.x}
                        y={node.y + r + 13}
                        textAnchor="middle"
                        fontSize={labelSize}
                        fontStyle="italic"
                        fontWeight={isSelected || isHovered ? 700 : 500}
                        fill="#0F172A"
                        fontFamily={fontSans}
                      >
                        {node.genero}
                        {r < 9.5 ? ` (${count})` : ''}
                      </text>
                    </g>
                  )}

                  {node.placement === 'bottom-split' && (
                    <g>
                      <text
                        x={node.x}
                        y={node.y + r + 13}
                        textAnchor="middle"
                        fontSize={labelSize}
                        fontStyle="italic"
                        fontWeight={isSelected || isHovered ? 700 : 500}
                        fill="#0F172A"
                        fontFamily={fontSans}
                      >
                        {node.genero}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + r + 25}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={600}
                        fill="#334155"
                        fontFamily={fontMono}
                      >
                        ({count})
                      </text>
                    </g>
                  )}

                  {node.placement === 'right' && (
                    <text
                      x={node.x + r + 5}
                      y={node.y + 3.8}
                      textAnchor="start"
                      fontSize={labelSize}
                      fontStyle="italic"
                      fontWeight={isSelected || isHovered ? 700 : 500}
                      fill="#0F172A"
                      fontFamily={fontSans}
                    >
                      {node.genero} ({count})
                    </text>
                  )}
                </g>
              );
            })}

            {/* Banda adicional solo si hay muchos géneros nuevos que exceden los espacios reservados */}
            {overflowCustomNodes.length > 0 && (
              <g>
                <rect x={24} y={1008} width={1512} height={60} rx={8} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1} />
                <text x={38} y={1026} fontSize={11.5} fontWeight={700} fill="#334155" fontFamily={fontSans}>
                  Géneros grex nuevos adicionales incorporados
                </text>
                {overflowCustomNodes.map((data, idx) => {
                  const subKey = resolveSubtribeColorKey(data);
                  const palette = SUBTRIBE_COLORS[subKey] ?? { fill: '#475569', textOnFill: '#FFFFFF' };
                  const r = radiusForCount(data.displayCount);
                  const cx = 56 + idx * 170;
                  const cy = 1048;
                  return (
                    <g
                      key={data.genero}
                      className="cursor-pointer"
                      onClick={() => handleNodeClick(data.genero)}
                      onMouseEnter={() => setHoveredGenus(data.genero)}
                      onMouseLeave={() => setHoveredGenus(null)}
                    >
                      <circle cx={cx} cy={cy} r={r} fill={palette.fill} stroke="#FFFFFF" strokeWidth={0.75} />
                      <text
                        x={cx + r + 5}
                        y={cy + 3.8}
                        fontSize={10.5}
                        fontStyle="italic"
                        fontWeight={500}
                        fill="#0F172A"
                        fontFamily={fontSans}
                      >
                        {data.genero} ({data.displayCount})
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Pie de lámina */}
            <text x={24} y={svgHeight - 16} fontSize={11} fill="#64748B" fontFamily={fontSans}>
              Fuente: Registro histórico Ecuagenera ({stats.minYear}–{stats.maxYear}; n = {stats.totalHybrids} híbridos en {stats.totalGenera} géneros grex). *Subtribus presentes solo en cruces intersubtribales. Géneros en cursiva (ICNCP).
            </text>
          </svg>
        </div>
      </div>

      {/* Tooltip técnico flotante siguiendo el cursor */}
      {hoveredData && pointerPos && !isPanning && (
        <div
          className="pointer-events-none absolute z-30 max-w-xs rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-lg"
          style={{
            left: `${Math.min(pointerPos.x + 14, (viewportRef.current?.clientWidth ?? 1200) - 270)}px`,
            top: `${Math.max(pointerPos.y - 78, 12)}px`,
          }}
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold italic text-white">{hoveredData.genero}</span>
            <span className="font-mono text-xs font-semibold tabular-nums text-sky-300">
              {hoveredData.displayCount} ({hoveredData.participationPct.toFixed(1)}%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-300">
            {hoveredData.subfamilia} · {hoveredData.tribu} · {hoveredData.subtribu}
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400">
            Clic para explorar el listado completo de cruces registrados
          </div>
        </div>
      )}
    </div>
  );
};
