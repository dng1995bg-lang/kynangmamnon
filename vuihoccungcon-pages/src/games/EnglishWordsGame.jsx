import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playTap, playWrong, speakEn, speakVi, stopSpeak, useSafeTimers } from '../utils';

const WORDS = [
  { word: 'APPLE', vi: 'Quả Táo', icon: '🍎' },
  { word: 'CAT', vi: 'Con Mèo', icon: '🐱' },
  { word: 'DOG', vi: 'Con Cún', icon: '🐶' },
  { word: 'SUN', vi: 'Mặt Trời', icon: '☀️' },
  { word: 'CAR', vi: 'Xe Ô Tô', icon: '🚗' },
];

export default function EnglishWordsGame({ onComplete, onBack }) {
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  const target = WORDS[idx];
  const choices = [target, WORDS[(idx + 1) % WORDS.length], WORDS[(idx + 2) % WORDS.length]].sort((a, b) =>
    a.word.localeCompare(b.word)
  );

  useEffect(() => {
    speakEn(target.word);
    return () => stopSpeak();
  }, [idx, target.word]);

  const handlePick = (item) => {
    if (locked || doneRef.current) return;
    if (item.word === target.word) {
      setLocked(true);
      playCorrect();
      speakEn(`Great! ${target.word}`);
      setFeedback(`🇬🇧 Xuất sắc! ${target.word} là ${target.vi}!`);
      if (idx + 1 >= WORDS.length) doneRef.current = true;
      schedule(() => {
        if (idx + 1 >= WORDS.length) {
          playApplause();
          onComplete(mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);
        } else {
          setIdx((n) => n + 1);
          setFeedback('');
          setLocked(false);
        }
      }, 950);
    } else {
      setMistakes((m) => m + 1);
      playWrong();
      setFeedback(`💡 Nghe lại từ "${target.word}" rồi chọn lại nhé!`);
      speakVi('Thử lại nhé!');
      schedule(() => speakEn(target.word), 600);
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-4 border-sky-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-700">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-sky-100 text-sky-700 font-black text-sm">
          🇬🇧 English {idx + 1}/{WORDS.length}
        </span>
      </div>

      <div className="text-center mb-5">
        <button
          type="button"
          onClick={() => speakEn(target.word)}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-sky-500 text-white text-2xl font-black shadow-md active:scale-95"
        >
          🔊 {target.word}
        </button>
        <p className="text-sm font-bold text-slate-500 mt-2">Chạm loa để nghe lại phát âm tiếng Anh</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {choices.map((item) => (
          <button
            key={item.word}
            type="button"
            onClick={() => handlePick(item)}
            className="min-h-[115px] rounded-3xl bg-sky-50 border-2 border-sky-200 hover:border-sky-500 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
          >
            <span className="text-5xl">{item.icon}</span>
            <span className="text-xs font-extrabold text-slate-600">{item.vi}</span>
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
