import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, Archive, Bell, Check, ChevronDown, CircleStop, Clock3, Download,
  FileUp, History, Languages, Medal, MoreHorizontal, Pause, Play, Plus, Radio, RefreshCw, RotateCcw, Target,
  TimerReset, Trash2, Trophy, Undo2, UserRound, X,
} from 'lucide-react';
import { updateServiceWorker } from './pwa';
import { APP_VERSION, BUILD_NUMBER } from './build-info';

type RaceMode = 'interval' | 'mass';
type WaitPeriod = { startedAt: number; endedAt: number | null };
type Shooting = { startedAt: number; endedAt: number | null; hits: boolean[] };
type ParticipantSnapshot = {
  scheduledStartAt: number | null;
  startAt: number | null;
  finishAt: number | null;
  waits: WaitPeriod[];
  shootings: Shooting[];
};
type ParticipantEventType = 'start' | 'shooting-start' | 'shooting-end' | 'shot' | 'wait-start' | 'wait-end' | 'finish';
type ParticipantEvent = {
  id: string;
  type: ParticipantEventType;
  at: number;
  shootingIndex?: number;
  shotIndex?: number;
  hit?: boolean;
  before: ParticipantSnapshot;
};
type Participant = {
  id: string;
  name: string;
  bib: string;
  scheduledStartAt: number | null;
  startAt: number | null;
  finishAt: number | null;
  waits: WaitPeriod[];
  shootings: Shooting[];
  events: ParticipantEvent[];
};
type Race = {
  id: string;
  name: string;
  mode: RaceMode;
  shootingCount: number;
  intervalSeconds: number;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  participants: Participant[];
};
type Language = 'en' | 'sv';
type ScreenWakeLock = {
  request: (type: 'screen') => Promise<{
    release: () => Promise<void>;
    addEventListener: (type: 'release', listener: () => void) => void;
  }>;
};

const STORAGE_KEY = 'nordic-split-races-v1';
const LANGUAGE_KEY = 'nordic-split-language';
let sharedAudioContext: AudioContext | null = null;

