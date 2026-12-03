import type { ReactorTypeId } from '../sim/types';

export type SupportedModelFormat = 'stl' | '3mf' | 'obj' | 'glb' | 'gltf';

export type ModelSlotId =
  | 'control_diorama'
  | 'research_vitrine'
  | 'plaza_monument'
  | 'cooling_tower_override'
  | 'turbine_override'
  | 'generator_override'
  | 'transformer_override'
  | 'pump_override'
  | 'pylon_override'
  | 'tree_override'
  | 'vehicle_override';

export type ModelFinishId =
  | 'industrial_steel'
  | 'reinforced_concrete'
  | 'copper_bronze'
  | 'print_pla_amber'
  | 'print_pla_slate'
  | 'cherenkov_glass'
  | 'forest_green'
  | 'original';

export interface CatalogModelEntry {
  id: string;
  name: string;
  subtitle: string;
  sourceSite: 'Printables' | 'OpenCAD' | 'User';
  author: string;
  license: string;
  format: SupportedModelFormat;
  url: string;
  externalReferenceUrl: string;
  printablesSearchQuery: string;
  recommendedSlot: ModelSlotId;
  defaultFinish: ModelFinishId;
  zUp: boolean;
  dimensionsMm: string;
  trianglesApprox: number;
  description: string;
}

export interface SlotAssignment {
  slotId: ModelSlotId;
  modelId: string;
  modelName: string;
  url: string;
  format: SupportedModelFormat;
  finish: ModelFinishId;
  zUp: boolean;
  scaleMultiplier: number;
  sourceSite: string;
}

export interface SlotMetadata {
  id: ModelSlotId;
  label: string;
  locationLabel: string;
  targetHeightMeters: number;
  maxFootprintMeters: number;
  description: string;
}

export const REACTOR_CORE_STL_URLS: Record<ReactorTypeId, string> = {
  PWR: '/models/reactor_pwr.stl',
  BWR: '/models/reactor_bwr.stl',
  PHWR: '/models/reactor_phwr.stl',
  RBMK: '/models/reactor_rbmk.stl',
  VVER: '/models/reactor_vver.stl',
  AGR: '/models/reactor_agr.stl',
};

