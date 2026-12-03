import { useCallback, useEffect, useRef, useState } from 'react';
import {
  activateEmergencyCooling,
  buildReactorOnPad,
  buyGauge,
  buyPlantUpgrade,
  createInitialSimulationState,
  normalizeSimulationState,
  repairReactor,
  startRebuildStage,
  startResearch,
  stepSimulation,
  updateReactorControls,
  upgradeReactorCore,
} from './sim/engine';
import type {
  CrisisPhase,
  GamePhase,
  ResearchTechId,
  SimulationState,
  WeatherMode,
} from './sim/types';
import { NuclearPlantWorld } from './three/worldManager';
import type { UpgradeBoardHitbox } from './three/textures';
import { ProceduralAudioEngine } from './audio/soundEngine';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { PauseModal } from './components/PauseModal';
import { ResearchTerminalModal } from './components/ResearchTerminalModal';
import { ModelStudioModal, type SlotRuntimeStatus } from './components/ModelStudioModal';
import {
  DEFAULT_SLOT_ASSIGNMENTS,
  MODEL_SLOTS,
  type ModelSlotId,
  type SlotAssignment,
} from './three/modelCatalog';

const SAVE_STORAGE_KEY = 'nuclear_reactor_tycoon_3d_save_v1';
const CAD_SLOTS_STORAGE_KEY = 'nuclear_reactor_tycoon_3d_cad_slots_v2';
const ALL_MODEL_SLOT_IDS = Object.keys(MODEL_SLOTS) as ModelSlotId[];

function loadSavedCadSlots(): Record<ModelSlotId, SlotAssignment | null> {
  const result = { ...DEFAULT_SLOT_ASSIGNMENTS };
  try {
    const raw = localStorage.getItem(CAD_SLOTS_STORAGE_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw) as Partial<Record<ModelSlotId, SlotAssignment | null>>;
    for (const sId of ALL_MODEL_SLOT_IDS) {
      if (parsed[sId] !== undefined) {
        result[sId] = parsed[sId] ?? null;
      }
    }
    return result;
  } catch {
    return result;
  }
}

function createInitialCadSlotStatus(): Record<ModelSlotId, SlotRuntimeStatus> {
  const status = {} as Record<ModelSlotId, SlotRuntimeStatus>;
  for (const sId of ALL_MODEL_SLOT_IDS) {
    status[sId] = { loading: false, error: null };
  }
  return status;
}