const copy = {
  en: {
    eyebrow: 'RACE CONTROL · FIELD TIMER', title: 'Nordic Split', subtitle: 'Every lap. Every second. All yours.',
    newRace: 'New race', raceName: 'Race name', raceNamePlaceholder: 'e.g. Club championship', format: 'Start format',
    interval: 'Interval', mass: 'Mass start', shootingCount: 'Shooting bouts', shootings: 'shooting bouts', participants: 'Participants', intervalSeconds: 'Start interval (seconds)',
    participantName: 'Participant name', bib: 'Bib', addParticipant: 'Add participant', createRace: 'Create race',
    cancel: 'Cancel', startRace: 'Start race', startMass: 'Start mass start', intervalHint: 'Start each participant from their own card.',
    ready: 'Ready to race', running: 'Race in progress', finished: 'Finished', noParticipants: 'Add at least one participant to start.',
    start: 'Start', stop: 'Finish', shooting: 'Shooting', beginShooting: 'Start shooting', endShooting: 'End shooting',
    wait: 'Target wait', beginWait: 'Start wait', endWait: 'End wait', total: 'Official time', elapsed: 'Elapsed',
    waitDeducted: 'wait deducted', shootingTime: 'Shooting time', shot: 'Shot', hits: 'Hits', hitsTotal: 'Total hits', misses: 'Misses',
    leg: 'Ski leg', waitTime: 'Wait', startCountdown: 'Start in',
    noRaces: 'No races saved yet', savedRaces: 'Saved races', recent: 'Race archive', export: 'Export JSON', importRace: 'Import JSON',
    endRace: 'End race', confirmEndRace: 'End this race now? Active participants will be marked finished.',
    results: 'Final results', place: 'Place', officialTime: 'Official time', raceEnded: 'Race ended', noResults: 'No participants have a recorded start.', timeline: 'Race timeline',
    importSuccess: 'Race and results imported.', importError: 'That file is not a valid race export.',
    refreshApp: 'Force refresh app', refreshingApp: 'Refreshing app…',
    delete: 'Delete race', confirmDelete: 'Delete this race and all its results?', language: 'Language',
    intervalMode: 'INTERVAL START', massMode: 'MASS START', live: 'LIVE', allDone: 'All participants finished',
    targetAvailable: 'Target available', activeWait: 'Wait running', activeShoot: 'Shooting running',
    lap: 'Lap', raceClock: 'Race clock', startedAt: 'Started', addFirst: 'Add your first participant',
    editHint: 'You can add participants before the race starts.', resume: 'Resume race', deleteParticipant: 'Remove participant',
    resetRace: 'Reset race', resetConfirm: 'Reset all times and return participants to ready?', saveResults: 'Save results',
    offlineReady: 'Offline ready', savedOnDevice: 'Saved on this device',
    shootingTargets: 'Targets — tap each shot to mark a hit', undo: 'Event history',
    undoLast: 'Undo last event', noEvents: 'No events recorded yet.', eventStart: 'Started', eventFinish: 'Finished',
    eventShootingStart: 'Started shooting', eventShootingEnd: 'Ended shooting', eventShotHit: 'Hit', eventShotMiss: 'Miss',
    eventWaitStart: 'Started target wait', eventWaitEnd: 'Ended target wait',
    undoConfirm: 'Undo the most recent event for this participant?',
  },
  sv: {
    eyebrow: 'TÄVLINGSLEDNING · FÄLTTIMER', title: 'Nordic Split', subtitle: 'Varje varv. Varje sekund. Helt ditt.',
    newRace: 'Ny tävling', raceName: 'Tävlingsnamn', raceNamePlaceholder: 't.ex. Klubbmästerskap', format: 'Startformat',
    interval: 'Intervall', mass: 'Masstart', shootingCount: 'Skjutningar', shootings: 'skjutningar', participants: 'Deltagare', intervalSeconds: 'Startintervall (sekunder)',
    participantName: 'Deltagarens namn', bib: 'Nr', addParticipant: 'Lägg till deltagare', createRace: 'Skapa tävling',
    cancel: 'Avbryt', startRace: 'Starta tävling', startMass: 'Starta masstart', intervalHint: 'Starta varje deltagare från sitt eget kort.',
    ready: 'Redo att starta', running: 'Tävlingen pågår', finished: 'Målgång', noParticipants: 'Lägg till minst en deltagare för att starta.',
    start: 'Starta', stop: 'Mål', shooting: 'Skjutning', beginShooting: 'Starta skjutning', endShooting: 'Avsluta skjutning',
    wait: 'Väntan på tavla', beginWait: 'Starta väntan', endWait: 'Avsluta väntan', total: 'Officiell tid', elapsed: 'Förfluten tid',
    waitDeducted: 'väntan avräknad', shootingTime: 'Skjuttid', shot: 'Skjutning', hits: 'Träff', hitsTotal: 'Totalt antal träff', misses: 'Bom',
    leg: 'Skidsträcka', waitTime: 'Väntan', startCountdown: 'Start om',
    noRaces: 'Inga sparade tävlingar', savedRaces: 'Sparade tävlingar', recent: 'Tävlingsarkiv', export: 'Exportera JSON', importRace: 'Importera JSON',
    endRace: 'Avsluta tävling', confirmEndRace: 'Avsluta tävlingen nu? Deltagare som är ute i spåret markeras i mål.',
    results: 'Slutresultat', place: 'Placering', officialTime: 'Officiell tid', raceEnded: 'Tävlingen avslutad', noResults: 'Inga deltagare har startat.', timeline: 'Tidslinje',
    importSuccess: 'Tävling och resultat importerade.', importError: 'Filen innehåller ingen giltig tävling.',
    refreshApp: 'Tvinga uppdatering', refreshingApp: 'Uppdaterar appen…',
    delete: 'Ta bort tävling', confirmDelete: 'Ta bort tävlingen och alla resultat?', language: 'Språk',
    intervalMode: 'INTERVALLSTART', massMode: 'MASSTART', live: 'PÅGÅR', allDone: 'Alla deltagare i mål',
    targetAvailable: 'Tavlan ledig', activeWait: 'Väntan pågår', activeShoot: 'Skjutning pågår',
    lap: 'Varv', raceClock: 'Tävlingsklocka', startedAt: 'Startad', addFirst: 'Lägg till första deltagaren',
    editHint: 'Du kan lägga till deltagare innan tävlingen startar.', resume: 'Återuppta tävling', deleteParticipant: 'Ta bort deltagare',
    resetRace: 'Nollställ tävling', resetConfirm: 'Nollställa alla tider och återställa deltagarna?', saveResults: 'Spara resultat',
    offlineReady: 'Fungerar offline', savedOnDevice: 'Sparas på enheten',
    shootingTargets: 'Tavlor — tryck för att markera träff', undo: 'Händelselogg',
    undoLast: 'Ångra senaste händelsen', noEvents: 'Inga händelser registrerade.', eventStart: 'Startade', eventFinish: 'Gick i mål',
    eventShootingStart: 'Påbörjade skjutning', eventShootingEnd: 'Avslutade skjutning', eventShotHit: 'Träff', eventShotMiss: 'Bom',
    eventWaitStart: 'Började vänta på tavla', eventWaitEnd: 'Avslutade tavleväntan',
    undoConfirm: 'Ångra den senaste händelsen för deltagaren?',
  },
} satisfies Record<Language, Record<string, string>>;

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatTime(milliseconds: number, tenths = true) {
  const safe = Math.max(0, milliseconds);
  const totalTenths = Math.floor(safe / 100);
  const hours = Math.floor(totalTenths / 36_000);
  const minutes = Math.floor((totalTenths % 36_000) / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const fraction = tenths ? `.${totalTenths % 10}` : '';
  return `${hours ? `${hours}:` : ''}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}${fraction}`;
}

function formatCountdown(millisecondsUntilStart: number) {
  return millisecondsUntilStart > 0 ? `−${formatTime(millisecondsUntilStart)}` : formatTime(0);
}

function completedDuration(periods: Array<{ startedAt: number; endedAt: number | null }>, now: number) {
  return periods.reduce((sum, item) => sum + Math.max(0, (item.endedAt ?? now) - item.startedAt), 0);
}

function officialElapsed(participant: Participant, now: number) {
  if (!participant.startAt) return 0;
  const end = participant.finishAt ?? now;
  return Math.max(0, end - participant.startAt - completedDuration(participant.waits, now));
}

function durationExcludingWait(participant: Participant, start: number, end: number) {
  const duration = Math.max(0, end - start);
  const waitOverlap = participant.waits.reduce((sum, wait) => {
    const waitEnd = wait.endedAt ?? end;
    return sum + Math.max(0, Math.min(end, waitEnd) - Math.max(start, wait.startedAt));
  }, 0);
  return Math.max(0, duration - waitOverlap);
}

function totalHits(participant: Participant) {
  return participant.shootings.reduce((sum, shooting) => sum + shooting.hits.filter(Boolean).length, 0);
}

function shootingDuration(participant: Participant, now: number) {
  return participant.shootings.reduce((sum, shooting) => sum + durationExcludingWait(participant, shooting.startedAt, shooting.endedAt ?? now), 0);
}

function participantSnapshot(participant: Participant): ParticipantSnapshot {
  return {
    scheduledStartAt: participant.scheduledStartAt,
    startAt: participant.startAt,
    finishAt: participant.finishAt,
    waits: participant.waits.map((wait) => ({ ...wait })),
    shootings: participant.shootings.map((shooting) => ({ ...shooting, hits: [...shooting.hits] })),
  };
}

function addParticipantEvent(
  participant: Participant,
  type: ParticipantEventType,
  at: number,
  metadata: Pick<ParticipantEvent, 'shootingIndex' | 'shotIndex' | 'hit'> = {},
): ParticipantEvent[] {
  return [...participant.events, { id: makeId(), type, at, ...metadata, before: participantSnapshot(participant) }];
}

function eventText(event: ParticipantEvent, t: Record<string, string>) {
  switch (event.type) {
    case 'start': return t.eventStart;
    case 'finish': return t.eventFinish;
    case 'shooting-start': return `${t.eventShootingStart} ${event.shootingIndex! + 1}`;
    case 'shooting-end': return `${t.eventShootingEnd} ${event.shootingIndex! + 1}`;
    case 'shot': return `${t.shot} ${event.shotIndex! + 1}: ${event.hit ? t.eventShotHit : t.eventShotMiss}`;
    case 'wait-start': return t.eventWaitStart;
    case 'wait-end': return t.eventWaitEnd;
  }
}

function getRaceSegments(participant: Participant, endAt: number, t: Record<string, string>) {
  if (!participant.startAt) return [];
  const segments: Array<{ label: string; duration: number }> = [];
  const shootings = [...participant.shootings].sort((a, b) => a.startedAt - b.startedAt);
  let cursor = participant.startAt;
  shootings.forEach((shooting, index) => {
    segments.push({ label: `${t.leg} ${index + 1}`, duration: durationExcludingWait(participant, cursor, shooting.startedAt) });
    const shootingEnd = shooting.endedAt ?? endAt;
    segments.push({ label: `${t.shooting} ${index + 1}`, duration: durationExcludingWait(participant, shooting.startedAt, shootingEnd) });
    cursor = shootingEnd;
  });
  segments.push({ label: `${t.leg} ${shootings.length + 1}`, duration: durationExcludingWait(participant, cursor, endAt) });
  return segments;
}

function playStartBeep() {
  try {
    const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    sharedAudioContext ??= new AudioContextClass();
    const context = sharedAudioContext;
    void context.resume().then(() => {
      const start = context.currentTime;
      [0, 0.22, 0.44].forEach((offset, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = index === 2 ? 1046 : 784;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.18, start + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.13);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start + offset);
        oscillator.stop(start + offset + 0.14);
      });
    }).catch(() => undefined);
  } catch {
    // Audio is optional; timing still works if browser audio is unavailable.
  }
}

