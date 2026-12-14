/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useRef, useState } from 'react';

// 평소엔 제목 글자처럼 보이고, 누르면 그 자리에서 바로 고칠 수 있는 입력칸
//[본인 설명] 평소엔 제목 글자처럼 보이다가 누르면 바로 고칠 수 있는 입력칸. Enter로 끝내고, 다 지우면 기본 이름으로 돌아간다.
export default function InlineTitle({ value, onChange, maxLength = 40, placeholder }) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (editing) inputRef.current?.select(); // 편집 시작하면 전체 선택 → 바로 덮어쓰기 가능
  }, [editing]);

  if (editing) {
    return (
      <input
        ref={inputRef}
        className="inline-title-input"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label="투표 제목"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (!value.trim()) onChange(placeholder); // 비워두면 기본 이름으로 되돌림
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault(); // 폼 제출 막기
            e.currentTarget.blur();
          }
        }}
      />
    );
  }

  return (
    <button type="button" className="inline-title" onClick={() => setEditing(true)} title="눌러서 제목 바꾸기">
      <span>{value}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </button>
  );
}
