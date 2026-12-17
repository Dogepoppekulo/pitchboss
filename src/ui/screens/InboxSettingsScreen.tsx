import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCheck,
  Download,
  HardDrive,
  Mail,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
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
import { formatMoney } from '../utils/format';
import {
  enhanceInboxMessageWithLlm,
  getNarratorConfig,
  saveNarratorConfig,
} from '../utils/hybrid-narrator';
import { isSfxMuted, playUiTick, toggleSfxMuted } from '../utils/sound-engine';

interface InboxSettingsScreenProps {
  state: CareerState;
  onAcceptJobOffer: (jobId: string) => void;
  onApplyDataPack: (pack: DataPack) => string;
  onLoadCareerState?: (nextState: CareerState, label?: string) => void;
  onResetCareer: () => void;
  onMarkRead: (msgId: string) => void;
}

export const InboxSettingsScreen: React.FC<InboxSettingsScreenProps> = ({
  state,
  onAcceptJobOffer,
  onApplyDataPack,
  onLoadCareerState,
  onResetCareer,
  onMarkRead,
}) => {
  const [packMsg, setPackMsg] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [slots, setSlots] = useState<Record<SaveSlotId, SaveSlotSummary | null>>({
    'slot-1': null,
    'slot-2': null,
    'slot-3': null,
  });
  const [sfxMuted, setSfxMutedState] = useState<boolean>(() => isSfxMuted());
  const [narratorCfg, setNarratorCfg] = useState(() => getNarratorConfig());
  const [enhancedBodies, setEnhancedBodies] = useState<Record<string, string>>({});
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread'>('all');
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(
    () => state.inbox[0]?.id ?? null
  );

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
      onLoadCareerState?.(res.state, `Importata carriera (${res.state.clubs[res.state.userClubId]?.name ?? 'Club'})`);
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

  const handleEnhanceMessage = async (msgId: string) => {
    const msg = state.inbox.find((m) => m.id === msgId);
    if (!msg) return;
    setEnhancingId(msgId);
    const clubName = state.clubs[state.userClubId]?.name ?? 'Club';
    const res = await enhanceInboxMessageWithLlm(msg, clubName, state.managerName);
    setEnhancedBodies((prev) => ({ ...prev, [msgId]: res.text }));
    setEnhancingId(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-full lg:min-h-0">
      {/* Left: Headhunting Offers & News Inbox */}
      <div className="lg:col-span-7 flex flex-col gap-3 min-h-0">
        {state.jobOffers.length > 0 && (
          <div className="shrink-0 pb-panel p-3.5 space-y-2 border-cyan-500/30">
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-cyan-400" />
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Job Offers
              </h3>
            </div>
            {state.jobOffers.map((offer) => {
              const c = state.clubs[offer.clubId];
              return (
                <div
                  key={offer.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{c?.name}</div>
                    <div className="text-xs text-slate-400">{offer.message}</div>
                    <div className="text-[11px] text-cyan-300 mt-0.5">
                      Salary: {formatMoney(offer.offeredWage)}/wk
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={offer.accepted || c?.id === state.userClubId}
                    onClick={() => onAcceptJobOffer(offer.id)}
                    className="rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
                  >
                    {offer.accepted ? 'Accepted' : 'Switch Club'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Inbox Feed (Master-Detail FC 26 Style) */}
        {(() => {
          const unreadMsgs = state.inbox.filter((m) => !m.read);
          const visibleInbox = inboxFilter === 'unread' ? unreadMsgs : state.inbox;
          const activeMsg =
            visibleInbox.find((m) => m.id === selectedMsgId) ??
            visibleInbox[0] ??
            null;
          const activeBody = activeMsg
            ? enhancedBodies[activeMsg.id] ?? activeMsg.body
            : '';

          return (
            <div className="flex-1 min-h-0 pb-panel p-4 flex flex-col gap-2.5">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
                    <Mail className="h-5 w-5 text-white" />
                    Inbox
                  </h3>
                  <span className="font-mono-num rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold text-white">
                    {unreadMsgs.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setInboxFilter('all')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      inboxFilter === 'all'
                        ? 'bg-white text-slate-950'
                        : 'border border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    All ({state.inbox.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboxFilter('unread')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      inboxFilter === 'unread'
                        ? 'bg-white text-slate-950'
                        : 'border border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    Unread ({unreadMsgs.length})
                  </button>
                  {unreadMsgs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => unreadMsgs.forEach((m) => onMarkRead(m.id))}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 transition"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
                  {visibleInbox.map((msg) => {
                    const isSelected = activeMsg?.id === msg.id;
                    return (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => {
                          setSelectedMsgId(msg.id);
                          if (!msg.read) onMarkRead(msg.id);
                        }}
                        className={`w-full text-left rounded-xl border px-3 py-2 transition flex items-center justify-between gap-2.5 ${
                          isSelected
                            ? 'fc-selected-card bg-slate-900/95'
                            : msg.read
                              ? 'border-slate-800/70 bg-slate-900/40 hover:border-white/20'
                              : 'border-white/40 bg-slate-900/85 hover:border-white/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`shrink-0 inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                              msg.read
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                                : 'border-white/60 bg-white/15 text-white'
                            }`}
                          >
                            {msg.read ? <Check className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          <div className="min-w-0">
                            <div className={`text-xs font-bold truncate ${msg.read ? 'text-slate-200' : 'text-white'}`}>
                              {msg.title}
                            </div>
                            <div className="text-[10.5px] text-slate-400 truncate">
                              {enhancedBodies[msg.id] ?? msg.body}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                          {msg.category} • MW {msg.matchweek}
                        </span>
                      </button>
                    );
                  })}
                  {visibleInbox.length === 0 && (
                    <div className="rounded-xl border border-white/10 bg-slate-900/40 p-4 text-center text-xs text-slate-400">
                      Nessun messaggio in questa vista.
                    </div>
                  )}
                </div>

                {/* Dedicated Message Reader Pane */}
                {activeMsg && (
                  <div className="shrink-0 rounded-xl border border-white/15 bg-slate-950/75 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                      <div className="font-display text-sm font-extrabold uppercase tracking-wide text-white">
                        {activeMsg.title}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/10 px-2 py-0.5 font-mono-num text-[10px] font-bold text-cyan-200">
                          {activeMsg.category} • MW {activeMsg.matchweek}
                        </span>
                        {narratorCfg.enabled && !enhancedBodies[activeMsg.id] && (
                          <button
                            type="button"
                            disabled={enhancingId === activeMsg.id}
                            onClick={() => void handleEnhanceMessage(activeMsg.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40"
                          >
                            <Sparkles className="h-3 w-3" />
                            {enhancingId === activeMsg.id ? 'Elaborazione...' : 'Arricchisci con AI locale'}
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200 max-h-[84px] overflow-y-auto pr-1">
                      {activeBody}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Right: Data Pack Loader, Multi-Slot Saves & Audio/AI Controls */}
      <div className="lg:col-span-5 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1">
        <div className="pb-panel p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-cyan-400" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Data Packs
            </h3>
          </div>
          <p className="text-xs text-slate-400 truncate">
            <span className="text-white font-semibold">
              {state.activeDataPackName ?? 'FC 27 Real-World DB'}
            </span>
          </p>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/70 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-white">
            <Upload className="h-4 w-4" />
            <span>Import Pack (.json)</span>
            <input type="file" accept=".json" onChange={handleImportPack} className="hidden" />
          </label>
          {packMsg && <p className="text-xs text-emerald-300">{packMsg}</p>}
        </div>

        {/* Multi-Slot Save Manager + JSON Export/Import */}
        <div className="pb-panel p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-white" />
              Career &amp; Save Slots
            </h3>
            {saveMsg && <span className="text-[11px] font-semibold text-white">{saveMsg}</span>}
          </div>

          <div className="space-y-1.5">
            {SAVE_SLOT_IDS.map((slotId) => {
              const sum = slots[slotId];
              return (
                <div
                  key={slotId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white uppercase font-mono-num text-[11px]">
                      {slotId.toUpperCase()} {sum ? `• ${sum.clubName}` : '• Vuoto'}
                    </div>
                    {sum && (
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {sum.managerName} • S{sum.season} MW{sum.matchweek}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleSaveSlot(slotId)}
                      title="Salva in questo slot"
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10.5px] font-extrabold text-slate-950 hover:bg-[#d8ff66]"
                    >
                      <Save className="h-3 w-3" />
                      Salva
                    </button>
                    {sum && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleLoadSlot(slotId)}
                          className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2 py-1 text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                        >
                          Carica
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSlot(slotId)}
                          title="Elimina slot"
                          className="rounded-lg border border-rose-500/35 p-1 text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportSave}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export Save
            </button>
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:border-white">
              <Upload className="h-3.5 w-3.5" />
              Import Save
              <input type="file" accept=".json" onChange={handleImportSave} className="hidden" />
            </label>
          </div>

          <button
            type="button"
            onClick={onResetCareer}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
          >
            <RotateCcw className="h-4 w-4" />
            New Career
          </button>
        </div>

        {/* Audio & Optional Local Hybrid Narrator */}
        <div className="pb-panel p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-base font-bold uppercase text-white">
              Audio &amp; Narratore AI
            </span>
            <button
              type="button"
              onClick={() => setSfxMutedState(toggleSfxMuted())}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                sfxMuted
                  ? 'border-white/15 bg-slate-900 text-slate-400'
                  : 'border-white/45 bg-white/15 text-white'
              }`}
            >
              {sfxMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {sfxMuted ? 'SFX Muted' : 'SFX Active'}
            </button>
          </div>

          <label className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 cursor-pointer">
            <span className="text-slate-200 font-semibold">
              Narratore ibrido locale (Ollama)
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
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                aria-label="Endpoint Ollama"
                value={narratorCfg.endpoint}
                onChange={(e) => {
                  const next = { ...narratorCfg, endpoint: e.target.value };
                  setNarratorCfg(next);
                  saveNarratorConfig(next);
                }}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white"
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
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
