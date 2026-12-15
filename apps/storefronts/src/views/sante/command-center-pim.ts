/* The Command Center's Product Information module (ClickUp z8uq9m92fv, step 2f): the dash's Product Information editor, ported file for file (public/assets/sante/js/store-pim-*.js,
   checked against apps/dash by tests/store-pim.test.ts). The bridge (store-pim-dash.js) comes first: it defines window.NOHq, window.NOFin and the module's contract, window.NOStorePim = { mount(panel, { D }), unmount() }
   that pack-partnership.js calls for the Product Information item (#phq-product-information-panel). The editor files follow in the dash's load order. The video file upload (the Add a video dialog: a tus upload to the store's own Bunny Stream library) is js/store-pim-video.js, with 2c's js/store-tus.js before the bridge. */
export const PIM_SCRIPTS = [
  "js/store-tus.js", "js/store-pim-dash.js", "js/store-pim-wire.js", "js/store-pim-api.js", "js/store-pim-fields.js", "js/store-pim-kit.js", "js/store-pim-controls.js", "js/store-pim-editor.js", "js/store-pim-lists.js",
  "js/store-pim-screens.js", "js/store-pim-groups.js", "js/store-pim-lib-schema.js", "js/store-pim-lib-screens.js", "js/store-pim-lib-thumbs.js", "js/store-pim-lib-media.js", "js/store-pim-lib-links.js",
  "js/store-pim-review.js", "js/store-pim-preview.js", "js/store-pim-app.js", "js/store-pim-video.js",
] as const;
export const PIM_STYLES = ["css/store-pim.css"] as const;
