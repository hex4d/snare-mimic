// Exact 4th-order Butterworth bandpass filter [500, 8000] Hz (8th-order IIR, 4 biquad SOS)
// matching scipy.signal.butter(4, [500, 8000], btype='band', fs=sr, output='sos').

function cMul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
function cAdd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function cSub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function cDiv(a, b) {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
}
function cSqrt(z) {
  const r = Math.hypot(z[0], z[1]);
  const a = Math.atan2(z[1], z[0]) / 2;
  const s = Math.sqrt(r);
  return [s * Math.cos(a), s * Math.sin(a)];
}

function butterBandpassSOS(N, f1, f2, fs) {
  // Pre-warp digital frequencies to analog (fs = 2 -> bilinear with T=1, warped = 2*tan(pi*f/fs))
  const w1 = 2 * Math.tan(Math.PI * f1 / fs);
  const w2 = 2 * Math.tan(Math.PI * f2 / fs);
  const bw = w2 - w1;
  const w0 = Math.sqrt(w1 * w2);

  // Analog Butterworth prototype poles of order N
  const protoPoles = [];
  for (let k = 0; k < N; k++) {
    const theta = (Math.PI * (2 * k + 1 + N)) / (2 * N);
    protoPoles.push([Math.cos(theta), Math.sin(theta)]);
  }

  // LP to BP transformation: s = (p*bw/2) +- sqrt((p*bw/2)^2 - w0^2)
  const analogPoles = [];
  for (const p of protoPoles) {
    const pbw = [p[0] * bw / 2, p[1] * bw / 2];
    const disc = cSub(cMul(pbw, pbw), [w0 * w0, 0]);
    const sq = cSqrt(disc);
    analogPoles.push(cAdd(pbw, sq));
    analogPoles.push(cSub(pbw, sq));
  }
  // N zeros at 0, N zeros at infinity -> after bilinear: N zeros at +1, N zeros at -1
  // Bilinear transform: z = (2 + s) / (2 - s)
  const digPoles = analogPoles.map((s) => cDiv(cAdd([2, 0], s), cSub([2, 0], s)));

  // Overall analog gain: bw^N
  // H_a(s) = bw^N * s^N / prod(s - p_k)
  // Evaluate digital gain at center frequency w_c = sqrt(w1*w2) -> analog s = i*w0 -> |H_a(i*w0)| = 1 for Butterworth bandpass!
  // Let's pair conjugate poles into real second-order sections
  const used = new Array(digPoles.length).fill(false);
  const pairs = [];
  for (let i = 0; i < digPoles.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const p = digPoles[i];
    if (Math.abs(p[1]) < 1e-10) {
      // Find another real pole
      let j = -1;
      for (let k = i + 1; k < digPoles.length; k++) {
        if (!used[k] && Math.abs(digPoles[k][1]) < 1e-10) { j = k; break; }
      }
      if (j >= 0) {
        used[j] = true;
        pairs.push([p, digPoles[j]]);
      } else {
        pairs.push([p, null]);
      }
    } else {
      // Find complex conjugate
      let j = -1, best = Infinity;
      for (let k = i + 1; k < digPoles.length; k++) {
        if (used[k]) continue;
        const d = Math.hypot(digPoles[k][0] - p[0], digPoles[k][1] + p[1]);
        if (d < best) { best = d; j = k; }
      }
      used[j] = true;
      pairs.push([p, digPoles[j]]);
    }
  }

  // Each pair gets one zero at +1 and one zero at -1: (1 - z^-1)(1 + z^-1) = 1 - z^-2 -> b = [1, 0, -1]
  // Denominator: (1 - p1*z^-1)(1 - p2*z^-1) = 1 - (p1+p2)*z^-1 + (p1*p2)*z^-2
  const sos = pairs.map(([p1, p2]) => {
    const a1 = -(p1[0] + (p2 ? p2[0] : 0));
    const a2 = p2 ? (p1[0] * p2[0] - p1[1] * p2[1]) : 0;
    return [1, 0, -1, 1, a1, a2];
  });

  // Normalize overall gain at geometric center frequency f0 = sqrt(f1*f2) so |H(e^{j*w0})| = 1
  const omega = 2 * Math.PI * Math.sqrt(f1 * f2) / fs;
  const zInv = [Math.cos(-omega), Math.sin(-omega)];
  const zInv2 = cMul(zInv, zInv);
  let mag = 1;
  for (const [b0, b1, b2, a0, a1, a2] of sos) {
    const num = cAdd([b0, 0], cAdd([b1 * zInv[0], b1 * zInv[1]], [b2 * zInv2[0], b2 * zInv2[1]]));
    const den = cAdd([a0, 0], cAdd([a1 * zInv[0], a1 * zInv[1]], [a2 * zInv2[0], a2 * zInv2[1]]));
    const h = cDiv(num, den);
    mag *= Math.hypot(h[0], h[1]);
  }
  const gScale = Math.pow(1 / mag, 1 / sos.length);
  for (const s of sos) {
    s[0] *= gScale;
    s[1] *= gScale;
    s[2] *= gScale;
  }
  return sos;
}

function sosfilt(sos, x) {
  let y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i];
  for (const [b0, b1, b2, , a1, a2] of sos) {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < y.length; i++) {
      const xi = y[i];
      const yi = b0 * xi + z1;
      z1 = b1 * xi - a1 * yi + z2;
      z2 = b2 * xi - a2 * yi;
      y[i] = yi;
    }
  }
  return y;
}

function db(arr, startIdx, endIdx) {
  let sum = 0;
  const s = Math.max(0, startIdx);
  const e = Math.min(arr.length, endIdx);
  if (e <= s) return -120;
  for (let i = s; i < e; i++) sum += arr[i] * arr[i];
  return 10 * Math.log10(sum / (e - s) + 1e-12);
}

function peakDb(arr, startIdx, endIdx) {
  let mx = 1e-12;
  const s = Math.max(0, startIdx);
  const e = Math.min(arr.length, endIdx);
  for (let i = s; i < e; i++) {
    const a = Math.abs(arr[i]);
    if (a > mx) mx = a;
  }
  return 20 * Math.log10(mx);
}

module.exports = { butterBandpassSOS, sosfilt, db, peakDb };
