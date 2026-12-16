import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playTap, playWrong, speakVi, stopSpeak, useSafeTimers } from '../utils';

const ROUNDS = [
  { a: 2, b: 1, icon: '🧁', options: [2, 3, 4] },
  { a: 2, b: 2, icon: '🍪', options: [3, 4, 5] },
  { a: 3, b: 2, icon: '🍩', options: [4, 5, 3] },
  { a: 1, b: 3, icon: '🍰', options: [4, 5, 2] },
  { a: 4, b: 1, icon: '🍬', options: [3, 5, 4] },
];

export default function SplitMergeGame({ onComplete, onBack, childName = 'Bé yêu' }) {
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const r = ROUNDS[idx];
  const answer = r.a + r.b;

  useEffect(() => {
    speakVi(`${childName} gộp ${r.a} cái bánh với ${r.b} cái bánh được tất cả mấy cái nhé!`);
    return () => stopSpeak();
  }, [idx, childName, r.a, r.b]);

  const handlePick = (val) => {
    if (locked || doneRef.current) return;
    if (val === answer) {
      setLocked(true);
      playCorrect();
      setFeedback(`🌟 Giỏi quá! ${r.a} gộp ${r.b} bằng ${answer}!`);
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
      setFeedback('💡 Bé đếm gộp cả hai đĩa bánh lại nhé!');
      speakVi('Bé thử đếm gộp cả hai đĩa lại xem nào!');
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-4 border-amber-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-700">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-amber-100 text-amber-800 font-black text-sm">
          🧩 Gộp số {idx + 1}/{ROUNDS.length}
        </span>
      </div>

      <h2 className="text-xl sm:text-2xl font-black text-center text-slate-800 mb-4">
        Gộp {r.a} và {r.b} được mấy?
      </h2>

      <div className="flex items-center justify-center gap-3 sm:gap-5 mb-5 flex-wrap">
        <div className="rounded-3xl bg-amber-50 border-2 border-amber-200 px-5 py-4 flex gap-2 text-4xl sm:text-5xl">
          {Array.from({ length: r.a }, (_, i) => <span key={i}>{r.icon}</span>)}
        </div>
        <span className="text-3xl font-black text-amber-500">➕</span>
        <div className="rounded-3xl bg-sky-50 border-2 border-sky-200 px-5 py-4 flex gap-2 text-4xl sm:text-5xl">
          {Array.from({ length: r.b }, (_, i) => <span key={i}>{r.icon}</span>)}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {r.options.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => handlePick(opt)}
            className="min-h-[76px] rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 text-white text-3xl font-black shadow-md active:scale-95 transition-transform"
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
