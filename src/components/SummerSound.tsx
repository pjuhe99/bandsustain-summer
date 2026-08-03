"use client";

import { useEffect, useRef, useState } from "react";

type SoundKind = "wave" | "cicada" | "rain";

type ActiveSound = {
  context: AudioContext;
  master: GainNode;
  sources: AudioScheduledSourceNode[];
};

const STORAGE_KEY = "our-summer-sound";

const SOUNDS: Array<{
  kind: SoundKind;
  icon: string;
  label: string;
  description: string;
}> = [
  { kind: "wave", icon: "🌊", label: "잔잔한 파도", description: "멀리서 밀려오는 바닷가 소리" },
  { kind: "cicada", icon: "🌿", label: "한낮의 매미", description: "나무 그늘 아래 여름 소리" },
  { kind: "rain", icon: "🌧️", label: "여름 소나기", description: "창밖으로 듣는 부드러운 빗소리" },
];

function createNoiseBuffer(context: AudioContext, seconds = 12) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);

  let brown = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    brown = (brown + 0.025 * white) / 1.025;
    data[i] = white * 0.72 + brown * 2.4;
  }

  return buffer;
}

function loopingNoise(context: AudioContext, sources: AudioScheduledSourceNode[]) {
  const source = context.createBufferSource();
  source.buffer = createNoiseBuffer(context);
  source.loop = true;
  sources.push(source);
  return source;
}

function oscillator(
  context: AudioContext,
  sources: AudioScheduledSourceNode[],
  frequency: number,
) {
  const node = context.createOscillator();
  node.frequency.value = frequency;
  node.type = "sine";
  sources.push(node);
  return node;
}

function buildWave(context: AudioContext, master: GainNode, sources: AudioScheduledSourceNode[]) {
  const noise = loopingNoise(context, sources);
  const highpass = context.createBiquadFilter();
  const lowpass = context.createBiquadFilter();
  const swell = context.createGain();
  const tide = oscillator(context, sources, 0.075);
  const tideDepth = context.createGain();
  const shimmer = oscillator(context, sources, 0.13);
  const shimmerDepth = context.createGain();

  highpass.type = "highpass";
  highpass.frequency.value = 110;
  lowpass.type = "lowpass";
  lowpass.frequency.value = 950;
  lowpass.Q.value = 0.7;
  swell.gain.value = 0.13;
  tideDepth.gain.value = 0.085;
  shimmerDepth.gain.value = 170;

  noise.connect(highpass).connect(lowpass).connect(swell).connect(master);
  tide.connect(tideDepth).connect(swell.gain);
  shimmer.connect(shimmerDepth).connect(lowpass.frequency);
}

function buildCicada(context: AudioContext, master: GainNode, sources: AudioScheduledSourceNode[]) {
  const noise = loopingNoise(context, sources);
  const bandpass = context.createBiquadFilter();
  const chorus = context.createGain();
  const pulse = oscillator(context, sources, 7.4);
  const pulseDepth = context.createGain();
  const breeze = oscillator(context, sources, 0.09);
  const breezeDepth = context.createGain();

  bandpass.type = "bandpass";
  bandpass.frequency.value = 4650;
  bandpass.Q.value = 2.6;
  chorus.gain.value = 0.035;
  pulseDepth.gain.value = 0.024;
  breezeDepth.gain.value = 0.012;

  noise.connect(bandpass).connect(chorus).connect(master);
  pulse.connect(pulseDepth).connect(chorus.gain);
  breeze.connect(breezeDepth).connect(chorus.gain);
}

function buildRain(context: AudioContext, master: GainNode, sources: AudioScheduledSourceNode[]) {
  const rain = loopingNoise(context, sources);
  const highpass = context.createBiquadFilter();
  const lowpass = context.createBiquadFilter();
  const rainGain = context.createGain();
  const drift = oscillator(context, sources, 0.055);
  const driftDepth = context.createGain();

  highpass.type = "highpass";
  highpass.frequency.value = 650;
  lowpass.type = "lowpass";
  lowpass.frequency.value = 7800;
  rainGain.gain.value = 0.09;
  driftDepth.gain.value = 0.018;

  rain.connect(highpass).connect(lowpass).connect(rainGain).connect(master);
  drift.connect(driftDepth).connect(rainGain.gain);
}

function createAmbientSound(kind: SoundKind, context: AudioContext): ActiveSound {
  const master = context.createGain();
  const sources: AudioScheduledSourceNode[] = [];
  const now = context.currentTime;

  master.gain.setValueAtTime(0, now);
  master.connect(context.destination);

  if (kind === "wave") buildWave(context, master, sources);
  if (kind === "cicada") buildCicada(context, master, sources);
  if (kind === "rain") buildRain(context, master, sources);

  for (const source of sources) source.start(now);

  const volume = kind === "cicada" ? 0.16 : kind === "rain" ? 0.2 : 0.24;
  master.gain.linearRampToValueAtTime(volume, now + 1.2);

  return { context, master, sources };
}

