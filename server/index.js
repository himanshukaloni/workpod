import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User, Community, Task } from './models.js';

const { MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, CLIENT_URL, PORT = 5000 } = process.env;

const app = express();
app.use(cors({ origin: CLIENT_URL?.replace(/\/$/, '') }), express.json());

let ready;
async function setup() {
  const missing = ['MONGO_URI', 'JWT_SECRET'].filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing env: ${missing.join(', ')}`);
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  if (ADMIN_EMAIL && ADMIN_PASSWORD && !(await User.exists({ isAdmin: true })))
    await User.create({ name: 'Super admin', email: ADMIN_EMAIL.toLowerCase(), password: await bcrypt.hash(ADMIN_PASSWORD, 10), isAdmin: true });
}
app.use(async (req, res, next) => {
  try {
    await (ready ??= setup());
    next();
  } catch (err) {
    ready = undefined;
    console.error(err);
    res.status(500).json({ message: err.message.startsWith('Missing env') ? err.message : 'Database connection failed. Check the server logs.' });
  }
});
app.get('/', (req, res) => res.json({ ok: true }));

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const text = (v, label) => (typeof v === 'string' && v.trim()) || fail(400, `${label} is required`);
const same = (a, b) => String(a) === String(b);
const has = (list, id) => list.some((x) => same(x, id));
const session = (u) => ({
  token: jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '7d' }),
  user: { _id: u.id, name: u.name, email: u.email, isAdmin: u.isAdmin },
});

app.post('/api/register', async (req, res) => {
  const email = text(req.body.email, 'Email').toLowerCase();
  const password = text(req.body.password, 'Password');
  if (password.length < 8) fail(400, 'Password needs at least 8 characters');
  if (await User.exists({ email })) fail(409, 'That email is already registered');
  const user = await User.create({ name: text(req.body.name, 'Name'), email, password: await bcrypt.hash(password, 10) });
  res.json(session(user));
});
app.post('/api/login', async (req, res) => {
  const user = await User.findOne({ email: text(req.body.email, 'Email').toLowerCase() }).select('+password');
  if (!user || !(await bcrypt.compare(text(req.body.password, 'Password'), user.password))) fail(401, 'Wrong email or password');
  res.json(session(user));
});

app.use('/api', async (req, res, next) => {
  try { req.user = await User.findById(jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET).id); } catch {}
  if (!req.user) fail(401, 'Please log in again');
  next();
});

const admin = (req) => req.user.isAdmin || fail(403, 'Super admin only');
const load = async (id) => (await Community.findById(id)) || fail(404, 'Community not found');
const leads = (req, c) => req.user.isAdmin || same(c.leader, req.user.id);
const inside = (req, c) => c.status === 'approved' && (leads(req, c) || has(c.members, req.user.id));

app.get('/api/me', (req, res) => res.json(session(req.user).user));

app.get('/api/communities', async (req, res) => {
  const all = await Community.find().populate('leader', 'name').populate('requests', 'name email');
  res.json(all.filter((c) => c.status === 'approved' || req.user.isAdmin || same(c.leader?._id, req.user.id)).map((c) => {
    const lead = req.user.isAdmin || same(c.leader?._id, req.user.id);
    return {
      _id: c.id, name: c.name, status: c.status, leader: c.leader, count: c.members.length,
      lead, member: lead || has(c.members, req.user.id),
      asked: c.requests.some((u) => same(u._id, req.user.id)),
      requests: lead ? c.requests : [],
    };
  }));
});
app.post('/api/communities', async (req, res) => {
  await Community.create({ name: text(req.body.name, 'Name'), leader: req.user.id, members: [req.user.id], status: req.user.isAdmin ? 'approved' : 'pending' });
  res.json({ ok: true });
});
app.patch('/api/communities/:id', async (req, res) => {
  admin(req);
  const c = await load(req.params.id);
  if (req.body.approve) c.status = 'approved';
  if (req.body.name) c.name = text(req.body.name, 'Name');
  if (req.body.leader) {
    const u = (await User.findById(req.body.leader)) || fail(404, 'User not found');
    c.leader = u._id;
    c.members.addToSet(u._id);
  }
  await c.save();
  res.json({ ok: true });
});
app.delete('/api/communities/:id', async (req, res) => {
  admin(req);
  await Task.deleteMany({ community: req.params.id });
  await Community.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});
app.post('/api/communities/:id/join', async (req, res) => {
  const c = await load(req.params.id);
  if (c.status !== 'approved') fail(400, 'This community is not approved yet');
  if (!has(c.members, req.user.id)) c.requests.addToSet(req.user._id);
  await c.save();
  res.json({ ok: true });
});
app.post('/api/communities/:id/requests/:userId', async (req, res) => {
  const c = await load(req.params.id);
  if (!leads(req, c)) fail(403, 'Only the leader can do this');
  if (!has(c.requests, req.params.userId)) fail(404, 'Request not found');
  if (req.body.accept) c.members.addToSet(req.params.userId);
  c.requests.pull(req.params.userId);
  await c.save();
  res.json({ ok: true });
});

app.get('/api/communities/:id/board', async (req, res) => {
  const c = await load(req.params.id);
  if (!inside(req, c)) fail(403, 'Join this community to see its board');
  await c.populate('members', 'name email');
  const tasks = await Task.find({ community: c.id }).populate('assignee', 'name email').sort('-createdAt');
  res.json({ name: c.name, lead: leads(req, c), leader: c.leader, members: c.members, tasks });
});
app.post('/api/communities/:id/tasks', async (req, res) => {
  const c = await load(req.params.id);
  if (!inside(req, c) || !leads(req, c)) fail(403, 'Only the leader can assign work');
  if (!has(c.members, req.body.assignee)) fail(400, 'Choose a member of this community');
  await Task.create({ community: c.id, assignee: req.body.assignee, title: text(req.body.title, 'Task'), detail: String(req.body.detail ?? '') });
  res.json({ ok: true });
});
app.delete('/api/communities/:id/members/:userId', async (req, res) => {
  const c = await load(req.params.id);
  if (!leads(req, c)) fail(403, 'Only the leader can do this');
  if (same(c.leader, req.params.userId)) fail(400, 'Choose a new leader first');
  c.members.pull(req.params.userId);
  await c.save();
  await Task.deleteMany({ community: c.id, assignee: req.params.userId });
  res.json({ ok: true });
});

const loadTask = async (id) => {
  const task = (await Task.findById(id)) || fail(404, 'Task not found');
  return { task, c: await load(task.community) };
};
app.patch('/api/tasks/:id', async (req, res) => {
  const { task, c } = await loadTask(req.params.id);
  const lead = inside(req, c) && leads(req, c);
  if (!lead && !(inside(req, c) && same(task.assignee, req.user.id))) fail(403, 'This task is not yours to move');
  if (req.body.status) task.status = req.body.status;
  if (lead) {
    if (req.body.title) task.title = text(req.body.title, 'Task');
    if (typeof req.body.detail === 'string') task.detail = req.body.detail;
    if (req.body.assignee) task.assignee = has(c.members, req.body.assignee) ? req.body.assignee : fail(400, 'Not a member');
  }
  await task.save();
  res.json({ ok: true });
});
app.delete('/api/tasks/:id', async (req, res) => {
  const { task, c } = await loadTask(req.params.id);
  if (!leads(req, c)) fail(403, 'Only the leader can delete tasks');
  await task.deleteOne();
  res.json({ ok: true });
});

app.get('/api/users', async (req, res) => { admin(req); res.json(await User.find()); });
app.patch('/api/users/:id', async (req, res) => {
  admin(req);
  if (same(req.params.id, req.user.id)) fail(400, 'You cannot change your own role');
  await User.findByIdAndUpdate(req.params.id, { isAdmin: !!req.body.isAdmin });
  res.json({ ok: true });
});
app.delete('/api/users/:id', async (req, res) => {
  admin(req);
  const { id } = req.params;
  if (same(id, req.user.id)) fail(400, 'You cannot delete yourself');
  await User.findByIdAndDelete(id);
  await Community.updateMany({ leader: id }, { leader: req.user.id, $addToSet: { members: req.user.id } });
  await Community.updateMany({}, { $pull: { members: id, requests: id } });
  await Task.deleteMany({ assignee: id });
  res.json({ ok: true });
});

app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.status ? err.message : 'Something went wrong' }));

if (!process.env.VERCEL) app.listen(PORT, () => console.log(`API on ${PORT}`));
export default app;