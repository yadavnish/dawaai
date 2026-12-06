# Dawaai

Multilingual healthcare accessibility platform: upload a prescription, read it in your language, hear it, ask questions, build a medicine list, and reach emergency help.

```
frontend/  React + Vite + Tailwind      (port 5173)
backend/   Express.js: auth, prescriptions, cart, SOS, orchestration  (port 5001)
ml-api/    Flask: EasyOCR, IndicTrans2, EmbedChain + Mistral, Indic TTS (port 8000)
```
Flow: browser -> Express -> Flask. The browser never calls Flask directly.

## Run it

Three terminals. Needs Node 18+ and Python 3.10+.

```bash
# 1. ML API
cd ml-api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt            # OCR + fallbacks (light)
# pip install -r requirements-full.txt     # IndicTrans2, Mistral RAG, TTS (heavy, GPU advised)
cp .env.example .env && python app.py

# 2. Backend
cd backend && cp .env.example .env         # set JWT_SECRET
npm install && npm start

# 3. Frontend
cd frontend && npm install && npm run dev  # open http://localhost:5173
```
Backend tests (no models needed): `cd backend && npm test`

## What works with and without the heavy models

| Feature | With full install | Without |
|---|---|---|
| OCR | EasyOCR (English print) | same, needs `easyocr` |
| Translation | IndicTrans2 (22 languages) | Original text shown with a warning |
| Chat | Mistral-7B + EmbedChain RAG (needs `HUGGINGFACE_ACCESS_TOKEN`) | Keyword lookup over `ml-api/knowledge/*.md` |
| Speech out | AI4Bharat Indic Parler-TTS on server | Browser speech synthesis |
| Speech in | Browser SpeechRecognition (Chrome/Edge) | same |

Every ML response includes an `engine` field so you can see what answered. First request to each model downloads weights, which can take minutes.

## Honest notes (read before presenting)

- Not run end to end here: the heavy models (IndicTrans2, Mistral, TTS) need downloads and GPU, so they are untested in the build environment. OCR, backend logic and the frontend build were checked; the model glue code follows each library's documented usage and may need small version fixes.
- TTS uses AI4Bharat's Indic Parler-TTS, the maintained successor to the older Indic-TTS recipe. Swap it in `ml-api/app.py` (`/tts`) if you use the original IndicTTS.
- EasyOCR is set to English. Handwritten prescriptions will be poorly read. Users can correct text and medicines are re-detected.
- Medicine detection is a regex plus fuzzy match against a small catalog (`backend/data/catalog.json`). Extend the catalog for real use.
- Cart has no pharmacy, payment or prices. SOS shows 112/108 call buttons and a text-location link; the server sends no SMS or calls.
- Only the content is translated. Interface labels are English.
- Data is stored in a JSON file (`backend/storage`). Use a real database and encrypted storage before handling real patient data.
- This is an information tool, not medical advice.
