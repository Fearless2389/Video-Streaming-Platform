import React, { useState } from 'react';

const EMBED_HOST = import.meta.env.VITE_EMBED_HOST || 'http://localhost:8081';

export default function EmbedDialog({ videoId, onClose }) {
  const url = `${EMBED_HOST}/v/${videoId}`;
  const iframe = `<iframe src="${url}" width="640" height="360" allow="autoplay; fullscreen" allowfullscreen frameborder="0"></iframe>`;
  const [copied, setCopied] = useState('');

  function copy(text, label) {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 1500);
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-surface border border-border rounded-2xl max-w-xl w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Share / Embed</h2>
          <button onClick={onClose} className="text-muted hover:text-white">
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm">
          <div>
            <div className="text-muted mb-1">Direct link (JSP-rendered embed page)</div>
            <div className="flex gap-2">
              <input readOnly value={url} className="flex-1 h-10 px-3 bg-bg border border-border rounded font-mono text-xs" />
              <button onClick={() => copy(url, 'link')} className="px-3 h-10 bg-accent rounded text-sm font-medium">
                {copied === 'link' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div>
            <div className="text-muted mb-1">Iframe snippet</div>
            <textarea
              readOnly
              value={iframe}
              rows={3}
              className="w-full px-3 py-2 bg-bg border border-border rounded font-mono text-xs"
            />
            <button onClick={() => copy(iframe, 'iframe')} className="mt-2 px-3 h-9 bg-accent rounded text-sm font-medium">
              {copied === 'iframe' ? 'Copied' : 'Copy iframe'}
            </button>
          </div>

          <div className="text-xs text-muted">
            The embed is served by Apache Tomcat / JSP — see <code className="bg-bg px-1 rounded">embed/</code> in the repo.
          </div>
        </div>
      </div>
    </div>
  );
}
