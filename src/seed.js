import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './models/User.js';
import Note from './models/Note.js';
import Post from './models/Post.js';

await mongoose.connect(process.env.MONGO_URI);

// index গুলো Atlas এ নিশ্চিতভাবে তৈরি করা
await Promise.all([User.syncIndexes(), Note.syncIndexes(), Post.syncIndexes()]);

// পুরোনো ডেটা মুছে নতুন করে বসানো (শুধু ডেভেলপমেন্টের জন্য)
await Promise.all([User.deleteMany({}), Note.deleteMany({}), Post.deleteMany({})]);

const password = await bcrypt.hash('Password123', 10);

const [admin, rahim, karim, salma] = await User.insertMany([
  { name: 'Admin', email: 'admin@example.com', password, role: 'admin', interests: ['reading', 'coding'] },
  { name: 'Rahim', email: 'rahim@example.com', password, interests: ['chess', 'reading'] },
  { name: 'Karim', email: 'karim@example.com', password, interests: ['chess', 'football'] },
  { name: 'Salma', email: 'salma@example.com', password, interests: ['coding', 'music', 'reading'] },
]);

const people = [admin, rahim, karim, salma];

await Note.insertMany(
  people.flatMap((u) => [
    { title: `${u.name}'s first note`, content: 'Hello world', owner: u._id },
    { title: `${u.name}'s todo`, content: 'Finish the task', owner: u._id },
  ])
);

await Post.insertMany(
  [rahim, karim, salma].flatMap((u) => [
    { title: `${u.name}'s post one`, body: 'Some content', author: u._id },
    { title: `${u.name}'s post two`, body: 'More content', author: u._id },
  ])
);

console.log('Seed done');
console.log('Admin login: admin@example.com / Password123');
console.log('User login:  rahim@example.com / Password123');

await mongoose.disconnect();