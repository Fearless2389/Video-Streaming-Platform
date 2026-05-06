import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import VideoCard from '../components/VideoCard.jsx';
import SubscribeButton from '../components/SubscribeButton.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

export default function ChannelPage() {
  const { username } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api
      .get(`/users/${username}`)
      .then(({ data }) => setData(data))
      .catch((e) => setError(e.response?.data?.error?.message || 'Channel not found'));
  }, [username]);

  if (error) return <div className="p-8 text-accent">{error}</div>;
  if (!data) return <div className="px-4 py-8 max-w-7xl mx-auto"><GridSkeleton /></div>;

  const { channel, subscribed, videos } = data;
  const isSelf = user?.id === channel.id;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="h-32 sm:h-48 bg-gradient-to-r from-surface to-surface2" />

      <div className="px-4 -mt-12 flex items-end gap-6">
        <div className="w-24 h-24 rounded-full bg-surface2 border-4 border-bg grid place-items-center text-3xl">
          {channel.username[0]?.toUpperCase()}
        </div>
        <div className="flex-1 pt-12">
          <h1 className="text-2xl font-bold">{channel.channelName || channel.username}</h1>
          <div className="text-sm text-muted">@{channel.username} · {channel.subscriberCount} subscribers</div>
          {channel.channelDescription ? (
            <p className="mt-2 text-sm max-w-2xl whitespace-pre-wrap">{channel.channelDescription}</p>
          ) : null}
        </div>
        {!isSelf ? (
          <div className="pt-12">
            <SubscribeButton channelId={channel.id} isSubscribed={subscribed} subscriberCount={channel.subscriberCount} />
          </div>
        ) : null}
      </div>

      <div className="px-4 mt-10">
        <h2 className="text-lg font-semibold mb-4">Videos</h2>
        {videos.length === 0 ? (
          <div className="text-muted">No videos yet.</div>
        ) : (
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {videos.map((v) => (
              <VideoCard
                key={v.id}
                video={{ ...v, owner: { username: channel.username } }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
