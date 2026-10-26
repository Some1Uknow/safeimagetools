/**
 * Temporary, fail-closed bootstrap used only when the staging Worker does not
 * exist yet. The workflow replaces it with the application after installing
 * the two staging-only proxy secrets.
 */
export default {
  async fetch(): Promise<Response> {
    return new Response("Staging deployment is initializing.", {
      status: 503,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
