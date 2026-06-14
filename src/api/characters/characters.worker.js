const { subscribeToEvents } = require('../../config/rabbitmq.config');

// Listens for character lifecycle events published by characters.router.js
function startCharactersWorker() {
  subscribeToEvents('characters.*', (routingKey, character) => {
    console.log(`[characters.worker] ${routingKey}:`, character);
  }).catch((err) => {
    console.error('Failed to start characters worker:', err.message);
  });
}

module.exports = { startCharactersWorker };
