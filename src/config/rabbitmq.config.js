const amqp = require('amqplib');

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://localhost';
const EXCHANGE_NAME = 'characters_events';

let connection;
let channel;

// Lazily connect and cache the channel so callers don't reconnect on every call
async function getChannel() {
  if (channel) {
    return channel;
  }

  connection = await amqp.connect(RABBITMQ_URL);
  channel = await connection.createChannel();
  await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });

  connection.on('close', () => {
    connection = null;
    channel = null;
  });

  return channel;
}

// Publish an event for downstream consumers (e.g. created/updated/deleted)
async function publishEvent(routingKey, payload) {
  const ch = await getChannel();
  const message = Buffer.from(JSON.stringify(payload));

  ch.publish(EXCHANGE_NAME, routingKey, message, {
    contentType: 'application/json',
    persistent: true
  });
}

// Subscribe to events matching a routing pattern (e.g. 'characters.*')
async function subscribeToEvents(pattern, onMessage) {
  const ch = await getChannel();
  const { queue } = await ch.assertQueue('', { exclusive: true });

  await ch.bindQueue(queue, EXCHANGE_NAME, pattern);

  ch.consume(queue, (msg) => {
    if (!msg) {
      return;
    }

    const payload = JSON.parse(msg.content.toString());
    onMessage(msg.fields.routingKey, payload);
    ch.ack(msg);
  });
}

module.exports = {
  RABBITMQ_URL,
  EXCHANGE_NAME,
  getChannel,
  publishEvent,
  subscribeToEvents
};
