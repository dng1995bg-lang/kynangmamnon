import React, { useEffect, useRef, useState } from 'react';
import { playApplause, playCorrect, playPentatonic, playTap, speakVi, stopSpeak, useSafeTimers } from '../utils';

const STEPS = [
  { icon: '🥕', label: 'Cho cà rốt', speak: 'Bé chạm củ cà rốt cho vào nồi súp nhé!' },
  { icon: '🥦', label: 'Thêm bông cải', speak: 'Cho thêm bông cải xanh tươi vào nồi nào!' },
  { icon: '🔥', label: 'Bật bếp ấm', speak: 'Bấm lửa nhỏ đun súp sôi sùng sục nhé!' },
  { icon: '🥄', label: 'Khuấy đều tay', speak: 'Khuấy tròn đều cho súp thật thơm ngon nào!' },
  { icon: '🔔', label: 'Mời Thỏ Trắng', speak: 'Kính coong! Bấm chuông mời bạn Thỏ Trắng ăn súp nhé!' },
];

export default function PokKitchenGame({ onComplete, onBack }) {
  const [step, setStep] = useState(0);
  const [inPot, setInPot] = useState([]);
  const [note, setNote] = useState('Chạm các nguyên liệu sáng để nấu nồi súp cầu vồng!');
  const doneRef = useRef(false);
  const { schedule } = useSafeTimers();

  useEffect(() => {
    if (step < STEPS.length) speakVi(STEPS[step].speak);
    return () => stopSpeak();
  }, [step]);

  const handleStepTap = (idx) => {
    if (doneRef.current) return;
    playPentatonic(idx);
    if (idx === step) {
      const nextPot = [...inPot, STEPS[idx].icon];
      setInPot(nextPot);
      setNote(`✨ Tuyệt vời! Đã hoàn thành: ${STEPS[idx].label}`);
      if (idx + 1 >= STEPS.length) {
        doneRef.current = true;
        playCorrect();
        schedule(() => {
          playApplause();
          onComplete(3);
        }, 900);
      } else {
        setStep(idx + 1);
      }
    } else {
      // Montessori zero-penalty sensory response
      setNote(`💡 Vui quá! Mình chạm "${STEPS[step].label}" (${STEPS[step].icon}) tiếp theo nha!`);
    }
  };

  return (
    <div className="anim-pop max-w-2xl mx-auto bg-gradient-to-b from-amber-50 to-orange-50 rounded-3xl shadow-xl border-4 border-amber-200 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-4">
        <button type="button" onClick={() => { playTap(); onBack(); }} className="px-4 py-2 rounded-2xl bg-white hover:bg-slate-100 font-extrabold text-slate-700 shadow-sm">
          ← Quay lại
        </button>
        <span className="px-4 py-1.5 rounded-full bg-amber-200 text-amber-900 font-black text-sm">
          🍲 Bếp Montessori {Math.min(step + 1, 5)}/5
        </span>
      </div>

      <div className="flex items-center justify-center gap-6 flex-wrap my-4">
        <div className="bg-white rounded-3xl border-2 border-amber-200 px-5 py-4 text-center shadow-sm">
          <div className="text-5xl">{step >= 4 ? '🐰💖' : '🐰'}</div>
          <div className="text-xs font-extrabold text-slate-600 mt-1">
            {step >= 4 ? 'Thỏ Trắng thích mê!' : 'Thỏ Trắng đang chờ'}
          </div>
        </div>
        <div className="bg-white rounded-3xl border-2 border-orange-300 px-6 py-4 text-center shadow-md min-w-[170px]">
          <div className="min-h-[28px] flex justify-center gap-1 text-2xl">{inPot.map((ic, i) => <span key={i}>{ic}</span>)}</div>
          <div className="text-6xl">🍲</div>
          <div className="text-xs font-extrabold text-orange-700 mt-1">Nồi Súp Cầu Vồng</div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
        {STEPS.map((st, idx) => (
          <button
            key={st.label}
            type="button"
            onClick={() => handleStepTap(idx)}
            className={`min-h-[84px] rounded-2xl p-2 flex flex-col items-center justify-center gap-1 font-extrabold text-xs border-2 transition-transform active:scale-95 ${
              idx < step
                ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                : idx === step
                  ? 'bg-amber-100 border-amber-500 ring-4 ring-amber-200 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <span className="text-3xl">{st.icon}</span>
            <span>{st.label}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 text-center font-extrabold text-sm px-4 py-2.5 rounded-2xl bg-white/90 text-emerald-700 border border-emerald-200">
        {note}
      </div>
    </div>
  );
}
