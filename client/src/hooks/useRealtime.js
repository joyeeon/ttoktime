/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useRef, useState } from 'react';
import { getRoomSocket } from '../lib/socket.js';

/**
 * 방 이벤트 듣기 (투표 생성/확정/삭제, 방 삭제)
 * handlers: { 'poll:created': fn, 'poll:updated': fn, ... }
 */
/*
[본인 설명] 방 실시간 이벤트를 듣는 훅. 투표 생성/확정/삭제, 링크, 방 삭제 같은 이벤트를 받는다.
handlers는 렌더링마다 새로 만들어지니까 ref에 최신 것을 담아 두고, 소켓 구독은 roomId가 바뀔 때만 다시 한다.
화면을 떠나면(return 함수) 구독을 해제해서 이벤트가 중복으로 쌓이지 않게 한다.
*/
export function useRoomEvents(roomId, handlers) {
  // handlers 는 렌더링마다 새로 만들어지므로 ref 에 담아서 최신 것을 호출 (구독은 한 번만)
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const socket = getRoomSocket(roomId);
    if (!socket) return undefined;
    const events = Object.keys(ref.current);
    const listeners = events.map((event) => [event, (payload) => ref.current[event]?.(payload)]);
    listeners.forEach(([event, fn]) => socket.on(event, fn));
    return () => listeners.forEach(([event, fn]) => socket.off(event, fn));
  }, [roomId]);
}

/**
 * 투표 화면 실시간: 접속자 목록 + 다른 사람 응답 변경 + 투표 상태 변경 + 메모 변경
 * 반환: { connected, viewers }
 */
/*
[본인 설명] 투표 화면 실시간. 투표 채널에 들어가서(poll:join) 지금 보는 사람 목록과 다른 사람 응답, 상태 변경, 메모 변경을 받는다.
연결될 때마다(재연결 포함) 다시 join해서 끊겼다 이어져도 계속 받는다.
connected는 연결 상태라서, 끊겼을 때 화면이 대신 주기적으로 새로 받아 오게 하는 데 쓴다.
*/
export function usePollRealtime(roomId, pollId, { onAvailability, onPollUpdated, onPollDeleted, onMemoChanged }) {
  const [connected, setConnected] = useState(false);
  const [viewers, setViewers] = useState([]);
  const ref = useRef({ onAvailability, onPollUpdated, onPollDeleted, onMemoChanged });
  ref.current = { onAvailability, onPollUpdated, onPollDeleted, onMemoChanged };

  useEffect(() => {
    const socket = getRoomSocket(roomId);
    if (!socket) return undefined;
    const id = Number(pollId);

    // 연결될 때마다(재연결 포함) 투표 화면에 다시 들어감
    const join = () => {
      socket.emit('poll:join', { pollId: id }, (res) => setConnected(Boolean(res?.ok)));
    };
    const onDisconnect = () => setConnected(false);
    const onPresence = (p) => p.pollId === id && setViewers(p.viewers);
    const onAvail = (p) => p.pollId === id && ref.current.onAvailability?.(p);
    const onUpdated = (p) => p.poll?.id === id && ref.current.onPollUpdated?.(p.poll);
    const onDeleted = (p) => p.pollId === id && ref.current.onPollDeleted?.();
    const onMemo = (p) => p.pollId === id && ref.current.onMemoChanged?.();

    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('presence:update', onPresence);
    socket.on('availability:updated', onAvail);
    socket.on('poll:updated', onUpdated);
    socket.on('poll:deleted', onDeleted);
    socket.on('memo:changed', onMemo);
    if (socket.connected) join();

    return () => {
      socket.emit('poll:leave', { pollId: id });
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('presence:update', onPresence);
      socket.off('availability:updated', onAvail);
      socket.off('poll:updated', onUpdated);
      socket.off('poll:deleted', onDeleted);
      socket.off('memo:changed', onMemo);
      setViewers([]);
    };
  }, [roomId, pollId]);

  return { connected, viewers };
}
