FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Create non-root runtime user
RUN groupadd --system worker && useradd --system --gid worker --create-home worker

COPY pyproject.toml ./
COPY src ./src

RUN pip install --no-cache-dir .

USER worker

ENTRYPOINT ["grantatlas-worker"]
CMD ["health"]