export const MODEL_SLOTS: Record<ModelSlotId, SlotMetadata> = {
  cooling_tower_override: {
    id: 'cooling_tower_override',
    label: 'Kühltürme 1–4',
    locationLabel: 'Gelände West/Ost',
    targetHeightMeters: 27.2,
    maxFootprintMeters: 18.0,
    description: 'Low-Poly STL-Kühlturmgeometrie für alle vier Naturzug-Kühltürme.',
  },
  turbine_override: {
    id: 'turbine_override',
    label: 'Dampfturbinen 1–3',
    locationLabel: 'Turbinenhalle',
    targetHeightMeters: 3.1,
    maxFootprintMeters: 9.2,
    description: 'Low-Poly Axialturbinen-Sätze auf den Fundamenten der Turbinenhalle.',
  },
  generator_override: {
    id: 'generator_override',
    label: 'Synchrongeneratoren 1–3',
    locationLabel: 'Turbinenhalle Ost',
    targetHeightMeters: 3.1,
    maxFootprintMeters: 5.5,
    description: 'Low-Poly Kraftwerksgeneratoren gekoppelt an die Turbinenwellen.',
  },
  transformer_override: {
    id: 'transformer_override',
    label: '400-kV Transformatoren',
    locationLabel: 'Außen-Schaltanlage',
    targetHeightMeters: 3.8,
    maxFootprintMeters: 3.4,
    description: 'Low-Poly Maschinentransformatoren an der Ostwand der Turbinenhalle.',
  },
  pump_override: {
    id: 'pump_override',
    label: 'Kühlpumpen 1–4',
    locationLabel: 'Pumpenhaus',
    targetHeightMeters: 4.1,
    maxFootprintMeters: 2.5,
    description: 'Low-Poly Primärkühlmittelpumpen auf den Sockeln im Pumpenhaus.',
  },
  pylon_override: {
    id: 'pylon_override',
    label: 'Hochspannungsmasten 1–4',
    locationLabel: 'Freileitung Ost',
    targetHeightMeters: 18.5,
    maxFootprintMeters: 8.0,
    description: 'Low-Poly Gittermasten der 400-kV-Netzeinspeisung.',
  },
  tree_override: {
    id: 'tree_override',
    label: 'Umgebungs-Bäume (84×)',
    locationLabel: 'Waldgürtel',
    targetHeightMeters: 8.8,
    maxFootprintMeters: 5.2,
    description: 'Low-Poly Nadelbäume rund um das Kraftwerksgelände (Instanced).',
  },
  vehicle_override: {
    id: 'vehicle_override',
    label: 'Werksfahrzeuge (3×)',
    locationLabel: 'Vorplatz & Hof',
    targetHeightMeters: 2.8,
    maxFootprintMeters: 5.6,
    description: 'Low-Poly Wartungs- und Betriebsfahrzeuge auf dem Werksgelände.',
  },
  control_diorama: {
    id: 'control_diorama',
    label: 'Kontrollraum-Tischmodell',
    locationLabel: 'Hauptwarte · West-Podest',
    targetHeightMeters: 1.55,
    maxFootprintMeters: 1.8,
    description: 'Maßstabsgetreues Low-Poly CAD-Modell auf dem Diagnosetisch im Kontrollzentrum.',
  },
  research_vitrine: {
    id: 'research_vitrine',
    label: 'Forschungs-Vitrine',
    locationLabel: 'Ost-Institut · Reinraum',
    targetHeightMeters: 2.15,
    maxFootprintMeters: 2.0,
    description: 'Low-Poly Laborexponat in der beleuchteten Glasvitrine des Forschungsinstituts.',
  },
  plaza_monument: {
    id: 'plaza_monument',
    label: 'Vorplatz-Ausstellungsmodell',
    locationLabel: 'Außenbereich · Süd-Vorplatz',
    targetHeightMeters: 3.4,
    maxFootprintMeters: 4.2,
    description: 'Maßstabsgetreues PWR-Schnittmodell auf dem eingefassten Besuchersockel vor dem Kontrollzentrum.',
  },
};

export const MODEL_FINISH_LABELS: Record<
  ModelFinishId,
  { label: string; colorHex: number; roughness: number; metalness: number }
> = {
  industrial_steel: { label: 'Gebürsteter Reaktorstahl', colorHex: 0xcbd5e1, roughness: 0.34, metalness: 0.78 },
  reinforced_concrete: { label: 'Kraftwerks-Sichtbeton', colorHex: 0xb0b8c2, roughness: 0.86, metalness: 0.05 },
  copper_bronze: { label: 'Turbinenbronze / Kupfer', colorHex: 0xc26d27, roughness: 0.34, metalness: 0.82 },
  print_pla_amber: { label: '3D-Druck Filament · Amber', colorHex: 0xf59e0b, roughness: 0.5, metalness: 0.1 },
  print_pla_slate: { label: '3D-Druck Filament · Graphit', colorHex: 0x475569, roughness: 0.52, metalness: 0.2 },
  cherenkov_glass: { label: 'Cherenkov-Blau (Forschung)', colorHex: 0x38bdf8, roughness: 0.25, metalness: 0.3 },
  forest_green: { label: 'Low-Poly Tannengrün', colorHex: 0x2f5e34, roughness: 0.85, metalness: 0.04 },
  original: { label: 'Original-Dateimaterial (GLB/3MF)', colorHex: 0xffffff, roughness: 0.5, metalness: 0.2 },
};

