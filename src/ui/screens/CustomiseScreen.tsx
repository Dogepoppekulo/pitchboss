import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  HardDrive,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CareerState, DataPack } from '../../core-domain/types';
import { validateDataPack } from '../../data-loader/datapack-loader';
import {
  SAVE_SLOT_IDS,
  SaveSlotId,
  SaveSlotSummary,
  deleteSaveSlot,
  listSaveSlots,
  loadCareerFromSlot,
  parseImportedCareerJson,
  saveCareerToSlot,
} from '../../data-loader/persistence';
import { FcHubCardItem, FcHubMenuCarousel } from '../components/FcHubMenuCarousel';
import { FcViewTransition } from '../components/motion';
import {
  getNarratorConfig,
  saveNarratorConfig,
} from '../utils/hybrid-narrator';
import { isSfxMuted, playUiTick, toggleSfxMuted } from '../utils/sound-engine';

type CustomiseSection = 'menu' | 'saves' | 'datapacks' | 'settings';

interface CustomiseScreenProps {
  state: CareerState;
  initialSection?: CustomiseSection;
  onApplyDataPack: (pack: DataPack) => string;
  onLoadCareerState?: (nextState: CareerState, label?: string) => void;
  onResetCareer: () => void;
}

export const CustomiseScreen: React.FC<CustomiseScreenProps> = ({
  state,
  initialSection = 'menu',
  onApplyDataPack,
  onLoadCareerState,
  onResetCareer,
}) => {
  const [section, setSection] = useState<CustomiseSection>(initialSection);
  const [packMsg, setPackMsg] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [slots, setSlots] = useState<Record<SaveSlotId, SaveSlotSummary | null>>({
    'slot-1': null,
    'slot-2': null,
    'slot-3': null,
  });
  const [sfxMuted, setSfxMutedState] = useState<boolean>(() => isSfxMuted());
  const [narratorCfg, setNarratorCfg] = useState(() => getNarratorConfig());

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    let active = true;
    void listSaveSlots().then((res) => {
      if (active) setSlots(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleImportPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateDataPack(parsed);
      if (!res.valid || !res.pack) {
        setPackMsg(`Validation failed: ${res.errors.join(' ')}`);
        return;
      }
      setPackMsg(onApplyDataPack(res.pack));
    } catch {
      setPackMsg('Invalid JSON file.');
    }
  };

  const handleExportSave = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchboss27-s${state.season}-mw${state.matchweek}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSave = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = parseImportedCareerJson(await file.text());
      if (!res.ok || !res.state) {
        setSaveMsg(res.error ?? 'Importazione fallita.');
        return;
      }
      onLoadCareerState?.(
        res.state,
        `Importata carriera (${res.state.clubs[res.state.userClubId]?.name ?? 'Club'})`
      );
      setSaveMsg('Carriera importata con successo.');
    } catch {
      setSaveMsg('Impossibile leggere il file selezionato.');
    }
  };

  const handleSaveSlot = async (slotId: SaveSlotId) => {
    const summary = await saveCareerToSlot(slotId, state);
    if (summary) {
      setSlots((prev) => ({ ...prev, [slotId]: summary }));
      setSaveMsg(`Salvato su ${slotId.toUpperCase()}.`);
      playUiTick();
    }
  };

  const handleLoadSlot = async (slotId: SaveSlotId) => {
    const loaded = await loadCareerFromSlot(slotId);
    if (!loaded) {
      setSaveMsg(`Slot ${slotId.toUpperCase()} vuoto o non valido.`);
      return;
    }
    onLoadCareerState?.(loaded, `Caricato ${slotId.toUpperCase()}`);
  };

  const handleDeleteSlot = async (slotId: SaveSlotId) => {
    await deleteSaveSlot(slotId);
    setSlots((prev) => ({ ...prev, [slotId]: null }));
    setSaveMsg(`Cancellato ${slotId.toUpperCase()}.`);
  };

  const usedSlots = SAVE_SLOT_IDS.filter((id) => Boolean(slots[id])).length;
  const menuCards: FcHubCardItem[] | null =
    section === 'menu'
      ? [
          {
            id: 'saves',
            title: 'Save & Load',
            subtitle: `${usedSlots}/3 Slots Used`,
            ctaLabel: 'Enter Save & Load',
            preview: (
              <div className="flex items-center justify-center">
                <HardDrive className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          {
            id: 'datapacks',
            title: 'Data Packs',
            subtitle: state.activeDataPackName ?? 'FC 27 Real-World DB',
            ctaLabel: 'Enter Data Packs',
            preview: (
              <div className="flex items-center justify-center">
                <Shield className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          {
            id: 'settings',
            title: 'Settings',
            subtitle: sfxMuted ? 'SFX Muted' : 'SFX Active',
            ctaLabel: 'Enter Settings',
            preview: (
              <div className="flex items-center justify-center">
                <Settings className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
        ]
      : null;

  return (
    <FcViewTransition viewKey={section === 'menu' ? 'menu' : section}>
      {menuCards ? (
        <FcHubMenuCarousel
          items={menuCards}
          onEnter={(id) => setSection(id as CustomiseSection)}
        />
      ) : (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="shrink-0 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setSection('menu')}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-900/80 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Customise
        </button>
        <span className="font-display text-lg font-bold text-white">
          {section === 'saves'
            ? 'Save & Load'
            : section === 'datapacks'
              ? 'Data Packs'
              : 'Settings'}
        </span>
      </div>

      {section === 'saves' && (
        <div className="flex-1 min-h-0 max-w-2xl w-full mx-auto pb-panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-white" />
                Career &amp; Save Slots
              </h3>
              {saveMsg && <span className="text-xs font-bold text-teal-300">{saveMsg}</span>}
            </div>

            <div className="space-y-2">
              {SAVE_SLOT_IDS.map((slotId) => {
                const sum = slots[slotId];
                return (
                  <div
                    key={slotId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white uppercase font-mono-num">
                        {slotId.toUpperCase()} {sum ? `• ${sum.clubName}` : '• Empty'}
                      </div>
                      {sum && (
                        <div className="text-[11px] text-slate-400 truncate">
                          {sum.managerName} • S{sum.season} MW{sum.matchweek}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleSaveSlot(slotId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-teal-300"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </button>
                      {sum && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleLoadSlot(slotId)}
                            className="rounded-lg bg-cyan-500/20 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSlot(slotId)}
                            title="Delete slot"
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportSave}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900/80 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Export JSON
              </button>
              <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900/80 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800">
                <Upload className="h-4 w-4" />
                Import JSON
                <input type="file" accept=".json" onChange={handleImportSave} className="hidden" />
              </label>
            </div>

            <button
              type="button"
              onClick={onResetCareer}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/20 px-4 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/30"
            >
              <RotateCcw className="h-4 w-4" />
              New Career
            </button>
          </div>
        </div>
      )}

      {section === 'datapacks' && (
        <div className="flex-1 min-h-0 max-w-xl w-full mx-auto pb-panel p-6 flex flex-col justify-center gap-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-6 w-6 text-sky-300" />
            <h3 className="font-display text-xl font-bold text-white">Active Data Pack</h3>
          </div>
          <div className="rounded-xl bg-slate-950/60 px-4 py-3 text-sm font-semibold text-teal-300">
            {state.activeDataPackName ?? 'FC 27 Real-World DB'}
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-600 bg-slate-950/50 px-5 py-4 text-xs font-bold text-slate-200 hover:border-teal-400">
            <Upload className="h-4 w-4" />
            <span>Import Override Pack (.json)</span>
            <input type="file" accept=".json" onChange={handleImportPack} className="hidden" />
          </label>
          {packMsg && <p className="text-xs font-semibold text-emerald-300">{packMsg}</p>}
        </div>
      )}

      {section === 'settings' && (
        <div className="flex-1 min-h-0 max-w-xl w-full mx-auto pb-panel p-6 flex flex-col justify-center gap-4 text-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <span className="font-display text-lg font-bold text-white">Audio Effects</span>
            <button
              type="button"
              onClick={() => setSfxMutedState(toggleSfxMuted())}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${
                sfxMuted
                  ? 'bg-slate-900 text-slate-400'
                  : 'bg-teal-400 text-slate-950'
              }`}
            >
              {sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {sfxMuted ? 'Muted' : 'Active'}
            </button>
          </div>

          <label className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-4 py-3 cursor-pointer">
            <span className="text-slate-200 font-semibold">
              Local Hybrid Narrator (Ollama)
            </span>
            <input
              type="checkbox"
              checked={narratorCfg.enabled}
              onChange={(e) => {
                const next = { ...narratorCfg, enabled: e.target.checked };
                setNarratorCfg(next);
                saveNarratorConfig(next);
              }}
            />
          </label>

          {narratorCfg.enabled && (
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                aria-label="Endpoint Ollama"
                value={narratorCfg.endpoint}
                onChange={(e) => {
                  const next = { ...narratorCfg, endpoint: e.target.value };
                  setNarratorCfg(next);
                  saveNarratorConfig(next);
                }}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white outline-none"
              />
              <input
                type="text"
                aria-label="Modello Ollama"
                value={narratorCfg.model}
                onChange={(e) => {
                  const next = { ...narratorCfg, model: e.target.value };
                  setNarratorCfg(next);
                  saveNarratorConfig(next);
                }}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          )}
        </div>
      )}
    </div>
      )}
    </FcViewTransition>
  );
};
