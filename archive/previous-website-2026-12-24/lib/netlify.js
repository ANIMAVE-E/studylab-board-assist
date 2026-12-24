// Standalone board-assist repo: there is no Netlify proxy copy, so no request
// arrives signed from Netlify. Returning null means "not a Netlify request";
// functions/_middleware.js then applies its normal gate. (The full Study Lab
// site has the real signed-proxy check here; it was not copied into this repo,
// and its absence broke the Cloudflare Pages Functions bundle.)
export async function fromNetlify() {
  return null
}
