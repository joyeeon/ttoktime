/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
//[본인 설명] 추측하기 어려운 랜덤 ID 생성 함수 

const crypto = require('crypto');

// 헷갈리는 글자(0/O, 1/l/I)를 뺀 문자들
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

// 추측하기 어려운 랜덤 ID (방 초대 링크용). 8자 → 약 96조 가지
function randomId(length = 8) {
  let id = '';
  for (let i = 0; i < length; i += 1) {
    id += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return id;
}

module.exports = { randomId };
