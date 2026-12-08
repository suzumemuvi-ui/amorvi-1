import { createId, hashPassword, initializeStore, writeDatabase } from './store.js';

await initializeStore();

const now = new Date().toISOString();
const passwordHash = hashPassword('password123');

const emily = {
  id: createId(),
  email: 'emily@amorvi.test',
  passwordHash,
  googleId: null,
  name: 'Emily',
  age: 22,
  bio: 'Looking good!',
  interests: ['travel', 'coffee', 'music'],
  goals: ['dating', 'relationship'],
  latitude: null,
  longitude: null,
  images: ['https://picsum.photos/400/600?random=1'],
  createdAt: now,
  updatedAt: now,
};

const alex = {
  id: createId(),
  email: 'alex@amorvi.test',
  passwordHash,
  googleId: null,
  name: 'Alex',
  age: 23,
  bio: 'Adventure seeker',
  interests: ['travel', 'fitness', 'gaming'],
  goals: ['dating', 'networking'],
  latitude: null,
  longitude: null,
  images: ['https://picsum.photos/400/600?random=10'],
  createdAt: now,
  updatedAt: now,
};

const sara = {
  id: createId(),
  email: 'sara@amorvi.test',
  passwordHash,
  googleId: null,
  name: 'Sara',
  age: 24,
  bio: 'Coffee lover',
  interests: ['coffee', 'art', 'travel'],
  goals: ['friendship', 'dating'],
  latitude: null,
  longitude: null,
  images: ['https://picsum.photos/400/600?random=20'],
  createdAt: now,
  updatedAt: now,
};

await writeDatabase({
  users: [emily, alex, sara],
  posts: [
    {
      id: createId(),
      userId: alex.id,
      images: ['https://picsum.photos/800/1000?random=10'],
      caption: 'Adventure day near the river.',
      createdAt: now,
    },
    {
      id: createId(),
      userId: sara.id,
      images: ['https://picsum.photos/800/1000?random=20'],
      caption: 'Coffee and city lights.',
      createdAt: now,
    },
  ],
  postLikes: [],
  postComments: [],
  interested: [],
  likes: [],
  matches: [
    {
      id: createId(),
      userAId: emily.id,
      userBId: alex.id,
      status: 'matched',
      createdAt: now,
    },
  ],
  connections: [],
  messages: [
    {
      id: createId(),
      senderId: alex.id,
      receiverId: emily.id,
      content: 'Hey Emily! Pretty good, you?',
      read: false,
      createdAt: now,
    },
  ],
  passes: [],
  stories: [],
  notifications: [],
  rings: [],
  presences: [],
  blocks: [],
  shieldedUserIds: [],
  presenceEnabledUserIds: [],
  ringAlerts: [],
});

console.log('Seeded Amorvi backend.');
