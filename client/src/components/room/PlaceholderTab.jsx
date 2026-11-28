// 아직 만들지 않은 탭 (링크보드: 10단계, 노션: 11단계)
export default function PlaceholderTab({ title, step }) {
  return (
    <section className="card placeholder">
      <strong>{title}</strong>
      <p>{step}단계에서 만들 예정이에요.</p>
    </section>
  );
}
