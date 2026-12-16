import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playTap, playWrong, speakVi, stopSpeak, useSafeTimers } from '../utils';

const ROUNDS = [
  { seq: ['🍎', '🍌', '🍎', '🍌', '🍎'], answer: '🍌', options: ['🍌', '🍇', '🍎'] },
  { seq: ['⭐', '🌙', '⭐', '🌙', '⭐'], answer: '🌙', options: ['☀️', '🌙', '⭐'] },
  { seq: ['🐶', '🐶', '🐱', '🐶', '🐶'], answer: '🐱', options: ['🐶', '🐱', '🐰'] },
  { seq: ['🚗', '🚌', '🚗', '🚌', '🚗'], answer: '🚌', options: ['🚒', '🚗', '🚌'] },
  { seq: ['🌸', '🍀', '🌻', '🌸', '🍀'], answer: '🌻', options: ['🌻', '🌸', '🍀'] },
];

export default function PatternTrainGame({ onComplete, onBack, childName = 'Bé yêu' }) {
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const r = ROUNDS[idx];

  useEffect(() => {
    speakVi(`${childName} nhìn quy luật đoàn tàu rồi chọn hình còn thiếu ở toa cuối nhé!`);
    return () => stopSpeak();
  }, [idx, childName]);

  const handlePick = (opt) => {
    if (locked || doneRef.current) return;
    if (opt === r.answer) {
      setLocked(true);
      playCorrect();
      setFeedback('🚂 Tu tu! Bé tìm đúng quy luật rồi!');
      if (idx + 1 >= ROUNDS.length) doneRef.current = true;
      schedule(() => {
        if (idx + 1 >= ROUNDS.length) {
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
      setFeedback('💡 Bé đọc lại thứ tự các toa tàu từ trái sang phải nhé!');
      speakVi('Bé nhìn lại thứ tự lặp lại của đoàn tàu nhé!');
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-4 border-violet-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-700">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-violet-100 text-violet-700 font-black text-sm">
          🚂 Quy luật {idx + 1}/{ROUNDS.length}
        </span>
      </div>

      <h2 className="text-xl sm:text-2xl font-black text-center text-slate-800 mb-4">
        Hình nào đi tiếp vào dấu ❓?
      </h2>

      <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap p-4 rounded-3xl bg-violet-50 border-2 border-violet-200 mb-5">
        {r.seq.map((s, i) => (
          <div key={i} className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white shadow-sm border border-violet-200 grid place-items-center text-3xl sm:text-4xl">
            {s}
          </div>
        ))}
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-100 border-3 border-dashed border-amber-400 grid place-items-center text-3xl font-black text-amber-600">
          ❓
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {r.options.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => handlePick(opt)}
            className="min-h-[84px] rounded-2xl bg-slate-50 border-2 border-slate-200 hover:border-violet-400 text-5xl active:scale-95 transition-transform"
          >
            {opt}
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