export const BUNDLED_CAD_CATALOG: CatalogModelEntry[] = [
  {
    id: 'cad_cooling_tower',
    name: 'Low-Poly Hyperbel-Kühlturm',
    subtitle: '14-eckiges Printables-Architekturmodell mit V-Stützen',
    sourceSite: 'Printables',
    author: 'ThermoPrint_Lab',
    license: 'CC BY 4.0',
    format: 'stl',
    url: '/models/cooling_tower_hyperbolic.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=cooling%20tower',
    printablesSearchQuery: 'cooling tower',
    recommendedSlot: 'cooling_tower_override',
    defaultFinish: 'reinforced_concrete',
    zUp: true,
    dimensionsMm: '156 × 156 × 220 mm',
    trianglesApprox: 952,
    description: 'Kantiges Low-Poly Kühlturm-Modell mit 14 V-Stützen und oberem Ring.',
  },
  {
    id: 'cad_pwr_rpv',
    name: 'Low-Poly PWR Druckbehälter',
    subtitle: 'Kompaktmodell · 4 Stutzen & 8 Steuerstab-Antriebe',
    sourceSite: 'Printables',
    author: 'KraftwerkCAD_DE',
    license: 'CC BY-SA 4.0',
    format: 'stl',
    url: '/models/pwr_pressure_vessel.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=nuclear%20reactor',
    printablesSearchQuery: 'nuclear reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'industrial_steel',
    zUp: true,
    dimensionsMm: '140 × 140 × 212 mm',
    trianglesApprox: 448,
    description: 'Low-Poly Druckwasserbehälter mit Flansch, Haube und Kühlmittelstutzen.',
  },
  {
    id: 'cad_fuel_assembly',
    name: 'Low-Poly Brennelement-Bündel',
    subtitle: 'Hexagonale Kassette · Brennstab-Bündel & Gitter',
    sourceSite: 'Printables',
    author: 'AtomTechnik_Studio',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/hex_fuel_assembly.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=nuclear%20fuel',
    printablesSearchQuery: 'nuclear fuel',
    recommendedSlot: 'research_vitrine',
    defaultFinish: 'cherenkov_glass',
    zUp: true,
    dimensionsMm: '90 × 90 × 236 mm',
    trianglesApprox: 552,
    description: 'Sechseckiges Low-Poly Brennstab-Bündel mit drei Abstandshaltern.',
  },
  {
    id: 'cad_steam_turbine',
    name: 'Low-Poly Dampfturbine (5-stufig)',
    subtitle: 'Axialturbine mit beschaufelten Läuferscheiben',
    sourceSite: 'Printables',
    author: 'Turbomachinery_CAD',
    license: 'CC BY-SA 4.0',
    format: 'stl',
    url: '/models/axial_steam_turbine.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=steam%20turbine',
    printablesSearchQuery: 'steam turbine',
    recommendedSlot: 'turbine_override',
    defaultFinish: 'copper_bronze',
    zUp: true,
    dimensionsMm: '210 × 118 × 106 mm',
    trianglesApprox: 632,
    description: 'Mehrstufige Low-Poly Dampfturbine auf Maschinenbett mit Dampfeinlass.',
  },
  {
    id: 'cad_generator_unit',
    name: 'Low-Poly Synchrongenerator',
    subtitle: 'Gekühlter Generator-Stator & Erregereinheit',
    sourceSite: 'OpenCAD',
    author: 'PowerPlant_3D',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/generator_unit.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=electric%20generator',
    printablesSearchQuery: 'electric generator',
    recommendedSlot: 'generator_override',
    defaultFinish: 'print_pla_slate',
    zUp: true,
    dimensionsMm: '150 × 76 × 100 mm',
    trianglesApprox: 276,
    description: 'Low-Poly Kraftwerksgenerator mit Kühlrippen und Klemmenkasten.',
  },
  {
    id: 'cad_hv_transformer',
    name: 'Low-Poly 400-kV Transformator',
    subtitle: 'Kühlrippen-Kessel · Ölsammler & Isolatoren',
    sourceSite: 'OpenCAD',
    author: 'GridScale_3D',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/hv_stepup_transformer.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=power%20transformer',
    printablesSearchQuery: 'power transformer',
    recommendedSlot: 'transformer_override',
    defaultFinish: 'print_pla_slate',
    zUp: true,
    dimensionsMm: '130 × 124 × 150 mm',
    trianglesApprox: 536,
    description: 'Blocktransformator mit Radiatoren und drei Hochspannungs-Isolatoren.',
  },
  {
    id: 'cad_coolant_pump',
    name: 'Low-Poly Kühlmittelpumpe',
    subtitle: 'Spiralgehäuse · Antriebsmotor & Schwungrad',
    sourceSite: 'OpenCAD',
    author: 'HydroFlow_CAD',
    license: 'CC BY 4.0',
    format: 'stl',
    url: '/models/centrifugal_coolant_pump.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=centrifugal%20pump',
    printablesSearchQuery: 'centrifugal pump',
    recommendedSlot: 'pump_override',
    defaultFinish: 'print_pla_amber',
    zUp: true,
    dimensionsMm: '136 × 110 × 192 mm',
    trianglesApprox: 196,
    description: 'Vertikale Low-Poly Kreiselpumpe für das Pumpenhaus.',
  },
  {
    id: 'cad_grid_pylon',
    name: 'Low-Poly Hochspannungsmast',
    subtitle: 'Gittermast mit zwei Auslegern & Isolatoren',
    sourceSite: 'Printables',
    author: 'GridMesh_Lab',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/grid_pylon_lowpoly.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=transmission%20tower',
    printablesSearchQuery: 'transmission tower',
    recommendedSlot: 'pylon_override',
    defaultFinish: 'industrial_steel',
    zUp: true,
    dimensionsMm: '92 × 118 × 220 mm',
    trianglesApprox: 344,
    description: 'Facettiertes Gittermast-Modell für die 400-kV-Übertragungsleitung.',
  },
  {
    id: 'cad_pine_tree',
    name: 'Low-Poly Nadelbaum (3-stufig)',
    subtitle: 'Klassischer Printables Low-Poly Landschaftsbaum',
    sourceSite: 'Printables',
    author: 'TerrainPrint_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/pine_tree_lowpoly.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=low%20poly%20pine%20tree',
    printablesSearchQuery: 'low poly pine tree',
    recommendedSlot: 'tree_override',
    defaultFinish: 'forest_green',
    zUp: true,
    dimensionsMm: '88 × 88 × 182 mm',
    trianglesApprox: 66,
    description: 'Minimalistischer Low-Poly Nadelbaum für die Umgebung des Kraftwerks.',
  },
  {
    id: 'cad_service_truck',
    name: 'Low-Poly Kraftwerks-LKW',
    subtitle: 'Wartungsfahrzeug mit Warnleuchte & Geräteaufbau',
    sourceSite: 'Printables',
    author: 'MiniYard_3D',
    license: 'CC BY 4.0',
    format: 'stl',
    url: '/models/service_truck_lowpoly.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=low%20poly%20truck',
    printablesSearchQuery: 'low poly truck',
    recommendedSlot: 'vehicle_override',
    defaultFinish: 'print_pla_amber',
    zUp: true,
    dimensionsMm: '150 × 80 × 79 mm',
    trianglesApprox: 188,
    description: 'Low-Poly Betriebsfahrzeug auf dem Kraftwerks-Vorplatz.',
  },
  {
    id: 'cad_reactor_pwr',
    name: 'Reaktorkern-Set: PWR',
    subtitle: 'Druckbehälter + 2 vertikale Dampferzeuger',
    sourceSite: 'OpenCAD',
    author: 'ReactorKit_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/reactor_pwr.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=pwr%20reactor',
    printablesSearchQuery: 'pwr reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'industrial_steel',
    zUp: true,
    dimensionsMm: '150 × 152 × 146 mm',
    trianglesApprox: 536,
    description: 'Kompletter Low-Poly PWR-Reaktorkern mit Zwillings-Dampferzeugern.',
  },
  {
    id: 'cad_reactor_bwr',
    name: 'Reaktorkern-Set: BWR',
    subtitle: 'Torus-Kondensationskammer & Direktkreislauf-Behälter',
    sourceSite: 'OpenCAD',
    author: 'ReactorKit_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/reactor_bwr.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=boiling%20water%20reactor',
    printablesSearchQuery: 'bwr reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'industrial_steel',
    zUp: true,
    dimensionsMm: '142 × 142 × 144 mm',
    trianglesApprox: 296,
    description: 'Low-Poly Siedewasserreaktor mit markanter Ringkammer.',
  },
  {
    id: 'cad_reactor_phwr',
    name: 'Reaktorkern-Set: PHWR / CANDU',
    subtitle: 'Horizontale Calandria-Trommel & Lademaschinen',
    sourceSite: 'OpenCAD',
    author: 'ReactorKit_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/reactor_phwr.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=candu%20reactor',
    printablesSearchQuery: 'candu reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'copper_bronze',
    zUp: true,
    dimensionsMm: '160 × 88 × 112 mm',
    trianglesApprox: 616,
    description: 'Low-Poly Schwerwasserreaktor mit horizontalem Röhrenbündel.',
  },
  {
    id: 'cad_reactor_rbmk',
    name: 'Reaktorkern-Set: RBMK',
    subtitle: 'Elena-Schildplatte, Kanalmatrix & RZM-Kran',
    sourceSite: 'OpenCAD',
    author: 'ReactorKit_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/reactor_rbmk.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=rbmk%20reactor',
    printablesSearchQuery: 'rbmk reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'print_pla_slate',
    zUp: true,
    dimensionsMm: '178 × 140 × 148 mm',
    trianglesApprox: 768,
    description: 'Low-Poly Graphitkanal-Reaktor mit oberem Schild und Lademaschine.',
  },
  {
    id: 'cad_reactor_vver',
    name: 'Reaktorkern-Set: VVER',
    subtitle: 'Hexagonaler Kessel & 4 liegende Dampferzeuger',
    sourceSite: 'OpenCAD',
    author: 'ReactorKit_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/reactor_vver.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=vver%20reactor',
    printablesSearchQuery: 'vver reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'industrial_steel',
    zUp: true,
    dimensionsMm: '150 × 150 × 134 mm',
    trianglesApprox: 192,
    description: 'Low-Poly VVER-Großblock mit 4 radialen Dampferzeugern.',
  },
  {
    id: 'cad_reactor_agr',
    name: 'Reaktorkern-Set: AGR',
    subtitle: 'Achteckiger Spannbetonblock & CO₂-Lademaschine',
    sourceSite: 'OpenCAD',
    author: 'ReactorKit_DE',
    license: 'CC0 1.0',
    format: 'stl',
    url: '/models/reactor_agr.stl',
    externalReferenceUrl: 'https://www.printables.com/search/models?q=gas%20cooled%20reactor',
    printablesSearchQuery: 'agr reactor',
    recommendedSlot: 'control_diorama',
    defaultFinish: 'reinforced_concrete',
    zUp: true,
    dimensionsMm: '148 × 148 × 164 mm',
    trianglesApprox: 328,
    description: 'Low-Poly Gas-gekühlter Reaktor mit Spannring-Bändern.',
  },
];

