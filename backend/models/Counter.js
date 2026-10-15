const mongoose = require('mongoose');

/** Atomic named sequences (support ticket numbers...). One document per sequence. */
const counterSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

counterSchema.statics.next = async function next(name) {
  const doc = await this.findOneAndUpdate({ name }, { $inc: { seq: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true });
  return doc.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
