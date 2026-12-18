const { Op } = require('sequelize');
const { TodoItem } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// The signed-in person's own to-do list (identity = access control: always req.user.id).
const dto = (t) => ({ id: t.id, title: t.title, note: t.note, dueDate: t.due_date, done: Boolean(t.done_at), doneAt: t.done_at, createdAt: t.createdAt });

const listTodos = async (userId) => {
  const rows = await TodoItem.findAll({
    where: { user_id: userId, [Op.or]: [{ done_at: null }, { done_at: { [Op.gte]: new Date(Date.now() - 30 * 86400000) } }] }, // done: last 30 days
    order: [['done_at', 'ASC'], ['due_date', 'ASC'], ['id', 'ASC']],
    limit: 500,
  });
  return { todos: rows.map(dto) };
};

const clean = (d) => {
  const title = String(d.title ?? '').trim();
  if (!title) throw new ApiError(422, 'Write the task');
  return { title: title.slice(0, 200), note: d.note ? String(d.note).trim().slice(0, 2000) || null : null, due_date: d.dueDate || null };
};

const createTodo = async (userId, data) => dto(await TodoItem.create({ ...clean(data), user_id: userId }));

const findMine = async (userId, id) => {
  const t = await TodoItem.findOne({ where: { id, user_id: userId } });
  if (!t) throw new ApiError(404, 'Task not found');
  return t;
};

const updateTodo = async (userId, id, data) => {
  const t = await findMine(userId, id);
  const patch = {};
  if (data.title !== undefined || data.note !== undefined || data.dueDate !== undefined) {
    Object.assign(patch, clean({ title: data.title ?? t.title, note: data.note !== undefined ? data.note : t.note, dueDate: data.dueDate !== undefined ? data.dueDate : t.due_date }));
  }
  if (data.done !== undefined) patch.done_at = data.done ? (t.done_at ?? new Date()) : null;
  await t.update(patch);
  return dto(t);
};

const deleteTodo = async (userId, id) => {
  await (await findMine(userId, id)).destroy();
  return { ok: true };
};

module.exports = { listTodos, createTodo, updateTodo, deleteTodo };
