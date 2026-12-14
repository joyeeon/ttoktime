/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import CreateRoomForm from '../components/CreateRoomForm.jsx';
import RecentRooms from '../components/RecentRooms.jsx';

//[본인 설명] 첫 화면. 서비스 소개, 방 만들기 폼, 최근 들어간 방 목록을 보여준다.
export default function HomePage() {
  return (
    <div className="home">
      <section className="hero">
        <img src="/favicon.svg" alt="" width="72" height="72" className="hero-icon" />
        <p className="eyebrow">팀플 · 모임 일정 조율</p>
        <h1>
          우리 시간,
          <br />똑 맞춰드릴게요.
        </h1>
        <p className="lead">회원가입 없이 링크 하나로 모여서, 다 같이 되는 시간을 찾아요.</p>
        <ul className="hero-points">
          <li>방 하나로 여러 번 일정 투표</li>
          <li>드래그 한 번으로 되는 시간 칠하기</li>
          <li>노션 · 디스코드와 함께 쓰기</li>
        </ul>
      </section>
      <div className="stack">
        <CreateRoomForm />
        <RecentRooms />
      </div>
    </div>
  );
}