function makeDefault(
  slotId: ModelSlotId,
  modelId: string,
  modelName: string,
  url: string,
  finish: ModelFinishId,
  sourceSite = 'Printables'
): SlotAssignment {
  return {
    slotId,
    modelId,
    modelName,
    url,
    format: 'stl',
    finish,
    zUp: true,
    scaleMultiplier: 1.0,
    sourceSite,
  };
}

export const DEFAULT_SLOT_ASSIGNMENTS: Record<ModelSlotId, SlotAssignment | null> = {
  cooling_tower_override: makeDefault(
    'cooling_tower_override',
    'cad_cooling_tower',
    'Low-Poly Hyperbel-Kühlturm',
    '/models/cooling_tower_hyperbolic.stl',
    'reinforced_concrete'
  ),
  turbine_override: makeDefault(
    'turbine_override',
    'cad_steam_turbine',
    'Low-Poly Dampfturbine (5-stufig)',
    '/models/axial_steam_turbine.stl',
    'copper_bronze'
  ),
  generator_override: makeDefault(
    'generator_override',
    'cad_generator_unit',
    'Low-Poly Synchrongenerator',
    '/models/generator_unit.stl',
    'print_pla_slate',
    'OpenCAD'
  ),
  transformer_override: makeDefault(
    'transformer_override',
    'cad_hv_transformer',
    'Low-Poly 400-kV Transformator',
    '/models/hv_stepup_transformer.stl',
    'print_pla_slate',
    'OpenCAD'
  ),
  pump_override: makeDefault(
    'pump_override',
    'cad_coolant_pump',
    'Low-Poly Kühlmittelpumpe',
    '/models/centrifugal_coolant_pump.stl',
    'print_pla_amber',
    'OpenCAD'
  ),
  pylon_override: makeDefault(
    'pylon_override',
    'cad_grid_pylon',
    'Low-Poly Hochspannungsmast',
    '/models/grid_pylon_lowpoly.stl',
    'industrial_steel'
  ),
  tree_override: makeDefault(
    'tree_override',
    'cad_pine_tree',
    'Low-Poly Nadelbaum (3-stufig)',
    '/models/pine_tree_lowpoly.stl',
    'forest_green'
  ),
  vehicle_override: makeDefault(
    'vehicle_override',
    'cad_service_truck',
    'Low-Poly Kraftwerks-LKW',
    '/models/service_truck_lowpoly.stl',
    'print_pla_amber'
  ),
  control_diorama: makeDefault(
    'control_diorama',
    'cad_pwr_rpv',
    'Low-Poly PWR Druckbehälter',
    '/models/pwr_pressure_vessel.stl',
    'industrial_steel'
  ),
  research_vitrine: makeDefault(
    'research_vitrine',
    'cad_fuel_assembly',
    'Low-Poly Brennelement-Bündel',
    '/models/hex_fuel_assembly.stl',
    'cherenkov_glass'
  ),
  plaza_monument: makeDefault(
    'plaza_monument',
    'cad_reactor_pwr',
    'Reaktorkern-Set: PWR',
    '/models/reactor_pwr.stl',
    'copper_bronze',
    'OpenCAD'
  ),
};

