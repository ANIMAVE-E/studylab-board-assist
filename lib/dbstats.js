// Standalone board-assist repo: the admin Database page (lib/dbstats.js on the
// full Study Lab site) was not copied here. This stub keeps the Pages
// Functions bundle building; the admin/db route answers 501 instead of
// crashing the whole deploy at bundle time.
export async function dbStats() {
  return { status: 501, body: { error: 'Database page is not available in the standalone board-assist deployment.' } }
}
