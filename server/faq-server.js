const crypto = require('node:crypto');
const http = require('node:http');

const FAQS = [
  {
    question: 'What does this project do?',
    answer: 'Smart Timetable Generator helps manage teachers, sections, rooms, courses, time slots, and teacher availability, then creates a conflict-aware weekly timetable.',
    keywords: ['what does this project do', 'what is this project', 'what does the app do', 'smart timetable'],
  },
  {
    question: 'How do I start the project?',
    answer: 'Start MySQL in XAMPP, run "npm install" and "npm start" inside the server folder, then open http://localhost:5000. The Python AI service is optional.',
    keywords: ['start the project', 'start the app', 'run the project', 'run the app', 'open the website'],
  },
  {
    question: 'Which database does the project use?',
    answer: 'The application stores its data in MySQL. The default database name is smart_timetable; connection settings can be changed in server/.env.',
    keywords: ['which database', 'what database', 'mysql', 'database name'],
  },
  {
    question: 'How does timetable generation work?',
    answer: 'The Node.js scheduler uses greedy and backtracking strategies in worker threads. It avoids teacher, section, and room clashes, respects availability, room capacity, and lab requirements.',
    keywords: ['generate timetable', 'timetable generation', 'scheduler', 'worker threads'],
  },
  {
    question: 'What can the AI assistant do?',
    answer: 'The optional Python Flask AI service can help review timetable data and prepare availability-change proposals. It runs on port 8000 and needs a configured AI provider key; the FAQ socket does not need an AI key.',
    keywords: ['ai assistant', 'what can ai', 'ai service', 'ai key'],
  },
  {
    question: 'Which ports does the project use?',
    answer: 'The Node.js website, API, and FAQ WebSocket share one port: 5000 locally and the port assigned to the app when deployed. The optional Python AI service uses port 8000 locally, and MySQL usually uses port 3306.',
    keywords: ['which ports', 'what port', 'port number', 'faq port'],
  },
  {
    question: 'Where can I manage teachers, rooms, and courses?',
    answer: 'After signing in, use the Teachers, Rooms, Courses, Sections, Time slots, and Availability pages from the navigation sidebar.',
    keywords: ['manage teachers', 'manage rooms', 'manage courses', 'where can i manage'],
  },
  {
    question: 'Where can I find project tests?',
    answer: 'Node.js tests are in server/tests and run with "npm test" from the server folder. The existing additional backend self-test is also run by that command.',
    keywords: ['project tests', 'run tests', 'where are tests', 'npm test'],
  },
];

const FALLBACK_ANSWER = 'I could not match that to a project FAQ. Try asking about setup, timetable generation, the database, AI assistant, ports, or tests.';

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function findFaqAnswer(question) {
  if (typeof question !== 'string') return FALLBACK_ANSWER;
  const query = normalize(question);
  if (!query) return FALLBACK_ANSWER;

  const matches = FAQS.flatMap((faq) => faq.keywords
    .map(normalize)
    .filter((keyword) => query.includes(keyword))
    .map((keyword) => ({ faq, score: keyword.length })));
  matches.sort((a, b) => b.score - a.score);
  return matches.length ? matches[0].faq.answer : FALLBACK_ANSWER;
}

function encodeFrame(payload, opcode = 1) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  let header;
  if (body.length < 126) {
    header = Buffer.from([0x80 | opcode, body.length]);
  } else {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(body.length, 2);
  }
  return Buffer.concat([header, body]);
}

function closeSocket(socket, code, reason) {
  const text = Buffer.from(reason);
  const payload = Buffer.alloc(2 + text.length);
  payload.writeUInt16BE(code);
  text.copy(payload, 2);
  socket.end(encodeFrame(payload, 8));
}

