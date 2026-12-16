export const TRIBES_BY_SUBFAMILY: Record<'Epidendroideae' | 'Cypripedioideae', string[]> = {
  Epidendroideae: [
    'Epidendreae',
    'Cymbidieae',
    'Malaxideae',
    'Vandeae',
    'Sobralieae',
    'Collabieae',
  ],
  Cypripedioideae: ['Sin tribu'],
};

export const SUBTRIBES_BY_TRIBE: Record<string, string[]> = {
  Epidendreae: ['Laeliinae', 'Pleurothallidinae', 'Chysinae'],
  Cymbidieae: [
    'Oncidiinae',
    'Maxillariinae',
    'Stanhopeinae',
    'Zygopetalinae',
    'Cymbidiinae',
    'Catasetinae',
    'Cyrtopodiinae',
    'Coeliopsidinae',
  ],
  Malaxideae: ['Dendrobiinae'],
  Vandeae: ['Aeridinae', 'Angraecinae'],
  Sobralieae: ['Sin subtribu'],
  Collabieae: ['Sin subtribu'],
  'Sin tribu': ['Sin subtribu'],
};

export const CONVERGENCE_SUBTRIBES = [
  'Oncidiinae',
  'Maxillariinae',
  'Stanhopeinae',
  'Coeliopsidinae',
  'Cyrtopodiinae',
  'Laeliinae',
  'Pleurothallidinae',
  'Zygopetalinae',
  'Cymbidiinae',
  'Catasetinae',
  'Dendrobiinae',
  'Aeridinae',
  'Angraecinae',
  'Chysinae',
];
