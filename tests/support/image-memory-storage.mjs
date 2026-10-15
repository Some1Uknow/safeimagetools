import { randomUUID } from "node:crypto";

export function createImageMemoryStorage(origin = "http://127.0.0.1:4345") {
  const objects = new Map();
  const uploads = new Map();
  const downloads = new Map();

  return {
    objects,
    async createUpload(key) {
      const token = randomUUID();
      uploads.set(token, { key, expiresAt: Date.now() + 60_000 });
      return { url: `${origin}/__test-storage/upload/${token}`, fields: { key } };
    },
    async acceptUpload(token, { fields, contentType, bytes }) {
      const upload = uploads.get(token);
      if (!upload || upload.expiresAt < Date.now() || fields.key !== upload.key || !contentType?.startsWith("image/")) return false;
      if (!Buffer.isBuffer(bytes) || bytes.byteLength < 1 || bytes.byteLength > 10 * 1024 * 1024) return false;
      objects.set(upload.key, { bytes: Buffer.from(bytes), contentType, lastModified: new Date() });
      return true;
    },
    async head(key) {
      const object = objects.get(key);
      return object ? { bytes: object.bytes.byteLength, contentType: object.contentType, lastModified: object.lastModified } : null;
    },
    async get(key, maxBytes) {
      const object = objects.get(key);
      if (!object) throw new Error("image_object_empty");
      if (object.bytes.byteLength > maxBytes) throw new Error("image_object_too_large");
      return Buffer.from(object.bytes);
    },
    async put(key, body, contentType) {
      objects.set(key, { bytes: Buffer.from(body), contentType, lastModified: new Date() });
    },
    async delete(key) {
      objects.delete(key);
    },
    async signDownload(key) {
      const token = randomUUID();
      downloads.set(token, { key, expiresAt: Date.now() + 60_000 });
      return `${origin}/__test-storage/download/${token}`;
    },
    readSignedDownload(token) {
      const link = downloads.get(token);
      if (!link || link.expiresAt < Date.now()) return null;
      return objects.get(link.key) ?? null;
    },
    count: () => objects.size,
    clear() { objects.clear(); uploads.clear(); downloads.clear(); },
  };
}
