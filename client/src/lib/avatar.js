// 멤버 아바타 색: 팔레트 4색을 멤버 번호 순서대로 돌려 씀
// (서버에 저장된 예전 색이 있어도 화면에서는 항상 팔레트 색으로 → 테마를 바꿔도 DB 를 고칠 필요 없음)
// 흰 글자는 대비가 충분한 보라 위에만, 나머지 밝은 색 위에는 검정 글자
const AVATAR_COLORS = [
  { background: '#624cab', color: '#ffffff' },
  { background: '#7189ff', color: '#000000' },
  { background: '#a0ddff', color: '#000000' },
  { background: '#758ecd', color: '#000000' },
];

export function avatarStyle(member) {
  return AVATAR_COLORS[(Number(member.id) || 0) % AVATAR_COLORS.length];
}
