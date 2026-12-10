#!/usr/bin/env bash
set -euo pipefail

# Konfigurasi Deployment Google Cloud Run & Google Cloud Storage
PROJECT_ID="${GCP_PROJECT_ID:-numeric-music-h6t0w}"
REGION="${CLOUD_RUN_REGION:-asia-southeast2}"
SERVICE_NAME="${CLOUD_RUN_SERVICE:-cloud-bucket-storage}"
GCS_BUCKET="${GCS_BUCKET_NAME:-${PROJECT_ID}-cloud-bucket-storage}"

echo "1. Mengaktifkan layanan Cloud Run & Cloud Storage API..."
gcloud services enable run.googleapis.com storage.googleapis.com cloudbuild.googleapis.com --project="${PROJECT_ID}"

echo "2. Memastikan bucket Google Cloud Storage tersedia: gs://${GCS_BUCKET}"
gcloud storage buckets describe "gs://${GCS_BUCKET}" --project="${PROJECT_ID}" >/dev/null 2>&1 || \
  gcloud storage buckets create "gs://${GCS_BUCKET}" --project="${PROJECT_ID}" --location="${REGION}" --uniform-bucket-level-access

echo "3. Deploy aplikasi ke Google Cloud Run (akses publik)..."
gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,GCP_PROJECT_ID=${PROJECT_ID},GCS_BUCKET_NAME=${GCS_BUCKET},ALLOW_LOCAL_FALLBACK=false"

echo "Deployment selesai! Pastikan domain Cloud Run ditambahkan ke Authorized Domains di Firebase Authentication."
