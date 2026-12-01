// client/src/api/courses.js
// Calls about courses and their materials. The Vite proxy forwards /api to the Express server.

// The newest materials from all courses (used by the Dashboard).
// -> [{ id, title, original_name, mime_type, size_bytes, created_at, course_id, course_code }]
export async function listRecentMaterials(limit = 5) {
  let response;
  try {
    response = await fetch(`/api/materials?limit=${encodeURIComponent(limit)}`);
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }

  // The body may be empty or not JSON (for example when the proxy cannot reach the server).
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error((data && data.error) || 'Could not load the materials.');
  }
  return data;
}
