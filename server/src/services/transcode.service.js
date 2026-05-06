'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const env = require('../config/env');
const logger = require('../utils/logger');

const RESOLUTIONS = [
  { height: 144, width: 256, videoBitrateKbps: 150, audioBitrateKbps: 64 },
  { height: 360, width: 640, videoBitrateKbps: 800, audioBitrateKbps: 96 },
  { height: 720, width: 1280, videoBitrateKbps: 2500, audioBitrateKbps: 128 },
  { height: 1080, width: 1920, videoBitrateKbps: 5000, audioBitrateKbps: 128 },
];

function probe(inputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (err, data) => {
      if (err) return reject(err);
      const v = (data.streams || []).find((s) => s.codec_type === 'video');
      const a = (data.streams || []).find((s) => s.codec_type === 'audio');
      resolve({
        duration: Number(data.format?.duration || 0),
        sourceWidth: v?.width || 0,
        sourceHeight: v?.height || 0,
        sourceCodec: v?.codec_name || '',
        sourceBitrate: Number(data.format?.bit_rate || 0),
        hasAudio: Boolean(a),
      });
    });
  });
}

function transcodeVariant(inputPath, outDir, target, hasAudio) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(outDir, { recursive: true });
    const playlist = path.join(outDir, 'playlist.m3u8');

    const cmd = ffmpeg(inputPath)
      .videoCodec('libx264')
      .videoBitrate(`${target.videoBitrateKbps}k`)
      .size(`${target.width}x${target.height}`)
      .autopad()
      .outputOptions([
        '-preset', 'veryfast',
        '-profile:v', 'main',
        '-level', '4.0',
        '-pix_fmt', 'yuv420p',
        '-keyint_min', '48',
        '-g', '48',
        '-sc_threshold', '0',
        '-f', 'hls',
        '-hls_time', '6',
        '-hls_playlist_type', 'vod',
        '-hls_segment_filename', path.join(outDir, 'seg_%03d.ts'),
      ]);

    if (hasAudio) {
      cmd.audioCodec('aac').audioBitrate(`${target.audioBitrateKbps}k`).audioChannels(2);
    } else {
      cmd.noAudio();
    }

    cmd
      .output(playlist)
      .on('start', (line) => logger.debug({ cmd: line }, 'ffmpeg start'))
      .on('progress', (p) => {
        if (p?.percent) logger.debug({ height: target.height, percent: p.percent.toFixed(1) }, 'ffmpeg progress');
      })
      .on('end', () => resolve(playlist))
      .on('error', (err) => reject(err))
      .run();
  });
}

async function generateMasterPlaylist(hlsDir, variantsBuilt) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (const v of variantsBuilt) {
    const bandwidth = (v.videoBitrateKbps + v.audioBitrateKbps) * 1000;
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${v.width}x${v.height}`);
    lines.push(`${v.height}p/playlist.m3u8`);
  }
  await fsp.writeFile(path.join(hlsDir, 'index.m3u8'), lines.join('\n') + '\n');
}

function captureThumbnail(inputPath, atSeconds, outPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    ffmpeg(inputPath)
      .seekInput(Math.max(0, atSeconds))
      .frames(1)
      .outputOptions(['-vf', 'scale=640:-2'])
      .output(outPath)
      .on('end', () => resolve(outPath))
      .on('error', (err) => reject(err))
      .run();
  });
}

function publicHlsUrl(videoId) {
  return `${env.publicStorageBaseUrl}/videos/${videoId}/hls/index.m3u8`;
}

function publicThumbUrl(videoId, idx) {
  return `${env.publicStorageBaseUrl}/videos/${videoId}/thumbs/${idx}.jpg`;
}

async function transcodeAll({ videoId, sourcePath }) {
  const probed = await probe(sourcePath);
  const targets = RESOLUTIONS.filter((r) => r.height <= Math.max(probed.sourceHeight, 144));
  // Always ensure 144p is present for tiny mobile fallback.
  if (!targets.find((t) => t.height === 144)) targets.unshift(RESOLUTIONS[0]);

  const videoRoot = path.join(env.storageDir, 'videos', videoId);
  const hlsDir = path.join(videoRoot, 'hls');
  await fsp.mkdir(hlsDir, { recursive: true });

  const built = [];
  for (const t of targets) {
    const outDir = path.join(hlsDir, `${t.height}p`);
    logger.info({ videoId, height: t.height }, 'transcoding variant');
    await transcodeVariant(sourcePath, outDir, t, probed.hasAudio);
    const segs = (await fsp.readdir(outDir)).filter((f) => f.endsWith('.ts'));
    let bytes = 0;
    for (const f of segs) {
      const st = await fsp.stat(path.join(outDir, f));
      bytes += st.size;
    }
    built.push({
      height: t.height,
      width: t.width,
      videoBitrateKbps: t.videoBitrateKbps,
      audioBitrateKbps: t.audioBitrateKbps,
      bitrate: (t.videoBitrateKbps + t.audioBitrateKbps) * 1000,
      fileSize: bytes,
      playlistUrl: `${env.publicStorageBaseUrl}/videos/${videoId}/hls/${t.height}p/playlist.m3u8`,
    });
  }

  await generateMasterPlaylist(hlsDir, built);

  // Thumbnails at 25/50/75% of duration.
  const thumbsDir = path.join(videoRoot, 'thumbs');
  const thumbUrls = [];
  for (let i = 0; i < 3; i += 1) {
    const at = (probed.duration || 1) * ((i + 1) * 0.25);
    const out = path.join(thumbsDir, `${i}.jpg`);
    try {
      await captureThumbnail(sourcePath, at, out);
      thumbUrls.push(publicThumbUrl(videoId, i));
    } catch (err) {
      logger.warn({ err, videoId, i }, 'thumb capture failed');
    }
  }

  return {
    probe: probed,
    resolutions: built.map(({ videoBitrateKbps, audioBitrateKbps, ...rest }) => rest),
    hlsManifestUrl: publicHlsUrl(videoId),
    thumbnails: thumbUrls,
    thumbnailUrl: thumbUrls[1] || thumbUrls[0] || '',
  };
}

module.exports = { transcodeAll, RESOLUTIONS };
