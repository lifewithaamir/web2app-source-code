export function redirectToAdminLogin() {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin);
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/admin/login`;
  base.search = '';
  base.hash = '';
  window.location.assign(base.toString());
}
