import assert from "node:assert/strict";
import test from "node:test";

import {
  formatAdSenseSnippet,
  normalizeYouTubeVideoUrl,
  parseAdSenseSnippet,
} from "../src/lib/marketing.ts";

const validAd = {
  clientId: "ca-pub-1234567890123456",
  slotId: "1234567890",
  format: "auto",
  responsive: true,
};

test("normalizes supported YouTube links and iframe snippets", () => {
  const expected = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
  assert.equal(normalizeYouTubeVideoUrl("https://youtu.be/dQw4w9WgXcQ"), expected);
  assert.equal(
    normalizeYouTubeVideoUrl(
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" allowfullscreen></iframe>',
    ),
    expected,
  );
});

test("rejects non-YouTube or insecure video URLs", () => {
  assert.throws(() => normalizeYouTubeVideoUrl("https://attacker.example/embed/abc"));
  assert.throws(() => normalizeYouTubeVideoUrl("http://youtu.be/dQw4w9WgXcQ"));
});

test("parses and safely reconstructs a standard AdSense snippet", () => {
  const snippet = formatAdSenseSnippet(validAd);
  assert.deepEqual(parseAdSenseSnippet(snippet), validAd);
});

test("rejects arbitrary scripts, event handlers, and unsupported ad networks", () => {
  const snippet = formatAdSenseSnippet(validAd);
  assert.throws(() =>
    parseAdSenseSnippet(snippet.replace("adsbygoogle = window.adsbygoogle || []", "alert(1)")),
  );
  assert.throws(() =>
    parseAdSenseSnippet(snippet.replace('class="adsbygoogle"', 'class="adsbygoogle" onerror="alert(1)"')),
  );
  assert.throws(() =>
    parseAdSenseSnippet(snippet.replace("pagead2.googlesyndication.com", "evil.example")),
  );
});