function fadeOut(sound: ActiveSound) {
  const now = sound.context.currentTime;
  sound.master.gain.cancelScheduledValues(now);
  sound.master.gain.setValueAtTime(sound.master.gain.value, now);
  sound.master.gain.linearRampToValueAtTime(0, now + 0.7);

  for (const source of sound.sources) {
    try {
      source.stop(now + 0.75);
    } catch {
      // 이미 종료된 소스는 건너뜁니다.
    }
  }
}

export default function SummerSound() {
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState<SoundKind>("wave");
  const [playing, setPlaying] = useState<SoundKind | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const activeRef = useRef<ActiveSound | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (SOUNDS.some((sound) => sound.kind === saved)) {
      setSelected(saved as SoundKind);
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      if (activeRef.current) fadeOut(activeRef.current);
      void contextRef.current?.close();
    };
  }, []);

  async function play(kind: SoundKind) {
    if (!window.AudioContext) {
      setUnsupported(true);
      return;
    }

    const context = contextRef.current ?? new AudioContext();
    contextRef.current = context;
    if (context.state === "suspended") await context.resume();

    if (activeRef.current) fadeOut(activeRef.current);
    activeRef.current = createAmbientSound(kind, context);
    setSelected(kind);
    setPlaying(kind);
    setIsOpen(false);
    window.localStorage.setItem(STORAGE_KEY, kind);
  }

  function stop() {
    if (activeRef.current) {
      fadeOut(activeRef.current);
      activeRef.current = null;
    }
    setPlaying(null);
    setIsOpen(false);
  }

  const activeSound = SOUNDS.find((sound) => sound.kind === playing);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className="flex min-h-9 items-center gap-1.5 rounded-full border border-white/70 bg-white/55 px-3 text-xs font-medium text-night shadow-sm backdrop-blur-md transition hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={playing ? `${activeSound?.label} 재생 중. 여름 소리 메뉴 열기` : "여름 소리 메뉴 열기"}
        onClick={() => setIsOpen((value) => !value)}
      >
        <span aria-hidden="true">{playing ? activeSound?.icon : "🔇"}</span>
        <span className="hidden sm:inline">{playing ? activeSound?.label : "여름 소리"}</span>
        <span aria-hidden="true" className={`text-[9px] transition-transform ${isOpen ? "rotate-180" : ""}`}>
          ▾
        </span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="여름 소리 선택"
          className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-white/75 bg-white/90 p-2 shadow-xl shadow-night/10 backdrop-blur-xl"
        >
          <p className="px-3 pb-1 pt-2 font-serif text-xs font-bold text-night">어떤 여름을 들을까요?</p>
          <p className="px-3 pb-2 text-[11px] leading-relaxed text-ink-soft">음원 파일 없이 이 자리에서 만들어지는 소리예요.</p>

          <div className="grid gap-1">
            {SOUNDS.map((sound) => {
              const isPlaying = playing === sound.kind;
              return (
                <button
                  type="button"
                  key={sound.kind}
                  onClick={() => void play(sound.kind)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    isPlaying ? "bg-sky-wash" : "hover:bg-sky-wash/60"
                  }`}
                  aria-pressed={isPlaying}
                >
                  <span aria-hidden="true" className="text-lg">{sound.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-night">
                      {sound.label}
                      {selected === sound.kind && !isPlaying ? (
                        <span className="ml-1 font-normal text-ink-soft">· 최근 선택</span>
                      ) : null}
                    </span>
                    <span className="block text-[10px] leading-relaxed text-ink-soft">{sound.description}</span>
                  </span>
                  {isPlaying && (
                    <span aria-hidden="true" className="flex items-end gap-0.5 text-sky-deep">
                      <span className="h-2 w-0.5 animate-pulse rounded-full bg-current" />
                      <span className="h-3 w-0.5 animate-pulse rounded-full bg-current [animation-delay:150ms]" />
                      <span className="h-1.5 w-0.5 animate-pulse rounded-full bg-current [animation-delay:300ms]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {playing && (
            <button
              type="button"
              onClick={stop}
              className="mt-1 w-full rounded-xl border-t border-line/70 px-3 py-2.5 text-xs text-ink-soft transition hover:bg-white hover:text-night"
            >
              🔇 소리 끄기
            </button>
          )}

          {unsupported && (
            <p role="alert" className="px-3 py-2 text-[10px] leading-relaxed text-melon">
              이 브라우저에서는 여름 소리를 재생할 수 없어요.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
