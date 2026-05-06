import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';

function timeAgo(d) {
  const sec = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (sec < 60) return `${Math.floor(sec)}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function CommentInput({ videoId, parentCommentId, onPosted, autoFocus }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="text-sm text-muted">
        <Link to="/login" className="underline">
          Sign in
        </Link>{' '}
        to comment.
      </div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/videos/${videoId}/comments`, {
        text: text.trim(),
        parentCommentId,
      });
      setText('');
      onPosted?.(data.comment);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-3 items-start">
      <div className="w-9 h-9 rounded-full bg-surface2 grid place-items-center text-sm shrink-0">
        {user.username[0]?.toUpperCase()}
      </div>
      <div className="flex-1">
        <input
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={parentCommentId ? 'Reply…' : 'Add a comment…'}
          className="w-full h-10 px-3 bg-bg border-b border-border focus:border-white focus:outline-none text-sm"
        />
        {text ? (
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setText('')} className="px-3 h-8 text-sm text-muted hover:text-white">
              Cancel
            </button>
            <button
              disabled={busy}
              type="submit"
              className="px-4 h-8 bg-accent rounded-full text-sm font-medium disabled:opacity-50"
            >
              {parentCommentId ? 'Reply' : 'Comment'}
            </button>
          </div>
        ) : null}
      </div>
    </form>
  );
}

function CommentItem({ videoId, comment, onDeleted }) {
  const { user } = useAuth();
  const [showReply, setShowReply] = useState(false);
  const [replies, setReplies] = useState(comment.replies || []);
  const [replyCount, setReplyCount] = useState(comment.replyCount || (comment.replies || []).length);
  const [expanded, setExpanded] = useState(false);
  const [likes, setLikes] = useState(comment.likeCount || 0);
  const [busy, setBusy] = useState(false);

  async function loadAllReplies() {
    if (expanded) return;
    setExpanded(true);
    const { data } = await api.get(`/videos/${videoId}/comments`, { params: { parentId: comment._id } });
    setReplies(data.items);
  }

  async function like() {
    setBusy(true);
    try {
      const { data } = await api.post(`/comments/${comment._id}/like`);
      setLikes(data.likeCount);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('Delete this comment?')) return;
    await api.delete(`/comments/${comment._id}`);
    onDeleted?.(comment._id);
  }

  const canDelete = user && (user.id === comment.userId || user.role === 'admin');

  return (
    <div className="flex gap-3">
      <Link to={`/c/${comment.username}`} className="w-9 h-9 rounded-full bg-surface2 grid place-items-center text-sm shrink-0">
        {comment.username?.[0]?.toUpperCase() || '?'}
      </Link>
      <div className="flex-1 min-w-0">
        <div className="text-sm">
          <Link to={`/c/${comment.username}`} className="font-medium hover:underline">
            @{comment.username}
          </Link>
          <span className="text-muted ml-2">{timeAgo(comment.createdAt)}</span>
        </div>
        <div className="mt-1 text-sm whitespace-pre-wrap">{comment.text}</div>

        <div className="mt-2 flex items-center gap-3 text-xs text-muted">
          <button onClick={like} disabled={busy || !user} className="inline-flex items-center gap-1 hover:text-white">
            👍 <span>{likes || ''}</span>
          </button>
          <button onClick={() => setShowReply((v) => !v)} className="hover:text-white">
            Reply
          </button>
          {canDelete ? (
            <button onClick={remove} className="hover:text-accent">
              Delete
            </button>
          ) : null}
        </div>

        {showReply ? (
          <div className="mt-3">
            <CommentInput
              videoId={videoId}
              parentCommentId={comment._id}
              autoFocus
              onPosted={(reply) => {
                setReplies((r) => [...r, reply]);
                setReplyCount((c) => c + 1);
                setShowReply(false);
              }}
            />
          </div>
        ) : null}

        {replyCount > 0 ? (
          <div className="mt-3 ml-4 border-l border-border pl-3 space-y-3">
            {!expanded && replies.length < replyCount ? (
              <button onClick={loadAllReplies} className="text-xs text-accent hover:underline">
                View all {replyCount} replies
              </button>
            ) : null}
            {replies.map((r) => (
              <CommentItem
                key={r._id}
                videoId={videoId}
                comment={r}
                onDeleted={(id) => setReplies((arr) => arr.filter((x) => x._id !== id))}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function CommentThread({ videoId, commentCount }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get(`/videos/${videoId}/comments`);
      setItems(data.items);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return (
    <section className="mt-8">
      <h3 className="font-semibold mb-4">{commentCount || items.length || 0} comments</h3>
      <div className="mb-6">
        <CommentInput videoId={videoId} onPosted={(c) => setItems((cur) => [{ ...c, replies: [], replyCount: 0 }, ...cur])} />
      </div>
      {loading && items.length === 0 ? (
        <div className="text-sm text-muted">Loading…</div>
      ) : items.length === 0 ? (
        <div className="text-sm text-muted">Be the first to comment.</div>
      ) : (
        <div className="space-y-6">
          {items.map((c) => (
            <CommentItem
              key={c._id}
              videoId={videoId}
              comment={c}
              onDeleted={(id) => setItems((arr) => arr.filter((x) => x._id !== id))}
            />
          ))}
        </div>
      )}
    </section>
  );
}
