import { createContext } from 'react';

// 메모가 있는 날짜 모음 (Set of 'YYYY-MM-DD')
// PollBoard 가 채워 주고, 달력(DateGrid)과 시간표 날짜 머리(GridFrame)가 읽어서 작은 점을 찍음
// (중간 컴포넌트마다 props 로 넘기지 않으려고 context 사용)
export const MemoDatesContext = createContext(new Set());
