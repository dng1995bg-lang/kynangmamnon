import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playTap, playWrong, speakVi, stopSpeak, useSafeTimers } from '../utils';

const ITEMS = [
  { id: 'red', label: 'Màu Đỏ', icon: '🍓', hex: '#EF4444' },
  { id: 'yellow', label: 'Màu Vàng', icon: '🌻', hex: '#EAB308' },
  { id: 'green', label: 'Màu Xanh Lá', icon: '🐸', hex: '#22C55E' },
  { id: 'blue', label: 'Màu Xanh Dương', icon: '🐳', hex: '#3B82F6' },
  { id: 'purple', label: 'Màu Tím', icon: '🍇', hex: '#A855F7' },
];

export default function ColorMatchGame({ onComplete, onBack, childName = 'Bé yêu' }) {
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const target = ITEMS[idx];
  const choices = [
    target,
    ITEMS[(idx + 1) % ITEMS.length],
    ITEMS[(idx + 3) % ITEMS.length],
  ].sort((a, b) => a.id.localeCompare(b.id));

  useEffect(() => {
    speakVi(`${childName} tìm giúp Cô Trang đồ vật có ${target.label} nhé!`);
    return () => stopSpeak();
  }, [idx, childName, target.label]);

  const handlePick = (item) => {
    if (locked || doneRef.current) return;
    if (item.id === target.id) {
      setLocked(true);
      playCorrect();
      setFeedback(`🌈 Đúng rồi! ${item.icon} có ${target.label}!`);
      if (idx + 1 >= ITEMS.length) doneRef.current = true;
      schedule(() => {
        if (idx + 1 >= ITEMS.length) {
          playApplause();
          onComplete(mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);
        } else {
          setIdx((n) => n + 1);
          setFeedback('');
          setLocked(false);
        }
      }, 900);
    } else {
      setMistakes((m) => m + 1);
      playWrong();
      setFeedback(`💡 Bé nhìn lại nhé, mình đang tìm ${target.label}!`);
      speakVi(`Chưa phải, mình đang tìm ${target.label} cơ!`);
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-4 border-pink-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-700">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-pink-100 text-pink-700 font-black text-sm">
          🎨 Màu {idx + 1}/{ITEMS.length}
        </span>
      </div>

      <div className="flex flex-col items-center gap-2 mb-5">
        <div className="w-20 h-20 rounded-full shadow-inner border-4 border-white ring-4 ring-slate-200" style={{ background: target.hex }} />
        <h2 className="text-xl sm:text-2xl font-black text-slate-800">Chọn đồ vật có {target.label}!</h2>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {choices.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handlePick(item)}
            className="min-h-[110px] rounded-3xl bg-slate-50 border-3 border-slate-200 hover:border-pink-400 flex flex-col items-center justify-center gap-1 shadow-sm active:scale-95 transition-transform"
          >
            <span className="text-5xl">{item.icon}</span>
            <span className="text-sm font-extrabold text-slate-700">{item.label}</span>
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mt-4 text-center font-extrabold text-base px-4 py-2.5 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200">
          {feedback}
        </div>
      )}
    </div>
  );
}
