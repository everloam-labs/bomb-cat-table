export const defaults = [
  'stun.qq.com:3478',
  'stun.chat.bilibili.com:3478',
  'stun.miwifi.com:3478',
  'stun.l.google.com:19302',
  'stun1.l.google.com:19302',
].map((server) => ({ urls: 'stun:' + server }));
function validIceUrl(url) {
  if (typeof url !== 'string') return false;
  const match =
    /^(?:stuns?|turns?):(?:[\w.-]+|\[[\da-f:]+\])(?::(\d{1,5}))?(?:\?transport=(?:udp|tcp))?$/i.exec(
      url,
    );
  return !!match && (match[1] === undefined || (+match[1] >= 1 && +match[1] <= 65535));
}
export function iceConfig(list) {
  if (!Array.isArray(list) || !list.length) return defaults;
  const result = [];
  for (const item of list) {
    const urls = Array.isArray(item?.urls) ? item.urls : [item?.urls];
    if (!urls.length || !urls.every(validIceUrl)) return defaults;
    const server = { urls: item.urls };
    if (urls.some((url) => /^turn/i.test(url))) {
      if (
        typeof item.username !== 'string' ||
        !item.username ||
        typeof item.credential !== 'string' ||
        !item.credential
      )
        return defaults;
      server.username = item.username;
      server.credential = item.credential;
    }
    result.push(server);
  }
  return result;
}