function loadSavedSimulation(): SimulationState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SimulationState>;
    if (!parsed || !Array.isArray(parsed.reactors) || parsed.reactors.length === 0) return null;
    return normalizeSimulationState(parsed);
  } catch {
    return null;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<NuclearPlantWorld | null>(null);
  const audioRef = useRef<ProceduralAudioEngine | null>(null);

  const initialSave = loadSavedSimulation();
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [gamePhase, setGamePhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [simState, setSimState] = useState<SimulationState>(() => createInitialSimulationState());
  const [muted, setMuted] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [hoverHint, setHoverHint] = useState<string | null>(null);
  const [researchOpen, setResearchOpen] = useState(false);
  const [modelStudioOpen, setModelStudioOpen] = useState(false);
  const [cadAssignments, setCadAssignments] = useState<Record<ModelSlotId, SlotAssignment | null>>(() =>
    loadSavedCadSlots()
  );
  const [cadSlotStatus, setCadSlotStatus] = useState<Record<ModelSlotId, SlotRuntimeStatus>>(() =>
    createInitialCadSlotStatus()
  );
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [nearbySmokeFactor, setNearbySmokeFactor] = useState(0);

  const simRef = useRef<SimulationState>(simState);
  const phaseRef = useRef<GamePhase>(gamePhase);
  const researchOpenRef = useRef<boolean>(researchOpen);
  const modelStudioOpenRef = useRef<boolean>(modelStudioOpen);
  const cadAssignmentsRef = useRef<Record<ModelSlotId, SlotAssignment | null>>(cadAssignments);
  const prevMeltdownsRef = useRef<number>(simState.meltdownCount);
  const prevResearchDoneRef = useRef<number>(simState.research.completed.length);

  useEffect(() => {
    researchOpenRef.current = researchOpen;
  }, [researchOpen]);

  useEffect(() => {
    modelStudioOpenRef.current = modelStudioOpen;
  }, [modelStudioOpen]);

  useEffect(() => {
    cadAssignmentsRef.current = cadAssignments;
    try {
      // Persist non-blob URLs across reloads
      const persistable = { ...DEFAULT_SLOT_ASSIGNMENTS };
      for (const sId of ALL_MODEL_SLOT_IDS) {
        const cur = cadAssignments[sId];
        persistable[sId] = cur?.url.startsWith('blob:') ? DEFAULT_SLOT_ASSIGNMENTS[sId] : cur;
      }
      localStorage.setItem(CAD_SLOTS_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // ignore quota errors
    }
  }, [cadAssignments]);

  useEffect(() => {
    simRef.current = simState;
    worldRef.current?.syncWithSimulation(simState);
    if (simState.meltdownCount > prevMeltdownsRef.current) {
      prevMeltdownsRef.current = simState.meltdownCount;
      audioRef.current?.playMeltdownExplosion();
      worldRef.current?.addCameraTrauma(0.95);
    }
    if (simState.research.completed.length > prevResearchDoneRef.current) {
      prevResearchDoneRef.current = simState.research.completed.length;
      audioRef.current?.playResearchComplete();
    }
  }, [simState]);

  useEffect(() => {
    phaseRef.current = gamePhase;
    document.body.dataset.state = gamePhase;
    worldRef.current?.setGamePhase(gamePhase);
  }, [gamePhase]);

  const applySimMutation = useCallback((fn: (prev: SimulationState) => SimulationState) => {
    setSimState((prev) => {
      const next = fn(prev);
      simRef.current = next;
      return next;
    });
  }, []);

  const handleControlAction3D = useCallback(
    (action: string) => {
      audioRef.current?.unlock();
      if (action.startsWith('rebuild_reactor:')) {
        const padIndex = Number(action.split(':')[1]);
        applySimMutation((prev) => {
          const target = prev.reactors.find((r) => r.padIndex === padIndex && r.status === 'melted');
          if (!target) return prev;
          const next = startRebuildStage(prev, target.uid, false);
          if (next !== prev) {
            audioRef.current?.playPurchaseChime();
          } else {
            audioRef.current?.playTouchscreenBeep();
          }
          return next;
        });
        return;
      }

      applySimMutation((prev) => {
        const sel = prev.reactors.find((r) => r.uid === prev.selectedReactorUid) ?? prev.reactors[0];
        if (!sel || sel.status === 'melted') return prev;
        if (action === 'cycle_power') {
          audioRef.current?.playSwitchClick(false);
          const nextPower = sel.powerTargetPct >= 100 ? 10 : Math.min(100, sel.powerTargetPct + 10);
          return updateReactorControls(prev, sel.uid, { powerTargetPct: nextPower, scramActive: false });
        }
        if (action === 'toggle_pump') {
          audioRef.current?.playSwitchClick(true);
          return updateReactorControls(prev, sel.uid, { pumpActive: !sel.pumpActive });
        }
        if (action === 'pump_speed_up') {
          audioRef.current?.playSwitchClick(false);
          return updateReactorControls(prev, sel.uid, {
            pumpActive: true,
            pumpSpeedPct: Math.min(100, sel.pumpSpeedPct + 10),
          });
        }
        if (action === 'pump_speed_down') {
          audioRef.current?.playSwitchClick(false);
          return updateReactorControls(prev, sel.uid, {
            pumpSpeedPct: Math.max(0, sel.pumpSpeedPct - 10),
          });
        }
        if (action === 'cycle_valve') {
          audioRef.current?.playSwitchClick(false);
          const nextValve = sel.steamValvePct >= 100 ? 15 : Math.min(100, sel.steamValvePct + 15);
          return updateReactorControls(prev, sel.uid, { steamValvePct: nextValve });
        }
        if (action === 'toggle_turbine') {
          audioRef.current?.playSwitchClick(true);
          return updateReactorControls(prev, sel.uid, { turbineEngaged: !sel.turbineEngaged });
        }
        if (action === 'toggle_generator') {
          audioRef.current?.playSwitchClick(true);
          return updateReactorControls(prev, sel.uid, { generatorEngaged: !sel.generatorEngaged });
        }
        if (action === 'emergency_cooling') {
          const next = activateEmergencyCooling(prev, sel.uid);
          if (next !== prev) audioRef.current?.playEmergencyCoolingBurst();
          else audioRef.current?.playTouchscreenBeep();
          return next;
        }
        if (action === 'emergency_relief') {
          audioRef.current?.playSwitchClick(true);
          return updateReactorControls(prev, sel.uid, {
            emergencyReliefActive: !sel.emergencyReliefActive,
          });
        }
        if (action === 'scram') {
          audioRef.current?.playScramSlam();
          return updateReactorControls(prev, sel.uid, { scramActive: !sel.scramActive });
        }
        return prev;
      });
    },
    [applySimMutation]
  );

  const handleUpgradeBoardAction3D = useCallback(
    (action: UpgradeBoardHitbox['action']) => {
      audioRef.current?.unlock();
      if (action.kind === 'tab') {
        audioRef.current?.playTouchscreenBeep();
        return;
      }
      if (action.kind === 'select_reactor') {
        audioRef.current?.playSwitchClick(false);
        applySimMutation((prev) => ({ ...prev, selectedReactorUid: action.reactorUid }));
        return;
      }

      applySimMutation((prev) => {
        let next = prev;
        if (action.kind === 'buy_upgrade') {
          next = buyPlantUpgrade(prev, action.key);
        } else if (action.kind === 'buy_gauge') {
          next = buyGauge(prev, action.gaugeId);
        } else if (action.kind === 'build_reactor') {
          next = buildReactorOnPad(prev, action.typeId, action.padIndex);
        } else if (action.kind === 'core_upgrade') {
          next = upgradeReactorCore(prev, action.reactorUid);
        } else if (action.kind === 'repair_reactor') {
          next = repairReactor(prev, action.reactorUid);
        }
        if (next !== prev) {
          audioRef.current?.playPurchaseChime();
        } else {
          audioRef.current?.playTouchscreenBeep();
        }
        return next;
      });
    },
    [applySimMutation]
  );

  // Mount Three.js WebGL scene once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const audio = new ProceduralAudioEngine();
    audioRef.current = audio;

    let uiSyncAccum = 0;
    const world = new NuclearPlantWorld(
      mountEl,
      simRef.current,
      {
        onSelectReactor: (uid) => {
          audio.unlock();
          audio.playSwitchClick(false);
          applySimMutation((prev) => ({ ...prev, selectedReactorUid: uid }));
        },
        onControlAction: (action) => handleControlAction3D(action),
        onUpgradeBoardAction: (action) => handleUpgradeBoardAction3D(action),
        onOpenResearchTerminal: () => {
          audio.unlock();
          audio.playTouchscreenBeep();
          if (document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          setModelStudioOpen(false);
          setResearchOpen(true);
        },
        onOpenModelStudio: () => {
          audio.unlock();
          audio.playTouchscreenBeep();
          if (document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          setResearchOpen(false);
          setModelStudioOpen(true);
        },
        onModelSlotStatus: (slotId, status) => {
          setCadSlotStatus((prev) => ({ ...prev, [slotId]: status }));
        },
        onDoorToggle: (isOpen) => {
          audio.unlock();
          audio.playDoorToggle(isOpen);
        },
        onHoverHint: (label) => setHoverHint(label),
        onPointerLockChange: (locked) => setPointerLocked(locked),
      },
      (dtSec) => {
        if (phaseRef.current !== 'playing') return;
        const next = stepSimulation(simRef.current, dtSec);
        simRef.current = next;
        world.syncWithSimulation(next);

        const activeCount = Math.max(1, next.reactors.length);
        const avgRpm = next.reactors.reduce((acc, r) => acc + r.turbineRpm, 0) / activeCount;
        const avgPumpPct =
          next.reactors.reduce(
            (acc, r) => acc + (r.status !== 'melted' && r.pumpActive ? r.pumpSpeedPct : 0),
            0
          ) / activeCount;
        const maxCavitationPct = next.reactors.reduce(
          (acc, r) => Math.max(acc, r.status !== 'melted' ? r.pumpCavitationPct : 0),
          0
        );
        const steamVentIntensity = next.reactors.reduce((acc, r) => {
          if (r.status === 'melted') return acc;
          const v = r.emergencyReliefActive ? 0.9 : r.crisisPhase >= 3 ? 0.55 : 0;
          return Math.max(acc, v);
        }, 0);
        const highestCrisisPhase = next.reactors.reduce<CrisisPhase>(
          (acc, r) => (r.crisisPhase > acc ? r.crisisPhase : acc),
          1
        );
        const hasMelted = next.reactors.some((r) => r.status === 'melted');
        const isRebuilding = next.reactors.some((r) => r.rebuildActive);

        audio.updateContinuous(dtSec, {
          isPlaying: true,
          avgRpm,
          avgPumpPct,
          maxCavitationPct,
          steamVentIntensity,
          highestCrisisPhase,
          hasMelted,
          isNearMelted: world.getIsNearMelted(),
          isRebuilding,
        });

        if (next.meltdownCount > prevMeltdownsRef.current) {
          prevMeltdownsRef.current = next.meltdownCount;
          audio.playMeltdownExplosion();
          world.addCameraTrauma(0.95);
        }
        if (next.research.completed.length > prevResearchDoneRef.current) {
          prevResearchDoneRef.current = next.research.completed.length;
          audio.playResearchComplete();
        }

        // Throttle React HUD state updates to ~6 Hz so React never chokes the 3D render loop
        uiSyncAccum += dtSec;
        if (uiSyncAccum >= 0.16) {
          uiSyncAccum = 0;
          setSimState(next);
          setNearbySmokeFactor(world.getNearbySmokeFactor());
        }
      }
    );

    world.setGamePhase(phaseRef.current);
    worldRef.current = world;

    (Object.keys(cadAssignmentsRef.current) as ModelSlotId[]).forEach((slotId) => {
      const assignment = cadAssignmentsRef.current[slotId];
      if (assignment) {
        void world.applySlotAssignment(slotId, assignment);
      }
    });

    return () => {
      world.dispose();
      audio.dispose();
      worldRef.current = null;
      audioRef.current = null;
    };
  }, [applySimMutation, handleControlAction3D, handleUpgradeBoardAction3D]);

  const handleStartNew = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playPurchaseChime();
    const fresh = createInitialSimulationState();
    prevMeltdownsRef.current = 0;
    prevResearchDoneRef.current = 0;
    simRef.current = fresh;
    worldRef.current?.syncWithSimulation(fresh, true);
    setSimState(fresh);
    setNearbySmokeFactor(0);
    setResearchOpen(false);
    setGamePhase('playing');
    worldRef.current?.spawnInsideControlRoom();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const handleLoadSaved = useCallback(() => {
    const saved = loadSavedSimulation();
    if (!saved) return;
    audioRef.current?.unlock();
    audioRef.current?.playPurchaseChime();
    prevMeltdownsRef.current = saved.meltdownCount;
    prevResearchDoneRef.current = saved.research.completed.length;
    simRef.current = saved;
    worldRef.current?.syncWithSimulation(saved, true);
    setSimState(saved);
    setNearbySmokeFactor(0);
    setResearchOpen(false);
    setGamePhase('playing');
    worldRef.current?.spawnInsideControlRoom();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Global keyboard shortcuts (Enter/Space on Title, M Mute, P/Esc Pause/Close Modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (phaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStartNew();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (modelStudioOpenRef.current) {
          setModelStudioOpen(false);
          return;
        }
        if (researchOpenRef.current) {
          setResearchOpen(false);
          return;
        }
        if (phaseRef.current === 'playing') {
          setGamePhase('paused');
          audioRef.current?.updateContinuous(0, {
            isPlaying: false,
            avgRpm: 0,
            avgPumpPct: 0,
            maxCavitationPct: 0,
            steamVentIntensity: 0,
            highestCrisisPhase: 1,
            hasMelted: false,
            isNearMelted: false,
            isRebuilding: false,
          });
        } else if (phaseRef.current === 'paused') {
          setGamePhase('playing');
        }
      } else if (e.code === 'KeyM') {
        setMuted((m) => {
          const next = !m;
          audioRef.current?.setMuted(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartNew]);

  const handleSave = () => {
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(simRef.current));
      setSavedFeedback(true);
      audioRef.current?.playPurchaseChime();
      window.setTimeout(() => setSavedFeedback(false), 2000);
    } catch {
      // ignore quota errors
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a0c10]">
      {/* Isolated WebGL canvas mount outside React HUD reconciliation */}
      <div ref={canvasMountRef} data-testid="three-canvas-mount" className="absolute inset-0 w-full h-full" />

      {gamePhase === 'title' && (
        <TitleOverlay
          hasSavedGame={Boolean(initialSave)}
          onStartNew={handleStartNew}
          onLoadSaved={handleLoadSaved}
        />
      )}

      {gamePhase === 'playing' && (
        <HudOverlay
          sim={simState}
          muted={muted}
          pointerLocked={pointerLocked}
          hoverHint={hoverHint}
          nearbySmokeFactor={nearbySmokeFactor}
          onSelectReactor={(uid) => {
            audioRef.current?.playSwitchClick(false);
            applySimMutation((prev) => ({ ...prev, selectedReactorUid: uid }));
          }}
          onControlPatch={(uid, patch) => {
            audioRef.current?.unlock();
            if (patch.scramActive !== undefined) audioRef.current?.playScramSlam();
            else audioRef.current?.playSwitchClick(false);
            applySimMutation((prev) => updateReactorControls(prev, uid, patch));
          }}
          onActivateEmergencyCooling={(uid) => {
            audioRef.current?.unlock();
            applySimMutation((prev) => {
              const next = activateEmergencyCooling(prev, uid);
              if (next !== prev) audioRef.current?.playEmergencyCoolingBurst();
              return next;
            });
          }}
          onStartRebuildStage={(uid, autoChain) => {
            audioRef.current?.unlock();
            applySimMutation((prev) => {
              const next = startRebuildStage(prev, uid, autoChain);
              if (next !== prev) audioRef.current?.playPurchaseChime();
              return next;
            });
          }}
          onSetTimeSpeed={(speed) => {
            audioRef.current?.playSwitchClick(false);
            applySimMutation((prev) => ({ ...prev, timeSpeed: speed }));
          }}
          onSetWeather={(weather: WeatherMode) => {
            audioRef.current?.playSwitchClick(false);
            applySimMutation((prev) => ({ ...prev, weather }));
          }}
          onTogglePointerLock={() => {
            audioRef.current?.unlock();
            if (document.pointerLockElement) {
              document.exitPointerLock?.();
            } else {
              worldRef.current?.requestPointerLock();
            }
          }}
          onToggleMute={() => {
            setMuted((m) => {
              const next = !m;
              audioRef.current?.setMuted(next);
              return next;
            });
          }}
          onOpenPause={() => {
            setResearchOpen(false);
            setModelStudioOpen(false);
            setGamePhase('paused');
            audioRef.current?.updateContinuous(0, {
              isPlaying: false,
              avgRpm: 0,
              avgPumpPct: 0,
              maxCavitationPct: 0,
              steamVentIntensity: 0,
              highestCrisisPhase: 1,
              hasMelted: false,
              isNearMelted: false,
              isRebuilding: false,
            });
          }}
          onOpenModelStudio={() => {
            audioRef.current?.unlock();
            audioRef.current?.playTouchscreenBeep();
            if (document.pointerLockElement) {
              document.exitPointerLock?.();
            }
            setResearchOpen(false);
            setModelStudioOpen(true);
          }}
        />
      )}

      {gamePhase === 'playing' && researchOpen && (
        <ResearchTerminalModal
          sim={simState}
          onStartResearch={(techId: ResearchTechId) => {
            audioRef.current?.unlock();
            audioRef.current?.playPurchaseChime();
            applySimMutation((prev) => startResearch(prev, techId));
          }}
          onClose={() => setResearchOpen(false)}
        />
      )}

      {gamePhase === 'playing' && modelStudioOpen && (
        <ModelStudioModal
          assignments={cadAssignments}
          slotStatus={cadSlotStatus}
          onAssignSlot={(slotId, assignment) => {
            audioRef.current?.unlock();
            audioRef.current?.playPurchaseChime();
            setCadAssignments((prev) => ({ ...prev, [slotId]: assignment }));
            void worldRef.current?.applySlotAssignment(slotId, assignment);
          }}
          onResetDefaults={() => {
            audioRef.current?.unlock();
            audioRef.current?.playTouchscreenBeep();
            const defaults = { ...DEFAULT_SLOT_ASSIGNMENTS };
            setCadAssignments(defaults);
            (Object.keys(defaults) as ModelSlotId[]).forEach((sId) => {
              void worldRef.current?.applySlotAssignment(sId, defaults[sId]);
            });
          }}
          onClose={() => setModelStudioOpen(false)}
        />
      )}

      {gamePhase === 'paused' && (
        <PauseModal
          sim={simState}
          savedFeedback={savedFeedback}
          onResume={() => setGamePhase('playing')}
          onSave={handleSave}
          onRestart={handleStartNew}
          onReturnTitle={() => setGamePhase('title')}
        />
      )}
    </div>
  );
}
