import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (to) => ({ type: Schema.Types.ObjectId, ref: to });

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  isAdmin: { type: Boolean, default: false },
}));
export const Community = model('Community', new Schema({
  name: { type: String, required: true },
  leader: ref('User'),
  status: { type: String, enum: ['pending', 'approved'], default: 'pending' },
  members: [ref('User')],
  requests: [ref('User')],
}));
export const Task = model('Task', new Schema({
  community: ref('Community'),
  assignee: ref('User'),
  title: { type: String, required: true },
  detail: String,
  status: { type: String, enum: ['assigned', 'working', 'done'], default: 'assigned' },
}, { timestamps: true }));
