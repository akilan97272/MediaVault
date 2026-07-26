# ---------- Stage 1 : Build React ----------
FROM node:22 AS frontend

WORKDIR /Gallery

COPY Gallery/package*.json ./
RUN npm install

COPY Gallery/ .
RUN npm run build


# ---------- Stage 2 : Python ----------
FROM python:3.13-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Copy the generated frontend
COPY --from=frontend /dist ./dist

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]