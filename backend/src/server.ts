import 'dotenv/config';
import { createServer } from 'node:http';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { Server, Socket } from 'socket.io';
import { z } from 'zod';
import {
  type Database,
  createId,
  hashPassword,
  initializeStore,
  privateUser,
  publicUser,
  readDatabase,
  verifyPassword,
  writeDatabase,
} from './store.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN ?? true,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

const port = Number(process.env.PORT ?? 4000);
const jwtSecret = process.env.JWT_SECRET ?? 'dev-only-secret';
const googleWebClientId = process.env.GOOGLE_WEB_CLIENT_ID;
const googleClient = new OAuth2Client(googleWebClientId);

app.use(cors({ origin: process.env.CORS_ORIGIN ?? true }));
// Profile photos are sent as data URIs by the mobile app. Allow the complete
// profile payload (up to six compressed photos) without rejecting it at the
// JSON parser, while still keeping a finite request-size limit.
app.use(express.json({ limit: '20mb' }));

const userSocketMap = new Map<string, Set<string>>();

type AuthRequest = Request & { user?: { id: string } };
type SocketWithUser = Socket & { user?: { id: string } };

const emitNotification = (userId: string, notification: Record<string, unknown>) => {
  io.to(userId).emit('notification', notification);
};

const persistNotification = (database: Awaited<ReturnType<typeof readDatabase>>, userId: string, notification: Record<string, unknown>) => {
  const saved = {
    id: createId(),
    userId,
    type: String(notification.type ?? 'general'),
    title: String(notification.title ?? 'Notification'),
    body: String(notification.body ?? ''),
    data: notification.data as Record<string, unknown> | undefined,
    read: false,
    createdAt: new Date().toISOString(),
  };
  database.notifications.push(saved);
  const userNotifications = database.notifications.filter(item => item.userId === userId);
  if (userNotifications.length > 500) {
    const remove = new Set(userNotifications.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, userNotifications.length - 500).map(item => item.id));
    database.notifications = database.notifications.filter(item => !remove.has(item.id));
  }
  return saved;
};

io.use((socket: SocketWithUser, next: (err?: Error) => void) => {
  const authHeader = socket.handshake.headers.authorization;
  const authToken = socket.handshake.auth?.token;
  const token = typeof authHeader === 'string'
    ? authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader
    : typeof authToken === 'string'
      ? authToken.startsWith('Bearer ') ? authToken.slice(7) : authToken
      : null;

  if (!token) {
    next(new Error('Missing authorization token'));
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret) as { sub: string };
    socket.user = { id: payload.sub };
    next();
  } catch {
    next(new Error('Invalid authorization token'));
  }
});

io.on('connection', (socket: SocketWithUser) => {
  const userId = socket.user?.id;

  if (!userId) {
    socket.disconnect(true);
    return;
  }

  const roomSockets = userSocketMap.get(userId) ?? new Set<string>();
  roomSockets.add(socket.id);
  userSocketMap.set(userId, roomSockets);
  socket.join(userId);

  socket.on('send_message', async (data: { receiverId?: string; content?: string }, acknowledge?: (response: { message?: unknown; error?: string }) => void) => {
    const receiverId = String(data?.receiverId ?? '');
    const content = String(data?.content ?? '').trim();
    const fail = (error: string) => {
      socket.emit('message_error', { error });
      acknowledge?.({ error });
    };

    if (!receiverId || !content) {
      fail('Receiver and content are required');
      return;
    }
    if (content.length > 2000) {
      fail('Message must be 2000 characters or fewer');
      return;
    }

    try {
      const database = await readDatabase();
      const sender = database.users.find(candidate => candidate.id === userId);
      const receiver = database.users.find(candidate => candidate.id === receiverId);
      const isAllowedConversation =
        database.matches.some(match =>
          (match.userAId === userId && match.userBId === receiverId) ||
          (match.userAId === receiverId && match.userBId === userId),
        ) || database.connections.some(connection =>
          connection.status === 'accepted' &&
          ((connection.userAId === userId && connection.userBId === receiverId) ||
            (connection.userAId === receiverId && connection.userBId === userId)),
        );

      if (!sender || !receiver) {
        fail('Receiver not found');
        return;
      }
      if (!isAllowedConversation) {
        fail('You can message only a match or accepted connection');
        return;
      }

      const message = {
        id: createId(),
        senderId: userId,
        receiverId,
        content,
        read: false,
        createdAt: new Date().toISOString(),
      };

      database.messages.push(message);
      const savedNotification = persistNotification(database, receiverId, {
        type: 'message',
        title: 'New message',
        body: `${sender.name} sent you a message`,
        data: { senderId: userId, receiverId },
      });
      await writeDatabase(database);

      io.to(receiverId).emit('message_received', { message });
      emitNotification(receiverId, savedNotification);
      socket.emit('message_sent', { message });
      acknowledge?.({ message });
    } catch (error) {
      console.error('Socket message send failed:', error);
      fail('Message could not be sent. Please try again.');
    }
  });

  socket.on('send_match_notification', async (data: { userId?: string; message?: string }) => {
    const targetUserId = String(data?.userId ?? '');
    const message = String(data?.message ?? 'You matched with someone new!');

    if (!targetUserId) {
      return;
    }

    const notification = {
      type: 'match',
      title: 'New match',
      body: message,
      data: { userId: targetUserId },
    };
    const database = await readDatabase();
    if (!database.users.some(user => user.id === targetUserId)) return;
    const savedNotification = persistNotification(database, targetUserId, notification);
    await writeDatabase(database);
    emitNotification(targetUserId, savedNotification);
  });

  socket.on('disconnect', () => {
    const sockets = userSocketMap.get(userId);
    if (!sockets) {
      return;
    }
    sockets.delete(socket.id);
    if (sockets.size === 0) {
      userSocketMap.delete(userId);
    } else {
      userSocketMap.set(userId, sockets);
    }
  });
});

