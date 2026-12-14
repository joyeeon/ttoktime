/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
/*
[본인 설명] 날짜별 메모 API. 투표의 후보 날짜마다 멤버가 짧은 글을 남긴다.
누구나 쓰고 볼 수 있고, 지우기는 쓴 사람 또는 방장만 가능하다.
*/
const db = require('../db');
const { HttpError } = require('../utils/httpError');
const v = require('../utils/validate');
const realtime = require('../socket/realtime');

// 날짜별 메모: 투표의 후보 날짜마다 멤버가 짧은 글을 남김 ("이날은 오후만 돼요", "장소 후보: 강남")
// - 누구나 쓰고 볼 수 있음, 지우기는 쓴 사람 또는 방장
// - 확정/마감된 투표에도 쓸 수 있음 (준비물, 장소 같은 메모용)
// - 바뀌면 그 투표를 보고 있는 사람들에게 'memo:changed' → 화면이 메모를 다시 받아 옴

//[본인 설명] 메모 하나는 200자, 투표 하나에 500개까지 (남용 방지)
const MAX_CONTENT = 200; // 메모 하나 최대 글자 수
const MAX_PER_POLL = 500; // 투표 하나에 쌓일 수 있는 메모 수 (남용 방지)

//[본인 설명] DB 한 줄을 화면용 모양으로 바꾼다. 쓴 사람이 내보내져서 없으면 '나간 멤버'로 보여준다.
function serializeMemo(m) {
  return {
    id: m.id,
    date: m.date,
    content: m.content,
    memberId: m.member_id,
    nickname: m.nickname ?? '나간 멤버',
    color: m.color ?? null,
    createdAt: m.created_at,
  };
}

//[본인 설명] 메모가 바뀌면 그 투표를 보고 있는 사람들에게 실시간으로 알린다. 받은 화면은 메모를 다시 받아 온다.
const notify = (pollId) => realtime.toPoll(pollId, 'memo:changed', { pollId });

// GET /api/polls/:pollId/memos  메모 목록 (날짜순 → 쓴 순서)
//[본인 설명] 메모 목록. LEFT JOIN으로 쓴 사람 닉네임과 색을 같이 가져오고, 날짜순 -> 쓴 순서로 정렬한다.
async function listMemos(req, res) {
  const rows = await db.all(
    `SELECT m.*, mb.nickname, mb.color FROM poll_memos m
     LEFT JOIN members mb ON mb.id = m.member_id
     WHERE m.poll_id = ? ORDER BY m.date, m.id`,
    [req.poll.id]
  );
  res.json({ success: true, memos: rows.map(serializeMemo) });
}

// POST /api/polls/:pollId/memos  { date, content }
/*
[본인 설명] 메모 쓰기.
1. 날짜 형식을 검사하고, 이 투표의 후보 날짜인지 확인한다.
2. 내용은 1~200자, 투표 하나에 500개를 넘으면 막는다.
3. 저장하고 실시간으로 알린 뒤 201로 응답한다.
*/
async function createMemo(req, res) {
  const poll = req.poll;
  const date = v.date(req.body?.date, '메모 날짜');
  if (!JSON.parse(poll.dates).includes(date)) throw new HttpError(400, '이 투표의 후보 날짜에만 메모를 쓸 수 있어요.');
  const content = v.text(req.body?.content, '메모', { max: MAX_CONTENT });

  const { n } = await db.get('SELECT COUNT(*) AS n FROM poll_memos WHERE poll_id = ?', [poll.id]);
  if (n >= MAX_PER_POLL) throw new HttpError(400, `메모는 투표 하나에 ${MAX_PER_POLL}개까지 쓸 수 있어요.`);

  const { lastID } = await db.run('INSERT INTO poll_memos (poll_id, member_id, date, content) VALUES (?, ?, ?, ?)', [
    poll.id,
    req.member.id,
    date,
    content,
  ]);
  const row = await db.get(
    'SELECT m.*, mb.nickname, mb.color FROM poll_memos m LEFT JOIN members mb ON mb.id = m.member_id WHERE m.id = ?',
    [lastID]
  );
  notify(poll.id);
  res.status(201).json({ success: true, memo: serializeMemo(row) });
}

// DELETE /api/polls/:pollId/memos/:memoId  (쓴 사람 또는 방장)
/*
[본인 설명] 메모 지우기.
메모가 이 투표의 것인지 확인하고, 없으면 404.
쓴 사람도 방장도 아니면 403 (누구인지는 알지만 권한이 없음).
*/
async function deleteMemo(req, res) {
  const memoId = Number(req.params.memoId);
  const memo = Number.isInteger(memoId)
    ? await db.get('SELECT * FROM poll_memos WHERE id = ? AND poll_id = ?', [memoId, req.poll.id])
    : null;
  if (!memo) throw new HttpError(404, '메모를 찾을 수 없어요.');
  if (memo.member_id !== req.member.id && req.member.role !== 'admin') {
    throw new HttpError(403, '내가 쓴 메모만 지울 수 있어요.');
  }
  await db.run('DELETE FROM poll_memos WHERE id = ?', [memo.id]);
  notify(req.poll.id);
  res.json({ success: true });
}

module.exports = { listMemos, createMemo, deleteMemo };
