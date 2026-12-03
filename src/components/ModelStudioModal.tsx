import React, { useRef, useState } from 'react';
import { Box, Check, ExternalLink, FileUp, Link2, RotateCcw, Trash2, X } from 'lucide-react';
import {
  BUNDLED_CAD_CATALOG,
  detectModelFormat,
  MODEL_FINISH_LABELS,
  MODEL_SLOTS,
  parseExternalModelUrl,
  PRINTABLES_COMMUNITY_LINKS,
  type CatalogModelEntry,
  type ModelFinishId,
  type ModelSlotId,
  type SlotAssignment,
} from '../three/modelCatalog';

export interface SlotRuntimeStatus {
  loading: boolean;
  error: string | null;
  triangleCount?: number;
  sizeMeters?: { x: number; y: number; z: number };
}

interface ModelStudioModalProps {
  assignments: Record<ModelSlotId, SlotAssignment | null>;
  slotStatus: Record<ModelSlotId, SlotRuntimeStatus>;
  onAssignSlot: (slotId: ModelSlotId, assignment: SlotAssignment | null) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const SLOT_ORDER: ModelSlotId[] = [
  'cooling_tower_override',
  'turbine_override',
  'generator_override',
  'transformer_override',
  'pump_override',
  'pylon_override',
  'tree_override',
  'vehicle_override',
  'control_diorama',
  'research_vitrine',
  'plaza_monument',
];

const FACILITY_OVERRIDE_SLOTS = new Set<ModelSlotId>([
  'cooling_tower_override',
  'turbine_override',
  'generator_override',
  'transformer_override',
  'pump_override',
  'pylon_override',
  'tree_override',
]);

const FINISH_ORDER: ModelFinishId[] = [
  'industrial_steel',
  'reinforced_concrete',
  'copper_bronze',
  'print_pla_amber',
  'print_pla_slate',
  'cherenkov_glass',
  'forest_green',
  'original',
];

export const ModelStudioModal: React.FC<ModelStudioModalProps> = ({
  assignments,
  slotStatus,
  onAssignSlot,
  onResetDefaults,
  onClose,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<ModelSlotId>('cooling_tower_override');
  const [activeTab, setActiveTab] = useState<'catalog' | 'import'>('catalog');
  const [finish, setFinish] = useState<ModelFinishId>(
    assignments.cooling_tower_override?.finish ?? 'reinforced_concrete'
  );
  const [zUp, setZUp] = useState<boolean>(assignments.cooling_tower_override?.zUp ?? true);
  const [scaleMult, setScaleMult] = useState<number>(
    assignments.cooling_tower_override?.scaleMultiplier ?? 1.0
  );
  const [remoteUrl, setRemoteUrl] = useState('');
  const [urlFeedback, setUrlFeedback] = useState<{
    tone: 'info' | 'error' | 'ok';
    message: string;
    openUrl?: string;
  } | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const blobUrlsRef = useRef<string[]>([]);

  const handleSelectSlot = (slotId: ModelSlotId) => {
    setSelectedSlot(slotId);
    const cur = assignments[slotId];
    if (cur) {
      setFinish(cur.finish);
      setZUp(cur.zUp);
      setScaleMult(cur.scaleMultiplier);
    } else if (slotId === 'cooling_tower_override') {
      setFinish('reinforced_concrete');
      setZUp(true);
      setScaleMult(1.0);
    } else if (slotId === 'tree_override') {
      setFinish('forest_green');
      setZUp(true);
      setScaleMult(1.0);
    } else {
      setFinish('industrial_steel');
      setZUp(true);
      setScaleMult(1.0);
    }
  };

  const applyCatalogEntry = (entry: CatalogModelEntry) => {
    const chosenFinish = finish === 'original' ? entry.defaultFinish : finish;
    onAssignSlot(selectedSlot, {
      slotId: selectedSlot,
      modelId: entry.id,
      modelName: entry.name,
      url: entry.url,
      format: entry.format,
      finish: chosenFinish,
      zUp: entry.zUp,
      scaleMultiplier: scaleMult,
      sourceSite: entry.sourceSite,
    });
  };

  const applySettingsToCurrent = (patch: {
    finish?: ModelFinishId;
    zUp?: boolean;
    scaleMultiplier?: number;
  }) => {
    const cur = assignments[selectedSlot];
    if (!cur) return;
    onAssignSlot(selectedSlot, {
      ...cur,
      finish: patch.finish ?? cur.finish,
      zUp: patch.zUp ?? cur.zUp,
      scaleMultiplier: patch.scaleMultiplier ?? cur.scaleMultiplier,
    });
  };

  const importLocalFile = (file: File) => {
    const fmt = detectModelFormat(file.name);
    if (!fmt) {
      setUrlFeedback({
        tone: 'error',
        message: `Nicht unterstütztes Dateiformat (${file.name}). Erlaubt: .stl, .3mf, .obj, .glb, .gltf.`,
      });
      return;
    }
    const objUrl = URL.createObjectURL(file);
    blobUrlsRef.current.push(objUrl);

    const chosenFinish = fmt === 'glb' || fmt === 'gltf' ? finish : finish === 'original' ? 'print_pla_amber' : finish;
    onAssignSlot(selectedSlot, {
      slotId: selectedSlot,
      modelId: `local_${Date.now()}`,
      modelName: file.name.replace(/\.[^.]+$/, ''),
      url: objUrl,
      format: fmt,
      finish: chosenFinish,
      zUp,
      scaleMultiplier: scaleMult,
      sourceSite: 'Lokaler Printables/CAD-Import',
    });
    setUrlFeedback({
      tone: 'ok',
      message: `"${file.name}" (${fmt.toUpperCase()}) erfolgreich in "${MODEL_SLOTS[selectedSlot].label}" geladen.`,
    });
  };

  const handleImportUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseExternalModelUrl(remoteUrl);
    if (parsed.kind === 'direct_file' && parsed.format) {
      const fileLabel = decodeURIComponent(
        parsed.normalizedUrl.split('/').pop()?.split('?')[0] ?? 'Printables-Modell'
      ).replace(/\.[^.]+$/, '');

      onAssignSlot(selectedSlot, {
        slotId: selectedSlot,
        modelId: `remote_${Date.now()}`,
        modelName: fileLabel,
        url: parsed.normalizedUrl,
        format: parsed.format,
        finish: parsed.format === 'glb' || parsed.format === 'gltf' ? finish : finish === 'original' ? 'industrial_steel' : finish,
        zUp,
        scaleMultiplier: scaleMult,
        sourceSite: parsed.hostname ?? 'Remote CAD',
      });
      setUrlFeedback({
        tone: 'ok',
        message: `Lade ${parsed.format.toUpperCase()} von ${parsed.hostname} in "${MODEL_SLOTS[selectedSlot].label}"...`,
      });
      return;
    }

    if (parsed.kind === 'printables_model_page') {
      setUrlFeedback({
        tone: 'info',
        message: `Printables-Modell #${parsed.printablesId} (${parsed.printablesSlug}) erkannt. Printables schützt die Projektseite per Cloudflare – lade dort die .stl/.3mf-Datei herunter und ziehe sie direkt links in die Import-Box.`,
        openUrl: `${parsed.normalizedUrl.split('#')[0]}#files`,
      });
      return;
    }

    setUrlFeedback({
      tone: 'error',
      message: parsed.reason ?? 'URL konnte nicht geladen werden.',
    });
  };

  const currentAssignment = assignments[selectedSlot];
  const currentRuntime = slotStatus[selectedSlot];
  const slotMeta = MODEL_SLOTS[selectedSlot];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      data-testid="model-studio-modal"
    >
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col bg-[#090f18] border border-[#2a3b52] rounded shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-3.5 bg-[#0e1726] border-b border-[#223247]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono-tabular px-2 py-0.5 bg-amber-950 border border-amber-700/70 text-amber-300 rounded">
                3D-CAD &amp; PRINTABLES STUDIO
              </span>
              <h2 className="font-display text-lg md:text-xl font-bold text-slate-100">
                3D-Modelle (STL / 3MF / OBJ / GLB) im Kraftwerk integrieren
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Weise kuratierte CAD-Modelle oder eigene Downloads von Printables, Thingiverse &amp; MakerWorld direkt den 3D-Standorten zu.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#152030] hover:bg-[#1f2e45] text-slate-300 border border-[#2c3f59] rounded cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Standard wiederherstellen
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#182233] hover:bg-[#23324a] text-slate-200 border border-[#324662] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
              Schließen [Esc]
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Left Rail: Target Plant Slots & Transform Settings */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#1e2c3f] bg-[#0b121d] p-4 flex flex-col gap-3 overflow-y-auto industrial-scroll">
            <div className="text-xs font-display font-bold tracking-wide text-slate-300 uppercase">
              1. Ziel-Standort im Kraftwerk wählen
            </div>

            <div className="flex flex-col gap-1 max-h-[320px] overflow-y-auto pr-1 industrial-scroll">
              {SLOT_ORDER.map((sId) => {
                const meta = MODEL_SLOTS[sId];
                const assigned = assignments[sId];
                const rt = slotStatus[sId];
                const active = selectedSlot === sId;
                return (
                  <button
                    key={sId}
                    type="button"
                    onClick={() => handleSelectSlot(sId)}
                    className={`text-left px-2.5 py-1.5 rounded border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#172336] border-amber-500 text-slate-100'
                        : 'bg-[#0e1622] border-[#223146] text-slate-300 hover:bg-[#142031]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5 truncate">
                        <Box className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        {meta.label}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-sky-400 shrink-0">
                        {meta.locationLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono-tabular truncate text-slate-400">
                      {rt?.loading
                        ? 'Wird geladen...'
                        : assigned
                        ? `Aktiv: ${assigned.modelName} (${assigned.format.toUpperCase()})`
                        : FACILITY_OVERRIDE_SLOTS.has(sId)
                        ? 'Standard: Prozedurales Low-Poly Objekt'
                        : 'Leer'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Slot Controls */}
            <div className="mt-1 p-3 rounded bg-[#0f1826] border border-[#25364d] flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">{slotMeta.label}</span>
                {currentAssignment && (
                  <button
                    type="button"
                    onClick={() => onAssignSlot(selectedSlot, null)}
                    className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-red-950/70 hover:bg-red-900/70 text-red-200 border border-red-700/60 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    {FACILITY_OVERRIDE_SLOTS.has(selectedSlot) ? 'Standard-Objekt' : 'Leeren'}
                  </button>
                )}
              </div>

              <p className="text-[11px] text-slate-400 leading-snug">{slotMeta.description}</p>

              {currentRuntime?.error && (
                <div className="p-2 text-[11px] bg-red-950/80 border border-red-600/70 text-red-200 rounded">
                  Fehler: {currentRuntime.error}
                </div>
              )}

              {currentAssignment && !currentRuntime?.error && (
                <div className="text-[11px] font-mono-tabular text-emerald-300 bg-[#0b1c18] border border-emerald-700/50 rounded px-2.5 py-1.5">
                  Geladen: {currentAssignment.modelName}
                  {currentRuntime?.triangleCount
                    ? ` · ${currentRuntime.triangleCount.toLocaleString('en-US')} Dreiecke`
                    : ''}
                  {currentRuntime?.sizeMeters
                    ? ` · ${currentRuntime.sizeMeters.x.toFixed(1)}×${currentRuntime.sizeMeters.y.toFixed(1)}×${currentRuntime.sizeMeters.z.toFixed(1)} m`
                    : ''}
                </div>
              )}

              <div>
                <label className="block text-[11px] text-slate-400 mb-1" htmlFor="cad-finish-select">
                  Oberflächenmaterial / Filament
                </label>
                <select
                  id="cad-finish-select"
                  value={finish}
                  onChange={(e) => {
                    const next = e.target.value as ModelFinishId;
                    setFinish(next);
                    applySettingsToCurrent({ finish: next });
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0a1019] text-slate-100 border border-[#2a3b52] rounded cursor-pointer"
                >
                  {FINISH_ORDER.map((fId) => (
                    <option key={fId} value={fId}>
                      {MODEL_FINISH_LABELS[fId].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zUp}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setZUp(next);
                      applySettingsToCurrent({ zUp: next });
                    }}
                    className="accent-amber-500"
                  />
                  Z-Up → Y-Up korrigieren (Printables STL)
                </label>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-mono-tabular text-slate-400 mb-1">
                  <span>Skalierung im Slot</span>
                  <span className="text-slate-200">{scaleMult.toFixed(2)}×</span>
                </div>
                <input
                  aria-label="Modell-Skalierung"
                  type="range"
                  min={0.5}
                  max={1.6}
                  step={0.05}
                  value={scaleMult}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setScaleMult(next);
                    applySettingsToCurrent({ scaleMultiplier: next });
                  }}
                  className="industrial-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Right Panel: Catalog & Printables/File Importer */}
          <div className="lg:col-span-8 flex flex-col min-h-0">
            <div className="flex items-center gap-2 px-5 py-2.5 bg-[#0c1420] border-b border-[#1d2a3c]">
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                  activeTab === 'catalog'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-[#131d2d] text-slate-300 border-[#28384f] hover:bg-[#1a283d]'
                }`}
              >
                Kuratiert: Kraftwerks-CAD-Bibliothek ({BUNDLED_CAD_CATALOG.length} STL)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('import')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                  activeTab === 'import'
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-[#131d2d] text-slate-300 border-[#28384f] hover:bg-[#1a283d]'
                }`}
              >
                Printables / STL / 3MF / GLB Import
              </button>
            </div>

            <div className="flex-1 overflow-y-auto industrial-scroll p-5">
              {activeTab === 'catalog' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {BUNDLED_CAD_CATALOG.map((item) => {
                    const isActiveInSlot = currentAssignment?.modelId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded border flex flex-col justify-between gap-2.5 ${
                          isActiveInSlot
                            ? 'bg-[#122030] border-amber-500/80'
                            : 'bg-[#0e1622] border-[#223146]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-slate-100">{item.name}</div>
                              <div className="text-[11px] text-sky-400 mt-0.5">{item.subtitle}</div>
                            </div>
                            <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 bg-[#162233] border border-[#2b3e59] text-slate-300 rounded shrink-0">
                              {item.format.toUpperCase()}
                            </span>
                          </div>

                          <p className="text-xs text-slate-400 mt-2 leading-snug">{item.description}</p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-slate-400">
                            <span>Autor: {item.author}</span>
                            <span>Lizenz: {item.license}</span>
                            <span>Maße: {item.dimensionsMm}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            aria-label={`${item.name} in "${slotMeta.label}" platzieren`}
                            onClick={() => applyCatalogEntry(item)}
                            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold rounded cursor-pointer transition-colors ${
                              isActiveInSlot
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            }`}
                          >
                            {isActiveInSlot && <Check className="w-3.5 h-3.5" />}
                            {isActiveInSlot
                              ? `Aktiv in "${slotMeta.label}"`
                              : `In "${slotMeta.label}" platzieren`}
                          </button>

                          <a
                            href={item.externalReferenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Ähnliche Modelle auf Printables suchen"
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#162233] hover:bg-[#1f3047] text-slate-200 border border-[#2b3e59] rounded"
                          >
                            Printables
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Local Drag & Drop / File Upload */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) importLocalFile(file);
                    }}
                    className={`p-5 rounded border-2 border-dashed transition-colors text-center ${
                      dragActive
                        ? 'bg-sky-950/40 border-sky-400'
                        : 'bg-[#0d1521] border-[#293b54]'
                    }`}
                  >
                    <FileUp className="w-8 h-8 text-sky-400 mx-auto mb-2" />
                    <div className="text-sm font-semibold text-slate-100">
                      Printables / Thingiverse / CAD-Datei direkt hochladen (.stl, .3mf, .obj, .glb)
                    </div>
                    <p className="text-xs text-slate-400 mt-1 max-w-lg mx-auto">
                      Lade auf Printables eine Modell-Datei herunter und ziehe sie hierher – sie wird automatisch auf Metermaß skaliert, geerdet und in „{slotMeta.label}“ gerendert.
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".stl,.3mf,.obj,.glb,.gltf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) importLocalFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3 px-4 py-2 text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded cursor-pointer"
                    >
                      3D-Datei auswählen (.stl / .3mf / .obj / .glb)
                    </button>
                  </div>

                  {/* Direct CDN / Printables URL Importer */}
                  <form
                    onSubmit={handleImportUrl}
                    className="p-4 rounded bg-[#0d1521] border border-[#223247] flex flex-col gap-2.5"
                  >
                    <label htmlFor="remote-cad-url" className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-amber-400" />
                      Direkter Printables- / CDN-Link (.stl, .3mf, .obj, .glb)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        id="remote-cad-url"
                        type="url"
                        value={remoteUrl}
                        onChange={(e) => setRemoteUrl(e.target.value)}
                        placeholder="https://files.printables.com/.../modell.stl oder https://www.printables.com/model/..."
                        className="flex-1 min-w-[240px] px-3 py-2 text-xs font-mono-tabular bg-[#080d14] text-slate-100 border border-[#2a3b52] rounded"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded cursor-pointer"
                      >
                        URL prüfen &amp; laden
                      </button>
                    </div>

                    {urlFeedback && (
                      <div
                        className={`p-2.5 rounded text-xs border flex flex-wrap items-center justify-between gap-2 ${
                          urlFeedback.tone === 'error'
                            ? 'bg-red-950/70 border-red-600/70 text-red-200'
                            : urlFeedback.tone === 'ok'
                            ? 'bg-emerald-950/70 border-emerald-600/70 text-emerald-200'
                            : 'bg-sky-950/70 border-sky-600/70 text-sky-200'
                        }`}
                      >
                        <span>{urlFeedback.message}</span>
                        {urlFeedback.openUrl && (
                          <a
                            href={urlFeedback.openUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-500 text-slate-950 font-semibold rounded shrink-0"
                          >
                            Printables-Dateien öffnen
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </form>

                  {/* Curated Community Links to Printables */}
                  <div className="p-4 rounded bg-[#0d1521] border border-[#223247]">
                    <div className="text-xs font-semibold text-slate-200 mb-2.5">
                      Empfohlene Community-Modelle auf Printables &amp; Co.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {PRINTABLES_COMMUNITY_LINKS.map((link) => (
                        <a
                          key={link.title}
                          href={link.modelUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 p-2.5 rounded bg-[#111b2a] hover:bg-[#172538] border border-[#25364d] text-left"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-100">{link.title}</div>
                            <div className="text-[11px] font-mono-tabular text-slate-400">
                              {link.author} · {link.tag}
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