const distanceMeters = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) => {
  const earthRadius = 6371000;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const isBlocked = (database: Database, firstUserId: string, secondUserId: string) =>
  database.blocks.some(block =>
    (block.blockerId === firstUserId && block.blockedId === secondUserId) ||
    (block.blockerId === secondUserId && block.blockedId === firstUserId),
  );

const evaluateProximity = (database: Database, changedUserId: string) => {
  const now = Date.now();
  const staleAfterMs = 90_000;
  database.presences = database.presences.filter(presence => now - new Date(presence.updatedAt).getTime() <= staleAfterMs);
  const presenceByUserId = new Map(database.presences.map(presence => [presence.userId, presence]));
  const queued: Array<{ userId: string; notification: ReturnType<typeof persistNotification> }> = [];
  const matches: Array<{ id: string; userAId: string; userBId: string; status: 'matched'; createdAt: string }> = [];

  for (const ring of database.rings) {
    if (ring.fromUserId !== changedUserId && ring.toUserId !== changedUserId) continue;
    if (isBlocked(database, ring.fromUserId, ring.toUserId)) continue;
    const fromPresence = presenceByUserId.get(ring.fromUserId);
    const toPresence = presenceByUserId.get(ring.toUserId);
    if (!fromPresence || !toPresence || fromPresence.accuracy > 20 || toPresence.accuracy > 20) continue;
    if (distanceMeters(fromPresence.latitude, fromPresence.longitude, toPresence.latitude, toPresence.longitude) > 10) continue;

    const mutualRing = database.rings.find(item => item.fromUserId === ring.toUserId && item.toUserId === ring.fromUserId);
    if (mutualRing) {
      if (database.shieldedUserIds.includes(ring.fromUserId) || database.shieldedUserIds.includes(ring.toUserId)) continue;
      let match = database.matches.find(item =>
        (item.userAId === ring.fromUserId && item.userBId === ring.toUserId) ||
        (item.userAId === ring.toUserId && item.userBId === ring.fromUserId),
      );
      if (!match) {
        match = { id: createId(), userAId: ring.fromUserId, userBId: ring.toUserId, status: 'matched', createdAt: new Date(now).toISOString() };
        database.matches.push(match);
        matches.push(match);
        for (const [userId, otherUserId] of [[ring.fromUserId, ring.toUserId], [ring.toUserId, ring.fromUserId]]) {
          const notification = persistNotification(database, userId, {
            type: 'match',
            title: 'Your Amorvi alarms matched',
            body: 'You both rang each other and are within 10 meters. You can now chat.',
            data: { matchId: match.id, otherUserId },
          });
          queued.push({ userId, notification });
        }
      }
      continue;
    }

    const recipientId = ring.toUserId;
    if (database.shieldedUserIds.includes(recipientId)) continue;
    const previousAlert = database.ringAlerts.find(alert => alert.ringId === ring.id && alert.recipientId === recipientId);
    if (previousAlert && now - new Date(previousAlert.lastSentAt).getTime() < 15 * 60_000) continue;
    if (previousAlert) previousAlert.lastSentAt = new Date(now).toISOString();
    else database.ringAlerts.push({ ringId: ring.id, recipientId, lastSentAt: new Date(now).toISOString() });

    const notification = persistNotification(database, recipientId, {
      type: 'proximity',
      title: 'Your Amorvi alarm rang',
      body: 'Someone who likes you is within 10 meters.',
      data: { radiusMeters: 10 },
    });
    queued.push({ userId: recipientId, notification });
  }

  return { queued, matches };
};

const presenceCleanupTimer = setInterval(() => {
  void (async () => {
    const database = await readDatabase();
    const cutoff = Date.now() - 90_000;
    const activePresences = database.presences.filter(item => new Date(item.updatedAt).getTime() > cutoff);
    if (activePresences.length !== database.presences.length) {
      database.presences = activePresences;
      await writeDatabase(database);
    }
  })().catch(error => console.warn('Could not expire old proximity locations:', error));
}, 60_000);
(presenceCleanupTimer as unknown as { unref?: () => void }).unref?.();

const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ error: 'Missing authorization token' });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret) as { sub: string };
    req.user = { id: payload.sub };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid authorization token' });
  }
};

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'amorvi-backend' });
});

app.post('/auth/register', async (req, res, next) => {
  try {
const body = z
  .object({
    email: z.string().trim().email(),
    password: z.string().min(8),
    name: z.string().trim().min(1),
    age: z.coerce.number().int().min(18),
    bio: z.string().trim().max(500).optional().default(''),
    interests: z.array(z.string().trim().min(1).max(50)).max(30).optional().default([]),
    goals: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
    city: z.string().trim().max(100).optional().default(''),
    jobTitle: z.string().trim().max(100).optional().default(''),
    education: z.string().trim().max(150).optional().default(''),
    dailyRoutine: z.string().trim().max(500).optional().default(''),
    additionalInfo: z.string().trim().max(500).optional().default(''),
  })
  .parse(req.body);


    const database = await readDatabase();
    const email = body.email.toLowerCase();

    if (database.users.some(user => user.email === email)) {
      res.status(409).json({ error: 'Email is already registered' });
      return;
    }

    const now = new Date().toISOString();
    const user = {
      id: createId(),
      email,
      passwordHash: hashPassword(body.password),
      googleId: null,
      name: body.name,
      age: body.age,
      bio: body.bio,
      interests: body.interests,
      goals: body.goals,
      latitude: null,
      longitude: null,
      images: [],
      city: body.city,
      jobTitle: body.jobTitle,
      education: body.education,
      dailyRoutine: body.dailyRoutine,
      additionalInfo: body.additionalInfo,
      createdAt: now,
      updatedAt: now,
    };

    database.users.push(user);
    await writeDatabase(database);

    const token = jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: '30d' });
    res.status(201).json({ token, user: privateUser(user) });
  } catch (error) {
    next(error);
  }
});

