/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import RoomPage from './pages/RoomPage.jsx';
import PollPage from './pages/PollPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

//[본인 설명] 주소별로 보여줄 화면을 정한다. 홈(/), 방(/r/방ID), 투표(/r/방ID/p/투표ID), 없는 주소는 NotFound. 모두 Layout(머리글 + 튜토리얼) 안에 들어간다.
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/r/:roomId" element={<RoomPage />} />
        <Route path="/r/:roomId/p/:pollId" element={<PollPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