export const PRINTABLES_COMMUNITY_LINKS = [
  {
    title: 'Nuclear Power Plant Cooling Tower',
    author: 'Printables Community',
    searchUrl: 'https://www.printables.com/search/models?q=nuclear%20cooling%20tower',
    modelUrl: 'https://www.printables.com/model/312803-nuclear-power-plant-cooling-tower',
    tag: 'Kühlturm · STL',
  },
  {
    title: 'Modular Nuclear Reactor Site Scale Model',
    author: 'Printables Community',
    searchUrl: 'https://www.printables.com/search/models?q=nuclear%20power%20plant',
    modelUrl: 'https://www.printables.com/search/models?q=nuclear%20reactor',
    tag: 'Reaktor · 3MF / STL',
  },
  {
    title: 'Low-Poly Pine Tree & Terrain Pack',
    author: 'Printables Community',
    searchUrl: 'https://www.printables.com/search/models?q=low%20poly%20pine%20tree',
    modelUrl: 'https://www.printables.com/search/models?q=low%20poly%20tree',
    tag: 'Umgebung · STL',
  },
  {
    title: 'Low-Poly Industrial Trucks & Pylons',
    author: 'Printables / Thingiverse',
    searchUrl: 'https://www.printables.com/search/models?q=low%20poly%20truck',
    modelUrl: 'https://www.printables.com/search/models?q=transmission%20tower',
    tag: 'Fahrzeuge & Netz · STL',
  },
];

