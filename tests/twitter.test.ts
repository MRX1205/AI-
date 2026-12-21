import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { WatchAccount } from "../src/lib/types";

const account: WatchAccount = {
  id: 1, userName: "demo", tier: "L1", queryTerm: "news", enabled: true, note: "", createdAt: "",
};
const tweet = { id: "42", text: "news release", likeCount: 60 };

beforeEach(() => {
  process.env.TWITTERAPI_BASE_URL = "https://legacy.invalid";
  process.env.TWITTERAPI_IO_KEY = "old";
  process.env.BLIPBIRD_API_KEY = "new";
  process.env.X_DATA_PROVIDER = "blipbird";
});

async function collect() {
  const { collectFromTieredAccounts } = await import("../src/lib/collectors/twitter");
  return collectFromTieredAccounts("news", [account]);
}

test("one page per account, retaining the source ID used for deduplication", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.blipbird.com/twitter/user/last_tweets?userName=demo&includeReplies=false");
    assert.equal(new Headers(init.headers).get("x-api-key"), "new");
    assert.equal(init.redirect, "error");
    return Response.json({
      status: "success", data: { tweets: [tweet, { ...tweet, id: "43", likeCount: 0 }] },
      has_next_page: true, next_cursor: "unused",
    });
  });
  const items = await collect();
  assert.deepEqual(items.map((item) => [item.source, item.sourceId]), [["twitterapi", "42"]]);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("a missing Blipbird key never falls back to the legacy key", async (t) => {
  delete process.env.BLIPBIRD_API_KEY;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({ tweets: [] }));
  await assert.rejects(collect(), /BLIPBIRD_API_KEY/);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("a lookup error reaches the monitoring cycle even on HTTP 200", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ status: "error", msg: "user not found", data: { tweets: [] } })
  );
  await assert.rejects(collect(), /@demo/);
});

test("existing custom endpoints still get the original credential by default", async (t) => {
  delete process.env.X_DATA_PROVIDER;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).origin, "https://legacy.invalid");
    assert.equal(new Headers(init.headers).get("x-api-key"), "old");
    return Response.json({ tweets: [tweet] });
  });
  assert.equal((await collect())[0].sourceId, tweet.id);
});

test("a legacy host override cannot send the old credential to Blipbird", async (t) => {
  delete process.env.X_DATA_PROVIDER;
  process.env.TWITTERAPI_BASE_URL = "https://api.blipbird.com";
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({ tweets: [] }));
  await assert.rejects(collect(), /X_DATA_PROVIDER/);
  assert.equal(fetchMock.mock.callCount(), 0);
});
