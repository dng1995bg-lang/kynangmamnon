import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playTap, playWrong, speakVi, stopSpeak, useSafeTimers } from '../utils';

const ROUNDS = [
  { ask: 'Hình Tròn', correct: 'circle', items: [{ id: 'circle', icon: '🟡', label: 'Hình Tròn' }, { id: 'square', icon: '🟦', label: 'Hình Vuông' }, { id: 'tri', icon: '🔺', label: 'Tam Giác' }] },
  { ask: 'Hình Vuông', correct: 'square', items: [{ id: 'star', icon: '⭐', label: 'Ngôi Sao' }, { id: 'square', icon: '🟩', label: 'Hình Vuông' }, { id: 'circle', icon: '🔴', label: 'Hình Tròn' }] },
  { ask: 'Hình Tam Giác', correct: 'tri', items: [{ id: 'tri', icon: '🔺', label: 'Tam Giác' }, { id: 'heart', icon: '💖', label: 'Trái Tim' }, { id: 'square', icon: '🟧', label: 'Hình Vuông' }] },
  { ask: 'Con vật TO hơn', correct: 'big', items: [{ id: 'big', icon: '🐘', label: 'Voi To' }, { id: 'small', icon: '🐭', label: 'Chuột Nhỏ' }] },
  { ask: 'Hình Ngôi Sao', correct: 'star', items: [{ id: 'heart', icon: '💜', label: 'Trái Tim' }, { id: 'star', icon: '⭐', label: 'Ngôi Sao' }, { id: 'circle', icon: '🔵', label: 'Hình Tròn' }] },
];

export default function ShapeDetectiveGame({ onComplete, onBack, childName = 'Bé yêu' }) {
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const r = ROUNDS[idx];

  useEffect(() => {
    speakVi(`${childName} chạm vào ${r.ask} nhé!`);
    return () => stopSpeak();
  }, [idx, childName, r.ask]);

  const handlePick = (item) => {
    if (locked || doneRef.current) return;
    if (item.id === r.correct) {
      setLocked(true);
      playCorrect();
      setFeedback(`⭐ Tuyệt vời! Bé chọn đúng ${r.ask}!`);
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
      setFeedback(`💡 Mình thử chọn lại ${r.ask} nhé!`);
      speakVi(`Thử lại nhé, tìm ${r.ask} nào!`);
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-4 border-indigo-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-700">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-indigo-700 font-black text-sm">
          🔷 Câu {idx + 1}/{ROUNDS.length}
        </span>
      </div>

      <h2 className="text-xl sm:text-2xl font-black text-center text-slate-800 mb-5">
        Tìm giúp Cô Trang: <span className="text-indigo-600">{r.ask}</span>
      </h2>

      <div className={`grid ${r.items.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-3`}>
        {r.items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handlePick(item)}
            className="min-h-[120px] rounded-3xl bg-indigo-50/60 border-2 border-indigo-200 hover:border-indigo-500 flex flex-col items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <span className="text-5xl sm:text-6xl">{item.icon}</span>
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