app.post('/auth/login', async (req, res, next) => {
  try {
    const body = z
      .object({
        email: z.string().trim().email(),
        password: z.string().min(1),
      })
      .parse(req.body);

    const database = await readDatabase();

    const user = database.users.find(
      candidate =>
        candidate.email.toLowerCase() === body.email.toLowerCase(),
    );

    if (
      !user ||
      !user.passwordHash ||
      !verifyPassword(body.password, user.passwordHash)
    ) {
      res.status(401).json({
        error: 'Invalid email or password',
      });
      return;
    }

    const token = jwt.sign(
      { sub: user.id },
      jwtSecret,
      { expiresIn: '30d' },
    );

    res.json({
      token,
      user: privateUser(user),
    });
  } catch (error) {
    next(error);
  }
});


app.post('/auth/google', async (req, res, next) => {
  try {
    if (!googleWebClientId) {
      res.status(500).json({ error: 'GOOGLE_WEB_CLIENT_ID is not configured' });
      return;
    }

    const body = z
      .object({
        idToken: z.string().min(1),
      })
      .parse(req.body);

    const ticket = await googleClient.verifyIdToken({
      idToken: body.idToken,
      audience: googleWebClientId,
    });
    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
      res.status(401).json({ error: 'Google account did not return a valid profile' });
      return;
    }

    const database = await readDatabase();
    const email = payload.email.toLowerCase();
    const now = new Date().toISOString();
    let user = database.users.find(
      candidate => candidate.googleId === payload.sub || candidate.email === email,
    );

    if (user) {
      user.googleId = payload.sub;
      user.name = user.name || payload.name || email.split('@')[0];
      user.images = user.images.length > 0 || !payload.picture ? user.images : [payload.picture];
      user.updatedAt = now;
    } else {
      user = {
        id: createId(),
        email,
        passwordHash: '',
        googleId: payload.sub,
        name: payload.name || email.split('@')[0],
        age: 18,
        bio: '',
        interests: [],
        goals: [],
        latitude: null,
        longitude: null,
        images: payload.picture ? [payload.picture] : [],
        createdAt: now,
        updatedAt: now,
      };
      database.users.push(user);
    }

    await writeDatabase(database);

    const token = jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: '30d' });
    res.json({ token, user: privateUser(user) });
  } catch (error) {
    next(error);
  }
});

app.get('/me', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const user = database.users.find(candidate => candidate.id === req.user!.id);

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({ user: privateUser(user) });
});

app.patch('/me/location', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracy: z.number().min(0).max(10_000).optional().default(100),
      })
      .parse(req.body);

    const database = await readDatabase();
    const user = database.users.find(candidate => candidate.id === req.user!.id);

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Keep coordinates only in the short-lived presence record, never on the profile.
    user.latitude = null;
    user.longitude = null;
    const userId = req.user!.id;
    if (database.presenceEnabledUserIds.includes(userId)) {
      const presence = database.presences.find(item => item.userId === userId);
      const nextPresence = {
        userId,
        latitude: body.latitude,
        longitude: body.longitude,
        accuracy: body.accuracy,
        updatedAt: new Date().toISOString(),
      };
      if (presence) Object.assign(presence, nextPresence);
      else database.presences.push(nextPresence);
    } else {
      database.presences = database.presences.filter(item => item.userId !== userId);
    }
    const proximityEvents = database.presenceEnabledUserIds.includes(userId)
      ? evaluateProximity(database, userId)
      : { queued: [], matches: [] };
    await writeDatabase(database);
    proximityEvents.queued.forEach(item => emitNotification(item.userId, item.notification));

    res.json({
      user: privateUser(user),
      matches: proximityEvents.matches.map(match => ({ id: match.id, createdAt: match.createdAt })),
      notifications: proximityEvents.queued
        .filter(item => item.userId === userId)
        .map(item => item.notification),
    });
  } catch (error) {
    next(error);
  }
});

app.patch('/me/profile', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().trim().min(1).optional(),
        age: z.coerce.number().int().min(18).optional(),
        bio: z.string().trim().optional(),
        interests: z.array(z.string()).optional(),
        goals: z.array(z.string()).optional(),
        images: z.array(z.string()).optional(),
        city: z.string().trim().max(100).optional(),
        jobTitle: z.string().trim().max(100).optional(),
        education: z.string().trim().max(150).optional(),
        dailyRoutine: z.string().trim().max(500).optional(),
        additionalInfo: z.string().trim().max(500).optional(),
      })
      .parse(req.body);

    const database = await readDatabase();
    const user = database.users.find(candidate => candidate.id === req.user!.id);

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (body.name) user.name = body.name;
    if (body.age) user.age = body.age;
    if (body.bio !== undefined) user.bio = body.bio;
    if (body.interests) user.interests = body.interests;
    if (body.goals) user.goals = body.goals;
    if (body.images) user.images = body.images;
    if (body.city !== undefined) user.city = body.city;
    if (body.jobTitle !== undefined) user.jobTitle = body.jobTitle;
    if (body.education !== undefined) user.education = body.education;
    if (body.dailyRoutine !== undefined) user.dailyRoutine = body.dailyRoutine;
    if (body.additionalInfo !== undefined) user.additionalInfo = body.additionalInfo;
    user.updatedAt = new Date().toISOString();

    await writeDatabase(database);

    res.json({ user: privateUser(user) });
  } catch (error) {
    next(error);
  }
});

