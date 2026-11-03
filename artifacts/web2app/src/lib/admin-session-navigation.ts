export function redirectToPublicHomepage() {
  window.location.assign(new URL(import.meta.env.BASE_URL, window.location.origin).toString());
}
