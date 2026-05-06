import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import VideoPlayer from '../components/VideoPlayer/index.jsx';
import VideoCard from '../components/VideoCard.jsx';
import LikeButtons from '../components/LikeButtons.jsx';
import SubscribeButton from '../components/SubscribeButton.jsx';
import EmbedDialog from '../components/EmbedDialog.jsx';
import CommentThread from '../components/CommentThread.jsx';
import useLiveViewers from '../hooks/useLiveViewers.js';

function getOrCreateSessionId() {
  const KEY = 'vp_session_id';
  let s = localStorage.getItem(KEY);
  if (!s) {
    s = (crypto?.randomUUID?.() || `s_${Math.random().toString(36).slice(2)}`);
    localStorage.setItem(KEY, s);
  }
  return s;
}

export default function VideoPage() {
  const { id } = useParams();
  const [video, setVideo] = useState(null);
  const [related, setRelated] = useState([]);
  const [error, setError] = useState('');
  const [showEmbed, setShowEmbed] = useState(false);
  const [subState, setSubState] = useState({ subscribed: false, count: 0 });
  const viewSentRef = useRef(false);
  const liveViewers = useLiveViewers(video?.status === 'ready' ? id : null);

  useEffect(() => {
    setVideo(null);
    setError('');
    viewSentRef.current = false;
    let cancelled = false;
    let pollTimer;

    async function load() {
      try {
        const { data } = await api.get(`/videos/${id}`);
        if (cancelled) return;
        setVideo(data.video);
        if (data.video.status !== 'ready') {
          pollTimer = setTimeout(load, 3000);
        } else {
          // Fetch subscribe state for this channel.
          api
            .get(`/users/${data.video.owner.userId}/subscribe`)
            .then(({ data: r }) => setSubState((s) => ({ ...s, subscribed: r.subscribed })))
            .catch(() => {});
          api
            .get(`/users/${data.video.owner.username}`)
            .then(({ data: r }) => setSubState((s) => ({ ...s, count: r.channel.subscriberCount })))
            .catch(() => {});
        }
      } catch (e) {
        setError(e.response?.data?.error?.message || 'Could not load video');
      }
    }

    load();

    api
      .get('/videos/feed', { params: { limit: 12 } })
      .then(({ data }) => !cancelled && setRelated(data.items.filter((v) => v.id !== id)))
      .catch(() => {});

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [id]);

  // After 5s of watching, record a view.
  const onProgressTick = useCallback(
    ({ currentTime }) => {
      if (viewSentRef.current) return;
      if (currentTime < 5) return;
      viewSentRef.current = true;
      api
        .post(`/videos/${id}/views`, { sessionId: getOrCreateSessionId(), watchedDuration: Math.floor(currentTime) })
        .catch(() => {});
    },
    [id],
  );

  if (error) return <div className="p-8 text-accent">{error}</div>;
  if (!video) return <div className="p-8 text-muted">Loading…</div>;

  return (
    <div className="px-4 py-4 max-w-[1500px] mx-auto grid gap-6 lg:grid-cols-[1fr_360px]">
      <div>
        <div className="rounded-2xl overflow-hidden border border-border bg-black">
          {video.status === 'ready' && video.hlsManifestUrl ? (
            <VideoPlayer
              src={video.hlsManifestUrl}
              poster={video.thumbnailUrl}
              thumbnails={video.thumbnails}
              onProgressTick={onProgressTick}
            />
          ) : (
            <div className="aspect-video flex items-center justify-center text-muted">
              {video.status === 'failed' ? 'Transcode failed.' : 'Processing video…'}
            </div>
          )}
        </div>

        <h1 className="text-xl font-semibold mt-4">{video.title}</h1>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Link to={`/c/${video.owner.username}`} className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-surface grid place-items-center">
              {video.owner.username?.[0]?.toUpperCase()}
            </div>
            <div>
              <div className="font-medium">{video.owner.username}</div>
              <div className="text-xs text-muted">{subState.count} subscribers</div>
            </div>
          </Link>

          <SubscribeButton
            channelId={video.owner.userId}
            isSubscribed={subState.subscribed}
            subscriberCount={subState.count}
            onChange={({ subscribed, subscriberCount }) =>
              setSubState({ subscribed, count: subscriberCount })
            }
          />

          <div className="ml-auto flex items-center gap-3">
            <LikeButtons videoId={video.id} initialLikes={video.likeCount} initialDislikes={video.dislikeCount} />
            <button
              onClick={() => setShowEmbed(true)}
              className="h-9 px-4 rounded-full bg-surface border border-border text-sm hover:bg-surface2"
            >
              Share / Embed
            </button>
          </div>
        </div>

        <div className="mt-4 p-4 bg-surface rounded-xl text-sm">
          <div className="text-muted text-xs mb-1">
            {video.viewCount} views · {video.publishedAt ? new Date(video.publishedAt).toLocaleDateString() : ''}
            {liveViewers > 0 ? (
              <span className="ml-2 inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                {liveViewers} watching now
              </span>
            ) : null}
          </div>
          {video.description ? <div className="whitespace-pre-wrap">{video.description}</div> : null}
          {video.tags?.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {video.tags.map((t) => (
                <span key={t} className="px-2 py-0.5 bg-bg border border-border rounded text-xs">
                  #{t}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <CommentThread videoId={video.id} commentCount={video.commentCount} />
      </div>

      <aside>
        <h3 className="text-sm font-semibold text-muted mb-3">Up next</h3>
        <div className="space-y-3">
          {related.slice(0, 8).map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      </aside>

      {showEmbed ? <EmbedDialog videoId={video.id} onClose={() => setShowEmbed(false)} /> : null}
    </div>
  );
}
