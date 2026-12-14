/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { createContext } from 'react';

// 메모가 있는 날짜 모음 (Set of 'YYYY-MM-DD')
// PollBoard 가 채워 주고, 달력(DateGrid)과 시간표 날짜 머리(GridFrame)가 읽어서 작은 점을 찍음
// (중간 컴포넌트마다 props 로 넘기지 않으려고 context 사용)
//[본인 설명] 메모가 있는 날짜 모음을 Context로 전달한다. 중간 컴포넌트마다 props로 넘기지 않아도 달력과 시간표가 바로 읽어서 점을 찍는다.
export const MemoDatesContext = createContext(new Set());
