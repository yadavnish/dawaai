"""Dawaai ML API (Flask).

Endpoints: GET /health, POST /ocr, POST /translate, POST /chat, POST /tts.
Heavy models load lazily. If a model or its dependencies are missing, the
endpoint reports engine="fallback" so the rest of the app keeps working.
"""
import io
import logging
import os
import re
from pathlib import Path

from flask import Flask, jsonify, request, send_file
from flask_cors import CORS

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("dawaai-ml")
app = Flask(__name__)
CORS(app)

USE_GPU = os.getenv("USE_GPU", "0") == "1"
KNOWLEDGE_DIR = Path(__file__).parent / "knowledge"
LOW_CONF = 0.45


def env_on(name, default="1"):
    return os.getenv(name, default) == "1"


@app.get("/health")
def health():
    return jsonify(status="ok")


# ------------------------------------------------------------------ OCR
_reader = None


def get_reader():
    global _reader
    if _reader is None:
        import easyocr

        _reader = easyocr.Reader(["en"], gpu=USE_GPU)
    return _reader


def preprocess(img):
    from PIL import ImageOps

    img = ImageOps.exif_transpose(img).convert("RGB")
    longest = max(img.size)
    if longest < 1200:  # upscale small photos
        scale = 1200 / longest
        img = img.resize((int(img.width * scale), int(img.height * scale)))
    elif longest > 2600:
        scale = 2600 / longest
        img = img.resize((int(img.width * scale), int(img.height * scale)))
    return ImageOps.autocontrast(img)


@app.post("/ocr")
def ocr():
    f = request.files.get("image")
    if not f:
        return jsonify(error="image file required"), 400
    try:
        import numpy as np
        from PIL import Image

        img = preprocess(Image.open(f.stream))
        results = get_reader().readtext(np.array(img))
    except Exception as e:  # noqa: BLE001
        log.exception("OCR failed")
        return jsonify(error=f"OCR failed: {e}"), 500
    # sort top-to-bottom, group into lines by y position
    items = sorted(results, key=lambda r: (r[0][0][1], r[0][0][0]))
    lines, current, last_y = [], [], None
    for box, text, conf in items:
        y = (box[0][1] + box[2][1]) / 2
        if last_y is not None and abs(y - last_y) > 22:
            lines.append(current)
            current = []
        current.append((text, float(conf)))
        last_y = y
    if current:
        lines.append(current)
    out = [
        {
            "text": " ".join(t for t, _ in ln),
            "confidence": round(sum(c for _, c in ln) / len(ln), 3),
        }
        for ln in lines
    ]
    for ln in out:
        ln["low_confidence"] = ln["confidence"] < LOW_CONF
    return jsonify(
        engine="easyocr",
        text="\n".join(l["text"] for l in out),
        lines=out,
        warning="OCR reads text only; it does not check medicines or doses."
        if out
        else "No text found. Try a clearer, well lit photo.",
    )


# ------------------------------------------------------------- Translate
_tr = {}


def load_translator(direction):
    if direction in _tr:
        return _tr[direction]
    import torch
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    try:
        from IndicTransToolkit.processor import IndicProcessor
    except ImportError:
        from IndicTransToolkit import IndicProcessor

    name = {
        "en-indic": "ai4bharat/indictrans2-en-indic-dist-200M",
        "indic-en": "ai4bharat/indictrans2-indic-en-dist-200M",
    }[direction]
    dev = "cuda" if USE_GPU and torch.cuda.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(name, trust_remote_code=True)
    model = AutoModelForSeq2SeqLM.from_pretrained(name, trust_remote_code=True).to(dev).eval()
    _tr[direction] = (tok, model, IndicProcessor(inference=True), dev, torch)
    return _tr[direction]


def indictrans(texts, src, tgt):
    direction = "en-indic" if src == "eng_Latn" else "indic-en"
    tok, model, ip, dev, torch = load_translator(direction)
    out = []
    for i in range(0, len(texts), 8):
        batch = ip.preprocess_batch(texts[i : i + 8], src_lang=src, tgt_lang=tgt)
        enc = tok(batch, truncation=True, padding="longest", return_tensors="pt").to(dev)
        with torch.no_grad():
            gen = model.generate(**enc, use_cache=True, num_beams=5, max_length=256)
        dec = tok.batch_decode(gen, skip_special_tokens=True, clean_up_tokenization_spaces=True)
        out += ip.postprocess_batch(dec, lang=tgt)
    return out


