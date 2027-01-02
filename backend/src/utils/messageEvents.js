// Something happened that parents or staff are told about (a child absent, a challan made ...).
// `tell('absent', registerId)` prepares the messages a moment later, outside the request: it never
// slows the answer down and an error here never breaks what was saved. Call it AFTER the save is
// finished (after the transaction), never inside one. See modules/messages.
const tell = (event, ...args) => {
  setImmediate(async () => {
    try {
      const events = require('../modules/messages/services/events.service');
      await events[event](...args);
    } catch (err) {
      console.error(`[messages] ${event}: ${err.message}`);
    }
  });
};

module.exports = { tell };
