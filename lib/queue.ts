/**
 * Pure, immutable Playback Queue helpers for NextTube.
 */

export const MAX_QUEUE_LENGTH = 200;

export function enqueueVideo(queue: string[], videoId: string): string[] {
  if (!videoId || typeof videoId !== 'string') return queue;
  if (queue.includes(videoId)) return queue;
  return [...queue, videoId].slice(0, MAX_QUEUE_LENGTH);
}

export function enqueuePlayNext(queue: string[], videoId: string): string[] {
  if (!videoId || typeof videoId !== 'string') return queue;
  const filtered = queue.filter((id) => id !== videoId);
  return [videoId, ...filtered].slice(0, MAX_QUEUE_LENGTH);
}

export function removeFromQueue(queue: string[], videoId: string): string[] {
  return queue.filter((id) => id !== videoId);
}

export function moveQueueItem(queue: string[], fromIndex: number, toIndex: number): string[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex >= queue.length
  ) {
    return queue;
  }
  const copy = [...queue];
  const [item] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, item);
  return copy;
}

export function popNextFromQueue(queue: string[]): { nextId: string | null; remaining: string[] } {
  if (queue.length === 0) {
    return { nextId: null, remaining: [] };
  }
  return {
    nextId: queue[0],
    remaining: queue.slice(1),
  };
}
