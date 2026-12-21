import fs from "node:fs";
import path from "node:path";
import { getEnv } from "./env";

export interface StorageObject {
  key: string;
  sizeBytes: number;
  updatedAt: string;
}

export function safeStoragePath(key: string): string {
  const baseDir = path.resolve(getEnv().LOCAL_STORAGE_DIR);
  const cleaned = key.replace(/^\/+/, "");
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    throw new Error("Invalid storage key path traversal attempt");
  }
  return resolved;
}

export async function putObject(key: string, data: Buffer | string): Promise<string> {
  const env = getEnv();
  if (env.STORAGE_BACKEND === "gcs" && env.GCS_BUCKET) {
    return `gs://${env.GCS_BUCKET}/${key.replace(/^\/+/, "")}`;
  }
  const fullPath = safeStoragePath(key);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, data);
  return `file://${fullPath}`;
}

export async function getLocalObject(key: string): Promise<Buffer | null> {
  const fullPath = safeStoragePath(key);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export async function getLatestDumpInfo(): Promise<{
  available: boolean;
  url: string | null;
  updatedAt: string | null;
  sizeBytes: number | null;
}> {
  const env = getEnv();
  if (env.STORAGE_BACKEND === "gcs" && env.GCS_BUCKET) {
    return {
      available: true,
      url: `https://storage.googleapis.com/${env.GCS_BUCKET}/dumps/latest.zip`,
      updatedAt: null,
      sizeBytes: null,
    };
  }
  const fullPath = safeStoragePath("dumps/latest.zip");
  if (!fs.existsSync(fullPath)) {
    return { available: false, url: null, updatedAt: null, sizeBytes: null };
  }
  const stat = fs.statSync(fullPath);
  return {
    available: true,
    url: "/api/v1/dumps/latest",
    updatedAt: stat.mtime.toISOString(),
    sizeBytes: stat.size,
  };
}
