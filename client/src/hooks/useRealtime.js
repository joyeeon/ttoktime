import { useEffect, useRef, useState } from 'react';
import { getRoomSocket } from '../lib/socket.js';

/**
 * 방 이벤트 듣기 (투표 생성/확정/삭제, 방 삭제)
 * handlers: { 'poll:created': fn, 'poll:updated': fn, ... }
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