app.patch('/me/password', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    }).parse(req.body);
    const database = await readDatabase();
    const user = database.users.find(candidate => candidate.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (!user.passwordHash || !verifyPassword(body.currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }
    user.passwordHash = hashPassword(body.newPassword);
    user.updatedAt = new Date().toISOString();
    await writeDatabase(database);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.patch('/me/email', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({
      currentPassword: z.string().min(1),
      newEmail: z.string().trim().email().max(254),
    }).parse(req.body);
    const database = await readDatabase();
    const user = database.users.find(candidate => candidate.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (!user.passwordHash || !verifyPassword(body.currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect or unavailable for this account' });
      return;
    }

    const newEmail = body.newEmail.toLowerCase();
    if (newEmail === user.email.toLowerCase()) {
      res.status(400).json({ error: 'This is already your email address' });
      return;
    }
    if (database.users.some(candidate => candidate.id !== user.id && candidate.email.toLowerCase() === newEmail)) {
      res.status(409).json({ error: 'Email is already registered' });
      return;
    }

    user.email = newEmail;
    user.updatedAt = new Date().toISOString();
    await writeDatabase(database);
    res.json({ user: privateUser(user) });
  } catch (error) {
    next(error);
  }
});

app.delete('/me', authenticate, async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const database = await readDatabase();
  const postIds = new Set(database.posts.filter(post => post.userId === userId).map(post => post.id));
  database.users = database.users.filter(user => user.id !== userId);
  database.posts = database.posts.filter(post => post.userId !== userId);
  database.postLikes = database.postLikes.filter(like => !postIds.has(like.postId) && like.userId !== userId);
  database.postComments = database.postComments.filter(comment => !postIds.has(comment.postId) && comment.userId !== userId);
  database.interested = database.interested.filter(item => item.userId !== userId && item.targetUserId !== userId);
  database.likes = database.likes.filter(like => like.userAId !== userId && like.userBId !== userId);
  database.matches = database.matches.filter(match => match.userAId !== userId && match.userBId !== userId);
  database.connections = database.connections.filter(connection => connection.userAId !== userId && connection.userBId !== userId);
  database.messages = database.messages.filter(message => message.senderId !== userId && message.receiverId !== userId);
  database.passes = database.passes.filter(pass => pass.userId !== userId && pass.targetUserId !== userId);
  database.rings = database.rings.filter(ring => ring.fromUserId !== userId && ring.toUserId !== userId);
  const remainingRingIds = new Set(database.rings.map(ring => ring.id));
  database.presences = database.presences.filter(presence => presence.userId !== userId);
  database.blocks = database.blocks.filter(block => block.blockerId !== userId && block.blockedId !== userId);
  database.shieldedUserIds = database.shieldedUserIds.filter(id => id !== userId);
  database.presenceEnabledUserIds = database.presenceEnabledUserIds.filter(id => id !== userId);
  database.ringAlerts = database.ringAlerts.filter(alert => alert.recipientId !== userId && remainingRingIds.has(alert.ringId));
  database.stories = database.stories.filter(story => story.userId !== userId);
  database.notifications = database.notifications.filter(notification => notification.userId !== userId);
  await writeDatabase(database);
  res.status(204).end();
});

app.get('/stories', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const now = Date.now();
  const active = database.stories.filter(story => new Date(story.expiresAt).getTime() > now);
  if (active.length !== database.stories.length) {
    database.stories = active;
    await writeDatabase(database);
  }
  const stories = database.stories
    .map(story => {
      const user = database.users.find(candidate => candidate.id === story.userId);
      if (!user) return null;
      const mediaType = story.mediaUrl.startsWith('data:video/') ? 'video' : 'image';
      return {
        ...story,
        mediaType,
        mediaUrl: mediaType === 'video' ? `/stories/${story.id}/media` : story.mediaUrl,
        user: publicUser(user),
      };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
  res.json({ stories });
});

app.get('/stories/:storyId/media', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const storyId = Array.isArray(req.params.storyId) ? req.params.storyId[0] : req.params.storyId;
  const story = database.stories.find(item => item.id === storyId && new Date(item.expiresAt).getTime() > Date.now());
  if (!story) return res.status(404).json({ error: 'Story not found' });

  const encodedMedia = /^data:(image|video)\/([a-z0-9.+-]+);base64,([\s\S]+)$/.exec(story.mediaUrl);
  if (!encodedMedia) return res.status(415).json({ error: 'Unsupported story media' });
  res.type(`${encodedMedia[1]}/${encodedMedia[2]}`).send(Buffer.from(encodedMedia[3], 'base64'));
});

app.post('/stories', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({
      mediaUrl: z.string().max(19_000_000).refine(
        value => /^data:(image|video)\/[a-z0-9.+-]+;base64,/.test(value),
        'Story media must be a base64 image or video',
      ),
      sticker: z.string().max(20).optional(),
    }).parse(req.body);
    const database = await readDatabase();
    const now = new Date();
    const story = {
      id: createId(),
      userId: req.user!.id,
      mediaUrl: body.mediaUrl,
      ...(body.sticker ? { sticker: body.sticker } : {}),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    };
    database.stories = database.stories.filter(item => new Date(item.expiresAt).getTime() > now.getTime());
    database.stories.push(story);
    await writeDatabase(database);
    res.status(201).json({ story: {
      id: story.id,
      userId: story.userId,
      mediaType: story.mediaUrl.startsWith('data:video/') ? 'video' : 'image',
      ...(story.sticker ? { sticker: story.sticker } : {}),
      createdAt: story.createdAt,
      expiresAt: story.expiresAt,
    } });
  } catch (error) {
    next(error);
  }
});