@app.post("/translate")
def translate():
    data = request.get_json(force=True)
    texts = data.get("texts") or ([data["text"]] if data.get("text") else [])
    src, tgt = data.get("source", "eng_Latn"), data.get("target", "eng_Latn")
    if not texts:
        return jsonify(error="text or texts required"), 400
    if src == tgt:
        return jsonify(engine="none", translations=texts)
    if "eng_Latn" not in (src, tgt):
        return jsonify(error="One side must be eng_Latn"), 400
    if env_on("ENABLE_INDICTRANS"):
        try:
            return jsonify(engine="indictrans2", translations=indictrans(texts, src, tgt))
        except Exception as e:  # noqa: BLE001
            log.warning("IndicTrans2 unavailable: %s", e)
    return jsonify(
        engine="fallback",
        translations=texts,
        warning="Translation model not available; showing original text.",
    )


# ------------------------------------------------------------------ Chat
_bot = None
SYSTEM_TEMPLATE = (
    "You are Dawaai, a careful health information assistant. Use the context to answer "
    "in simple words. If the context does not cover it, say you are not sure and suggest "
    "asking a doctor or pharmacist. Never diagnose and never give new doses. "
    "Context: $context\nQuestion: $query\nAnswer:"
)


def load_bot():
    global _bot
    if _bot is None:
        from embedchain import App

        _bot = App.from_config(
            config={
                "llm": {
                    "provider": "huggingface",
                    "config": {
                        "model": os.getenv("MISTRAL_MODEL", "mistralai/Mistral-7B-Instruct-v0.2"),
                        "temperature": 0.2,
                        "max_tokens": 400,
                        "prompt": SYSTEM_TEMPLATE,
                    },
                },
                "embedder": {
                    "provider": "huggingface",
                    "config": {"model": "sentence-transformers/all-MiniLM-L6-v2"},
                },
            }
        )
        for p in sorted(KNOWLEDGE_DIR.glob("*.md")):
            _bot.add(p.read_text(encoding="utf-8"), data_type="text")
    return _bot


def keyword_answer(q):
    """Fallback retrieval: return the best matching knowledge paragraph."""
    words = set(re.findall(r"[a-z0-9]{3,}", q.lower()))
    best, score = None, 0
    for p in KNOWLEDGE_DIR.glob("*.md"):
        for para in p.read_text(encoding="utf-8").split("\n\n"):
            s = len(words & set(re.findall(r"[a-z0-9]{3,}", para.lower())))
            if s > score:
                best, score = para.strip(), s
    return best if score >= 1 else None


@app.post("/chat")
def chat():
    q = (request.get_json(force=True).get("message") or "").strip()
    if not q:
        return jsonify(error="message required"), 400
    if env_on("ENABLE_RAG") and os.getenv("HUGGINGFACE_ACCESS_TOKEN"):
        try:
            return jsonify(engine="mistral-rag", answer=str(load_bot().query(q)).strip())
        except Exception as e:  # noqa: BLE001
            log.warning("RAG unavailable: %s", e)
    ans = keyword_answer(q)
    return jsonify(
        engine="fallback",
        answer=ans
        or "I do not have information on that. Please ask a doctor or pharmacist.",
    )


# ------------------------------------------------------------------- TTS
_tts = None
TTS_NAME = "ai4bharat/indic-parler-tts"


@app.post("/tts")
def tts():
    data = request.get_json(force=True)
    text = (data.get("text") or "").strip()
    if not text:
        return jsonify(error="text required"), 400
    if not env_on("ENABLE_TTS"):
        return jsonify(error="tts disabled"), 501
    global _tts
    try:
        import soundfile as sf
        import torch
        from parler_tts import ParlerTTSForConditionalGeneration
        from transformers import AutoTokenizer

        dev = "cuda" if USE_GPU and torch.cuda.is_available() else "cpu"
        if _tts is None:
            m = ParlerTTSForConditionalGeneration.from_pretrained(TTS_NAME).to(dev)
            _tts = (
                m,
                AutoTokenizer.from_pretrained(TTS_NAME),
                AutoTokenizer.from_pretrained(m.config.text_encoder._name_or_path),
            )
        m, tok, dtok = _tts
        desc = "A clear, calm voice speaking slowly with no background noise."
        d = dtok(desc, return_tensors="pt").to(dev)
        p = tok(text[:600], return_tensors="pt").to(dev)
        gen = m.generate(
            input_ids=d.input_ids,
            attention_mask=d.attention_mask,
            prompt_input_ids=p.input_ids,
            prompt_attention_mask=p.attention_mask,
        )
        buf = io.BytesIO()
        sf.write(buf, gen.cpu().numpy().squeeze(), m.config.sampling_rate, format="WAV")
        buf.seek(0)
        return send_file(buf, mimetype="audio/wav")
    except Exception as e:  # noqa: BLE001
        log.warning("TTS unavailable: %s", e)
        return jsonify(error="tts unavailable"), 501


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