const SUPPORTED_EXTS: SupportedModelFormat[] = ['stl', '3mf', 'obj', 'glb', 'gltf'];

export function detectModelFormat(nameOrUrl: string): SupportedModelFormat | null {
  const clean = nameOrUrl.split('?')[0].split('#')[0].trim().toLowerCase();
  for (const ext of SUPPORTED_EXTS) {
    if (clean.endsWith(`.${ext}`)) return ext;
  }
  return null;
}

const ALLOWED_REMOTE_HOSTS = new Set([
  'files.printables.com',
  'media.printables.com',
  'cdn.thingiverse.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
]);

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '[::1]' || h.endsWith('.local')) return true;
  if (/^127\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  const m172 = /^172\.(\d+)\./.exec(h);
  if (m172) {
    const oct = Number(m172[1]);
    if (oct >= 16 && oct <= 31) return true;
  }
  return false;
}

export interface ParsedExternalModelUrl {
  kind: 'direct_file' | 'printables_model_page' | 'unsupported' | 'invalid';
  normalizedUrl: string;
  hostname?: string;
  format?: SupportedModelFormat;
  printablesId?: string;
  printablesSlug?: string;
  reason?: string;
}

export function parseExternalModelUrl(rawInput: string): ParsedExternalModelUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'invalid', normalizedUrl: '', reason: 'Bitte eine URL eingeben.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'invalid', normalizedUrl: trimmed, reason: 'Ungültiges URL-Format.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      kind: 'invalid',
      normalizedUrl: trimmed,
      reason: 'Aus Sicherheitsgründen werden nur HTTPS-Links akzeptiert.',
    };
  }

  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    return {
      kind: 'invalid',
      normalizedUrl: trimmed,
      reason: 'Lokale oder private Netzwerkadressen sind nicht zulässig.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'www.printables.com' || host === 'printables.com') {
    const match = /\/model\/(\d+)(?:-([a-zA-Z0-9_-]+))?/i.exec(parsed.pathname);
    if (match) {
      return {
        kind: 'printables_model_page',
        normalizedUrl: parsed.toString(),
        hostname: host,
        printablesId: match[1],
        printablesSlug: match[2] || `model-${match[1]}`,
        reason:
          'Printables-Projektseite erkannt. Lade dort die .stl/.3mf-Datei herunter und ziehe sie direkt hier hinein (oder nutze einen direkten files.printables.com-Link).',
      };
    }
  }

  const format = detectModelFormat(parsed.pathname);
  if (!ALLOWED_REMOTE_HOSTS.has(host)) {
    return {
      kind: 'unsupported',
      normalizedUrl: parsed.toString(),
      hostname: host,
      reason: `Host "${host}" steht nicht auf der CDN-Allowlist (erlaubt: files.printables.com, media.printables.com, cdn.thingiverse.com, raw.githubusercontent.com). Bitte Datei lokal laden und per Drag & Drop importieren.`,
    };
  }

  if (!format) {
    return {
      kind: 'unsupported',
      normalizedUrl: parsed.toString(),
      hostname: host,
      reason: 'Die URL muss direkt auf eine .stl, .3mf, .obj, .glb oder .gltf Datei zeigen.',
    };
  }

  return {
    kind: 'direct_file',
    normalizedUrl: parsed.toString(),
    hostname: host,
    format,
  };
}

