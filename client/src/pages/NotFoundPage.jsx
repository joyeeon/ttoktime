import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section>
      <h1 className="page-title">페이지를 찾을 수 없어요</h1>
      <p>
        <Link to="/">처음으로 돌아가기</Link>
      </p>
    </section>
  );
}
