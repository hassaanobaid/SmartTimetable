const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const net = require('node:net');
const { attachFaqServer, FAQS, FALLBACK_ANSWER, findFaqAnswer } = require('../faq-server');

function encodeClientFrame(value) {
  const payload = Buffer.from(JSON.stringify(value));
  const mask = crypto.randomBytes(4);
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, 0x80 | payload.length]);
  } else {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
  }
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
  return Buffer.concat([header, mask, masked]);
}

function receiveServerFrame(socket) {
  return new Promise((resolve, reject) => {
    let data = Buffer.alloc(0);
    const onData = (chunk) => {
      data = Buffer.concat([data, chunk]);
      const headerLength = data[1] & 0x7f;
      const offset = headerLength === 126 ? 4 : 2;
      const length = headerLength === 126 ? data.readUInt16BE(2) : headerLength;
      if (data.length < offset + length) return;
      socket.off('data', onData);
      try {
        resolve(JSON.parse(data.subarray(offset, offset + length).toString()));
      } catch (error) {
        reject(error);
      }
    };
    socket.on('data', onData);
    socket.once('error', reject);
  });
}

test('FAQ lookup answers project questions without calling an AI service', () => {
  assert.match(findFaqAnswer('How does timetable generation work?'), /worker threads/);
  assert.match(findFaqAnswer('Which database does the project use?'), /MySQL/);
  assert.equal(findFaqAnswer('Tell me a joke'), FALLBACK_ANSWER);
});

test('FAQ socket returns server-side suggestions and fixed answers', { timeout: 10000 }, async (t) => {
  const server = http.createServer((req, res) => res.end('app'));
  attachFaqServer(server);
  server.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  const socket = net.createConnection(server.address().port, '127.0.0.1');
  t.after(() => {
    socket.destroy();
    server.close();
  });
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
  const nonce = crypto.randomBytes(16).toString('base64');
  const handshakeResponse = new Promise((resolve, reject) => {
    let response = '';
    const onData = (chunk) => {
      response += chunk.toString();
      if (!response.includes('\r\n\r\n')) return;
      socket.off('data', onData);
      if (!response.startsWith('HTTP/1.1 101')) reject(new Error('WebSocket handshake failed'));
      else resolve();
    };
    socket.on('data', onData);
    socket.once('error', reject);
  });
  socket.write([
    'GET /faq HTTP/1.1',
    'Host: localhost',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Key: ${nonce}`,
    'Sec-WebSocket-Version: 13',
    '\r\n',
  ].join('\r\n'));
  await handshakeResponse;

  const faqListResponse = receiveServerFrame(socket);
  socket.write(encodeClientFrame({ type: 'list' }));
  const faqList = await faqListResponse;
  assert.equal(faqList.type, 'faqs');
  assert.deepEqual(faqList.questions, FAQS.map((faq) => faq.question));

  const nonObjectResponse = receiveServerFrame(socket);
  socket.write(encodeClientFrame(null));
  assert.equal((await nonObjectResponse).type, 'error');

  const invalidResponse = receiveServerFrame(socket);
  socket.write(encodeClientFrame({ type: 'question', question: ' ' }));
  const invalid = await invalidResponse;
  assert.equal(invalid.type, 'error');

  const answerResponse = receiveServerFrame(socket);
  socket.write(encodeClientFrame({ type: 'question', question: 'Which ports does the project use?' }));
  const answer = await answerResponse;
  assert.equal(answer.type, 'answer');
  assert.match(answer.answer, /share one port/);
});
