
const API_BASE = '/api';

function makeError(message, status) {
  const error = new Error(message);
  error.status = status; // 0 means "could not reach the server"
  return error;
}

// -> { questions: [{ question, options, answerIndex, explanation }] }
export async function generateQuestions(file, count) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('count', count);

  let response;
  try {
    // No Content-Type header here: the browser sets it by itself for files.
    response = await fetch(`${API_BASE}/exam/generate`, { method: 'POST', body: formData });
  } catch (networkError) {
    throw makeError('Cannot reach the server. Make sure it is running.', 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch (parseError) {
    data = null;
  }

  if (!response.ok) {
    const message =
      data && typeof data.error === 'string'
        ? data.error
        : `Something went wrong (error ${response.status}).`;
    throw makeError(message, response.status);
  }

  return data;
}