/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useRef, useState } from 'react';

/**
 * 처음 쓰는 사람을 위한 사용법 안내 (어두운 배경 + 가운데 모달)
 * - 건너뛰기 / 이전 / 다음, 아래 점으로 몇 번째인지 표시
 * - 키보드: ← → 로 이동, Esc 로 닫기
 */
const STEPS = [
  {
    title: '똑!타임에 오신 걸 환영해요',
    body: '회원가입 없이 링크 하나로 모여서, 다 같이 되는 시간을 찾는 서비스예요. 30초만 보고 시작해요!',
    art: <img src="/favicon.svg" alt="" width="96" height="96" />,
  },
  {
    title: '되는 시간을 드래그로 칠해요',
    body: '내 시간 칸에서 드래그하면 사각형으로 한 번에 칠해져요. 칠한 칸에서 다시 드래그하면 지워져요. 폰은 손가락으로!',
    art: <PaintArt />,
  },
  {
    title: '다 같이 되는 시간이 진하게',
    body: '전체 현황은 되는 사람이 많을수록 진해져요. 추천 시간에서 1순위를 바로 확인할 수 있어요. 칸을 누르면 누가 되는지 보여요.',
    art: <HeatArt />,
  },
  {
    title: '실시간으로 같이 봐요',
    body: '다른 사람이 칠하면 내 화면에도 바로 반영돼요. "지금 N명 보는 중"으로 누가 같이 보고 있는지도 알 수 있어요.',
    art: <LiveArt />,
  },
  {
    title: '팀 자료는 한곳에',
    body: '초대 링크 아래 링크 / 노션 영역에 깃허브, 드라이브, 노션 페이지를 모아두세요. 일정과 한 화면에서 같이 보여요.',
    art: <LinksArt />,
  },
  {
    title: '방장이 확정하면 끝!',
    body: '방장이 시간을 확정하면 모두에게 알림이 가고, 디스코드를 연결했다면 채널에도 알려줘요. 하루 전, 1시간 전 리마인더도 가요.',
    art: <ConfirmArt />,
  },
];

