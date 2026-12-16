import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playPentatonic, playTap, speakVi, stopSpeak, useSafeTimers } from '../utils';

const BARS = [
  { label: 'Đô', icon: '🔴', cls: 'from-rose-400 to-red-500' },
  { label: 'Rê', icon: '🟠', cls: 'from-orange-400 to-amber-500' },
  { label: 'Mi', icon: '🟡', cls: 'from-yellow-400 to-amber-400' },
  { label: 'Son', icon: '🟢', cls: 'from-emerald-400 to-green-500' },
  { label: 'La', icon: '🔵', cls: 'from-sky-400 to-blue-500' },
  { label: 'Đô cao', icon: '🟣', cls: 'from-purple-400 to-violet-600' },
];

const MELODY = [0, 2, 3, 4, 5];

export default function PokMusicBoxGame({ onComplete, onBack }) {
  const [step, setStep] = useState(0);
  const [note, setNote] = useState('🎵 Bé chạm phím nào cũng ra nhạc hay — gõ phím phát sáng để hoàn thành bản nhạc!');
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const targetBar = MELODY[step];

  useEffect(() => {
    if (step < MELODY.length) {
      speakVi(`Bé gõ thanh gỗ ${BARS[MELODY[step]].label} đang phát sáng nhé!`);
    }
    return () => stopSpeak();
  }, [step]);

  const handleBar = (idx) => {
    if (doneRef.current) return;
    playPentatonic(idx);
    if (idx === targetBar) {
      setNote(`🎶 Tiếng đàn ${BARS[idx].label} trong trẻo quá!`);
      if (step + 1 >= MELODY.length) {
        doneRef.current = true;
        playCorrect();
        schedule(() => {
          playApplause();
          onComplete(3);
        }, 850);
      } else {
        setStep(step + 1);
      }
    } else {
      setNote(`🎵 Hay quá! Giờ bé gõ thêm thanh ${BARS[targetBar].icon} ${BARS[targetBar].label} phát sáng nha!`);
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-gradient-to-b from-pink-50 to-indigo-50 rounded-3xl shadow-xl border-4 border-purple-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-white hover:bg-slate-100 font-extrabold text-slate-700 shadow-sm">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-purple-100 text-purple-800 font-black text-sm">
          🎹 Đàn Cầu Vồng {Math.min(step + 1, 5)}/5
        </span>
      </div>

      <h2 className="text-xl font-black text-center text-slate-800 mb-4">
        Đàn Gỗ Pentatonic — Chạm Nốt Nào Cũng Hay!
      </h2>

      <div className="grid grid-cols-3 gap-3">
        {BARS.map((bar, i) => (
          <button
            key={bar.label}
            type="button"
            onClick={() => handleBar(i)}
            className={`min-h-[96px] rounded-2xl bg-gradient-to-b ${bar.cls} text-white font-black flex flex-col items-center justify-center gap-1 shadow-md active:scale-95 transition-transform ${
              i === targetBar ? 'ring-4 ring-yellow-300 scale-[1.03]' : ''
            }`}
          >
            <span className="text-3xl">{bar.icon}</span>
            <span className="text-base">{bar.label}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 text-center font-extrabold text-sm px-4 py-2.5 rounded-2xl bg-white/90 text-purple-700 border border-purple-200">
        {note}
      </div>
    </div>
  );
}