app.delete('/stories/:storyId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const index = database.stories.findIndex(story => story.id === req.params.storyId && story.userId === req.user!.id);
  if (index < 0) return res.status(404).json({ error: 'Story not found' });
  database.stories.splice(index, 1);
  await writeDatabase(database);
  res.status(204).end();
});

app.get('/notifications', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const userNotifications = database.notifications
    .filter(item => item.userId === req.user!.id);
  const notifications = userNotifications
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
  res.json({ notifications, unread: userNotifications.filter(item => !item.read).length });
});

app.patch('/notifications/read-all', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  database.notifications.forEach(item => { if (item.userId === req.user!.id) item.read = true; });
  await writeDatabase(database);
  res.status(204).end();
});

app.patch('/notifications/:notificationId/read', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const notification = database.notifications.find(item => item.id === req.params.notificationId && item.userId === req.user!.id);
  if (!notification) return res.status(404).json({ error: 'Notification not found' });
  notification.read = true;
  await writeDatabase(database);
  res.json({ notification });
});

app.post('/posts', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        images: z.array(z.string()).max(10).optional().default([]),
        caption: z.string().trim().min(1).max(500),
      })
      .parse(req.body);

    const database = await readDatabase();

    const post = {
      id: createId(),
      userId: req.user!.id,
      images: body.images,
      caption: body.caption,
      createdAt: new Date().toISOString(),
    };

    database.posts.push(post);
    await writeDatabase(database);

    res.status(201).json({ post });
  } catch (error) {
    next(error);
  }
});

app.patch('/posts/:postId', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        caption: z.string().trim().max(500),
      })
      .parse(req.body);

    const database = await readDatabase();
    const post = database.posts.find(p => p.id === req.params.postId);

    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }

    if (post.userId !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit your own posts' });
      return;
    }

    post.caption = body.caption;
    await writeDatabase(database);

    res.json({ post });
  } catch (error) {
    next(error);
  }
});

app.delete('/posts/:postId', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const database = await readDatabase();
    const postIndex = database.posts.findIndex(p => p.id === req.params.postId);

    if (postIndex === -1) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }

    const post = database.posts[postIndex];

    if (post.userId !== req.user!.id) {
      res.status(403).json({ error: 'You can only delete your own posts' });
      return;
    }

    database.posts.splice(postIndex, 1);
    database.postLikes = database.postLikes.filter(like => like.postId !== post.id);
    database.postComments = database.postComments.filter(comment => comment.postId !== post.id);

    await writeDatabase(database);

    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    next(error);
  }
});

app.get('/users/nearby', authenticate, async (req: AuthRequest, res) => {
  const radiusMeters = Number(req.query.radius ?? 5000);
  const database = await readDatabase();
  const currentUserId = req.user!.id;
  const now = Date.now();
  const currentUser = database.users.find(user => user.id === currentUserId);

  if (!currentUser) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const currentPresence = database.presences.find(presence => presence.userId === currentUserId && now - new Date(presence.updatedAt).getTime() <= 90_000);
  if (!database.presenceEnabledUserIds.includes(currentUserId) || !currentPresence) {
    res.status(400).json({ error: 'Enable proximity presence to discover people nearby' });
    return;
  }

  const nearby = database.presences
    .filter(
      presence =>
        presence.userId !== currentUserId &&
        now - new Date(presence.updatedAt).getTime() <= 90_000 &&
        !database.shieldedUserIds.includes(presence.userId) &&
        !isBlocked(database, currentUserId, presence.userId) &&
        !database.passes.some(pass =>
          (pass.userId === currentUserId && pass.targetUserId === presence.userId) ||
          (pass.userId === presence.userId && pass.targetUserId === currentUserId),
        ),
    )
    .flatMap(presence => {
      const user = database.users.find(candidate => candidate.id === presence.userId);
      if (!user) return [];
      return [{
      ...publicUser(user),
      distance: Math.round(
        distanceMeters(
          currentPresence.latitude,
          currentPresence.longitude,
          presence.latitude,
          presence.longitude,
        ),
      ),
      accuracy: Math.max(currentPresence.accuracy, presence.accuracy),
    }];})
    .filter(user => user.distance <= radiusMeters)
    .sort((a, b) => a.distance - b.distance);

  res.json({ users: nearby });
});

app.get('/matches', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const matches = database.matches
    .filter(match => match.userAId === req.user!.id || match.userBId === req.user!.id)
    .map(match => {
      const otherUserId = match.userAId === req.user!.id ? match.userBId : match.userAId;
      const otherUser = database.users.find(user => user.id === otherUserId);

      return otherUser
        ? {
            id: match.id,
            user: publicUser(otherUser),
            createdAt: match.createdAt,
          }
        : null;
    })
    .filter(Boolean);

  res.json({ matches });
});

app.post('/messages', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        receiverId: z.string().min(1),
        content: z.string().min(1).max(2000),
      })
      .parse(req.body);

    const database = await readDatabase();
    const receiver = database.users.find(user => user.id === body.receiverId);

    if (!receiver) {
      res.status(404).json({ error: 'Receiver not found' });
      return;
    }

    const isAllowedConversation =
      database.matches.some(match =>
        (match.userAId === req.user!.id && match.userBId === receiver.id) ||
        (match.userAId === receiver.id && match.userBId === req.user!.id),
      ) || database.connections.some(connection =>
        connection.status === 'accepted' &&
        ((connection.userAId === req.user!.id && connection.userBId === receiver.id) ||
          (connection.userAId === receiver.id && connection.userBId === req.user!.id)),
      );
    if (!isAllowedConversation) {
      res.status(403).json({ error: 'You can message only a match or accepted connection' });
      return;
    }

    const message = {
      id: createId(),
      senderId: req.user!.id,
      receiverId: body.receiverId,
      content: body.content,
      read: false,
      createdAt: new Date().toISOString(),
    };

    database.messages.push(message);
    const notification = {
      type: 'message',
      title: 'New message',
      body: `${database.users.find(candidate => candidate.id === req.user!.id)?.name ?? 'Someone'} sent you a message`,
      data: { senderId: req.user!.id, receiverId: receiver.id },
    };
    const savedNotification = persistNotification(database, receiver.id, notification);
    await writeDatabase(database);

    io.to(receiver.id).emit('message_received', { message });
    io.to(req.user!.id).emit('message_sent', { message });
    emitNotification(receiver.id, savedNotification);

    res.status(201).json({ message });
  } catch (error) {
    next(error);
  }
});

