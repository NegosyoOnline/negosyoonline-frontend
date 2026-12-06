/* z8uq9mqbqk: upload a video file in Product Information > Media library (js/pim-video.js, the "Add a video" dialog and the Processing tag). */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, settle, plain } from "./pim-page.mjs";

const button = (root, text) => root.all((n) => n.tagName === "BUTTON" && n.textContent === text)[0];
const MEDIA = { id: "med_9", key: "k", name: "Clip", kind: "video", url: "https://iframe.mediadelivery.net/embed/1/g", alt: "", size: null };
const UPLOAD = { endpoint: "https://video.bunnycdn.com/tusupload", library_id: "1", video_id: "g", signature: "sig", expires: "1999999999" };

function open(answers) {
  const p = pimOpen({ fake: false, answers });
  const mount = p.doc.createElement("div"); p.doc.body.appendChild(mount);
  const calls = [];
  p.window.NOTus = { upload: (file, o) => { calls.push({ file, o }); let ok; const promise = new Promise((r) => { ok = r; }); return { promise, abort() {}, ok }; } };
  return { p, mount, tus: calls };
}
const pick = (dlg, file) => { const i = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "file")[0]; i.files = [file]; i.fire("change"); return i; };

test("the Media library says Add a video; the dialog offers the file upload first and a Bunny Stream link second, with no Bunny account wording", async () => {
  const { p, mount } = open(() => [200, { rows: [], next: null }]);
  p.pim.screens.lib_media.list({ mount, go: () => {}, onDirty: () => {} });
  await settle();
  button(mount, "Add a video").click();
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  assert.equal(dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "file")[0].getAttribute("accept"), "video/*");
  assert.ok(button(dlg, "Upload video") && button(dlg, "Paste a Bunny Stream link"));
  assert.doesNotMatch(dlg.textContent, /account|log ?in/i);
  button(dlg, "Paste a Bunny Stream link").click();
  const paste = klass(p.doc.body, "pim-dialog")[0];
  assert.match(paste.textContent, /Bunny Stream embed link/);
  assert.ok(button(paste, "Add video"));
});

test("a file over 2,000,000,000 bytes is refused in the dialog and nothing is sent", async () => {
  const sent = [];
  const { p } = open((c) => { sent.push(c); return [200, {}]; });
  p.window.NOPimVideo.dialog(() => {});
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  pick(dlg, { name: "big.mp4", type: "video/mp4", size: 2000000001 });
  button(dlg, "Upload video").click();
  await settle();
  assert.match(dlg.textContent, /This video is too large to upload\./);
  assert.equal(sent.length, 0);
});

test("an upload names the file without its extension, posts {name, size}, sends the bytes with the signed headers, shows the progress and an Uploading tag", async () => {
  const sent = [];
  const { p, tus } = open((c) => {
    sent.push(c);
    if (c.method === "POST") return [201, { media: MEDIA, upload: UPLOAD }];
    if (/video\/status\/$/.test(c.url)) return [200, { media: MEDIA, status: "ready" }];
    return [200, { rows: [], next: null }];
  });
  let added = null;
  p.window.NOPimVideo.dialog((m) => { added = m; });
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  pick(dlg, { name: "My clip.final.mp4", type: "video/mp4", size: 5000 });
  button(dlg, "Upload video").click();
  await settle();
  const post = sent.find((c) => c.method === "POST");
  assert.match(post.url, /\/sites\/site_aaaaaaaaaaaaaaaaaaaa\/pim\/media\/video\/upload\/$/);
  assert.deepEqual(plain(post.body), { name: "My clip.final", size: 5000 });
  assert.equal(added.id, "med_9");
  assert.deepEqual(plain(tus[0].o.headers), { AuthorizationSignature: "sig", AuthorizationExpire: "1999999999", VideoId: "g", LibraryId: "1" });
  assert.equal(tus[0].o.endpoint, UPLOAD.endpoint);
  tus[0].o.onProgress(0.5);
  assert.match(dlg.textContent, /50%/);
  const box = p.doc.createElement("div"); p.window.NOPimVideo.tag(MEDIA, box);
  assert.match(box.textContent, /Uploading/);
  assert.ok(button(dlg, "Cancel"));
});

test("503 shows the API's message; another failure shows a plain retry message", async () => {
  for (const [status, body, re] of [[503, { error: { code: "video_not_available", message: "Video uploads are not available yet." } }, /not available yet/], [502, { error: { code: "video_failed", message: "x" } }, /Please try again|x/]]) {
    const { p } = open(() => [status, body]);
    p.window.NOPimVideo.dialog(() => {});
    const dlg = klass(p.doc.body, "pim-dialog")[0];
    pick(dlg, { name: "a.mp4", type: "video/mp4", size: 10 });
    button(dlg, "Upload video").click();
    await settle();
    assert.match(dlg.textContent, re);
    assert.ok(button(dlg, "Upload video") && !button(dlg, "Upload video").disabled, "the person can try again");
  }
});