function loadRaces(): Race[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const stored: unknown = JSON.parse(saved);
    if (!Array.isArray(stored)) return [];
    return stored.filter(isRecord).map((race) => ({
      ...race,
      intervalSeconds: Number.isFinite(race.intervalSeconds) ? Number(race.intervalSeconds) : 60,
      participants: Array.isArray(race.participants) ? race.participants.filter(isRecord).map((participant) => ({
        ...participant,
        scheduledStartAt: typeof participant.scheduledStartAt === 'number' ? participant.scheduledStartAt : null,
        waits: Array.isArray(participant.waits) ? participant.waits : [],
        shootings: Array.isArray(participant.shootings) ? participant.shootings.map((shooting) => isRecord(shooting) ? {
          ...shooting,
          hits: Array.isArray(shooting.hits) ? shooting.hits.slice(0, 5).map(Boolean).concat(Array(Math.max(0, 5 - shooting.hits.length)).fill(false)) : Array(5).fill(false),
        } : shooting) : [],
        events: Array.isArray(participant.events) ? participant.events : [],
      })) : [],
    })) as unknown as Race[];
  } catch {
    return [];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeImportedRace(value: unknown): Race | null {
  if (!isRecord(value) || typeof value.name !== 'string' || !Array.isArray(value.participants)) return null;
  if (value.mode !== 'interval' && value.mode !== 'mass') return null;
  const shootingCount = Number(value.shootingCount);
  if (!Number.isInteger(shootingCount) || shootingCount < 1 || shootingCount > 6) return null;
  const intervalSeconds = Number(value.intervalSeconds ?? 60);
  if (!Number.isFinite(intervalSeconds) || intervalSeconds < 1 || intervalSeconds > 3600) return null;
  const finiteOrNull = (input: unknown): number | null => typeof input === 'number' && Number.isFinite(input) ? input : null;
  const periods = (input: unknown): WaitPeriod[] => Array.isArray(input)
    ? input.filter(isRecord).flatMap((period) => {
      const startedAt = finiteOrNull(period.startedAt);
      const endedAt = finiteOrNull(period.endedAt);
      return startedAt === null ? [] : [{ startedAt, endedAt }];
    })
    : [];
  const normalizeShootings = (input: unknown): Shooting[] => Array.isArray(input) ? input.filter(isRecord).flatMap((shot) => {
    const startedAt = finiteOrNull(shot.startedAt);
    if (startedAt === null) return [];
    const hits = Array.isArray(shot.hits) ? shot.hits.slice(0, 5).map(Boolean) : [];
    return [{ startedAt, endedAt: finiteOrNull(shot.endedAt), hits: [...hits, ...Array(Math.max(0, 5 - hits.length)).fill(false)] }];
  }) : [];
  const normalizeSnapshot = (input: unknown): ParticipantSnapshot | null => {
    if (!isRecord(input)) return null;
    return {
      scheduledStartAt: finiteOrNull(input.scheduledStartAt),
      startAt: finiteOrNull(input.startAt),
      finishAt: finiteOrNull(input.finishAt),
      waits: periods(input.waits),
      shootings: normalizeShootings(input.shootings),
    };
  };
  const eventTypes: ParticipantEventType[] = ['start', 'shooting-start', 'shooting-end', 'shot', 'wait-start', 'wait-end', 'finish'];

  const participants: Participant[] = value.participants.flatMap((item) => {
    if (!isRecord(item) || typeof item.name !== 'string') return [];
    const shootings = normalizeShootings(item.shootings);
    const startAt = finiteOrNull(item.startAt);
    const scheduledStartAt = finiteOrNull(item.scheduledStartAt);
    const events: ParticipantEvent[] = Array.isArray(item.events) ? item.events.filter(isRecord).flatMap((event) => {
      const at = finiteOrNull(event.at);
      const before = normalizeSnapshot(event.before);
      if (at === null || !eventTypes.includes(event.type as ParticipantEventType) || !before) return [];
      return [{
        id: makeId(),
        type: event.type as ParticipantEventType,
        at,
        shootingIndex: Number.isInteger(event.shootingIndex) ? Number(event.shootingIndex) : undefined,
        shotIndex: Number.isInteger(event.shotIndex) ? Number(event.shotIndex) : undefined,
        hit: typeof event.hit === 'boolean' ? event.hit : undefined,
        before,
      }];
    }) : [];
    return [{
      id: makeId(),
      name: item.name,
      bib: typeof item.bib === 'string' ? item.bib : '',
      scheduledStartAt,
      startAt,
      finishAt: finiteOrNull(item.finishAt),
      waits: periods(item.waits),
      shootings,
      events,
    }];
  });

  return {
    id: makeId(),
    name: value.name,
    mode: value.mode,
    shootingCount,
    intervalSeconds,
    createdAt: finiteOrNull(value.createdAt) ?? Date.now(),
    startedAt: finiteOrNull(value.startedAt),
    endedAt: finiteOrNull(value.endedAt),
    participants,
  };
}

export default function App() {
  const [races, setRaces] = useState<Race[]>(loadRaces);
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(() => loadRaces()[0]?.id ?? null);
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'sv');
  const [now, setNow] = useState(Date.now());
  const [showNewRace, setShowNewRace] = useState(false);
  const [raceName, setRaceName] = useState('');
  const [mode, setMode] = useState<RaceMode>('interval');
  const [shootingCount, setShootingCount] = useState(2);
  const [intervalSeconds, setIntervalSeconds] = useState(60);
  const [draftName, setDraftName] = useState('');
  const [draftBib, setDraftBib] = useState('');
  const [refreshingApp, setRefreshingApp] = useState(false);
  const [eventMenuOpen, setEventMenuOpen] = useState<Record<string, boolean>>({});
  const autoStartedRef = useRef(new Set<string>());
  const importInput = useRef<HTMLInputElement>(null);
  const t = copy[language];
  const selectedRace = useMemo(() => races.find((race) => race.id === selectedRaceId) ?? null, [races, selectedRaceId]);
  const raceIsComplete = Boolean(selectedRace && (
    selectedRace.endedAt || (selectedRace.participants.length > 0 && selectedRace.participants.every((participant) => participant.startAt && participant.finishAt))
  ));
  const raceIsActive = Boolean(selectedRace?.startedAt && !raceIsComplete);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    races.forEach((race) => {
      if (race.mode !== 'interval' || !race.startedAt || race.endedAt) return;
      const due = race.participants.filter((participant) => {
        const startKey = `${race.id}:${participant.id}:${participant.scheduledStartAt}`;
        return participant.scheduledStartAt !== null && participant.scheduledStartAt <= now && !participant.startAt && !participant.finishAt && !autoStartedRef.current.has(startKey);
      });
      if (!due.length) return;
      due.forEach((participant) => autoStartedRef.current.add(`${race.id}:${participant.id}:${participant.scheduledStartAt}`));
      due.forEach(() => playStartBeep());
      updateRace(race.id, (currentRace) => ({
        ...currentRace,
        participants: currentRace.participants.map((participant) => {
          if (!due.some((item) => item.id === participant.id) || participant.startAt || participant.finishAt || participant.scheduledStartAt === null) return participant;
          const startAt = participant.scheduledStartAt;
          return { ...participant, startAt, events: addParticipantEvent(participant, 'start', startAt) };
        }),
      }));
    });
  }, [now, races]);

  useEffect(() => {
    const wakeLock = (navigator as Navigator & { wakeLock?: ScreenWakeLock }).wakeLock;
    if (!raceIsActive || !wakeLock) return;

    let activeLock: Awaited<ReturnType<ScreenWakeLock['request']>> | null = null;
    let requesting = false;
    let disposed = false;

    const acquire = async () => {
      if (disposed || requesting || activeLock || document.visibilityState !== 'visible') return;
      requesting = true;
      try {
        const lock = await wakeLock.request('screen');
        if (disposed) {
          await lock.release();
          return;
        }
        activeLock = lock;
        lock.addEventListener('release', () => {
          activeLock = null;
          if (document.visibilityState === 'visible') void acquire();
        });
      } catch {
        // Screen wake lock is optional and may be denied by the browser.
      } finally {
        requesting = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void acquire();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    void acquire();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (activeLock) void activeLock.release().catch(() => undefined);
    };
  }, [raceIsActive]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(races));
  }, [races]);

  useEffect(() => {
    localStorage.setItem(LANGUAGE_KEY, language);
    document.documentElement.lang = language;
  }, [language]);

  function updateRace(id: string, transform: (race: Race) => Race) {
    setRaces((current) => current.map((race) => race.id === id ? transform(race) : race));
  }

  function updateParticipant(raceId: string, participantId: string, transform: (participant: Participant) => Participant) {
    updateRace(raceId, (race) => ({
      ...race,
      participants: race.participants.map((participant) => participant.id === participantId ? transform(participant) : participant),
    }));
  }

  function addParticipant() {
    const name = draftName.trim();
    if (!name || !selectedRace || selectedRace.startedAt) return;
    const participant: Participant = {
      id: makeId(), name, bib: draftBib.trim() || String(selectedRace.participants.length + 1),
      scheduledStartAt: null, startAt: null, finishAt: null, waits: [], shootings: [], events: [],
    };
    updateRace(selectedRace.id, (race) => ({ ...race, participants: [...race.participants, participant] }));
    setDraftName('');
    setDraftBib('');
  }

  function createRace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const race: Race = {
      id: makeId(), name: raceName.trim() || `${new Date().toLocaleDateString(language === 'sv' ? 'sv-SE' : 'en-US')}`,
      mode, shootingCount, intervalSeconds, createdAt: Date.now(), startedAt: null, endedAt: null, participants: [],
    };
    setRaces((current) => [race, ...current]);
    setSelectedRaceId(race.id);
    setShowNewRace(false);
    setRaceName('');
  }

  function startRace(race: Race) {
    if (!race.participants.length || race.endedAt) return;
    const timestamp = Date.now();
    playStartBeep();
    updateRace(race.id, (current) => ({
      ...current,
      startedAt: timestamp,
      participants: current.mode === 'mass'
        ? current.participants.map((participant) => ({
          ...participant, scheduledStartAt: null, startAt: timestamp,
          events: addParticipantEvent(participant, 'start', timestamp),
        }))
        : current.participants.map((participant, index) => {
          const scheduledStartAt = timestamp + index * current.intervalSeconds * 1000;
          if (index > 0) return { ...participant, scheduledStartAt };
          return { ...participant, scheduledStartAt, startAt: timestamp, events: addParticipantEvent(participant, 'start', timestamp) };
        }),
    }));
  }

  function startParticipant(race: Race, participant: Participant) {
    if (race.endedAt || participant.startAt || participant.finishAt || participant.scheduledStartAt !== null) return;
    const timestamp = Date.now();
    playStartBeep();
    updateRace(race.id, (current) => ({
      ...current,
      startedAt: current.startedAt ?? timestamp,
      participants: current.participants.map((item) => item.id === participant.id
        ? { ...item, startAt: timestamp, events: addParticipantEvent(item, 'start', timestamp) }
        : item),
    }));
  }

  function finishParticipant(race: Race, participant: Participant) {
    const timestamp = Date.now();
    updateRace(race.id, (current) => {
      const participants = current.participants.map((item) => item.id === participant.id
        ? {
          ...item,
          finishAt: timestamp,
          waits: item.waits.map((wait) => wait.endedAt ? wait : { ...wait, endedAt: timestamp }),
          shootings: item.shootings.map((shot) => shot.endedAt ? shot : { ...shot, endedAt: timestamp }),
          events: addParticipantEvent(item, 'finish', timestamp),
        }
        : item);
      const allFinished = participants.length > 0 && participants.every((item) => item.startAt && item.finishAt);
      return { ...current, participants, endedAt: allFinished ? timestamp : current.endedAt };
    });
  }

  function toggleWait(race: Race, participant: Participant) {
    if (!participant.startAt || participant.finishAt) return;
    const active = participant.waits.some((wait) => !wait.endedAt);
    const timestamp = Date.now();
    updateParticipant(race.id, participant.id, (current) => ({
      ...current,
      waits: active
        ? current.waits.map((wait) => wait.endedAt ? wait : { ...wait, endedAt: timestamp })
        : [...current.waits, { startedAt: timestamp, endedAt: null }],
      events: addParticipantEvent(current, active ? 'wait-end' : 'wait-start', timestamp),
    }));
  }

  function toggleShooting(race: Race, participant: Participant) {
    if (!participant.startAt || participant.finishAt) return;
    const active = participant.shootings.some((shot) => !shot.endedAt);
    if (!active && participant.shootings.length >= race.shootingCount) return;
    const timestamp = Date.now();
    updateParticipant(race.id, participant.id, (current) => ({
      ...current,
      shootings: active
        ? current.shootings.map((shot) => shot.endedAt ? shot : { ...shot, endedAt: timestamp })
        : [...current.shootings, { startedAt: timestamp, endedAt: null, hits: Array(5).fill(false) }],
      events: addParticipantEvent(current, active ? 'shooting-end' : 'shooting-start', timestamp, {
        shootingIndex: active ? current.shootings.length - 1 : current.shootings.length,
      }),
    }));
  }

  function toggleHit(race: Race, participant: Participant, shootingIndex: number, shotIndex: number) {
    const shooting = participant.shootings[shootingIndex];
    if (!shooting || shooting.endedAt || participant.finishAt) return;
    const timestamp = Date.now();
    updateParticipant(race.id, participant.id, (current) => {
      const currentShooting = current.shootings[shootingIndex];
      const hit = !currentShooting.hits[shotIndex];
      return {
        ...current,
        shootings: current.shootings.map((item, index) => index === shootingIndex
          ? { ...item, hits: item.hits.map((value, hitIndex) => hitIndex === shotIndex ? hit : value) }
          : item),
        events: addParticipantEvent(current, 'shot', timestamp, { shootingIndex, shotIndex, hit }),
      };
    });
  }

  function undoLastEvent(race: Race, participant: Participant) {
    const lastEvent = participant.events.at(-1);
    if (!lastEvent || !window.confirm(t.undoConfirm)) return;
    if (lastEvent.type === 'start' && participant.scheduledStartAt !== null) {
      autoStartedRef.current.delete(`${race.id}:${participant.id}:${participant.scheduledStartAt}`);
    }
    updateRace(race.id, (current) => ({
      ...current,
      endedAt: lastEvent.type === 'finish' ? null : current.endedAt,
      participants: current.participants.map((item) => item.id === participant.id
        ? { ...item, ...lastEvent.before, scheduledStartAt: lastEvent.type === 'start' ? null : lastEvent.before.scheduledStartAt, events: item.events.slice(0, -1) }
        : item),
    }));
  }

  function exportRace(race: Race) {
    const payload = {
      format: 'nordic-split-race',
      version: 1,
      exportedAt: new Date().toISOString(),
      race,
      results: race.participants
        .filter((participant) => participant.startAt)
        .map((participant) => ({
          participantId: participant.id,
          officialTimeMs: officialElapsed(participant, participant.finishAt ?? race.endedAt ?? Date.now()),
          waitTimeMs: completedDuration(participant.waits, participant.finishAt ?? race.endedAt ?? Date.now()),
          shootingTimeMs: completedDuration(participant.shootings, participant.finishAt ?? race.endedAt ?? Date.now()),
          hits: totalHits(participant),
          segments: getRaceSegments(participant, participant.finishAt ?? race.endedAt ?? Date.now(), t),
          shootings: participant.shootings.map((shooting) => ({
            hits: shooting.hits.filter(Boolean).length,
            misses: shooting.hits.filter((hit) => !hit).length,
            shootingTimeMs: durationExcludingWait(participant, shooting.startedAt, shooting.endedAt ?? race.endedAt ?? Date.now()),
          })),
        }))
        .sort((left, right) => left.officialTimeMs - right.officialTimeMs),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${race.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'biathlon-race'}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importRaces(file: File) {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      let candidates: unknown[];
      if (Array.isArray(parsed)) {
        candidates = parsed;
      } else if (isRecord(parsed) && Array.isArray(parsed.races)) {
        candidates = parsed.races;
      } else if (isRecord(parsed) && 'race' in parsed) {
        candidates = [parsed.race];
      } else {
        candidates = [parsed];
      }

      const imported = candidates.map(normalizeImportedRace).filter((race): race is Race => race !== null);
      if (!imported.length) throw new Error('No race data found');
      setRaces((current) => [...imported, ...current]);
      setSelectedRaceId(imported[0].id);
      window.alert(t.importSuccess);
    } catch {
      window.alert(t.importError);
    } finally {
      if (importInput.current) importInput.current.value = '';
    }
  }

  function finishRace(race: Race) {
    if (race.endedAt || !window.confirm(t.confirmEndRace)) return;
    const timestamp = Date.now();
    updateRace(race.id, (current) => ({
      ...current,
      endedAt: timestamp,
      participants: current.participants.map((participant) => participant.scheduledStartAt !== null && !participant.startAt
        ? { ...participant, scheduledStartAt: null }
        : participant.startAt && !participant.finishAt
        ? {
          ...participant,
          finishAt: timestamp,
          waits: participant.waits.map((wait) => wait.endedAt ? wait : { ...wait, endedAt: timestamp }),
          shootings: participant.shootings.map((shot) => shot.endedAt ? shot : { ...shot, endedAt: timestamp }),
          events: addParticipantEvent(participant, 'finish', timestamp),
        }
        : participant),
    }));
  }

  function deleteRace(race: Race) {
    if (!window.confirm(t.confirmDelete)) return;
    const remaining = races.filter((item) => item.id !== race.id);
    setRaces(remaining);
    if (selectedRaceId === race.id) setSelectedRaceId(remaining[0]?.id ?? null);
  }

  function resetRace(race: Race) {
    if (!window.confirm(t.resetConfirm)) return;
    updateRace(race.id, (current) => ({
      ...current, startedAt: null, endedAt: null,
      participants: current.participants.map((participant) => ({ ...participant, scheduledStartAt: null, startAt: null, finishAt: null, waits: [], shootings: [], events: [] })),
    }));
  }

  async function forceRefreshApp() {
    if (refreshingApp) return;
    setRefreshingApp(true);
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
      await updateServiceWorker(true);
    } catch {
      // Reload even if service-worker update checks are unavailable.
    } finally {
      window.location.reload();
    }
  }

  const raceTimeline = selectedRace
    ? selectedRace.participants.flatMap((participant) => participant.events.map((event) => ({ participant, event })))
      .sort((left, right) => left.event.at - right.event.at)
    : [];

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Nordic Split home" onClick={(event) => { event.preventDefault(); setSelectedRaceId(null); }}>
          <span className="brand-mark"><Activity size={21} strokeWidth={2.2} /></span>
          <span className="brand-name">nordic<span>split</span></span>
        </a>
        <div className="header-actions">
          <button className="import-button refresh-button" onClick={() => void forceRefreshApp()} disabled={refreshingApp} aria-label={t.refreshApp} title={t.refreshApp}>
            <RefreshCw size={17} className={refreshingApp ? 'refresh-spinning' : ''} /><span>{refreshingApp ? t.refreshingApp : t.refreshApp}</span>
          </button>
          <button className="import-button" onClick={() => importInput.current?.click()} aria-label={t.importRace} title={t.importRace}>
            <FileUp size={17} /><span>{t.importRace}</span>
          </button>
          <button className="language-switch" onClick={() => setLanguage(language === 'en' ? 'sv' : 'en')} aria-label={t.language}>
            <Languages size={17} /><span>{language === 'en' ? 'EN' : 'SV'}</span><ChevronDown size={14} />
          </button>
        </div>
      </header>
      <input ref={importInput} className="sr-only" type="file" accept=".json,application/json" aria-label={t.importRace} onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) void importRaces(file);
      }} />

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" />{t.eyebrow}</div>
          <h1>{t.title}<span className="hero-period">.</span></h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="hero-target"><Target size={72} strokeWidth={1.1} /><span /></div>
          <span className="art-caption">60° 12′ 06″ N</span>
        </div>
      </section>

      <div className="content-grid">
        <section className="main-column">
          {selectedRace ? (
            <>
              <div className="race-heading">
                <div>
                  <div className="section-label">{selectedRace.mode === 'interval' ? t.intervalMode : t.massMode}</div>
                  <h2>{selectedRace.name}</h2>
                  <div className="race-meta"><span><Target size={14} />{selectedRace.shootingCount} {t.shootings}</span><span><UserRound size={14} />{selectedRace.participants.length} {t.participants.toLowerCase()}</span></div>
                </div>
                <div className="race-tools">
                  <button className="icon-button" onClick={() => exportRace(selectedRace)} title={t.export} aria-label={t.export}><Download size={18} /></button>
                  <button className="icon-button" onClick={() => resetRace(selectedRace)} title={t.resetRace} aria-label={t.resetRace}><RotateCcw size={17} /></button>
                </div>
              </div>

              <div className={`race-banner ${raceIsActive ? 'is-live' : selectedRace.startedAt ? 'is-finished' : ''}`}>
                <div className="banner-status"><span className="status-indicator" /><span>{raceIsComplete ? t.raceEnded : raceIsActive ? t.running : t.ready}</span></div>
                {selectedRace.startedAt && <div className="race-clock"><Clock3 size={15} />{formatTime((selectedRace.endedAt ?? now) - selectedRace.startedAt)}</div>}
                {selectedRace.startedAt && !raceIsComplete && (
                  <button className="button button-end-race" onClick={() => finishRace(selectedRace)}><CircleStop size={15} />{t.endRace}</button>
                )}
                {!selectedRace.startedAt && selectedRace.participants.length > 0 && (
                  <button className="button button-lime button-start-race" onClick={() => startRace(selectedRace)}>
                    <Bell size={16} />{selectedRace.mode === 'mass' ? t.startMass : t.startRace}
                  </button>
                )}
                {selectedRace.mode === 'interval' && !selectedRace.startedAt && <span className="banner-hint">{t.intervalHint}</span>}
              </div>

              {raceIsComplete && (
                <section className="results-panel" aria-labelledby="results-title">
                  <div className="results-heading"><span className="results-icon"><Medal size={19} /></span><div><div className="section-label">{t.raceEnded}</div><h3 id="results-title">{t.results}</h3></div></div>
                  {selectedRace.participants.some((participant) => participant.startAt) ? (
                    <ol className="results-list">
                      {selectedRace.participants
                        .filter((participant) => participant.startAt)
                        .sort((left, right) => officialElapsed(left, left.finishAt ?? selectedRace.endedAt ?? now) - officialElapsed(right, right.finishAt ?? selectedRace.endedAt ?? now))
                        .map((participant, index) => (
                          <li className="result-entry" key={participant.id}>
                            <div className="result-row">
                              <span className="result-place">{index + 1}</span>
                              <span className="result-name"><strong>{participant.name}</strong><small>#{participant.bib || '—'} · {t.hitsTotal}: {totalHits(participant)}</small></span>
                              <span className="result-time">{formatTime(officialElapsed(participant, participant.finishAt ?? selectedRace.endedAt ?? now))}</span>
                            </div>
                            <div className="result-detail-grid">
                              {getRaceSegments(participant, participant.finishAt ?? selectedRace.endedAt ?? now, t).map((segment, segmentIndex) => (
                                <span className="result-segment" key={`${segment.label}-${segmentIndex}`}><small>{segment.label}</small><b>{formatTime(segment.duration)}</b></span>
                              ))}
                              <span className="result-segment"><small>{t.waitTime}</small><b>{formatTime(completedDuration(participant.waits, participant.finishAt ?? selectedRace.endedAt ?? now))}</b></span>
                              <span className="result-segment"><small>{t.shootingTime}</small><b>{formatTime(shootingDuration(participant, participant.finishAt ?? selectedRace.endedAt ?? now))}</b></span>
                            </div>
                            <details className="participant-event-menu result-event-menu" open={eventMenuOpen[participant.id] ?? false} onToggle={(event) => { const isOpen = event.currentTarget.open; setEventMenuOpen((current) => ({ ...current, [participant.id]: isOpen })); }}>
                              <summary><MoreHorizontal size={17} />{t.undo}<span>{participant.events.length}</span></summary>
                              {participant.events.length ? <>
                                <ol className="participant-event-list">
                                  {[...participant.events].reverse().map((item) => <li key={item.id}><time>{formatTime(item.at - (selectedRace.startedAt ?? item.at))}</time><span>{eventText(item, t)}</span></li>)}
                                </ol>
                                <button type="button" className="undo-event-button" onClick={() => undoLastEvent(selectedRace, participant)}><Undo2 size={14} />{t.undoLast}</button>
                              </> : <p className="no-events">{t.noEvents}</p>}
                            </details>
                          </li>
                        ))}
                    </ol>
                  ) : <p className="no-results">{t.noResults}</p>}
                  <button className="button button-lime results-export" onClick={() => exportRace(selectedRace)}><Download size={16} />{t.export}</button>
                </section>
              )}

              {raceTimeline.length > 0 && (
                <section className="race-timeline" aria-labelledby="timeline-title">
                  <div className="timeline-heading"><History size={17} /><h3 id="timeline-title">{t.timeline}</h3></div>
                  <ol className="timeline-list">
                    {raceTimeline.map(({ participant, event }) => (
                      <li key={event.id}>
                        <time>{formatTime(event.at - (selectedRace.startedAt ?? event.at))}</time>
                        <span className="timeline-dot" />
                        <span><strong>{participant.name}</strong> · {eventText(event, t)}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {!raceIsComplete && !selectedRace.participants.length && <div className="empty-participants"><div className="empty-icon"><UserRound size={22} /></div><strong>{t.addFirst}</strong><span>{t.editHint}</span></div>}

              {!raceIsComplete && <div className="participant-list">
                {selectedRace.participants.map((participant, index) => {
                  const isRunning = Boolean(participant.startAt && !participant.finishAt);
                  const isWaiting = participant.waits.some((wait) => !wait.endedAt);
                  const isShooting = participant.shootings.some((shot) => !shot.endedAt);
                  const waitMs = completedDuration(participant.waits, now);
                  const shootingMs = shootingDuration(participant, now);
                  const totalMs = officialElapsed(participant, now);
                  const countdownActive = !participant.startAt && participant.scheduledStartAt !== null;
                  const canEditLineup = !selectedRace.startedAt;
                  return (
                    <article className={`participant-card ${isRunning ? 'participant-running' : ''} ${participant.finishAt ? 'participant-finished' : ''}`} key={participant.id}>
                      <div className="participant-topline">
                        <div className="participant-identity">
                          <span className="bib-number">{participant.bib || String(index + 1).padStart(2, '0')}</span>
                          <div><h3>{participant.name}</h3><span className="participant-state">{participant.finishAt ? t.finished : isWaiting ? t.activeWait : isShooting ? t.activeShoot : isRunning ? t.live : countdownActive ? `${t.startCountdown} ${formatCountdown(participant.scheduledStartAt! - now)}` : t.ready}</span></div>
                        </div>
                        {canEditLineup ? <button className="tiny-icon-button" onClick={() => updateRace(selectedRace.id, (race) => ({ ...race, participants: race.participants.filter((item) => item.id !== participant.id) }))} title={t.deleteParticipant} aria-label={t.deleteParticipant}><X size={16} /></button> : <span className={`runner-light ${isRunning ? 'light-live' : ''}`} />}
                      </div>

                      <div className="time-strip">
                        <div className="primary-time"><span>{countdownActive ? t.startCountdown : t.total}</span><strong>{countdownActive ? formatCountdown(participant.scheduledStartAt! - now) : participant.startAt ? formatTime(totalMs) : '00:00.0'}</strong></div>
                        <div className="time-detail"><span>{t.elapsed}</span><b>{participant.startAt ? formatTime(Math.max(0, (participant.finishAt ?? now) - participant.startAt)) : '—'}</b></div>
                        <div className="time-detail"><span>{t.waitDeducted}</span><b className={waitMs ? 'lime-text' : ''}>−{formatTime(waitMs)}</b></div>
                      </div>

                      <div className="participant-stats">
                        <div className="stat-title"><Target size={14} />{t.shootingTime}<b>{formatTime(shootingMs)}</b></div>
                        <div className="hit-summary">{t.hitsTotal}: <strong>{totalHits(participant)}</strong></div>
                        {participant.shootings.map((shooting, shootingIndex) => (
                          <div className="shooting-round" key={`${shooting.startedAt}-${shootingIndex}`}>
                            <span className="shooting-round-label">{t.shooting} {shootingIndex + 1}</span>
                            <div className="shot-targets" aria-label={`${t.shooting} ${shootingIndex + 1}: ${shooting.hits.filter(Boolean).length} / 5 ${t.hits}`}>
                              {shooting.hits.map((hit, shotIndex) => (
                                <button type="button" className={`shot-target ${hit ? 'target-hit' : ''}`} key={shotIndex}
                                  disabled={Boolean(shooting.endedAt || participant.finishAt)}
                                  aria-label={`${t.shot} ${shotIndex + 1}: ${hit ? t.eventShotHit : t.eventShotMiss}`}
                                  aria-pressed={hit} onClick={() => toggleHit(selectedRace, participant, shootingIndex, shotIndex)}>
                                  {hit ? <Check size={15} /> : shotIndex + 1}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="card-actions">
                        {!participant.startAt ? (
                          selectedRace.mode === 'interval' && selectedRace.startedAt && !participant.scheduledStartAt && !participant.finishAt
                            ? <button className="button button-primary action-wide" onClick={() => startParticipant(selectedRace, participant)}><Play size={16} fill="currentColor" />{t.start}</button>
                            : null
                        ) : !participant.finishAt && (
                          <>
                            <button className={`button ${isShooting ? 'button-amber' : 'button-muted'}`} onClick={() => toggleShooting(selectedRace, participant)} disabled={!isShooting && participant.shootings.length >= selectedRace.shootingCount}><Target size={15} />{isShooting ? t.endShooting : t.shooting}</button>
                            <button className={`button ${isWaiting ? 'button-waiting' : 'button-muted'}`} onClick={() => toggleWait(selectedRace, participant)}><Pause size={15} />{isWaiting ? t.endWait : t.wait}</button>
                            <button className="button button-finish" onClick={() => finishParticipant(selectedRace, participant)}><CircleStop size={16} />{t.stop}</button>
                          </>
                        )}
                        {participant.finishAt && <span className="finish-stamp"><Check size={15} />{t.finished}</span>}
                        {!participant.startAt && selectedRace.mode === 'interval' && selectedRace.startedAt && !participant.finishAt && <span className="mass-ready"><Radio size={14} />{countdownActive ? formatCountdown(participant.scheduledStartAt! - now) : t.ready}</span>}
                        {!participant.startAt && selectedRace.mode === 'mass' && !participant.finishAt && <span className="mass-ready"><Radio size={14} />{t.startMass}</span>}
                      </div>

                      <details className="participant-event-menu" open={eventMenuOpen[participant.id] ?? false} onToggle={(event) => { const isOpen = event.currentTarget.open; setEventMenuOpen((current) => ({ ...current, [participant.id]: isOpen })); }}>
                        <summary><MoreHorizontal size={17} />{t.undo}<span>{participant.events.length}</span></summary>
                        {participant.events.length ? <>
                          <ol className="participant-event-list">
                            {[...participant.events].reverse().map((item) => <li key={item.id}><time>{formatTime(item.at - (selectedRace.startedAt ?? item.at))}</time><span>{eventText(item, t)}</span></li>)}
                          </ol>
                          <button type="button" className="undo-event-button" onClick={() => undoLastEvent(selectedRace, participant)}><Undo2 size={14} />{t.undoLast}</button>
                        </> : <p className="no-events">{t.noEvents}</p>}
                      </details>
                    </article>
                  );
                })}
              </div>}

              {!raceIsComplete && !selectedRace.startedAt && (
                <form className="add-participant" onSubmit={(event) => { event.preventDefault(); addParticipant(); }}>
                  <div className="add-heading"><span className="add-plus"><Plus size={17} /></span><div><strong>{t.addParticipant}</strong><small>{t.editHint}</small></div></div>
                  <div className="add-fields">
                    <label className="input-wrap name-input"><span className="sr-only">{t.participantName}</span><UserRound size={16} /><input value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder={t.participantName} required /></label>
                    <label className="input-wrap bib-input"><span className="sr-only">{t.bib}</span><input value={draftBib} onChange={(event) => setDraftBib(event.target.value)} placeholder={t.bib} inputMode="numeric" /></label>
                    <button className="button button-primary add-button" type="submit"><Plus size={16} /><span>{t.addParticipant}</span></button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="welcome-card">
              <div className="welcome-icon"><TimerReset size={27} /></div>
              <div className="section-label">{t.raceClock}</div>
              <h2>{t.noRaces}</h2>
              <p>{t.subtitle}</p>
              <button className="button button-lime" onClick={() => setShowNewRace(true)}><Plus size={17} />{t.newRace}</button>
            </div>
          )}
        </section>

        <aside className="sidebar">
          <button className="button button-lime new-race-button" onClick={() => setShowNewRace(true)}><Plus size={18} />{t.newRace}</button>
          <div className="archive-heading"><div className="section-label">{t.recent}</div><span>{races.length}</span></div>
          {races.length === 0 ? <div className="archive-empty"><Archive size={20} /><span>{t.noRaces}</span></div> : (
            <div className="race-archive">
              {races.map((race) => {
                const isSelected = race.id === selectedRaceId;
                const completed = race.participants.filter((participant) => participant.finishAt).length;
                return (
                  <div className={`archive-item ${isSelected ? 'archive-selected' : ''}`} key={race.id}>
                    <button className="archive-select" onClick={() => setSelectedRaceId(race.id)}>
                      <span className="archive-icon"><Trophy size={16} /></span>
                      <span className="archive-info"><strong>{race.name}</strong><small>{new Date(race.createdAt).toLocaleDateString(language === 'sv' ? 'sv-SE' : 'en-US')} · {race.mode === 'interval' ? t.interval : t.mass}</small></span>
                      {race.startedAt && !race.endedAt && race.participants.some((participant) => !participant.finishAt) && <span className="archive-live-dot" />}
                    </button>
                    <div className="archive-subline">{race.participants.length} {t.participants.toLowerCase()}{race.startedAt ? ` · ${completed}/${race.participants.length} ${t.finished.toLowerCase()}` : ''}</div>
                    <div className="archive-actions"><button onClick={() => exportRace(race)}><Download size={13} />{t.export}</button><button onClick={() => deleteRace(race)} aria-label={t.delete}><Trash2 size={13} /></button></div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="offline-note"><span className="offline-check"><Check size={13} /></span><div><strong>{t.offlineReady}</strong><small>{t.savedOnDevice}</small></div></div>
          <div className="sidebar-foot">NORDIC SPLIT <span>·</span> {new Date().getFullYear()}</div>
        </aside>
      </div>

      <footer className="app-footer">NORDIC SPLIT <span>·</span> v{APP_VERSION} <span>·</span> build {BUILD_NUMBER}</footer>

      {showNewRace && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowNewRace(false); }}>
          <form className="new-race-modal" onSubmit={createRace}>
            <div className="modal-top"><div><div className="section-label">{t.raceClock}</div><h2>{t.newRace}</h2></div><button type="button" className="icon-button" onClick={() => setShowNewRace(false)} aria-label={t.cancel}><X size={19} /></button></div>
            <label className="form-label">{t.raceName}<input value={raceName} onChange={(event) => setRaceName(event.target.value)} placeholder={t.raceNamePlaceholder} autoFocus /></label>
            <div className="form-label">{t.format}<div className="mode-picker">
              <button type="button" className={mode === 'interval' ? 'mode-selected' : ''} onClick={() => setMode('interval')}><TimerReset size={17} /><span>{t.interval}</span></button>
              <button type="button" className={mode === 'mass' ? 'mode-selected' : ''} onClick={() => setMode('mass')}><Radio size={17} /><span>{t.mass}</span></button>
            </div></div>
            {mode === 'interval' && <label className="form-label shooting-select">{t.intervalSeconds}<input type="number" min="1" max="3600" step="1" value={intervalSeconds} onChange={(event) => setIntervalSeconds(Math.max(1, Number(event.target.value) || 1))} /></label>}
            <label className="form-label shooting-select">{t.shootingCount}<select value={shootingCount} onChange={(event) => setShootingCount(Number(event.target.value))}>{[1, 2, 3, 4, 5, 6].map((count) => <option value={count} key={count}>{count}</option>)}</select></label>
            <div className="modal-actions"><button type="button" className="button button-muted" onClick={() => setShowNewRace(false)}>{t.cancel}</button><button className="button button-lime" type="submit"><Plus size={16} />{t.createRace}</button></div>
          </form>
        </div>
      )}
    </main>
  );
}
