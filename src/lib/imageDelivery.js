// Transform public Cloudinary upload URLs before they reach an <img>.
// Never rewrite signed delivery URLs, other providers, or already optimized
// variants: changing their path can break signatures and intentional crops.
export function cloudinaryImageUrl(source, width) {
  if (!source) return source;
  try {
    const url = new URL(source);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return source;
    const marker = "/image/upload/";
    const at = url.pathname.indexOf(marker);
    if (at < 0) return source;
    const first = url.pathname.slice(at + marker.length).split("/")[0];
    if (/^s--.+--$/.test(first) || url.searchParams.has("__cld_token__") ||
        /(?:f_auto|q_auto|dpr_auto)/.test(first)) return source;
    const size = Math.round(width);
    if (!Number.isFinite(size) || size < 1) return source;
    url.pathname = url.pathname.replace(marker, marker + `f_auto,q_auto,dpr_auto,c_limit,w_${size}/`);
    return url.toString();
  } catch {
    return source;
  }
}