function handleMessage(socket, raw) {
  let request;
  try {
    request = JSON.parse(raw.toString());
  } catch {
    socket.write(encodeFrame(JSON.stringify({ type: 'error', error: 'Send a valid JSON request.' })));
    return;
  }

  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    socket.write(encodeFrame(JSON.stringify({ type: 'error', error: 'Request must be a JSON object.' })));
    return;
  }

  if (request.type === 'list') {
    socket.write(encodeFrame(JSON.stringify({ type: 'faqs', questions: FAQS.map((faq) => faq.question) })));
    return;
  }

  if (request.type !== 'question') {
    socket.write(encodeFrame(JSON.stringify({ type: 'error', error: 'Unsupported request type.' })));
    return;
  }

  if (typeof request.question !== 'string' || !request.question.trim() || request.question.length > 500) {
    socket.write(encodeFrame(JSON.stringify({ type: 'error', error: 'Enter a question of 1 to 500 characters.' })));
    return;
  }

  socket.write(encodeFrame(JSON.stringify({ type: 'answer', answer: findFaqAnswer(request.question) })));
}

function handleFrames(socket, initialData = Buffer.alloc(0)) {
  let buffered = Buffer.alloc(0);

  function processFrames(data) {
    buffered = Buffer.concat([buffered, data]);
    while (buffered.length >= 2) {
      const first = buffered[0];
      const second = buffered[1];
      const opcode = first & 0x0f;
      const final = (first & 0x80) !== 0;
      const masked = (second & 0x80) !== 0;
      let payloadLength = second & 0x7f;
      let offset = 2;

      if (payloadLength === 126) {
        if (buffered.length < 4) return;
        payloadLength = buffered.readUInt16BE(2);
        offset = 4;
      } else if (payloadLength === 127) {
        if (buffered.length < 10) return;
        const longLength = buffered.readBigUInt64BE(2);
        if (longLength > 2048n) {
          closeSocket(socket, 1009, 'Message too large');
          return;
        }
        payloadLength = Number(longLength);
        offset = 10;
      }

      if ((first & 0x70) !== 0 || !masked) {
        closeSocket(socket, 1002, 'Invalid frame');
        return;
      }
      if (payloadLength > 2048) {
        closeSocket(socket, 1009, 'Message too large');
        return;
      }
      if (buffered.length < offset + 4 + payloadLength) return;

      const mask = buffered.subarray(offset, offset + 4);
      offset += 4;
      const payload = Buffer.alloc(payloadLength);
      for (let i = 0; i < payloadLength; i++) payload[i] = buffered[offset + i] ^ mask[i % 4];
      buffered = buffered.subarray(offset + payloadLength);

      if (opcode === 8) {
        socket.end(encodeFrame(payload, 8));
        return;
      }
      if (opcode === 9) {
        socket.write(encodeFrame(payload, 10));
        continue;
      }
      if (opcode === 10) continue;
      if (opcode !== 1 || !final) {
        closeSocket(socket, 1003, 'Text frames only');
        return;
      }
      handleMessage(socket, payload);
    }
  }

  socket.on('data', processFrames);
  socket.on('error', (error) => console.error(`FAQ socket error: ${error.message}`));
  if (initialData.length) processFrames(initialData);
}

function attachFaqServer(server) {
  server.on('upgrade', (request, socket, head) => {
    if (new URL(request.url, 'http://localhost').pathname !== '/faq') return;
    const key = request.headers['sec-websocket-key'];
    const connection = String(request.headers.connection || '').toLowerCase().split(/\s*,\s*/);
    if (request.headers.upgrade?.toLowerCase() !== 'websocket' ||
        !connection.includes('upgrade') ||
        request.headers['sec-websocket-version'] !== '13' ||
        typeof key !== 'string') {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return;
    }

    const accept = crypto.createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n'));
    handleFrames(socket, head);
  });

  return server;
}

function createFaqServer({ port = Number(process.env.FAQ_PORT || 5001), host = '0.0.0.0' } = {}) {
  const server = http.createServer((req, res) => {
    res.writeHead(426, { 'Content-Type': 'text/plain', Upgrade: 'websocket' });
    res.end('Upgrade to WebSocket to use the project FAQ.');
  });

  attachFaqServer(server);
  server.listen(port, host);
  return server;
}

module.exports = { FAQS, FALLBACK_ANSWER, attachFaqServer, createFaqServer, findFaqAnswer };
