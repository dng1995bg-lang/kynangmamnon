FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860 \
    HOST=0.0.0.0 \
    HF_SPACE=1 \
    COOKIE_SECURE=1 \
    ALLOW_TTS_CONFIG=0

RUN useradd -m -u 1000 user

WORKDIR /app

# Install native x86_64 sherpa-onnx 1.12.40 (includes built-in espeak-ng phonemizer)
RUN pip install --no-cache-dir "sherpa-onnx==1.12.40"

# Download & verify all 6 Vietnamese neural AI voices at build time for instant startup
COPY huggingface/prepare_models.py /app/prepare_models.py
RUN python3 /app/prepare_models.py && rm -f /app/prepare_models.py

# Copy application source
COPY db.py support_store.py vbee_tts.py server.py prewarm_tts.py /app/
COPY static /app/static

RUN mkdir -p /app/data/tts_cache && LOW_MEM_TTS=0 TTS_THREADS=4 python3 /app/prewarm_tts.py && chown -R user:user /app

USER user
EXPOSE 7860

CMD ["python3", "server.py"]
