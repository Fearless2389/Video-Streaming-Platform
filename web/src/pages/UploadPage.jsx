import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, apiRaw } from '../api/client.js';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB

export default function UploadPage() {
  const [file, setFile] = useState(null);
  const [meta, setMeta] = useState({ title: '', description: '', tags: '', category: 'general', visibility: 'public' });
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(''); // 'preparing' | 'uploading' | 'processing' | 'ready' | 'error'
  const [error, setError] = useState('');
  const [videoId, setVideoId] = useState('');
  const navigate = useNavigate();
  const inputRef = useRef(null);

  function onPick(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    if (!meta.title) setMeta((m) => ({ ...m, title: f.name.replace(/\.[^.]+$/, '') }));
  }

  function onDrop(e) {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    setFile(f);
    if (!meta.title) setMeta((m) => ({ ...m, title: f.name.replace(/\.[^.]+$/, '') }));
  }

  async function uploadChunkWithRetry(uploadId, index, blob, retries = 3) {
    for (let attempt = 0; attempt < retries; attempt += 1) {
      try {
        await apiRaw.post(`/videos/upload/${uploadId}/chunk?index=${index}`, blob, {
          headers: { 'Content-Type': 'application/octet-stream' },
        });
        return;
      } catch (e) {
        if (attempt === retries - 1) throw e;
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }

  async function start() {
    if (!file || !meta.title.trim()) {
      setError('Pick a file and enter a title.');
      return;
    }
    setError('');
    setStatus('preparing');
    setProgress(0);
    try {
      const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
      const tags = meta.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20);

      const { data: init } = await api.post('/videos/upload/init', {
        filename: file.name,
        fileSize: file.size,
        totalChunks,
        chunkSize: CHUNK_SIZE,
        mimeType: file.type || 'video/mp4',
        title: meta.title,
        description: meta.description,
        tags,
        category: meta.category,
        visibility: meta.visibility,
      });
      setVideoId(init.videoId);

      setStatus('uploading');
      for (let i = 0; i < totalChunks; i += 1) {
        const start = i * CHUNK_SIZE;
        const blob = file.slice(start, Math.min(file.size, start + CHUNK_SIZE));
        // eslint-disable-next-line no-await-in-loop
        await uploadChunkWithRetry(init.uploadId, i, blob);
        setProgress(Math.round(((i + 1) / totalChunks) * 100));
      }

      await api.post(`/videos/upload/${init.uploadId}/complete`);

      setStatus('processing');
      // Poll for ready
      const pollStart = Date.now();
      // Hard cap: 15 minutes.
      while (Date.now() - pollStart < 15 * 60 * 1000) {
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 3000));
        // eslint-disable-next-line no-await-in-loop
        const { data } = await api.get(`/videos/${init.videoId}`);
        if (data.video.status === 'ready') {
          setStatus('ready');
          navigate(`/watch/${init.videoId}`);
          return;
        }
        if (data.video.status === 'failed') {
          throw new Error(data.video.failureReason || 'Transcode failed');
        }
      }
      throw new Error('Processing took too long. Check Studio later.');
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message || 'Upload failed');
      setStatus('error');
    }
  }

  return (
    <div className="px-4 py-8 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Upload a video</h1>

      {!file ? (
        <div
          onDrop={onDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed border-border rounded-2xl p-16 text-center cursor-pointer hover:border-accent transition"
        >
          <div className="text-4xl mb-3">📁</div>
          <div className="font-medium">Drag and drop an MP4 file</div>
          <div className="text-sm text-muted">or click to browse</div>
          <input
            ref={inputRef}
            onChange={onPick}
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            className="hidden"
          />
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">{file.name}</div>
              <div className="text-xs text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB</div>
            </div>
            {!status ? (
              <button onClick={() => setFile(null)} className="text-sm text-muted hover:text-white">
                Change
              </button>
            ) : null}
          </div>

          <label className="block">
            <span className="text-sm text-muted">Title</span>
            <input
              value={meta.title}
              onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
              className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded"
            />
          </label>
          <label className="block">
            <span className="text-sm text-muted">Description</span>
            <textarea
              value={meta.description}
              onChange={(e) => setMeta((m) => ({ ...m, description: e.target.value }))}
              rows={4}
              className="mt-1 w-full px-3 py-2 bg-bg border border-border rounded"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm text-muted">Tags (comma-separated)</span>
              <input
                value={meta.tags}
                onChange={(e) => setMeta((m) => ({ ...m, tags: e.target.value }))}
                className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded"
              />
            </label>
            <label className="block">
              <span className="text-sm text-muted">Category</span>
              <input
                value={meta.category}
                onChange={(e) => setMeta((m) => ({ ...m, category: e.target.value }))}
                className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-sm text-muted">Visibility</span>
            <select
              value={meta.visibility}
              onChange={(e) => setMeta((m) => ({ ...m, visibility: e.target.value }))}
              className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded"
            >
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          </label>

          {status === 'uploading' || status === 'preparing' ? (
            <div>
              <div className="h-2 bg-bg rounded overflow-hidden">
                <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
              </div>
              <div className="text-xs text-muted mt-1">Uploading… {progress}%</div>
            </div>
          ) : null}
          {status === 'processing' ? (
            <div className="text-sm text-muted">Processing on the server. This typically takes 1–3× the video duration.</div>
          ) : null}
          {error ? <div className="text-sm text-accent">{error}</div> : null}

          <button
            disabled={!!status && status !== 'error'}
            onClick={start}
            className="w-full h-11 bg-accent rounded font-medium disabled:opacity-50"
          >
            {status === 'error' ? 'Retry' : 'Upload'}
          </button>
        </div>
      )}
    </div>
  );
}
