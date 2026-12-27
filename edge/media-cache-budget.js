// edge/media-cache-budget.js
// Whole-response cloning is optional. Large media and byte ranges remain streamed.
export const maxWholeMediaCacheBytes = 8 * 1024 * 1024;
export function mayCacheWholeMedia(size, method, range, conditional) {
  return method === 'GET' && !range && !conditional && Number.isSafeInteger(size) && size > 0 && size <= maxWholeMediaCacheBytes;
}