// Social feed and post interactions
app.get('/feed', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const posts = database.posts
    .filter(post => post.userId === req.user!.id)
    .map(post => {
      const author = database.users.find(user => user.id === post.userId);
      if (!author) return null;
      return {
        ...post,
        user: publicUser(author),
        likes: database.postLikes.filter(like => like.postId === post.id).length,
        comments: database.postComments.filter(comment => comment.postId === post.id).length,
        liked: database.postLikes.some(like => like.postId === post.id && like.userId === req.user!.id),
        interested: database.interested.some(item => item.userId === req.user!.id && item.targetUserId === post.userId),
      };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ posts });
});

app.post('/posts/:postId/like', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const post = database.posts.find(item => item.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const index = database.postLikes.findIndex(item => item.postId === post.id && item.userId === req.user!.id);
  let liked = false;
  if (index >= 0) database.postLikes.splice(index, 1);
  else {
    database.postLikes.push({ id: createId(), userId: req.user!.id, postId: post.id, createdAt: new Date().toISOString() });
    liked = true;
  }
  await writeDatabase(database);
  res.json({ liked, likes: database.postLikes.filter(item => item.postId === post.id).length });
});

app.post('/posts/:postId/comments', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ content: z.string().trim().min(1).max(500) }).parse(req.body);
    const database = await readDatabase();
    const postId = Array.isArray(req.params.postId) ? req.params.postId[0] : req.params.postId;
    if (!database.posts.some(item => item.id === postId)) return res.status(404).json({ error: 'Post not found' });
    const comment: { id: string; userId: string; postId: string; content: string; createdAt: string } = {
      id: createId(),
      userId: req.user!.id,
      postId,
      content: body.content,
      createdAt: new Date().toISOString(),
    };
    database.postComments.push(comment);
    await writeDatabase(database);
    res.status(201).json({ comment });
  } catch (error) { next(error); }
});

app.patch('/posts/:postId/comments/:commentId', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ content: z.string().trim().min(1).max(500) }).parse(req.body);
    const database = await readDatabase();
    const postId = Array.isArray(req.params.postId) ? req.params.postId[0] : req.params.postId;
    const commentId = Array.isArray(req.params.commentId) ? req.params.commentId[0] : req.params.commentId;
    const comment = database.postComments.find(item => item.id === commentId && item.postId === postId);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.userId !== req.user!.id) return res.status(403).json({ error: 'You can edit only your own comments' });

    comment.content = body.content;
    await writeDatabase(database);
    const user = database.users.find(item => item.id === comment.userId);
    res.json({ comment: { ...comment, ...(user ? { user: publicUser(user) } : {}) } });
  } catch (error) {
    next(error);
  }
});

app.delete('/posts/:postId/comments/:commentId', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const database = await readDatabase();
    const postId = Array.isArray(req.params.postId) ? req.params.postId[0] : req.params.postId;
    const commentId = Array.isArray(req.params.commentId) ? req.params.commentId[0] : req.params.commentId;
    const commentIndex = database.postComments.findIndex(item => item.id === commentId && item.postId === postId);
    if (commentIndex < 0) return res.status(404).json({ error: 'Comment not found' });

    if (database.postComments[commentIndex].userId !== req.user!.id) {
      return res.status(403).json({ error: 'You can delete only your own comments' });
    }

    database.postComments.splice(commentIndex, 1);
    await writeDatabase(database);
    return res.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.get('/posts/:postId/comments', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const postId = Array.isArray(req.params.postId) ? req.params.postId[0] : req.params.postId;
  if (!database.posts.some(item => item.id === postId)) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }
  const comments = database.postComments
    .filter(comment => comment.postId === postId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(comment => {
      const author = database.users.find(user => user.id === comment.userId);
      return author ? { ...comment, user: publicUser(author) } : null;
    })
    .filter(Boolean);
  res.json({ comments });
});

// Amorvi: saved profiles, likes/matches, and received likes
app.get('/interested', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const profiles = database.interested
    .filter(item => item.userId === req.user!.id)
    .map(item => database.users.find(user => user.id === item.targetUserId))
    .filter((user): user is NonNullable<typeof user> => Boolean(user))
    .map(publicUser);
  res.json({ profiles });
});

app.post('/interested/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const target = database.users.find(user => user.id === req.params.userId);
  if (!target || target.id === req.user!.id) return res.status(404).json({ error: 'Profile not found' });
  const existing = database.interested.find(item => item.userId === req.user!.id && item.targetUserId === target.id);
  if (!existing) database.interested.push({ id: createId(), userId: req.user!.id, targetUserId: target.id, createdAt: new Date().toISOString() });
  await writeDatabase(database);
  res.status(201).json({ profile: publicUser(target) });
});

app.delete('/interested/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  database.interested = database.interested.filter(item => !(item.userId === req.user!.id && item.targetUserId === req.params.userId));
  await writeDatabase(database);
  res.status(204).end();
});

