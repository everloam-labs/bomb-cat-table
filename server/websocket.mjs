import { WebSocket, WebSocketServer } from 'ws';
import roomCore from './room-core.cjs';

function verifyClient({ req }, done) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!host || !URL.canParse('http://' + host)) return done(false, 400);
  // WeChat uses a fixed origin. Native clients can omit the header.
  if (origin === undefined || origin === 'https://servicewechat.com') return done(true);
  const url = URL.parse(origin);
  const allowed =
    url &&
    ['http:', 'https:'].includes(url.protocol) &&
    url.host === host &&
    origin.toLowerCase() === url.origin;
  done(Boolean(allowed), 403);
}

export function attachRooms(server, registry, development) {
  const sockets = new WebSocketServer({
    noServer: true,
    path: '/ws',
    maxPayload: roomCore.MAX_MESSAGE_BYTES,
    perMessageDeflate: false,
    verifyClient,
  });

  server.on('upgrade', (req, socket, head) => {
    // Vite owns its own upgrade path on the same development port.
    if (development && req.headers['sec-websocket-protocol']?.startsWith('vite-')) return;
    const address = URL.parse(req.url, 'http://localhost');
    if (!address) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (peer) => {
      const channel =
        registry.channel(address.searchParams.get('room') ?? '') ?? roomCore.createChannel();
      const session = channel.connect((message) => {
        if (peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify(message));
      });
      peer.on('message', (data, binary) => {
        if (binary) return peer.close(1003);
        let message;
        try {
          message = JSON.parse(data.toString());
        } catch {
          return;
        }
        if (!message || typeof message !== 'object' || Array.isArray(message)) return;
        try {
          session.receive(message);
        } catch {
          peer.close(1011);
        }
      });
      // ws sends the appropriate close code on a frame error.
      peer.on('error', () => session.close());
      peer.once('close', () => session.close());
    });
  });
  server.on('close', () => sockets.close());
}
