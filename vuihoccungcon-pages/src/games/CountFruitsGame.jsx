import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playTap, playWrong, speakVi, stopSpeak, useSafeTimers } from '../utils';

const ROUNDS = [
  { icon: '🍎', name: 'quả táo', count: 3, options: [2, 3, 4] },
  { icon: '🍓', name: 'quả dâu', count: 5, options: [4, 5, 6] },
  { icon: '🍊', name: 'quả cam', count: 4, options: [3, 4, 5] },
  { icon: '🍌', name: 'quả chuối', count: 6, options: [5, 6, 7] },
  { icon: '🍇', name: 'chùm nho', count: 7, options: [6, 7, 8] },
];

export default function CountFruitsGame({ onComplete, onBack, childName = 'Bé yêu' }) {
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const round = ROUNDS[idx];

  useEffect(() => {
    speakVi(`${childName} ơi, đếm xem có mấy ${round.name} nhé!`);
    return () => stopSpeak();
  }, [idx, childName, round.name]);

  const handlePick = (val) => {
    if (locked || doneRef.current) return;
    if (val === round.count) {
      setLocked(true);
      playCorrect();
      setFeedback(`🎉 Chính xác! Có ${round.count} ${round.name}!`);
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
      setFeedback('💡 Bé thử đếm lại từng quả một nhé!');
      speakVi('Chưa đúng rồi, bé thử đếm lại từng quả nhé!');
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-4 border-rose-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-700">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-rose-100 text-rose-700 font-black text-sm">
          🍎 Vòng {idx + 1}/{ROUNDS.length}
        </span>
      </div>

      <h2 className="text-xl sm:text-2xl font-black text-center text-slate-800 mb-4">
        Đếm xem có mấy {round.name} nhé?
      </h2>

      <div className="min-h-[140px] rounded-3xl bg-rose-50 border-2 border-rose-100 p-5 flex flex-wrap items-center justify-center gap-3 mb-5">
        {Array.from({ length: round.count }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => { playTap(); speakVi(String(i + 1)); }}
            className="text-5xl sm:text-6xl active:scale-110 transition-transform"
            aria-label={`${round.name} số ${i + 1}`}
          >
            {round.icon}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {round.options.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => handlePick(opt)}
            className="min-h-[76px] rounded-2xl bg-gradient-to-b from-amber-400 to-orange-500 text-white text-3xl font-black shadow-md active:scale-95 transition-transform"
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
