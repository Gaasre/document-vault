/**
 * jsdom has no popovers and no Web Animations, which ui-sdk's popups use.
 * These stubs, from ui-sdk's testing guide, let a popup render in tests; its
 * real top-layer and animation behavior is covered by the end-to-end tests.
 * packages/ui's tests use the same stubs.
 */
HTMLElement.prototype.showPopover ??= () => {};
HTMLElement.prototype.hidePopover ??= () => {};
Element.prototype.getAnimations ??= () => [];
document.head.append(
  Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }),
);

// The router scrolls to the top after each navigation; jsdom does not scroll.
window.scrollTo = () => {};
