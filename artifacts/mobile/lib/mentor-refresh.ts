type Listener = () => void;
const listeners: Listener[] = [];

export function signalMentorRefresh(): void {
  console.log(`[mentor-refresh] signalling ${listeners.length} listener(s)`);
  listeners.forEach((fn) => fn());
}

export function onMentorRefresh(fn: Listener): () => void {
  listeners.push(fn);
  return () => {
    const idx = listeners.indexOf(fn);
    if (idx !== -1) listeners.splice(idx, 1);
  };
}
