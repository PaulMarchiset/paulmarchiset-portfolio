import type { RouterConfig } from '@nuxt/schema'

// https://router.vuejs.org/api/interfaces/routeroptions.html#scrollbehavior
export default <RouterConfig>{
  // Scroll is reset in app.vue's `page:finish` hook, while <PageCurtain> covers
  // the viewport. Letting the router move the scroll position too would fight
  // Lenis — which owns it — and would fire at the wrong moment besides: the
  // router scrolls as the route resolves, before the new page is in the DOM.
  scrollBehavior: () => false,
}
