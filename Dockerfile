FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=10000 \
    COOKIE_SECURE=1 \
    ALLOW_TTS_CONFIG=0 \
    LOW_MEM_TTS=1 \
    TTS_THREADS=2

RUN useradd -m -u 1000 user

WORKDIR /app

# Install native x86_64 sherpa-onnx 1.12.40 + lameenc MP3 encoder (7x smaller TTS audio!)
RUN pip install --no-cache-dir "sherpa-onnx==1.12.40" "lameenc==1.8.1"

# Download & verify all 6 free Vietnamese neural AI voices at build time
COPY huggingface/prepare_models.py /app/prepare_models.py
RUN python3 /app/prepare_models.py && rm -f /app/prepare_models.py

# Copy application source
COPY db.py support_store.py classroom_store.py vbee_tts.py server.py prewarm_tts.py /app/
COPY static /app/static

# Pre-bake core WAV cache for all 6 AI voices (voice previews, enthusiastic praise, retries, worlds)
RUN mkdir -p /app/data/tts_cache && LOW_MEM_TTS=0 TTS_THREADS=4 python3 /app/prewarm_tts.py && chown -R user:user /app

USER user
EXPOSE 10000

CMD ["python3", "server.py"]
