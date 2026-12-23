"""Generate voiceover.wav from ../script with Kokoro (open-source, ONNX build, no GPU needed).

Usage: python scripts/generate_voiceover.py --model-dir /path/to/kokoro-model
The model dir must hold kokoro-v1.0.onnx and voices-v1.0.bin from
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
"""
import argparse
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
VOICE, LANG, SPEED = "am_michael", "en-us", 1.0
PAUSE_S = 0.35          # breath between paragraphs
BEAT_S = 0.80           # longer beat before the last line, so the joke lands

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model-dir", required=True)
    args = ap.parse_args()
    md = Path(args.model_dir)
    tts = Kokoro(str(md / "kokoro-v1.0.onnx"), str(md / "voices-v1.0.bin"))
    paragraphs = [p.strip() for p in (ROOT / "script").read_text().split("\n\n") if p.strip()]
    chunks, sr = [], 24000
    for i, p in enumerate(paragraphs):
        audio, sr = tts.create(p, voice=VOICE, speed=SPEED, lang=LANG)
        chunks.append(audio.astype(np.float32))
        if i < len(paragraphs) - 1:
            chunks.append(np.zeros(int((BEAT_S if i == len(paragraphs) - 2 else PAUSE_S) * sr), dtype=np.float32))
    lead = np.zeros(int(0.15 * sr), dtype=np.float32)          # tiny lead-in so the first word isn't clipped
    tail = np.zeros(int(1.6 * sr), dtype=np.float32)           # hold the posted comment on screen
    out = np.concatenate([lead, *chunks, tail])
    out = out / max(1e-6, np.abs(out).max()) * 0.89            # peak-normalise
    sf.write(ROOT / "voiceover.wav", out, sr)
    print(f"voiceover.wav: {len(out)/sr:.2f} s, {len(paragraphs)} paragraphs, voice {VOICE}")

if __name__ == "__main__":
    main()
