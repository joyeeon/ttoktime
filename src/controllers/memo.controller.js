const db = require('../db');
const { HttpError } = require('../utils/httpError');
const v = require('../utils/validate');
const realtime = require('../socket/realtime');

// 날짜별 메모: 투표의 후보 날짜마다 멤버가 짧은 글을 남김 ("이날은 오후만 돼요", "장소 후보: 강남")
// - 누구나 쓰고 볼 수 있음, 지우기는 쓴 사람 또는 방장
// - 확정/마감된 투표에도 쓸 수 있음 (준비물, 장소 같은 메모용)
// - 바뀌면 그 투표를 보고 있는 사람들에게 'memo:changed' → 화면이 메모를 다시 받아 옴

const MAX_CONTENT = 200; // 메모 하나 최대 글자 수
const MAX_PER_POLL = 500; // 투표 하나에 쌓일 수 있는 메모 수 (남용 방지)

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

const notify = (pollId) => realtime.toPoll(pollId, 'memo:changed', { pollId });

// GET /api/polls/:pollId/memos  메모 목록 (날짜순 → 쓴 순서)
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
