// 環島應援曲：11 首原創旋律，用程式即時合成（銅管、大鼓、小鼓、拍手）
// 音符：音階級數（1～7，' 高八度、, 低八度，0 休止）加拍長（預設 1，_ 半拍，= 四分之一拍，- 兩拍，. 一拍半）；每首 32 拍
const S = [
  [138, 67, 'M', "1_1_3_3_55 6_6_5_3_5- 1'_1'_6_6_55 3_5_3_2_1- 2_2_3_4_55 6_5_4_3_2- 5_5_6_7_1'1' 2'_1'_7_6_1'0"],
  [126, 60, 'm', "1.1_33 5.5_33 4_4_4_3_11 7,_7,_7,_1_1- 1.1_33 5.5_1'1' 7_7_5_5_44 3_3_2_2_10"],
  [144, 65, 'M', "3_5_3_5_66 5_3_2_3_5- 3_5_3_5_1'1' 6_5_3_2_1- 6_1'_6_1'_2'2' 1'_6_5_3_5- 3_5_6_5_33 2_3_2_1_10"],
  [152, 62, 'm', "1_3_5_1'_7_5_3 4_6_4_2_5- 1_3_5_1'_7_5_3 4_3_2_1_1- 5_5_1'_1'_7_7_5 4_4_6_6_5- 1'_7_5_3_44 2_3_2_1_10"],
  [132, 64, 'M', "5,- 1.2_ 3.2_11 6,.1_5,- 5,-0 5, 3.4_55 6.5_33 2.3_2 2 1-0 0"],
  [148, 67, 'M', "1=1=1_3_1_5_5_5 1=1=1_3_1_6_6_6 5_4_3_4_5_3_1 2_2_3_2_10 1=1=1_3_1_5_5_5 6_6_1'_6_55 4_4_6_4_3_5_3 2_3_2_7,_10"],
  [130, 62, 'M', "3.4_55 6.5_33 4.3_22 5- 3 0 3.4_55 1'.7_66 5_5_4_3_2.3_ 1- 1 0"],
  [140, 60, 'm', "1 1_1_5 5 6_6_5_4_5 0 1' 1'_1'_7 5 4_5_4_3_1 0 1 1_1_5 5 6_7_1'_2'_1'1' 7_7_5_5_44 3_4_3_7,_10"],
  [156, 65, 'M', "5_5_5_5_1'1' 7_6_5_6_55 5_5_5_5_2'2' 1'_7_6_7_1'0 3'_3'_2'_1'_66 2'_2'_1'_7_55 5_6_7_1'_2'_3'_2' 1'_1'_1'_1'_1'0"],
  [146, 67, 'M', "1_2_3_5_3_2_1 6,_1_2_3_2- 1_2_3_5_6_5_3 2_3_2_1_1- 5_5_6_5_3_5_1' 6_6_5_3_5- 1'_6_5_3_2_3_5 3_2_1_6,_10"],
  [136, 60, 'M', "1.1_ 3 5 1'- 5- 6.6_ 5 3 4- 2- 1.1_ 3 5 1'- 2'- 3'.2'_ 1' 7 1'- 1'_1'_1'"],
];
const SC = { M: [0, 2, 4, 5, 7, 9, 11], m: [0, 2, 3, 5, 7, 8, 10] };
export const songMeta = (i) => ({ bpm: S[i][0], beats: 32, loop: true });
export async function songBuf(i, rate) {
  const [bpm, root, md, str] = S[i], spb = 60 / bpm, len = 32 * spb + 0.6, X = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.ceil(len * rate), rate), out = X.createDynamicsCompressor(), G = X.createGain(); G.gain.value = 0.5; out.connect(G); G.connect(X.destination); const T0 = 0.12;
  const rv = X.createConvolver(), ir = X.createBuffer(2, Math.floor(rate * 0.9), rate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 3) * 0.12; } rv.buffer = ir; rv.connect(out);
  const horn = (f, t, d, g, pan) => { const o1 = X.createOscillator(), o2 = X.createOscillator(), lp = X.createBiquadFilter(), n = X.createGain(), p = X.createStereoPanner ? X.createStereoPanner() : null; o1.type = o2.type = 'sawtooth'; o1.frequency.value = f; o2.frequency.value = f * 1.004; o1.detune.setValueAtTime(-35, t); o1.detune.linearRampToValueAtTime(0, t + 0.05); lp.type = 'lowpass'; lp.Q.value = 1; lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * 5.5, t + 0.05); lp.frequency.linearRampToValueAtTime(f * 3, t + d); n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(g, t + 0.025); n.gain.linearRampToValueAtTime(g * 0.7, t + d * 0.7); n.gain.linearRampToValueAtTime(0, t + d * 0.95); o1.connect(lp); o2.connect(lp); lp.connect(n); if (p) { p.pan.value = pan; n.connect(p); p.connect(out); p.connect(rv); } else { n.connect(out); n.connect(rv); } o1.start(t); o2.start(t); o1.stop(t + d); o2.stop(t + d); };
  const nb = X.createBuffer(1, rate, rate); { const d = nb.getChannelData(0); for (let k = 0; k < rate; k++) d[k] = Math.random() * 2 - 1; }
  const noise = (t, d, f, g, q = 1, ty = 'bandpass', pan = 0) => { const s = X.createBufferSource(), b = X.createBiquadFilter(), n = X.createGain(); s.buffer = nb; b.type = ty; b.frequency.value = f; b.Q.value = q; n.gain.setValueAtTime(g, t); n.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(b); b.connect(n); if (X.createStereoPanner && pan) { const p = X.createStereoPanner(); p.pan.value = pan; n.connect(p); p.connect(out); } else n.connect(out); n.connect(rv); s.start(t, Math.random() * 0.5, d + 0.02); };
  const drum = (t, g) => { const o = X.createOscillator(), n = X.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.16); n.gain.setValueAtTime(g, t); n.gain.exponentialRampToValueAtTime(0.001, t + 0.32); o.connect(n); n.connect(out); o.start(t); o.stop(t + 0.34); };
  let b = 0; for (const m of str.replace(/\s+/g, '').matchAll(/([0-7])(['," ]*)([_=\-.]?)/g)) { const L = { _: 0.5, '=': 0.25, '-': 2, '.': 1.5 }[m[3]] || 1; if (b >= 32) break; if (m[1] !== '0') { const oc = (m[2].match(/'/g) || []).length - (m[2].match(/,/g) || []).length, n = root + SC[md][+m[1] - 1] + 12 * oc, f = 440 * 2 ** ((n - 69) / 12), t = T0 + b * spb, d = Math.min(L, 32 - b) * spb; horn(f, t, d, 0.2, -0.25); horn(f / 2, t, d, 0.15, 0.3); if (L >= 1) horn(440 * 2 ** ((root + SC[md][(+m[1] + 1) % 7] + (+m[1] + 1 >= 7 ? 12 : 0) + 12 * oc - 69) / 12), t, d, 0.07, 0.1); } b += L; }
  for (let k = 0; k < 32; k++) { const t = T0 + k * spb; drum(t, k % 4 === 0 ? 1 : 0.7); if (k % 2) { noise(t, 0.14, 1900, 0.5, 0.7); noise(t, 0.09, 1250, 0.6, 1.6, 'bandpass', -0.4); noise(t + 0.012, 0.09, 1450, 0.6, 1.6, 'bandpass', 0.4); } noise(t + spb / 2, 0.05, 7000, 0.12, 0.8, 'highpass'); if (k % 8 === 7) for (const q of [0.25, 0.5, 0.75]) noise(t + q * spb, 0.1, 2100, 0.4, 0.7); }
  const r = await X.startRendering(); return r;
}
export const beatsOf = (i) => { let b = 0; for (const m of S[i][3].replace(/\s+/g, '').matchAll(/([0-7])(['," ]*)([_=\-.]?)/g)) b += { _: 0.5, '=': 0.25, '-': 2, '.': 1.5 }[m[3]] || 1; return b; };
