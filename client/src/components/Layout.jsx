import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import Logo from './Logo.jsx';
import Tutorial from './Tutorial.jsx';
import { OPEN_TUTORIAL_EVENT, markTutorialSeen } from '../lib/tutorial.js';

//[AI] 레이아웃 구조 설계 
//[본인 설명] Routing Dom 을 이용해서 페이지 이동 구현
export default function Layout() {
  // 사용법(튜토리얼) 모달: 헤더의 "? 사용법" 버튼, 또는 처음 방에 들어왔을 때(openTutorial 이벤트) 열림
  const [tutorialOpen, setTutorialOpen] = useState(false);
  useEffect(() => {
    const open = () => setTutorialOpen(true);
    window.addEventListener(OPEN_TUTORIAL_EVENT, open);
    return () => window.removeEventListener(OPEN_TUTORIAL_EVENT, open);
  }, []);
  const closeTutorial = () => {
    markTutorialSeen(); // 건너뛰거나 끝까지 보면 다음부터 자동으로 안 뜸
    setTutorialOpen(false);
  };

  return (
    <div className="app">
      <header className="app-header">
        <Link to="/" className="logo" aria-label="똑타임 홈으로">
          <Logo size={30} />
        </Link>
        <button type="button" className="help-button" onClick={() => setTutorialOpen(true)}>
          <span aria-hidden>?</span> 사용법
        </button>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <Tutorial open={tutorialOpen} onClose={closeTutorial} />
    </div>
  );
}
