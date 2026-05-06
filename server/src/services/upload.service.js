'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const uploadsRoot = () => path.join(env.storageDir, 'uploads');
const videosRoot = () => path.join(env.storageDir, 'videos');

function uploadDir(uploadId) {
  return path.join(uploadsRoot(), uploadId);
}

function chunkPath(uploadId, index) {
  return path.join(uploadDir(uploadId), 'chunks', `${String(index).padStart(6, '0')}.bin`);
}

function videoDir(videoId) {
  return path.join(videosRoot(), videoId);
}

async function initUpload(uploadId, manifest) {
  const dir = uploadDir(uploadId);
  await fsp.mkdir(path.join(dir, 'chunks'), { recursive: true });
  await fsp.writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

async function readManifest(uploadId) {
  try {
    const buf = await fsp.readFile(path.join(uploadDir(uploadId), 'manifest.json'));
    return JSON.parse(buf.toString('utf8'));
  } catch (_e) {
    throw AppError.notFound('Upload session not found', 'upload_not_found');
  }
}

async function listReceivedChunks(uploadId) {
  const dir = path.join(uploadDir(uploadId), 'chunks');
  try {
    const files = await fsp.readdir(dir);
    return files
      .filter((f) => f.endsWith('.bin'))
      .map((f) => Number(f.replace('.bin', '')))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
  } catch (_e) {
    return [];
  }
}

// Pipe a request stream to a chunk file. Returns bytes written.
function writeChunkFromStream(uploadId, chunkIndex, req) {
  return new Promise((resolve, reject) => {
    const out = chunkPath(uploadId, chunkIndex);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const tmp = `${out}.tmp`;
    const ws = fs.createWriteStream(tmp);
    let bytes = 0;
    req.on('data', (b) => {
      bytes += b.length;
    });
    req.on('error', (err) => {
      ws.destroy();
      fs.unlink(tmp, () => reject(err));
    });
    ws.on('error', (err) => {
      fs.unlink(tmp, () => reject(err));
    });
    ws.on('finish', () => {
      fs.rename(tmp, out, (err) => (err ? reject(err) : resolve(bytes)));
    });
    req.pipe(ws);
  });
}

async function assembleUpload(uploadId, videoId) {
  const manifest = await readManifest(uploadId);
  const received = await listReceivedChunks(uploadId);

  const expected = Array.from({ length: manifest.totalChunks }, (_, i) => i);
  const missing = expected.filter((i) => !received.includes(i));
  if (missing.length) {
    throw AppError.badRequest(`Missing chunks: ${missing.slice(0, 10).join(',')}${missing.length > 10 ? '...' : ''}`, 'incomplete_upload', { missing });
  }

  const targetDir = videoDir(videoId);
  await fsp.mkdir(targetDir, { recursive: true });
  const ext = path.extname(manifest.filename || '') || '.mp4';
  const targetPath = path.join(targetDir, `original${ext}`);

  // Stream-concat chunks in order to avoid loading the whole file in memory.
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(targetPath);
    let i = 0;
    const next = () => {
      if (i >= manifest.totalChunks) {
        out.end();
        return;
      }
      const rs = fs.createReadStream(chunkPath(uploadId, i));
      rs.on('end', () => {
        i += 1;
        next();
      });
      rs.on('error', reject);
      rs.pipe(out, { end: false });
    };
    out.on('finish', resolve);
    out.on('error', reject);
    next();
  });

  // Best-effort cleanup of the upload session.
  fsp.rm(uploadDir(uploadId), { recursive: true, force: true }).catch(() => {});

  const stat = await fsp.stat(targetPath);
  return { sourcePath: targetPath, fileSize: stat.size };
}

async function deleteVideoFiles(videoId) {
  await fsp.rm(videoDir(videoId), { recursive: true, force: true });
}

module.exports = {
  uploadDir,
  videoDir,
  chunkPath,
  initUpload,
  readManifest,
  listReceivedChunks,
  writeChunkFromStream,
  assembleUpload,
  deleteVideoFiles,
};
