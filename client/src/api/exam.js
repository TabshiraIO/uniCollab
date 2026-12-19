const API_BASE = '/api';

function makeError(message, status) {
  const error = new Error(message);
  error.status = status; // 0 means "could not reach the server"
  return error;
}

async function readResponse(response) {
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

// -> { questions: [{ type, question, options?, answerIndex?, answer?, explanation }] }
export async function generateQuestions(file, count, userInput = '', previousQuestions = []) {
  const formData = new FormData();
  if (file) formData.append('file', file);
  formData.append('count', count);
  formData.append('userInput', userInput);
  formData.append('previousQuestions', JSON.stringify(previousQuestions));

  let response;
  try {
    response = await fetch(`${API_BASE}/exam/generate`, { method: 'POST', body: formData });
  } catch (networkError) {
    throw makeError('Cannot reach the server. Make sure it is running.', 0);
  }
  return readResponse(response);
}

// items = [{ index, question, modelAnswer, studentAnswer }]
// -> { results: [{ index, score, feedback }] }
export async function gradeAnswers(items) {
  let response;
  try {
    response = await fetch(`${API_BASE}/exam/grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
  } catch (networkError) {
    throw makeError('Cannot reach the server. Make sure it is running.', 0);
  }
  return readResponse(response);
}