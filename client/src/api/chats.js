
// client/src/api/chats.js
// All calls to the server live here, so components never write fetch() themselves.
// The base path '/api' works because vite.config.js proxies /api to the Express server.

const API_BASE = '/api';

function makeError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function request(path, options = {}) {
  let response;

  const isFormData =
    typeof FormData !== 'undefined' &&
    options.body instanceof FormData;

  const headers = {
    ...(options.headers || {}),
  };

  // Let the browser set the multipart boundary for FormData.
  // JSON requests retain their existing Content-Type.
  if (options.body && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: Object.keys(headers).length ? headers : undefined,
    });
  } catch (networkError) {
    throw makeError(
      'Cannot reach the server. Check your internet connection and make sure the server is running.',
      0
    );
  }

  let data = null;

  try {
    data = await response.json();
  } catch (parseError) {
    data = null;
  }

  if (!response.ok) {
    let message = `Something went wrong (error ${response.status}).`;

    if (data && typeof data.error === 'string') {
      message = data.error;
    } else if (response.status >= 500) {
      message =
        'The server is not responding. Please make sure it is running and try again.';
    }

    throw makeError(message, response.status);
  }

  if (data === null) {
    throw makeError(
      'The server sent an unexpected reply.',
      response.status
    );
  }

  return data;
}

// -> { chats: [{ id, title, created_at }] }
export function listChats() {
  return request('/chats');
}

// -> { chat }
export function createChat(title) {
  return request('/chats', {
    method: 'POST',
    body: JSON.stringify(title ? { title } : {}),
  });
}

// -> { chat, messages: [{ id, role, content, created_at }] }
export function getMessages(chatId) {
  return request(`/chats/${encodeURIComponent(chatId)}/messages`);
}

// -> { userMessage, assistantMessage, chat }
export function sendMessage(chatId, content, mode = 'tutor', pdf = null) {
  const path = `/chats/${encodeURIComponent(chatId)}/messages`;

  // Normal text message: preserve the existing JSON request.
  if (!pdf) {
    return request(path, {
      method: 'POST',
      body: JSON.stringify({
        content,
        mode,
      }),
    });
  }

  // PDF message: send text, study mode, and file as multipart form data.
  const formData = new FormData();

  formData.append('content', content);
  formData.append('mode', mode);
  formData.append('pdf', pdf);

  return request(path, {
    method: 'POST',
    body: formData,
  });
}
