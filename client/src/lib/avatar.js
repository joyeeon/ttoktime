// 멤버 아바타 색: 팔레트 4색을 멤버 번호 순서대로 돌려 씀
// (서버에 저장된 예전 색이 있어도 화면에서는 항상 팔레트 색으로 → 테마를 바꿔도 DB 를 고칠 필요 없음)
// 밝은 색(#92B4F4) 위에는 흰 글자가 잘 안 보여서 검정 글자
const AVATAR_COLORS = [
  { background: '#0a369d', color: '#ffffff' },
  { background: '#5e7ce2', color: '#ffffff' },
  { background: '#4472ca', color: '#ffffff' },
  { background: '#92b4f4', color: '#000000' },
];

export function avatarStyle(member) {
  return AVATAR_COLORS[(Number(member.id) || 0) % AVATAR_COLORS.length];
}
