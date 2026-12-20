import type { Page } from '@playwright/test';
declare global {
  interface Window {
    rtcPeers: RTCPeerConnection[];
    micTrack?: MediaStreamTrack;
  }
}
// Use a silent Web Audio stream and local candidates. No real capture device,
// network STUN service or permission prompt is involved.
export async function virtualMic(page: Page, relay?: RTCIceServer) {
  await page.addInitScript((server) => {
    const native = RTCPeerConnection;
    window.rtcPeers = [];
    Object.defineProperty(window, 'RTCPeerConnection', {
      value: class extends native {
        constructor(config: RTCConfiguration) {
          super(server ? { ...config, iceServers: [server], iceTransportPolicy: 'relay' } : config);
          window.rtcPeers.push(this);
        }
      },
    });
    const devices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', { value: devices });
    Object.defineProperty(devices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext();
        const output = context.createMediaStreamDestination();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        gain.gain.value = 0;
        oscillator.connect(gain).connect(output);
        oscillator.start();
        window.micTrack = output.stream.getAudioTracks()[0];
        return output.stream;
      },
    });
  }, relay);
}
