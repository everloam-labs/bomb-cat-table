import { getKind, matchPrefix, parseRtpMap, parseFmtp, splitSections, writeFmtp } from 'sdp';

// Keep all browser extensions and unrelated codecs intact. The SDP library
// reads and writes codec parameters. WebRTC owns SDP negotiation and ICE.
// Disable DTX so mobile speakerphone AEC does not chop speech into segments.
const audio = {
  useinbandfec: 1,
  usedtx: 0,
  minptime: 10,
  ptime: 20,
  maxaveragebitrate: 48000,
  stereo: 0,
  'sprop-stereo': 0,
};
function tune(section) {
  if (section.startsWith('m=') && getKind(section) !== 'audio') return section;
  const codecs = matchPrefix(section, 'a=rtpmap:').map(parseRtpMap);
  const opus = codecs.filter((c) => c.name.toLowerCase() === 'opus' && c.clockRate === 48000);
  if (!opus.length) return section;
  for (const codec of opus) {
    const [line] = matchPrefix(section, 'a=fmtp:' + codec.payloadType + ' ');
    const original = line ? parseFmtp(line) : {};
    const extra = Object.fromEntries(
      Object.entries(original).filter(([k]) => !Object.hasOwn(audio, k.toLowerCase())),
    );
    const fmtp = writeFmtp({ ...codec, parameters: { ...extra, ...audio } });
    section = line ? section.replace(line + '\r\n', () => fmtp) : section + fmtp;
  }
  const [ptime] = matchPrefix(section, 'a=ptime:');
  const timing = 'a=ptime:' + audio.ptime;
  // Insert before existing format parameters when offered by a peer without ptime.
  if (ptime) return section.replace(ptime, timing);
  const [first] = matchPrefix(section, 'a=fmtp:');
  return first ? section.replace(first, () => timing + '\r\n' + first) : section + timing + '\r\n';
}
export function tuneOpus({ type, sdp }) {
  if (typeof sdp !== 'string') return { type, sdp };
  try {
    const sections = splitSections(sdp);
    const tuned = sections.map(tune);
    return { type, sdp: tuned.some((s, i) => s !== sections[i]) ? tuned.join('') : sdp };
  } catch {
    return { type, sdp };
  }
}
export async function tuneSender(sender) {
  try {
    if (!sender?.getParameters || !sender.setParameters) return;
    const params = sender.getParameters();
    if (!params.encodings?.length) params.encodings = [{}];
    Object.assign(params.encodings[0], {
      maxBitrate: 48000,
      priority: 'high',
      networkPriority: 'high',
    });
    await sender.setParameters(params);
  } catch {
    /* Optional sender controls vary by browser. */
  }
}
