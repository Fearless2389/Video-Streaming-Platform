'use strict';

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../utils/logger');

let _io;

function attachIo(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: [env.webOrigin, env.embedOrigin], credentials: true },
    transports: ['websocket', 'polling'],
  });

  // -------- /views --------
  // Anonymous-friendly. Clients call socket.emit('watch:start' | 'watch:stop', videoId)
  // and the server broadcasts the room size to that room.
  const viewsNs = io.of('/views');
  viewsNs.on('connection', (socket) => {
    socket.on('watch:start', (videoId) => {
      if (typeof videoId !== 'string' || videoId.length > 64) return;
      const room = `video:${videoId}`;
      socket.join(room);
      const count = viewsNs.adapter.rooms.get(room)?.size || 0;
      viewsNs.to(room).emit('viewers', { videoId, count });
    });

    socket.on('watch:stop', (videoId) => {
      if (typeof videoId !== 'string') return;
      const room = `video:${videoId}`;
      socket.leave(room);
      const count = viewsNs.adapter.rooms.get(room)?.size || 0;
      viewsNs.to(room).emit('viewers', { videoId, count });
    });

    socket.on('disconnecting', () => {
      const rooms = [...socket.rooms];
      // Defer the broadcast: socket.io removes the socket from its rooms
      // *after* this handler returns. setImmediate gives an accurate count.
      setImmediate(() => {
        for (const room of rooms) {
          if (room.startsWith('video:')) {
            const count = viewsNs.adapter.rooms.get(room)?.size || 0;
            viewsNs.to(room).emit('viewers', { videoId: room.slice(6), count });
          }
        }
      });
    });
  });

  // -------- /notifications --------
  // Auth-required. Client connects with auth.token = <accessToken>.
  // Each user is auto-joined to room `user:${userId}` so we can fan out per-user pushes.
  const notifsNs = io.of('/notifications');
  notifsNs.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('unauthorized'));
    try {
      const payload = jwt.verify(token, env.jwt.accessSecret);
      socket.userId = payload.sub;
      socket.role = payload.role;
      next();
    } catch (_e) {
      next(new Error('token_invalid'));
    }
  });
  notifsNs.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);
    logger.debug({ userId: socket.userId, sid: socket.id }, 'notif client connected');
  });

  _io = io;
  return io;
}

function getIo() {
  return _io;
}

function emitToUser(userId, event, payload) {
  if (!_io || !userId) return;
  _io.of('/notifications').to(`user:${userId.toString()}`).emit(event, payload);
}

function emitNewVideo(subscriberIds, videoPayload) {
  if (!_io) return;
  for (const id of subscriberIds) emitToUser(id, 'new-video', videoPayload);
}

module.exports = { attachIo, getIo, emitToUser, emitNewVideo };
