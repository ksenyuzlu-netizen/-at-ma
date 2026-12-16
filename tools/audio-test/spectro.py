#!/usr/bin/env python3
"""Spektrogram PNG'leri + telefon hoparlörü uygunluk kontrolü (numpy + Pillow; matplotlib gerekmez).

Kullanım: python3 -I tools/audio-test/spectro.py <wav klasörü>

Her WAV için:
  - <ad>.png : log-frekans spektrogram (40 Hz – 20 kHz, 0..-90 dB)
  - konsola: >150 Hz enerji oranı ve "telefon simülasyonu" (2. derece HP 300 Hz) sonrası RMS kaybı.
    Kayıp ne kadar küçükse ses telefon hoparlöründe o kadar duyulur.
"""
import sys, os, glob, wave, struct
import numpy as np
from PIL import Image, ImageDraw


def read_wav(p):
    with wave.open(p, 'rb') as w:
        n, ch, sr = w.getnframes(), w.getnchannels(), w.getframerate()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768.0
    x = x.reshape(-1, ch).mean(axis=1)
    return x, sr


def colormap(v):
    # v: 0..1 → koyu mor → turuncu → sarı (magma benzeri)
    stops = np.array([[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]], dtype=np.float32)
    idx = v * (len(stops) - 1)
    i0 = np.clip(np.floor(idx).astype(int), 0, len(stops) - 2)
    f = (idx - i0)[..., None]
    return (stops[i0] * (1 - f) + stops[i0 + 1] * f).astype(np.uint8)


def spectrogram_png(x, sr, out, title):
    n, hop = 4096, 1024
    if len(x) < n:
        x = np.pad(x, (0, n - len(x)))
    win = np.hanning(n).astype(np.float32)
    frames = 1 + (len(x) - n) // hop
    S = np.empty((frames, n // 2 + 1), dtype=np.float32)
    for i in range(frames):
        S[i] = np.abs(np.fft.rfft(x[i * hop:i * hop + n] * win))
    S = 20 * np.log10(S / (n / 4) + 1e-9)
    freqs = np.fft.rfftfreq(n, 1 / sr)
    H, W = 360, max(300, min(1400, frames * 2))
    fy = np.geomspace(40, min(20000, sr / 2), H)[::-1]
    bins = np.clip(np.searchsorted(freqs, fy), 0, len(freqs) - 1)
    img = S[:, bins].T  # H × frames
    img = np.clip((img + 90) / 90, 0, 1)
    xs = np.linspace(0, frames - 1, W).astype(int)
    rgb = colormap(img[:, xs])
    im = Image.fromarray(rgb, 'RGB')
    canvas = Image.new('RGB', (W + 60, H + 24), (20, 20, 24))
    canvas.paste(im, (55, 20))
    d = ImageDraw.Draw(canvas)
    d.text((58, 3), title, fill=(230, 230, 230))
    for f in [50, 100, 150, 300, 1000, 3000, 10000]:
        y = int(np.argmin(np.abs(fy - f)))
        d.line([(50, 20 + y), (55, 20 + y)], fill=(200, 200, 200))
        d.text((2, 14 + y), f'{f if f < 1000 else str(f // 1000) + "k"}', fill=(200, 200, 200))
    y150 = int(np.argmin(np.abs(fy - 150)))
    d.line([(55, 20 + y150), (55 + W, 20 + y150)], fill=(80, 200, 255))
    canvas.save(out)


def phone_sim(x, sr):
    # 2 × 1. derece yüksek geçiren @300 Hz (küçük hoparlör), basit
    a = np.exp(-2 * np.pi * 300 / sr)
    y = x.copy()
    for _ in range(2):
        out = np.empty_like(y)
        prev_x = prev_y = 0.0
        # vektörleştirilmiş IIR yok: scipy olmadan döngü (kısa dosyalar için yeterli hızlı)
        for i in range(len(y)):
            prev_y = a * (prev_y + y[i] - prev_x)
            prev_x = y[i]
            out[i] = prev_y
        y = out
    return y


def band_ratio(x, sr):
    X = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / sr)
    tot = X.sum() + 1e-20
    return X[f > 150].sum() / tot


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x * x)) + 1e-12)


def st_max_db(x, sr, win=0.4):
    n = max(1, int(sr * win))
    k = len(x) // n
    if k == 0:
        return rms_db(x)
    blocks = x[:k * n].reshape(k, n)
    return 20 * np.log10(np.sqrt((blocks ** 2).mean(axis=1)).max() + 1e-12)


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else '.'
    files = sorted(glob.glob(os.path.join(d, '*.wav')))
    print(f'{"file":60s} {">150Hz":>7s} {"RMS":>7s} {"phone":>7s} {"loss":>6s} {"phST":>6s}')
    for p in files:
        x, sr = read_wav(p)
        name = os.path.basename(p)[:-4]
        spectrogram_png(x, sr, p[:-4] + '.png', name)
        ds = x[:len(x) // 4 * 4].reshape(-1, 4).mean(axis=1) if sr >= 44100 else x  # kutu süzgeç + 4× seyreltme
        ph = phone_sim(ds, sr // 4 if sr >= 44100 else sr)
        r, pr = rms_db(ds), rms_db(ph)
        sr2 = sr // 4 if sr >= 44100 else sr
        print(f'{name[:60]:60s} {band_ratio(x, sr) * 100:6.1f}% {r:7.1f} {pr:7.1f} {r - pr:6.1f} {st_max_db(ph, sr2):6.1f}')


if __name__ == '__main__':
    main()