app.get('/safety', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const userId = req.user!.id;
  res.json({
    shieldEnabled: database.shieldedUserIds.includes(userId),
    presenceEnabled: database.presenceEnabledUserIds.includes(userId),
    blockedUserIds: database.blocks.filter(block => block.blockerId === userId).map(block => block.blockedId),
  });
});

app.patch('/safety/shield', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ enabled: z.boolean() }).parse(req.body);
    const database = await readDatabase();
    const userId = req.user!.id;
    if (body.enabled && !database.shieldedUserIds.includes(userId)) database.shieldedUserIds.push(userId);
    if (!body.enabled) database.shieldedUserIds = database.shieldedUserIds.filter(id => id !== userId);
    const proximityEvents = body.enabled ? { queued: [], matches: [] } : evaluateProximity(database, userId);
    await writeDatabase(database);
    proximityEvents.queued.forEach(item => emitNotification(item.userId, item.notification));
    res.json({ shieldEnabled: body.enabled, matches: proximityEvents.matches.map(match => ({ id: match.id })) });
  } catch (error) { next(error); }
});

app.patch('/safety/presence', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ enabled: z.boolean() }).parse(req.body);
    const database = await readDatabase();
    const userId = req.user!.id;
    if (body.enabled && !database.presenceEnabledUserIds.includes(userId)) database.presenceEnabledUserIds.push(userId);
    if (!body.enabled) {
      database.presenceEnabledUserIds = database.presenceEnabledUserIds.filter(id => id !== userId);
      database.presences = database.presences.filter(item => item.userId !== userId);
      const user = database.users.find(item => item.id === userId);
      if (user) { user.latitude = null; user.longitude = null; }
    }
    await writeDatabase(database);
    res.json({ presenceEnabled: body.enabled });
  } catch (error) { next(error); }
});

app.get('/rings', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const rings = database.rings.filter(ring => ring.fromUserId === req.user!.id).map(ring => {
    const user = database.users.find(candidate => candidate.id === ring.toUserId);
    return user ? { id: ring.id, user: publicUser(user), createdAt: ring.createdAt } : null;
  }).filter(Boolean);
  res.json({ rings });
});

app.post('/rings/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const fromUserId = req.user!.id;
  const toUserId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const target = database.users.find(user => user.id === toUserId);
  if (!target || target.id === fromUserId) return res.status(404).json({ error: 'Profile not found' });
  if (isBlocked(database, fromUserId, toUserId)) return res.status(403).json({ error: 'This interaction is unavailable' });

  const ring = database.rings.find(item => item.fromUserId === fromUserId && item.toUserId === toUserId) ??
    { id: createId(), fromUserId, toUserId, createdAt: new Date().toISOString() };
  if (!database.rings.some(item => item.id === ring.id)) database.rings.push(ring);
  const proximityEvents = evaluateProximity(database, fromUserId);
  await writeDatabase(database);
  proximityEvents.queued.forEach(item => emitNotification(item.userId, item.notification));
  const match = database.matches.find(item =>
    (item.userAId === fromUserId && item.userBId === toUserId) ||
    (item.userAId === toUserId && item.userBId === fromUserId),
  );
  res.status(201).json({ ring: { id: ring.id, createdAt: ring.createdAt }, matched: Boolean(match), ...(match ? { match: { id: match.id } } : {}) });
});

app.delete('/rings/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const fromUserId = req.user!.id;
  const toUserId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const removedIds = new Set(database.rings.filter(ring => ring.fromUserId === fromUserId && ring.toUserId === toUserId).map(ring => ring.id));
  database.rings = database.rings.filter(ring => !removedIds.has(ring.id));
  database.ringAlerts = database.ringAlerts.filter(alert => !removedIds.has(alert.ringId));
  await writeDatabase(database);
  res.status(204).end();
});

app.get('/blocks', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const profiles = database.blocks.filter(block => block.blockerId === req.user!.id).map(block => {
    const user = database.users.find(candidate => candidate.id === block.blockedId);
    return user ? { ...publicUser(user), blockedAt: block.createdAt } : null;
  }).filter(Boolean);
  res.json({ profiles });
});

app.post('/blocks/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const blockerId = req.user!.id;
  const blockedId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  if (blockerId === blockedId || !database.users.some(user => user.id === blockedId)) return res.status(404).json({ error: 'Profile not found' });
  if (!database.blocks.some(block => block.blockerId === blockerId && block.blockedId === blockedId)) {
    database.blocks.push({ blockerId, blockedId, createdAt: new Date().toISOString() });
  }
  database.rings = database.rings.filter(ring => !((ring.fromUserId === blockerId && ring.toUserId === blockedId) || (ring.fromUserId === blockedId && ring.toUserId === blockerId)));
  const activeRingIds = new Set(database.rings.map(ring => ring.id));
  database.ringAlerts = database.ringAlerts.filter(alert => activeRingIds.has(alert.ringId));
  database.matches = database.matches.filter(match => !((match.userAId === blockerId && match.userBId === blockedId) || (match.userAId === blockedId && match.userBId === blockerId)));
  database.connections = database.connections.filter(connection => !((connection.userAId === blockerId && connection.userBId === blockedId) || (connection.userAId === blockedId && connection.userBId === blockerId)));
  database.likes = database.likes.filter(like => !((like.userAId === blockerId && like.userBId === blockedId) || (like.userAId === blockedId && like.userBId === blockerId)));
  await writeDatabase(database);
  res.status(201).json({ blocked: true });
});

app.delete('/blocks/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const blockedId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  database.blocks = database.blocks.filter(block => !(block.blockerId === req.user!.id && block.blockedId === blockedId));
  await writeDatabase(database);
  res.status(204).end();
});

