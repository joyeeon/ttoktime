/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 똑!타임 로고: 달력 아이콘(B안) + 글자
// "똑"은 조금 크게, 느낌표만 살짝 기울임. 글꼴은 동글동글한 주아체 (@fontsource/jua, 사이트에 포함)
export default function Logo({ size = 28 }) {
  return (
    <span className="logo-mark" style={{ '--logo-size': `${size}px` }}>
      <img src="/favicon.svg" alt="" width={size} height={size} />
      <span className="logo-word" aria-label="똑타임">
        <span className="logo-ttok">똑</span>
        <span className="logo-bang">!</span>
        <span className="logo-time">타임</span>
      </span>
    </span>
  );
}
