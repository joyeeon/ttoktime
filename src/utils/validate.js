/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 요청 값 검사 도우미. 잘못된 값이면 400 에러를 던집니다.

/*
[본인 설명] 입력값을 서버에서 다시 검사한다. 잘못되면 400 에러를 던진다. 
text: 문자열 (앞뒤 공백 제거, 길이 검사)
oneOf: 정해진 값 중 하나인지 확인
int: 정수인지 확인
date : 실제로 있는 날짜인지 확인 
slot : 칸 이름 형식 검사 
*/
const { HttpError } = require('./httpError');

const bad = (message) => new HttpError(400, message);

// 문자열 (앞뒤 공백 제거, 길이 검사)
function text(value, label, { min = 1, max = 100, trim = true } = {}) {
  if (typeof value !== 'string') throw bad(`${label}을(를) 입력해 주세요.`);
  const v = trim ? value.trim() : value;
  if (v.length < min) throw bad(min <= 1 ? `${label}을(를) 입력해 주세요.` : `${label}은(는) ${min}자 이상이어야 해요.`);
  if (v.length > max) throw bad(`${label}은(는) ${max}자 이하로 입력해 주세요.`);
  return v;
}

// 정해진 값 중 하나
function oneOf(value, label, options) {
  if (!options.includes(value)) throw bad(`${label} 값이 올바르지 않아요.`);
  return value;
}

// 정수
function int(value, label, { min = -Infinity, max = Infinity } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${label} 값이 올바르지 않아요.`);
  return n;
}

// 'YYYY-MM-DD' + 실제로 있는 날짜인지 (2026-02-30 같은 값 거르기)
function date(value, label = '날짜') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw bad(`${label} 형식이 올바르지 않아요.`);
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw bad(`${label}이(가) 올바르지 않아요.`);
  return value;
}

// 'HH:MM' (00:00 ~ 23:59, 그리고 하루 끝을 뜻하는 24:00)
function time(value, label = '시각') {
  if (typeof value !== 'string' || !/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(value)) {
    throw bad(`${label} 형식이 올바르지 않아요. (예: 09:00)`);
  }
  return value;
}

// 'YYYY-MM-DDTHH:MM'
function slot(value, label = '시간') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(value)) {
    throw bad(`${label} 형식이 올바르지 않아요.`);
  }
  date(value.slice(0, 10), label);
  return value;
}

// http/https 주소만 허용 (javascript: 같은 위험한 주소 차단)
function httpUrl(value, label) {
  const v = text(value, label, { max: 2000 });
  let url;
  try {
    url = new URL(v);
  } catch {
    throw bad(`${label}이(가) 올바른 주소가 아니에요.`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw bad(`${label}은(는) http(s) 주소만 쓸 수 있어요.`);
  return url.toString();
}

module.exports = { text, oneOf, int, date, time, slot, httpUrl };
