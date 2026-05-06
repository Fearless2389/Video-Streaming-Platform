import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import VideoCard from '../components/VideoCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';

export default function LandingPage() {
  const [trending, setTrending] = useState(null);

  useEffect(() => {
    api
      .get('/videos/feed', { params: { sort: 'trending', limit: 8 } })
      .then(({ data }) => setTrending(data.items))
      .catch(() => setTrending([]));
  }, []);

  return (
    <div className="px-4 py-8 max-w-7xl mx-auto">
      <section className="text-center py-16">
        <h1 className="text-4xl sm:text-6xl font-bold tracking-tight">
          Watch. Upload. <span className="text-accent">Stream.</span>
        </h1>
        <p className="mt-4 text-muted max-w-xl mx-auto">
          A fast, adaptive-bitrate video platform. Upload an MP4 and we transcode to HLS at four resolutions for
          smooth playback on any connection.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/feed" className="px-5 h-11 inline-flex items-center rounded-full bg-accent font-medium">
            Browse feed
          </Link>
          <Link
            to="/register"
            className="px-5 h-11 inline-flex items-center rounded-full bg-surface border border-border font-medium"
          >
            Sign up free
          </Link>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">Trending now</h2>
        {trending === null ? (
          <GridSkeleton />
        ) : trending.length === 0 ? (
          <div className="text-muted">No videos yet — be the first to upload.</div>
        ) : (
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {trending.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
