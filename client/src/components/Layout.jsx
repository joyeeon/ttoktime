import { Link, Outlet } from 'react-router-dom';

//[AI] 레이아웃 구조 설계 
//[본인 설명] Routing Dom 을 이용해서 페이지 이동 구현
export default function Layout() {
  return (
    <div className="app">
      <header className="app-header">
        <Link to="/" className="logo">
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span>똑타임</span>
        </Link>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