export interface BoundingMetrics {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface NormalizedTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  resultingSize: { x: number; y: number; z: number };
}

/**
 * Computes uniform scale & translation so any imported CAD mesh sits bottom-centered
 * flush at (0, 0, 0) within target height and footprint budgets.
 */
export function computeNormalizedTransform(
  bounds: BoundingMetrics,
  targetHeightMeters: number,
  maxFootprintMeters: number,
  scaleMultiplier = 1
): NormalizedTransform {
  const sizeX = Math.max(0.0001, bounds.maxX - bounds.minX);
  const sizeY = Math.max(0.0001, bounds.maxY - bounds.minY);
  const sizeZ = Math.max(0.0001, bounds.maxZ - bounds.minZ);

  const heightScale = targetHeightMeters / sizeY;
  const maxXZ = Math.max(sizeX, sizeZ);
  const footprintScale = maxFootprintMeters / maxXZ;
  const baseScale = Math.min(heightScale, footprintScale);
  const scale = Math.max(0.00001, baseScale * Math.max(0.2, Math.min(2.5, scaleMultiplier)));

  const centerX = (bounds.minX + bounds.maxX) * 0.5;
  const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;

  return {
    scale,
    offsetX: -centerX * scale,
    offsetY: -bounds.minY * scale,
    offsetZ: -centerZ * scale,
    resultingSize: {
      x: sizeX * scale,
      y: sizeY * scale,
      z: sizeZ * scale,
    },
  };
}
