"""Transcribe voiceover.wav with faster-whisper and write src/timeline.json.

timeline.json = { duration, words: [{word,start,end}], scenes: [{id,name,start,end,text}] }
Scenes map the script's ten paragraphs to the ten visual stages. Each paragraph's first word is
found in the transcript by aligning the script's words to Whisper's words (difflib), so a word
Whisper hears slightly differently doesn't shift a boundary.
"""
import difflib, json, re
from pathlib import Path

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent.parent
STAGES = [("hook", "Hook"), ("inside", "Look inside"), ("row", "Row and spring"), ("blade", "The blade"), ("legs", "Legs and plate"),
          ("fold", "The fold"), ("next", "Next staple"), ("sum", "Who does the folding"), ("turn", "Turn the plate"), ("check", "Go check yours")]

def norm(w): return re.sub(r"[^a-z0-9']", "", w.lower())

def main():
    audio = ROOT / "voiceover.wav"
    info = sf.info(str(audio))
    duration = round(info.frames / info.samplerate, 3)

    model = WhisperModel("small", device="cpu", compute_type="int8")
    # read the wav ourselves (mono, 16 kHz float32) instead of through PyAV
    pcm, sr = sf.read(str(audio), dtype="float32")
    if pcm.ndim > 1: pcm = pcm.mean(axis=1)
    if sr != 16000:
        t_new = np.arange(int(len(pcm) * 16000 / sr)) / 16000
        pcm = np.interp(t_new, np.arange(len(pcm)) / sr, pcm).astype(np.float32)
    segs, _ = model.transcribe(pcm, word_timestamps=True, language="en", beam_size=5)
    words = [{"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)}
             for s in segs for w in s.words if w.word.strip()]

    paragraphs = [p.strip() for p in (ROOT / "script").read_text().split("\n\n") if p.strip()]
    assert len(paragraphs) == len(STAGES), f"script has {len(paragraphs)} paragraphs, expected {len(STAGES)}"
    script_words, para_first = [], []
    for p in paragraphs:
        para_first.append(len(script_words))
        script_words += [norm(w) for w in p.split() if norm(w)]

    heard = [norm(w["word"]) for w in words]
    sm = difflib.SequenceMatcher(a=script_words, b=heard, autojunk=False)
    s2h = {}
    for a, b, n in sm.get_matching_blocks():
        for k in range(n): s2h[a + k] = b + k
    def heard_index(si):                       # nearest matched word at or after si
        for k in range(si, len(script_words)):
            if k in s2h: return s2h[k] - (k - si)
        raise ValueError("could not align paragraph start")

    starts = [0.0] + [words[max(0, heard_index(si))]["start"] for si in para_first[1:]]
    # put each boundary in the pause just before the paragraph's first word
    starts = [0.0] + [round(max(0.0, s - 0.12), 3) for s in starts[1:]]
    scenes = []
    for i, ((sid, name), p) in enumerate(zip(STAGES, paragraphs)):
        end = starts[i + 1] if i + 1 < len(starts) else duration
        scenes.append({"id": sid, "name": name, "start": starts[i], "end": round(end, 3), "text": p})

    out = {"duration": duration, "words": words, "scenes": scenes}
    (ROOT / "src").mkdir(exist_ok=True)
    (ROOT / "src" / "timeline.json").write_text(json.dumps(out, indent=1))
    matched = sum(1 for a, b, n in sm.get_matching_blocks() for _ in range(n))
    print(f"duration {duration}s, {len(words)} words heard, {matched}/{len(script_words)} script words matched")
    for s in scenes: print(f"  {s['name']:<13} {s['start']:6.2f} -> {s['end']:6.2f}  {s['text'][:50]}...")

if __name__ == "__main__":
    main()