app.post('/likes/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const target = database.users.find(user => user.id === req.params.userId);
  if (!target || target.id === req.user!.id) return res.status(404).json({ error: 'Profile not found' });
  const fromUserId = req.user!.id;
  if (isBlocked(database, fromUserId, target.id)) return res.status(403).json({ error: 'This interaction is unavailable' });
  if (!database.rings.some(item => item.fromUserId === fromUserId && item.toUserId === target.id)) {
    database.rings.push({ id: createId(), fromUserId, toUserId: target.id, createdAt: new Date().toISOString() });
  }
  const proximityEvents = evaluateProximity(database, fromUserId);
  await writeDatabase(database);
  proximityEvents.queued.forEach(item => emitNotification(item.userId, item.notification));
  const match = database.matches.find(item =>
    (item.userAId === fromUserId && item.userBId === target.id) ||
    (item.userAId === target.id && item.userBId === fromUserId),
  );
  res.status(201).json({ liked: true, match: Boolean(match), profile: publicUser(target) });
});

app.get('/likes/received', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const profiles = database.likes
    .filter(item => item.userBId === req.user!.id)
    .map(item => ({ profile: database.users.find(user => user.id === item.userAId), createdAt: item.createdAt }))
    .filter(item => item.profile)
    .map(item => ({ ...publicUser(item.profile!), likedAt: item.createdAt }));
  res.json({ profiles });
});

app.delete('/likes/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  database.likes = database.likes.filter(
    like => !(like.userAId === req.params.userId && like.userBId === req.user!.id),
  );
  await writeDatabase(database);
  res.status(204).end();
});

app.post('/passes/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const target = database.users.find(user => user.id === req.params.userId);
  if (!target || target.id === req.user!.id) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  if (!database.passes.some(pass => pass.userId === req.user!.id && pass.targetUserId === target.id)) {
    database.passes.push({
      id: createId(),
      userId: req.user!.id,
      targetUserId: target.id,
      createdAt: new Date().toISOString(),
    });
    await writeDatabase(database);
  }
  res.status(204).end();
});

// Connections and conversations
app.get('/connections', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const connections = database.connections
    .filter(item => item.status === 'accepted' && (item.userAId === req.user!.id || item.userBId === req.user!.id))
    .map(item => {
      const userId = item.userAId === req.user!.id ? item.userBId : item.userAId;
      const user = database.users.find(candidate => candidate.id === userId);
      return user ? { id: item.id, user: publicUser(user), createdAt: item.createdAt } : null;
    }).filter(Boolean);
  res.json({ connections });
});

app.post('/connections/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const target = database.users.find(user => user.id === req.params.userId);
  if (!target || target.id === req.user!.id) return res.status(404).json({ error: 'Profile not found' });
  let connection = database.connections.find(item => (item.userAId === req.user!.id && item.userBId === target.id) || (item.userAId === target.id && item.userBId === req.user!.id));
  if (!connection) {
    connection = { id: createId(), userAId: req.user!.id, userBId: target.id, status: 'accepted' as const, createdAt: new Date().toISOString() };
    database.connections.push(connection);
    const notification = {
      type: 'connection',
      title: 'New connection',
      body: `${database.users.find(candidate => candidate.id === req.user!.id)?.name ?? 'Someone'} accepted your connection`,
      data: { connectionId: connection.id, otherUserId: req.user!.id },
    };
    const savedNotification = persistNotification(database, target.id, notification);
    await writeDatabase(database);
    emitNotification(target.id, savedNotification);
  }
  res.status(201).json({ connection, user: publicUser(target) });
});

app.get('/conversations', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const peers = new Set<string>();
  database.matches.filter(item => item.userAId === req.user!.id || item.userBId === req.user!.id).forEach(item => peers.add(item.userAId === req.user!.id ? item.userBId : item.userAId));
  database.connections.filter(item => item.status === 'accepted' && (item.userAId === req.user!.id || item.userBId === req.user!.id)).forEach(item => peers.add(item.userAId === req.user!.id ? item.userBId : item.userAId));
  const conversations = [...peers].map(userId => {
    const user = database.users.find(item => item.id === userId)!;
    const messages = database.messages.filter(item => (item.senderId === req.user!.id && item.receiverId === userId) || (item.receiverId === req.user!.id && item.senderId === userId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latest = messages[0];
    return { user: publicUser(user), latestMessage: latest?.content ?? '', latestAt: latest?.createdAt ?? null, unread: messages.filter(item => item.receiverId === req.user!.id && !item.read).length };
  }).sort((a, b) => (b.latestAt ?? '').localeCompare(a.latestAt ?? ''));
  res.json({ conversations });
});

app.get('/messages/:userId', authenticate, async (req: AuthRequest, res) => {
  const database = await readDatabase();
  const messages = database.messages.filter(item => (item.senderId === req.user!.id && item.receiverId === req.params.userId) || (item.receiverId === req.user!.id && item.senderId === req.params.userId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  messages.forEach(item => { if (item.receiverId === req.user!.id) item.read = true; });
  await writeDatabase(database);
  res.json({ messages });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    (error as { type?: unknown }).type === 'entity.too.large'
  ) {
    res.status(413).json({ error: 'Request is too large. Use smaller photos and try again.' });
    return;
  }

  if (error instanceof z.ZodError) {
    res.status(400).json({
      error: error.issues[0]?.message ?? 'Invalid request',
      issues: error.issues,
    });
    return;
  }

  console.error('Unhandled API error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

initializeStore()
  .then(() => {
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`Amorvi backend running at http://localhost:${port}`);
    });
  })
  .catch(error => {
    console.error('Failed to initialize datastore:', error);
    process.exitCode = 1;
  });
