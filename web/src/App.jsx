import React from 'react';
import { Route, Routes } from 'react-router-dom';
import Header from './components/Header.jsx';
import LandingPage from './pages/LandingPage.jsx';
import FeedPage from './pages/FeedPage.jsx';
import LoginPage from './pages/Auth/LoginPage.jsx';
import RegisterPage from './pages/Auth/RegisterPage.jsx';
import UploadPage from './pages/UploadPage.jsx';
import VideoPage from './pages/VideoPage.jsx';
import ChannelPage from './pages/ChannelPage.jsx';
import SearchResultsPage from './pages/SearchResultsPage.jsx';
import CreatorStudio from './pages/CreatorStudio/index.jsx';
import StudioDashboard from './pages/CreatorStudio/Dashboard.jsx';
import StudioVideos from './pages/CreatorStudio/Videos.jsx';
import StudioAnalytics from './pages/CreatorStudio/Analytics.jsx';
import RequireAuth from './auth/RequireAuth.jsx';

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/watch/:id" element={<VideoPage />} />
          <Route path="/c/:username" element={<ChannelPage />} />
          <Route path="/search" element={<SearchResultsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/upload"
            element={
              <RequireAuth>
                <UploadPage />
              </RequireAuth>
            }
          />
          <Route
            path="/studio"
            element={
              <RequireAuth>
                <CreatorStudio />
              </RequireAuth>
            }
          >
            <Route index element={<StudioDashboard />} />
            <Route path="videos" element={<StudioVideos />} />
            <Route path="analytics" element={<StudioAnalytics />} />
          </Route>
          <Route path="*" element={<div className="p-8 text-muted">Not found.</div>} />
        </Routes>
      </main>
    </div>
  );
}
