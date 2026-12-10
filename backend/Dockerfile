FROM python:3.11-slim
WORKDIR /app
ENV TZ=Asia/Seoul \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/app/data

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN mkdir -p /app/data

EXPOSE 5100
CMD ["gunicorn", "--workers", "1", "--threads", "8", "--bind", "0.0.0.0:5100", "wsgi:app"]
