/** Which outline a screen shows while it loads: a main tab, a form, or an inner screen with "Voltar". */
export type RouteKind = "tab" | "form" | "inner";

const TABS = /^\/(overview|cards|purchases|plans|investments|monthly(\/[^/]+)?)$/;
const FORMS = /\/(new|edit|setup|surprise|batch|movement|debit|columns|disconnect)$|^\/(purchases\/(link|reserve)|connect)$/;

export function routeKind(pathname: string): RouteKind {
  if (TABS.test(pathname)) return "tab";
  return FORMS.test(pathname) ? "form" : "inner";
}