//[본인 설명] 어두운 배경 위의 모달로 사용법을 단계별로 보여준다. 이전/다음/건너뛰기, Esc와 화살표 키, 열려 있는 동안 뒤 화면 스크롤 잠금.
export default function Tutorial({ open, onClose }) {
  const [step, setStep] = useState(0);
  const primaryRef = useRef(null);
  const last = step === STEPS.length - 1;

  // 열릴 때마다 처음부터, 뒤 화면 스크롤 막기, 버튼에 포커스
  useEffect(() => {
    if (!open) return undefined;
    setStep(0);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (open) primaryRef.current?.focus();
  }, [open, step]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const s = STEPS[step];

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal tutorial" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <div className="tutorial-top">
          <span className="tutorial-count">{step + 1} / {STEPS.length}</span>
          <button type="button" className="tutorial-skip" onClick={onClose}>건너뛰기</button>
        </div>
        <div className="tutorial-art" aria-hidden>{s.art}</div>
        <h2 id="tutorial-title" className="tutorial-title">{s.title}</h2>
        <p className="tutorial-body">{s.body}</p>

        <div className="tutorial-dots" aria-hidden>
          {STEPS.map((_, i) => (
            <button key={i} type="button" tabIndex={-1} className={`tutorial-dot ${i === step ? 'is-active' : ''}`} onClick={() => setStep(i)} />
          ))}
        </div>

        <div className="tutorial-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)} disabled={step === 0}>이전</button>
          <button type="button" ref={primaryRef} className="btn btn-primary grow" onClick={() => (last ? onClose() : setStep(step + 1))}>
            {last ? '시작하기' : '다음'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 단계별 작은 그림 (SVG) ──────────────────────
const C = { deep: '#624CAB', main: '#7189FF', sky: '#A0DDFF', lilac: '#C1CEFE', calm: '#758ECD', rose: '#E11D5C' };

function MiniGrid({ fill }) {
  const cells = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      cells.push(<rect key={`${r}-${c}`} x={20 + c * 34} y={14 + r * 26} width="32" height="24" rx="5" fill={fill(r, c)} />);
    }
  }
  return cells;
}

function PaintArt() {
  return (
    <svg viewBox="0 0 180 130" width="180" height="130">
      <MiniGrid fill={(r, c) => (r >= 1 && r <= 2 && c >= 1 && c <= 2 ? C.main : '#fff')} />
      <rect x="54" y="40" width="66" height="50" rx="6" fill="none" stroke={C.deep} strokeWidth="2.5" strokeDasharray="5 4" />
      <path d="M118 84 l18 34 l6 -13 l14 -2 z" fill={C.deep} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function HeatArt() {
  const level = [[0.1, 0.3, 0.2, 0], [0.3, 0.9, 0.6, 0.1], [0.2, 0.95, 0.5, 0.2], [0, 0.3, 0.1, 0]];
  return (
    <svg viewBox="0 0 180 130" width="180" height="130">
      <MiniGrid fill={(r, c) => `rgb(98 76 171 / ${0.06 + level[r][c] * 0.9})`} />
      <circle cx="146" cy="22" r="15" fill={C.deep} />
      <text x="146" y="28" textAnchor="middle" fill="#fff" fontSize="17" fontWeight="800" fontFamily="sans-serif">1</text>
    </svg>
  );
}

function LiveArt() {
  return (
    <svg viewBox="0 0 180 130" width="180" height="130">
      <rect x="16" y="16" width="56" height="98" rx="12" fill="#fff" stroke={C.lilac} strokeWidth="3" />
      <rect x="108" y="16" width="56" height="98" rx="12" fill="#fff" stroke={C.lilac} strokeWidth="3" />
      <rect x="26" y="44" width="36" height="28" rx="5" fill={C.main} />
      <rect x="118" y="44" width="36" height="28" rx="5" fill={C.main} />
      <path d="M78 58 h22 m-7 -7 l7 7 l-7 7" fill="none" stroke={C.deep} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="44" cy="98" r="5" fill={C.main} /><circle cx="136" cy="98" r="5" fill={C.main} />
    </svg>
  );
}

function LinksArt() {
  const chip = (x, y, bg, label, color = '#fff') => (
    <g key={label}>
      <rect x={x} y={y} width="70" height="30" rx="15" fill="#fff" stroke={C.lilac} strokeWidth="2" />
      <circle cx={x + 15} cy={y + 15} r="10" fill={bg} />
      <text x={x + 15} y={y + 19} textAnchor="middle" fontSize="9" fontWeight="800" fill={color} fontFamily="sans-serif">{label}</text>
      <rect x={x + 31} y={y + 12} width="30" height="6" rx="3" fill={C.lilac} />
    </g>
  );
  return (
    <svg viewBox="0 0 180 130" width="180" height="130">
      {chip(14, 18, '#000', 'N')}
      {chip(96, 18, C.deep, 'GH')}
      {chip(14, 58, C.calm, 'D', '#000')}
      {chip(96, 58, C.main, 'F', '#000')}
      <rect x="14" y="98" width="152" height="18" rx="6" fill={C.sky} opacity="0.6" />
    </svg>
  );
}

function ConfirmArt() {
  return (
    <svg viewBox="0 0 180 130" width="180" height="130">
      <rect x="20" y="22" width="140" height="44" rx="10" fill="#fff" stroke={C.rose} strokeWidth="3" />
      <text x="90" y="50" textAnchor="middle" fill={C.rose} fontSize="15" fontWeight="800" fontFamily="sans-serif">📌 확정!</text>
      <circle cx="90" cy="96" r="20" fill={C.deep} />
      <path d="M82 90 q8 -14 16 0 v8 l4 4 h-24 l4 -4 z" fill="#fff" />
      <circle cx="90" cy="106" r="3" fill="#fff" />
    </svg>
  );
}
