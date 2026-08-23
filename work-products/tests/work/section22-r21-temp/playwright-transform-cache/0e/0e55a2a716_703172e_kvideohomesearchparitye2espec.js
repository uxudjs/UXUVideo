// 5f7bb73728a0793dde03fe9339bb0af302e16638
import { expect, test } from "@playwright/test";
import axe from "axe-core";
const session = {
  accountId: "viewer-home",
  profileId: "viewer-home",
  username: "viewer",
  name: "Viewer",
  role: "viewer",
  customPermissions: [],
  mode: "managed"
};
const runtimeConfig = {
  release: {
    worker: "2.0.0",
    pages: "0.3.0",
    apiContract: 2
  },
  site: {
    name: "UXUVideo",
    title: "UXUVideo",
    description: "Private video",
    iconUrl: "/icon.png"
  },
  capabilities: {
    premium: true,
    danmaku: false
  },
  adKeywords: [],
  thirdPartyScripts: {
    videoTogether: {
      enabled: false,
      scriptUrl: null,
      settingUrl: null
    }
  },
  authenticated: true
};
const source = {
  id: "source-home",
  updatedAt: 1,
  name: "Fixture source",
  baseUrl: "https://media.example",
  enabled: true
};
const syncDocument = (kind, sources = [source]) => ({
  kind,
  version: 0,
  updatedAt: null,
  payload: kind === "config" ? {
    fields: {},
    sources,
    subscriptions: [],
    tombstones: []
  } : {
    history: [],
    favorites: [],
    tombstones: []
  }
});
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockHomeWorker(context, initialMode = "success", deferred = false, searchResultTitle, options = {}) {
  let mode = initialMode;
  let releaseRequest = () => {};
  let pending = deferred ? new Promise(resolve => {
    releaseRequest = resolve;
  }) : Promise.resolve();
  const homeRequests = [];
  const tagRequests = [];
  const searchRequests = [];
  const configDocument = syncDocument("config");
  await context.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/config") return json(route, runtimeConfig);
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session
    });
    if (url.pathname === "/api/user/config") return json(route, configDocument);
    if (url.pathname === "/api/user/sync") return json(route, syncDocument("library"));
    if (url.pathname === "/api/douban/tags") {
      tagRequests.push(request.url());
      return json(route, {
        tags: url.searchParams.get("type") === "tv" ? ["热门", "纪录片", "高级"] : ["热门", "喜剧", "高级"]
      });
    }
    if (url.pathname === "/api/douban/recommend") {
      homeRequests.push(request.url());
      await pending;
      if (mode === "error") return json(route, {
        error: {
          message: "Upstream unavailable"
        }
      }, 503);
      const selectedTag = url.searchParams.get("tag");
      const selectedType = url.searchParams.get("type");
      const subjects = selectedTag === "纪录片" ? [{
        id: "tv-documentary",
        title: "纪录片精选",
        cover: "placeholder-poster.svg",
        rate: "9.1",
        url: ""
      }] : selectedType === "tv" ? [{
        id: "tv-1",
        title: "示例电视剧",
        cover: "placeholder-poster.svg",
        rate: "8.6",
        url: ""
      }] : [{
        id: "movie-1",
        title: "示例电影",
        cover: "/missing-poster.jpg",
        rate: "8.8",
        url: ""
      }, {
        id: "movie-2",
        title: "示例剧集",
        cover: "placeholder-poster.svg",
        rate: "8.2",
        url: ""
      }, {
        id: "movie-3",
        title: "示例纪录片",
        cover: "placeholder-poster.svg",
        rate: "9.0",
        url: ""
      }];
      return json(route, {
        subjects: mode === "empty" ? [] : subjects
      });
    }
    if (url.pathname === "/api/search-parallel") {
      const searchRequest = request.postDataJSON();
      searchRequests.push(searchRequest);
      const events = options.searchUnavailable ? [{
        type: "start",
        totalSources: 1
      }, {
        type: "error",
        error: {
          code: "SEARCH_SOURCES_UNAVAILABLE",
          message: "No source returned a valid response."
        }
      }] : [{
        type: "start",
        totalSources: 1
      }, {
        type: "videos",
        source: source.id,
        videos: [{
          vod_id: "video-1",
          vod_name: searchResultTitle !== null && searchResultTitle !== void 0 ? searchResultTitle : searchRequest.query
        }]
      }, {
        type: "complete",
        totalVideosFound: 1
      }];
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map(event => `data: ${JSON.stringify(event)}\n\n`).join("")
      });
    }
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    homeRequests,
    tagRequests,
    searchRequests,
    release: () => {
      releaseRequest();
      pending = Promise.resolve();
    },
    setMode: nextMode => {
      mode = nextMode;
    }
  };
}
test.describe("reviewed KVideo basic home", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("uses the same-origin feed and keeps the approved grid usable at four breakpoints", async ({
    page
  }) => {
    const worker = await mockHomeWorker(page.context(), "success", true);
    await page.setViewportSize({
      width: 320,
      height: 1000
    });
    await page.goto("./");
    await expect(page.locator(".kvideo-home-state[role=status]")).toContainText("正在加载热门内容");
    worker.release();
    await expect(page.getByRole("button", {
      name: "播放 示例电影"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "播放 示例电影"
    }).locator("img")).toHaveAttribute("src", /placeholder-poster\.svg$/);
    const request = new URL(worker.homeRequests[0]);
    expect(request.origin).toBe(new URL(page.url()).origin);
    expect(request.pathname).toBe("/api/douban/recommend");
    expect(request.searchParams.get("type")).toBe("movie");
    expect(request.searchParams.get("tag")).toBe("热门");
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: width === 320 ? 1000 : 900
      });
      const grid = page.locator(".kvideo-movie-grid");
      await expect(grid.locator(":scope > *")).toHaveCount(3);
      await expect(grid).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.addScriptTag({
      content: axe.source
    });
    const violations = await page.evaluate(async () => {
      const api = window.axe;
      const result = await api.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21aa"]
        }
      });
      return result.violations.filter(({
        impact
      }) => impact === "serious" || impact === "critical");
    });
    expect(violations).toEqual([]);
    const input = page.getByLabel("搜索视频内容");
    await input.fill("电影");
    await input.focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "清除搜索"
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "搜索",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "电影",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "电视剧",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "管理标签",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "热门",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "喜剧",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "高级",
      exact: true
    })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {
      name: "播放 示例电影"
    })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => worker.searchRequests.length).toBe(1);
    expect(worker.searchRequests[0]).toMatchObject({
      query: "示例电影"
    });
    await expect(page).toHaveURL(/\/player\?id=video-1&source=source-home&title=/);
  });
  test("keeps empty, failure, and retry states deterministic", async ({
    page
  }) => {
    const worker = await mockHomeWorker(page.context(), "empty");
    await page.goto("./");
    await expect(page.locator(".kvideo-home-state[role=status]")).toHaveText("暂无内容");
    worker.setMode("error");
    await page.reload();
    await expect(page.locator(".kvideo-home-state[role=alert]")).toContainText("无法加载热门内容");
    await expect(page.getByRole("button", {
      name: "重试"
    })).toBeFocused();
    worker.setMode("success");
    await page.getByRole("button", {
      name: "重试"
    }).click();
    await expect(page.getByRole("button", {
      name: "播放 示例电影"
    })).toBeVisible();
  });
  test("keeps unrelated search results visible instead of opening the wrong home movie", async ({
    page
  }) => {
    const worker = await mockHomeWorker(page.context(), "success", false, "不相关影片");
    await page.goto("./");
    await page.getByRole("button", {
      name: "播放 示例电影"
    }).click();
    await expect.poll(() => worker.searchRequests.length).toBe(1);
    await expect(page).not.toHaveURL(/\/player\?/);
    await expect(page.getByText("不相关影片", {
      exact: true
    })).toBeVisible();
  });
  test("shows a source error instead of an empty result when every search source fails", async ({
    page
  }) => {
    const worker = await mockHomeWorker(page.context(), "success", false, undefined, {
      searchUnavailable: true
    });
    await page.goto("./");
    await page.getByLabel("搜索视频内容").fill("示例电影");
    await page.getByRole("button", {
      name: "搜索",
      exact: true
    }).click();
    await expect(page.locator('.form-error[role="alert"]')).toHaveText("所有视频源均未返回有效搜索响应，请检查视频源配置或网络后重试。");
    await expect(page.getByText("没有找到匹配结果，请尝试其他关键词。")).toHaveCount(0);
    await page.getByRole("button", {
      name: "清除搜索"
    }).click();
    await page.getByRole("button", {
      name: "播放 示例电影"
    }).click();
    await expect.poll(() => worker.searchRequests.length).toBe(2);
    await expect(page).not.toHaveURL(/\/player\?/);
    await expect(page.locator('.form-error[role="alert"]')).toHaveText("所有视频源均未返回有效搜索响应，请检查视频源配置或网络后重试。");
  });
  test("opens a decorated title returned for the selected home movie", async ({
    page
  }) => {
    const worker = await mockHomeWorker(page.context(), "success", false, "示例电影（2026）");
    await page.goto("./");
    await page.getByRole("button", {
      name: "播放 示例电影"
    }).click();
    await expect.poll(() => worker.searchRequests.length).toBe(1);
    await expect(page).toHaveURL(/\/player\?id=video-1&source=source-home&title=/);
  });
  test("switches movie, TV, and server-provided Douban categories inside the reviewed home shell", async ({
    page
  }) => {
    const worker = await mockHomeWorker(page.context());
    await page.setViewportSize({
      width: 1024,
      height: 900
    });
    await page.goto("./");
    const movie = page.getByRole("button", {
      name: "电影",
      exact: true
    });
    const television = page.getByRole("button", {
      name: "电视剧",
      exact: true
    });
    await expect(movie).toHaveAttribute("aria-pressed", "true");
    await expect(television).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", {
      name: "热门",
      exact: true
    })).toHaveAttribute("aria-pressed", "true");
    const movieBox = await movie.boundingBox();
    const televisionBox = await television.boundingBox();
    expect(movieBox && {
      x: Math.round(movieBox.x),
      y: Math.round(movieBox.y),
      width: Math.round(movieBox.width),
      height: Math.round(movieBox.height)
    }).toEqual({
      x: 357,
      y: 281,
      width: 155,
      height: 40
    });
    expect(televisionBox && {
      x: Math.round(televisionBox.x),
      y: Math.round(televisionBox.y),
      width: Math.round(televisionBox.width),
      height: Math.round(televisionBox.height)
    }).toEqual({
      x: 512,
      y: 281,
      width: 155,
      height: 40
    });
    await television.click();
    await expect(television).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", {
      name: "播放 示例电视剧"
    })).toBeVisible();
    const tvRequest = new URL(worker.homeRequests.at(-1));
    expect(tvRequest.searchParams.get("type")).toBe("tv");
    expect(tvRequest.searchParams.get("tag")).toBe("热门");
    expect(new URL(worker.tagRequests.at(-1)).searchParams.get("type")).toBe("tv");
    await page.getByRole("button", {
      name: "纪录片",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "播放 纪录片精选"
    })).toBeVisible();
    expect(new URL(worker.homeRequests.at(-1)).searchParams.get("tag")).toBe("纪录片");
    await movie.focus();
    await page.keyboard.press("Tab");
    await expect(television).toBeFocused();
    await page.getByRole("button", {
      name: "高级",
      exact: true
    }).click();
    await expect(page).toHaveURL(/\/premium\/?$/);
  });
  test("preserves original queries while history, conversion, keyboard, and account isolation stay deterministic", async ({
    page
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("uxuv-search-history:v1:other-user:standard", JSON.stringify([{
        query: "其他账户",
        timestamp: 1
      }]));
      localStorage.setItem("uxuv-search-history:v1:viewer-home:premium", JSON.stringify([{
        query: "Premium历史",
        timestamp: 1
      }]));
    });
    const worker = await mockHomeWorker(page.context());
    await page.setViewportSize({
      width: 1024,
      height: 900
    });
    await page.goto("./");
    const input = page.getByLabel("搜索视频内容");
    const search = page.getByRole("button", {
      name: "搜索",
      exact: true
    });
    const inputBox = await input.boundingBox();
    const searchBox = await search.boundingBox();
    expect(inputBox && {
      x: Math.round(inputBox.x),
      y: Math.round(inputBox.y),
      width: Math.round(inputBox.width),
      height: Math.round(inputBox.height)
    }).toEqual({
      x: 128,
      y: 182,
      width: 768,
      height: 62
    });
    expect(searchBox && {
      x: Math.round(searchBox.x),
      y: Math.round(searchBox.y),
      width: Math.round(searchBox.width),
      height: Math.round(searchBox.height)
    }).toEqual({
      x: 780,
      y: 189,
      width: 108,
      height: 48
    });
    await input.fill("繁體電影");
    await input.dispatchEvent("compositionstart");
    await page.keyboard.press("Enter");
    expect(worker.searchRequests).toHaveLength(0);
    await input.dispatchEvent("compositionend");
    await page.keyboard.press("Enter");
    await expect.poll(() => worker.searchRequests.length).toBe(1);
    expect(worker.searchRequests[0]).toMatchObject({
      query: "繁体电影"
    });
    await expect(input).toHaveValue("繁體電影");
    await page.reload();
    await input.focus();
    await expect(page.getByRole("listbox", {
      name: "搜索历史"
    })).toBeVisible();
    await expect(page.getByRole("option", {
      name: /繁體電影/
    })).toBeVisible();
    await expect(page.getByRole("option", {
      name: /其他账户|Premium历史/
    })).toHaveCount(0);
    await page.addScriptTag({
      content: axe.source
    });
    const historyViolations = await page.evaluate(async () => {
      const api = window.axe;
      const result = await api.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21aa"]
        }
      });
      return result.violations.filter(({
        impact
      }) => impact === "serious" || impact === "critical");
    });
    expect(historyViolations).toEqual([]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect.poll(() => worker.searchRequests.length).toBe(2);
    expect(worker.searchRequests[1]).toMatchObject({
      query: "繁体电影"
    });
    await expect(input).toHaveValue("繁體電影");
    await page.getByRole("button", {
      name: "清除搜索"
    }).focus();
    await page.keyboard.press("Enter");
    await input.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Delete");
    await expect(page.getByRole("listbox", {
      name: "搜索历史"
    })).toHaveCount(0);
    for (const query of ["Alpha", "Beta"]) {
      await input.fill(query);
      await page.keyboard.press("Enter");
      await expect.poll(() => worker.searchRequests.length).toBe(query === "Alpha" ? 3 : 4);
      await page.getByRole("button", {
        name: "清除搜索"
      }).focus();
      await page.keyboard.press("Enter");
    }
    await input.focus();
    const historyListbox = page.getByRole("listbox", {
      name: "搜索历史"
    });
    await expect(historyListbox.getByRole("option").allTextContents()).resolves.toEqual(expect.arrayContaining([expect.stringMatching(/Beta/), expect.stringMatching(/Alpha/)]));
    const historyOptions = historyListbox.getByRole("option");
    expect(await historyOptions.nth(0).textContent()).toContain("Beta");
    await page.getByRole("button", {
      name: "清除所有历史"
    }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("listbox", {
      name: "搜索历史"
    })).toHaveCount(0);
    await page.setViewportSize({
      width: 320,
      height: 1000
    });
    const mobileInputBox = await input.boundingBox();
    const mobileSearchBox = await search.boundingBox();
    expect(mobileInputBox && {
      x: Math.round(mobileInputBox.x),
      y: Math.round(mobileInputBox.y),
      width: Math.round(mobileInputBox.width),
      height: Math.round(mobileInputBox.height)
    }).toEqual({
      x: 16,
      y: 164,
      width: 288,
      height: 50
    });
    expect(mobileSearchBox && {
      x: Math.round(mobileSearchBox.x),
      y: Math.round(mobileSearchBox.y),
      width: Math.round(mobileSearchBox.width),
      height: Math.round(mobileSearchBox.height)
    }).toEqual({
      x: 244,
      y: 167,
      width: 52,
      height: 44
    });
  });
});
for (const [locale, expected] of [["zh-CN", {
  lang: "zh-CN",
  label: "搜索视频内容",
  button: "搜索",
  history: "搜索历史",
  clear: "清除所有历史"
}], ["zh-TW", {
  lang: "zh-TW",
  label: "搜尋影視內容",
  button: "搜尋",
  history: "搜尋記錄",
  clear: "清除所有記錄"
}], ["en-US", {
  lang: "en",
  label: "Search videos",
  button: "Search",
  history: "Search history",
  clear: "Clear all history"
}]]) {
  test.describe(`basic home locale ${locale}`, () => {
    test.use({
      locale
    });
    test("renders localized controls", async ({
      page
    }) => {
      await page.addInitScript(() => {
        localStorage.setItem("uxuv-search-history:v1:viewer-home:standard", JSON.stringify([{
          query: "History",
          timestamp: 1
        }]));
      });
      await mockHomeWorker(page.context(), "empty");
      await page.goto("./");
      await expect(page.getByLabel(expected.label)).toBeVisible();
      await expect(page.getByRole("button", {
        name: expected.button,
        exact: true
      })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", expected.lang);
      await page.getByLabel(expected.label).focus();
      await expect(page.getByRole("listbox", {
        name: expected.history
      })).toBeVisible();
      await expect(page.getByRole("button", {
        name: expected.clear
      })).toBeVisible();
      await expect(page.getByRole("option", {
        name: "History"
      })).toHaveAttribute("aria-keyshortcuts", "Delete");
    });
  });
}
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwic2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwibmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsIm1vZGUiLCJydW50aW1lQ29uZmlnIiwicmVsZWFzZSIsIndvcmtlciIsInBhZ2VzIiwiYXBpQ29udHJhY3QiLCJzaXRlIiwidGl0bGUiLCJkZXNjcmlwdGlvbiIsImljb25VcmwiLCJjYXBhYmlsaXRpZXMiLCJwcmVtaXVtIiwiZGFubWFrdSIsImFkS2V5d29yZHMiLCJ0aGlyZFBhcnR5U2NyaXB0cyIsInZpZGVvVG9nZXRoZXIiLCJlbmFibGVkIiwic2NyaXB0VXJsIiwic2V0dGluZ1VybCIsImF1dGhlbnRpY2F0ZWQiLCJzb3VyY2UiLCJpZCIsInVwZGF0ZWRBdCIsImJhc2VVcmwiLCJzeW5jRG9jdW1lbnQiLCJraW5kIiwic291cmNlcyIsInZlcnNpb24iLCJwYXlsb2FkIiwiZmllbGRzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwianNvbiIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImZ1bGZpbGwiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJtb2NrSG9tZVdvcmtlciIsImNvbnRleHQiLCJpbml0aWFsTW9kZSIsImRlZmVycmVkIiwic2VhcmNoUmVzdWx0VGl0bGUiLCJvcHRpb25zIiwicmVsZWFzZVJlcXVlc3QiLCJwZW5kaW5nIiwiUHJvbWlzZSIsInJlc29sdmUiLCJob21lUmVxdWVzdHMiLCJ0YWdSZXF1ZXN0cyIsInNlYXJjaFJlcXVlc3RzIiwiY29uZmlnRG9jdW1lbnQiLCJyZXF1ZXN0IiwidXJsIiwiVVJMIiwicGF0aG5hbWUiLCJwdXNoIiwidGFncyIsInNlYXJjaFBhcmFtcyIsImdldCIsImVycm9yIiwibWVzc2FnZSIsInNlbGVjdGVkVGFnIiwic2VsZWN0ZWRUeXBlIiwic3ViamVjdHMiLCJjb3ZlciIsInJhdGUiLCJzZWFyY2hSZXF1ZXN0IiwicG9zdERhdGFKU09OIiwiZXZlbnRzIiwic2VhcmNoVW5hdmFpbGFibGUiLCJ0eXBlIiwidG90YWxTb3VyY2VzIiwiY29kZSIsInZpZGVvcyIsInZvZF9pZCIsInZvZF9uYW1lIiwicXVlcnkiLCJ0b3RhbFZpZGVvc0ZvdW5kIiwibWFwIiwiZXZlbnQiLCJqb2luIiwic2V0TW9kZSIsIm5leHRNb2RlIiwiZGVzY3JpYmUiLCJ1c2UiLCJsb2NhbGUiLCJ0aW1lem9uZUlkIiwiY29sb3JTY2hlbWUiLCJwYWdlIiwic2V0Vmlld3BvcnRTaXplIiwid2lkdGgiLCJoZWlnaHQiLCJnb3RvIiwibG9jYXRvciIsInRvQ29udGFpblRleHQiLCJnZXRCeVJvbGUiLCJ0b0JlVmlzaWJsZSIsInRvSGF2ZUF0dHJpYnV0ZSIsIm9yaWdpbiIsInRvQmUiLCJncmlkIiwidG9IYXZlQ291bnQiLCJldmFsdWF0ZSIsImRvY3VtZW50IiwiZG9jdW1lbnRFbGVtZW50Iiwic2Nyb2xsV2lkdGgiLCJ3aW5kb3ciLCJpbm5lcldpZHRoIiwiYWRkU2NyaXB0VGFnIiwiY29udGVudCIsInZpb2xhdGlvbnMiLCJhcGkiLCJyZXN1bHQiLCJydW4iLCJydW5Pbmx5IiwidmFsdWVzIiwiZmlsdGVyIiwiaW1wYWN0IiwidG9FcXVhbCIsImlucHV0IiwiZ2V0QnlMYWJlbCIsImZpbGwiLCJmb2N1cyIsImtleWJvYXJkIiwicHJlc3MiLCJ0b0JlRm9jdXNlZCIsImV4YWN0IiwicG9sbCIsImxlbmd0aCIsInRvTWF0Y2hPYmplY3QiLCJ0b0hhdmVVUkwiLCJ0b0hhdmVUZXh0IiwicmVsb2FkIiwiY2xpY2siLCJub3QiLCJnZXRCeVRleHQiLCJ1bmRlZmluZWQiLCJtb3ZpZSIsInRlbGV2aXNpb24iLCJtb3ZpZUJveCIsImJvdW5kaW5nQm94IiwidGVsZXZpc2lvbkJveCIsIngiLCJNYXRoIiwicm91bmQiLCJ5IiwidHZSZXF1ZXN0IiwiYXQiLCJhZGRJbml0U2NyaXB0IiwibG9jYWxTdG9yYWdlIiwic2V0SXRlbSIsInRpbWVzdGFtcCIsInNlYXJjaCIsImlucHV0Qm94Iiwic2VhcmNoQm94IiwiZGlzcGF0Y2hFdmVudCIsInRvSGF2ZUxlbmd0aCIsInRvSGF2ZVZhbHVlIiwiaGlzdG9yeVZpb2xhdGlvbnMiLCJoaXN0b3J5TGlzdGJveCIsImFsbFRleHRDb250ZW50cyIsInJlc29sdmVzIiwiYXJyYXlDb250YWluaW5nIiwic3RyaW5nTWF0Y2hpbmciLCJoaXN0b3J5T3B0aW9ucyIsIm50aCIsInRleHRDb250ZW50IiwidG9Db250YWluIiwibW9iaWxlSW5wdXRCb3giLCJtb2JpbGVTZWFyY2hCb3giLCJleHBlY3RlZCIsImxhbmciLCJsYWJlbCIsImJ1dHRvbiIsImNsZWFyIl0sInNvdXJjZXMiOlsia3ZpZGVvLWhvbWUtc2VhcmNoLXBhcml0eS5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgQnJvd3NlckNvbnRleHQsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcblxudHlwZSBIb21lTW9kZSA9IFwic3VjY2Vzc1wiIHwgXCJlbXB0eVwiIHwgXCJlcnJvclwiO1xuXG5pbnRlcmZhY2UgSG9tZU1vY2tPcHRpb25zIHtcbiAgc2VhcmNoVW5hdmFpbGFibGU/OiBib29sZWFuO1xufVxuXG5jb25zdCBzZXNzaW9uID0ge1xuICBhY2NvdW50SWQ6IFwidmlld2VyLWhvbWVcIixcbiAgcHJvZmlsZUlkOiBcInZpZXdlci1ob21lXCIsXG4gIHVzZXJuYW1lOiBcInZpZXdlclwiLFxuICBuYW1lOiBcIlZpZXdlclwiLFxuICByb2xlOiBcInZpZXdlclwiLFxuICBjdXN0b21QZXJtaXNzaW9uczogW10sXG4gIG1vZGU6IFwibWFuYWdlZFwiLFxufTtcblxuY29uc3QgcnVudGltZUNvbmZpZyA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMi4wLjBcIiwgcGFnZXM6IFwiMC4zLjBcIiwgYXBpQ29udHJhY3Q6IDIgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlByaXZhdGUgdmlkZW9cIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogZmFsc2UgfSxcbiAgYWRLZXl3b3JkczogW10sXG4gIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sXG4gIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuXG5jb25zdCBzb3VyY2UgPSB7XG4gIGlkOiBcInNvdXJjZS1ob21lXCIsXG4gIHVwZGF0ZWRBdDogMSxcbiAgbmFtZTogXCJGaXh0dXJlIHNvdXJjZVwiLFxuICBiYXNlVXJsOiBcImh0dHBzOi8vbWVkaWEuZXhhbXBsZVwiLFxuICBlbmFibGVkOiB0cnVlLFxufTtcblxuY29uc3Qgc3luY0RvY3VtZW50ID0gKGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIiwgc291cmNlcyA9IFtzb3VyY2VdKSA9PiAoe1xuICBraW5kLFxuICB2ZXJzaW9uOiAwLFxuICB1cGRhdGVkQXQ6IG51bGwgYXMgbnVtYmVyIHwgbnVsbCxcbiAgcGF5bG9hZDoga2luZCA9PT0gXCJjb25maWdcIlxuICAgID8geyBmaWVsZHM6IHt9LCBzb3VyY2VzLCBzdWJzY3JpcHRpb25zOiBbXSwgdG9tYnN0b25lczogW10gfVxuICAgIDogeyBoaXN0b3J5OiBbXSwgZmF2b3JpdGVzOiBbXSwgdG9tYnN0b25lczogW10gfSxcbn0pO1xuXG5hc3luYyBmdW5jdGlvbiBqc29uKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7XG4gIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tIb21lV29ya2VyKFxuICBjb250ZXh0OiBCcm93c2VyQ29udGV4dCxcbiAgaW5pdGlhbE1vZGU6IEhvbWVNb2RlID0gXCJzdWNjZXNzXCIsXG4gIGRlZmVycmVkID0gZmFsc2UsXG4gIHNlYXJjaFJlc3VsdFRpdGxlPzogc3RyaW5nLFxuICBvcHRpb25zOiBIb21lTW9ja09wdGlvbnMgPSB7fSxcbikge1xuICBsZXQgbW9kZSA9IGluaXRpYWxNb2RlO1xuICBsZXQgcmVsZWFzZVJlcXVlc3QgPSAoKSA9PiB7fTtcbiAgbGV0IHBlbmRpbmcgPSBkZWZlcnJlZCA/IG5ldyBQcm9taXNlPHZvaWQ+KChyZXNvbHZlKSA9PiB7IHJlbGVhc2VSZXF1ZXN0ID0gcmVzb2x2ZTsgfSkgOiBQcm9taXNlLnJlc29sdmUoKTtcbiAgY29uc3QgaG9tZVJlcXVlc3RzOiBzdHJpbmdbXSA9IFtdO1xuICBjb25zdCB0YWdSZXF1ZXN0czogc3RyaW5nW10gPSBbXTtcbiAgY29uc3Qgc2VhcmNoUmVxdWVzdHM6IHVua25vd25bXSA9IFtdO1xuICBjb25zdCBjb25maWdEb2N1bWVudCA9IHN5bmNEb2N1bWVudChcImNvbmZpZ1wiKTtcblxuICBhd2FpdCBjb250ZXh0LnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHJlcXVlc3QgPSByb3V0ZS5yZXF1ZXN0KCk7XG4gICAgY29uc3QgdXJsID0gbmV3IFVSTChyZXF1ZXN0LnVybCgpKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lQ29uZmlnKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb24gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBjb25maWdEb2N1bWVudCk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvc3luY1wiKSByZXR1cm4ganNvbihyb3V0ZSwgc3luY0RvY3VtZW50KFwibGlicmFyeVwiKSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2RvdWJhbi90YWdzXCIpIHtcbiAgICAgIHRhZ1JlcXVlc3RzLnB1c2gocmVxdWVzdC51cmwoKSk7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyB0YWdzOiB1cmwuc2VhcmNoUGFyYW1zLmdldChcInR5cGVcIikgPT09IFwidHZcIiA/IFtcIueDremXqFwiLCBcIue6quW9leeJh1wiLCBcIumrmOe6p1wiXSA6IFtcIueDremXqFwiLCBcIuWWnOWJp1wiLCBcIumrmOe6p1wiXSB9KTtcbiAgICB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2RvdWJhbi9yZWNvbW1lbmRcIikge1xuICAgICAgaG9tZVJlcXVlc3RzLnB1c2gocmVxdWVzdC51cmwoKSk7XG4gICAgICBhd2FpdCBwZW5kaW5nO1xuICAgICAgaWYgKG1vZGUgPT09IFwiZXJyb3JcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgbWVzc2FnZTogXCJVcHN0cmVhbSB1bmF2YWlsYWJsZVwiIH0gfSwgNTAzKTtcbiAgICAgIGNvbnN0IHNlbGVjdGVkVGFnID0gdXJsLnNlYXJjaFBhcmFtcy5nZXQoXCJ0YWdcIik7XG4gICAgICBjb25zdCBzZWxlY3RlZFR5cGUgPSB1cmwuc2VhcmNoUGFyYW1zLmdldChcInR5cGVcIik7XG4gICAgICBjb25zdCBzdWJqZWN0cyA9IHNlbGVjdGVkVGFnID09PSBcIue6quW9leeJh1wiXG4gICAgICAgID8gW3sgaWQ6IFwidHYtZG9jdW1lbnRhcnlcIiwgdGl0bGU6IFwi57qq5b2V54mH57K+6YCJXCIsIGNvdmVyOiBcInBsYWNlaG9sZGVyLXBvc3Rlci5zdmdcIiwgcmF0ZTogXCI5LjFcIiwgdXJsOiBcIlwiIH1dXG4gICAgICAgIDogc2VsZWN0ZWRUeXBlID09PSBcInR2XCJcbiAgICAgICAgICA/IFt7IGlkOiBcInR2LTFcIiwgdGl0bGU6IFwi56S65L6L55S16KeG5YmnXCIsIGNvdmVyOiBcInBsYWNlaG9sZGVyLXBvc3Rlci5zdmdcIiwgcmF0ZTogXCI4LjZcIiwgdXJsOiBcIlwiIH1dXG4gICAgICAgICAgOiBbXG4gICAgICAgICAgICAgIHsgaWQ6IFwibW92aWUtMVwiLCB0aXRsZTogXCLnpLrkvovnlLXlvbFcIiwgY292ZXI6IFwiL21pc3NpbmctcG9zdGVyLmpwZ1wiLCByYXRlOiBcIjguOFwiLCB1cmw6IFwiXCIgfSxcbiAgICAgICAgICAgICAgeyBpZDogXCJtb3ZpZS0yXCIsIHRpdGxlOiBcIuekuuS+i+WJp+mbhlwiLCBjb3ZlcjogXCJwbGFjZWhvbGRlci1wb3N0ZXIuc3ZnXCIsIHJhdGU6IFwiOC4yXCIsIHVybDogXCJcIiB9LFxuICAgICAgICAgICAgICB7IGlkOiBcIm1vdmllLTNcIiwgdGl0bGU6IFwi56S65L6L57qq5b2V54mHXCIsIGNvdmVyOiBcInBsYWNlaG9sZGVyLXBvc3Rlci5zdmdcIiwgcmF0ZTogXCI5LjBcIiwgdXJsOiBcIlwiIH0sXG4gICAgICAgICAgICBdO1xuICAgICAgcmV0dXJuIGpzb24ocm91dGUsIHsgc3ViamVjdHM6IG1vZGUgPT09IFwiZW1wdHlcIiA/IFtdIDogc3ViamVjdHMgfSk7XG4gICAgfVxuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9zZWFyY2gtcGFyYWxsZWxcIikge1xuICAgICAgY29uc3Qgc2VhcmNoUmVxdWVzdCA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyBxdWVyeTogc3RyaW5nOyBzb3VyY2VzOiBBcnJheTx7IGlkOiBzdHJpbmcgfT4gfTtcbiAgICAgIHNlYXJjaFJlcXVlc3RzLnB1c2goc2VhcmNoUmVxdWVzdCk7XG4gICAgICBjb25zdCBldmVudHMgPSBvcHRpb25zLnNlYXJjaFVuYXZhaWxhYmxlXG4gICAgICAgID8gW1xuICAgICAgICAgICAgeyB0eXBlOiBcInN0YXJ0XCIsIHRvdGFsU291cmNlczogMSB9LFxuICAgICAgICAgICAgeyB0eXBlOiBcImVycm9yXCIsIGVycm9yOiB7IGNvZGU6IFwiU0VBUkNIX1NPVVJDRVNfVU5BVkFJTEFCTEVcIiwgbWVzc2FnZTogXCJObyBzb3VyY2UgcmV0dXJuZWQgYSB2YWxpZCByZXNwb25zZS5cIiB9IH0sXG4gICAgICAgICAgXVxuICAgICAgICA6IFtcbiAgICAgICAgICAgIHsgdHlwZTogXCJzdGFydFwiLCB0b3RhbFNvdXJjZXM6IDEgfSxcbiAgICAgICAgICAgIHsgdHlwZTogXCJ2aWRlb3NcIiwgc291cmNlOiBzb3VyY2UuaWQsIHZpZGVvczogW3sgdm9kX2lkOiBcInZpZGVvLTFcIiwgdm9kX25hbWU6IHNlYXJjaFJlc3VsdFRpdGxlID8/IHNlYXJjaFJlcXVlc3QucXVlcnkgfV0gfSxcbiAgICAgICAgICAgIHsgdHlwZTogXCJjb21wbGV0ZVwiLCB0b3RhbFZpZGVvc0ZvdW5kOiAxIH0sXG4gICAgICAgICAgXTtcbiAgICAgIHJldHVybiByb3V0ZS5mdWxmaWxsKHtcbiAgICAgICAgc3RhdHVzOiAyMDAsXG4gICAgICAgIGNvbnRlbnRUeXBlOiBcInRleHQvZXZlbnQtc3RyZWFtXCIsXG4gICAgICAgIGJvZHk6IGV2ZW50cy5tYXAoKGV2ZW50KSA9PiBgZGF0YTogJHtKU09OLnN0cmluZ2lmeShldmVudCl9XFxuXFxuYCkuam9pbihcIlwiKSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG5cbiAgcmV0dXJuIHtcbiAgICBob21lUmVxdWVzdHMsXG4gICAgdGFnUmVxdWVzdHMsXG4gICAgc2VhcmNoUmVxdWVzdHMsXG4gICAgcmVsZWFzZTogKCkgPT4ge1xuICAgICAgcmVsZWFzZVJlcXVlc3QoKTtcbiAgICAgIHBlbmRpbmcgPSBQcm9taXNlLnJlc29sdmUoKTtcbiAgICB9LFxuICAgIHNldE1vZGU6IChuZXh0TW9kZTogSG9tZU1vZGUpID0+IHsgbW9kZSA9IG5leHRNb2RlOyB9LFxuICB9O1xufVxuXG50ZXN0LmRlc2NyaWJlKFwicmV2aWV3ZWQgS1ZpZGVvIGJhc2ljIGhvbWVcIiwgKCkgPT4ge1xuICB0ZXN0LnVzZSh7IGxvY2FsZTogXCJ6aC1DTlwiLCB0aW1lem9uZUlkOiBcIkFzaWEvVGFpcGVpXCIsIGNvbG9yU2NoZW1lOiBcImRhcmtcIiB9KTtcblxuICB0ZXN0KFwidXNlcyB0aGUgc2FtZS1vcmlnaW4gZmVlZCBhbmQga2VlcHMgdGhlIGFwcHJvdmVkIGdyaWQgdXNhYmxlIGF0IGZvdXIgYnJlYWtwb2ludHNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja0hvbWVXb3JrZXIocGFnZS5jb250ZXh0KCksIFwic3VjY2Vzc1wiLCB0cnVlKTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAzMjAsIGhlaWdodDogMTAwMCB9KTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmt2aWRlby1ob21lLXN0YXRlW3JvbGU9c3RhdHVzXVwiKSkudG9Db250YWluVGV4dChcIuato+WcqOWKoOi9veeDremXqOWGheWuuVwiKTtcbiAgICB3b3JrZXIucmVsZWFzZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+IOekuuS+i+eUteW9sVwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+IOekuuS+i+eUteW9sVwiIH0pLmxvY2F0b3IoXCJpbWdcIikpXG4gICAgICAudG9IYXZlQXR0cmlidXRlKFwic3JjXCIsIC9wbGFjZWhvbGRlci1wb3N0ZXJcXC5zdmckLyk7XG5cbiAgICBjb25zdCByZXF1ZXN0ID0gbmV3IFVSTCh3b3JrZXIuaG9tZVJlcXVlc3RzWzBdKTtcbiAgICBleHBlY3QocmVxdWVzdC5vcmlnaW4pLnRvQmUobmV3IFVSTChwYWdlLnVybCgpKS5vcmlnaW4pO1xuICAgIGV4cGVjdChyZXF1ZXN0LnBhdGhuYW1lKS50b0JlKFwiL2FwaS9kb3ViYW4vcmVjb21tZW5kXCIpO1xuICAgIGV4cGVjdChyZXF1ZXN0LnNlYXJjaFBhcmFtcy5nZXQoXCJ0eXBlXCIpKS50b0JlKFwibW92aWVcIik7XG4gICAgZXhwZWN0KHJlcXVlc3Quc2VhcmNoUGFyYW1zLmdldChcInRhZ1wiKSkudG9CZShcIueDremXqFwiKTtcblxuICAgIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aCwgaGVpZ2h0OiB3aWR0aCA9PT0gMzIwID8gMTAwMCA6IDkwMCB9KTtcbiAgICAgIGNvbnN0IGdyaWQgPSBwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLW1vdmllLWdyaWRcIik7XG4gICAgICBhd2FpdCBleHBlY3QoZ3JpZC5sb2NhdG9yKFwiOnNjb3BlID4gKlwiKSkudG9IYXZlQ291bnQoMyk7XG4gICAgICBhd2FpdCBleHBlY3QoZ3JpZCkudG9CZVZpc2libGUoKTtcbiAgICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSB3aW5kb3cuaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gICAgfVxuXG4gICAgYXdhaXQgcGFnZS5hZGRTY3JpcHRUYWcoeyBjb250ZW50OiBheGUuc291cmNlIH0pO1xuICAgIGNvbnN0IHZpb2xhdGlvbnMgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IGFwaSA9ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IGF4ZTogdHlwZW9mIGltcG9ydChcImF4ZS1jb3JlXCIpIH0pLmF4ZTtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGFwaS5ydW4oZG9jdW1lbnQsIHsgcnVuT25seTogeyB0eXBlOiBcInRhZ1wiLCB2YWx1ZXM6IFtcIndjYWcyYVwiLCBcIndjYWcyYWFcIiwgXCJ3Y2FnMjFhYVwiXSB9IH0pO1xuICAgICAgcmV0dXJuIHJlc3VsdC52aW9sYXRpb25zLmZpbHRlcigoeyBpbXBhY3QgfSkgPT4gaW1wYWN0ID09PSBcInNlcmlvdXNcIiB8fCBpbXBhY3QgPT09IFwiY3JpdGljYWxcIik7XG4gICAgfSk7XG4gICAgZXhwZWN0KHZpb2xhdGlvbnMpLnRvRXF1YWwoW10pO1xuXG4gICAgY29uc3QgaW5wdXQgPSBwYWdlLmdldEJ5TGFiZWwoXCLmkJzntKLop4bpopHlhoXlrrlcIik7XG4gICAgYXdhaXQgaW5wdXQuZmlsbChcIueUteW9sVwiKTtcbiAgICBhd2FpdCBpbnB1dC5mb2N1cygpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJUYWJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmuIXpmaTmkJzntKJcIiB9KSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiVGFiXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pCc57SiXCIsIGV4YWN0OiB0cnVlIH0pKS50b0JlRm9jdXNlZCgpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJUYWJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnlLXlvbFcIiwgZXhhY3Q6IHRydWUgfSkpLnRvQmVGb2N1c2VkKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIlRhYlwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueUteinhuWJp1wiLCBleGFjdDogdHJ1ZSB9KSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiVGFiXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi566h55CG5qCH562+XCIsIGV4YWN0OiB0cnVlIH0pKS50b0JlRm9jdXNlZCgpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJUYWJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLng63pl6hcIiwgZXhhY3Q6IHRydWUgfSkpLnRvQmVGb2N1c2VkKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIlRhYlwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWWnOWJp1wiLCBleGFjdDogdHJ1ZSB9KSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiVGFiXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6auY57qnXCIsIGV4YWN0OiB0cnVlIH0pKS50b0JlRm9jdXNlZCgpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJUYWJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL4g56S65L6L55S15b2xXCIgfSkpLnRvQmVGb2N1c2VkKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVudGVyXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5zZWFyY2hSZXF1ZXN0cy5sZW5ndGgpLnRvQmUoMSk7XG4gICAgZXhwZWN0KHdvcmtlci5zZWFyY2hSZXF1ZXN0c1swXSkudG9NYXRjaE9iamVjdCh7IHF1ZXJ5OiBcIuekuuS+i+eUteW9sVwiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlKS50b0hhdmVVUkwoL1xcL3BsYXllclxcP2lkPXZpZGVvLTEmc291cmNlPXNvdXJjZS1ob21lJnRpdGxlPS8pO1xuICB9KTtcblxuICB0ZXN0KFwia2VlcHMgZW1wdHksIGZhaWx1cmUsIGFuZCByZXRyeSBzdGF0ZXMgZGV0ZXJtaW5pc3RpY1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrSG9tZVdvcmtlcihwYWdlLmNvbnRleHQoKSwgXCJlbXB0eVwiKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmt2aWRlby1ob21lLXN0YXRlW3JvbGU9c3RhdHVzXVwiKSkudG9IYXZlVGV4dChcIuaaguaXoOWGheWuuVwiKTtcblxuICAgIHdvcmtlci5zZXRNb2RlKFwiZXJyb3JcIik7XG4gICAgYXdhaXQgcGFnZS5yZWxvYWQoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmt2aWRlby1ob21lLXN0YXRlW3JvbGU9YWxlcnRdXCIpKS50b0NvbnRhaW5UZXh0KFwi5peg5rOV5Yqg6L2954Ot6Zeo5YaF5a65XCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+VXCIgfSkpLnRvQmVGb2N1c2VkKCk7XG5cbiAgICB3b3JrZXIuc2V0TW9kZShcInN1Y2Nlc3NcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumHjeivlVwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL4g56S65L6L55S15b2xXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIH0pO1xuXG4gIHRlc3QoXCJrZWVwcyB1bnJlbGF0ZWQgc2VhcmNoIHJlc3VsdHMgdmlzaWJsZSBpbnN0ZWFkIG9mIG9wZW5pbmcgdGhlIHdyb25nIGhvbWUgbW92aWVcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja0hvbWVXb3JrZXIocGFnZS5jb250ZXh0KCksIFwic3VjY2Vzc1wiLCBmYWxzZSwgXCLkuI3nm7jlhbPlvbHniYdcIik7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+IOekuuS+i+eUteW9sVwiIH0pLmNsaWNrKCk7XG5cbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuc2VhcmNoUmVxdWVzdHMubGVuZ3RoKS50b0JlKDEpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlKS5ub3QudG9IYXZlVVJMKC9cXC9wbGF5ZXJcXD8vKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLkuI3nm7jlhbPlvbHniYdcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgfSk7XG5cbiAgdGVzdChcInNob3dzIGEgc291cmNlIGVycm9yIGluc3RlYWQgb2YgYW4gZW1wdHkgcmVzdWx0IHdoZW4gZXZlcnkgc2VhcmNoIHNvdXJjZSBmYWlsc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrSG9tZVdvcmtlcihwYWdlLmNvbnRleHQoKSwgXCJzdWNjZXNzXCIsIGZhbHNlLCB1bmRlZmluZWQsIHsgc2VhcmNoVW5hdmFpbGFibGU6IHRydWUgfSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLmkJzntKLop4bpopHlhoXlrrlcIikuZmlsbChcIuekuuS+i+eUteW9sVwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pCc57SiXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG5cbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCcuZm9ybS1lcnJvcltyb2xlPVwiYWxlcnRcIl0nKSkudG9IYXZlVGV4dChcIuaJgOacieinhumikea6kOWdh+acqui/lOWbnuacieaViOaQnOe0ouWTjeW6lO+8jOivt+ajgOafpeinhumikea6kOmFjee9ruaIlue9kee7nOWQjumHjeivleOAglwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLmsqHmnInmib7liLDljLnphY3nu5PmnpzvvIzor7flsJ3or5Xlhbbku5blhbPplK7or43jgIJcIikpLnRvSGF2ZUNvdW50KDApO1xuXG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua4hemZpOaQnOe0olwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDnpLrkvovnlLXlvbFcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5zZWFyY2hSZXF1ZXN0cy5sZW5ndGgpLnRvQmUoMik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UpLm5vdC50b0hhdmVVUkwoL1xcL3BsYXllclxcPy8pO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJy5mb3JtLWVycm9yW3JvbGU9XCJhbGVydFwiXScpKS50b0hhdmVUZXh0KFwi5omA5pyJ6KeG6aKR5rqQ5Z2H5pyq6L+U5Zue5pyJ5pWI5pCc57Si5ZON5bqU77yM6K+35qOA5p+l6KeG6aKR5rqQ6YWN572u5oiW572R57uc5ZCO6YeN6K+V44CCXCIpO1xuICB9KTtcblxuICB0ZXN0KFwib3BlbnMgYSBkZWNvcmF0ZWQgdGl0bGUgcmV0dXJuZWQgZm9yIHRoZSBzZWxlY3RlZCBob21lIG1vdmllXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tIb21lV29ya2VyKHBhZ2UuY29udGV4dCgpLCBcInN1Y2Nlc3NcIiwgZmFsc2UsIFwi56S65L6L55S15b2x77yIMjAyNu+8iVwiKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL4g56S65L6L55S15b2xXCIgfSkuY2xpY2soKTtcblxuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5zZWFyY2hSZXF1ZXN0cy5sZW5ndGgpLnRvQmUoMSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UpLnRvSGF2ZVVSTCgvXFwvcGxheWVyXFw/aWQ9dmlkZW8tMSZzb3VyY2U9c291cmNlLWhvbWUmdGl0bGU9Lyk7XG4gIH0pO1xuXG4gIHRlc3QoXCJzd2l0Y2hlcyBtb3ZpZSwgVFYsIGFuZCBzZXJ2ZXItcHJvdmlkZWQgRG91YmFuIGNhdGVnb3JpZXMgaW5zaWRlIHRoZSByZXZpZXdlZCBob21lIHNoZWxsXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tIb21lV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAxMDI0LCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcblxuICAgIGNvbnN0IG1vdmllID0gcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueUteW9sVwiLCBleGFjdDogdHJ1ZSB9KTtcbiAgICBjb25zdCB0ZWxldmlzaW9uID0gcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueUteinhuWJp1wiLCBleGFjdDogdHJ1ZSB9KTtcbiAgICBhd2FpdCBleHBlY3QobW92aWUpLnRvSGF2ZUF0dHJpYnV0ZShcImFyaWEtcHJlc3NlZFwiLCBcInRydWVcIik7XG4gICAgYXdhaXQgZXhwZWN0KHRlbGV2aXNpb24pLnRvSGF2ZUF0dHJpYnV0ZShcImFyaWEtcHJlc3NlZFwiLCBcImZhbHNlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi54Ot6ZeoXCIsIGV4YWN0OiB0cnVlIH0pKS50b0hhdmVBdHRyaWJ1dGUoXCJhcmlhLXByZXNzZWRcIiwgXCJ0cnVlXCIpO1xuXG4gICAgY29uc3QgbW92aWVCb3ggPSBhd2FpdCBtb3ZpZS5ib3VuZGluZ0JveCgpO1xuICAgIGNvbnN0IHRlbGV2aXNpb25Cb3ggPSBhd2FpdCB0ZWxldmlzaW9uLmJvdW5kaW5nQm94KCk7XG4gICAgZXhwZWN0KG1vdmllQm94ICYmIHsgeDogTWF0aC5yb3VuZChtb3ZpZUJveC54KSwgeTogTWF0aC5yb3VuZChtb3ZpZUJveC55KSwgd2lkdGg6IE1hdGgucm91bmQobW92aWVCb3gud2lkdGgpLCBoZWlnaHQ6IE1hdGgucm91bmQobW92aWVCb3guaGVpZ2h0KSB9KVxuICAgICAgLnRvRXF1YWwoeyB4OiAzNTcsIHk6IDI4MSwgd2lkdGg6IDE1NSwgaGVpZ2h0OiA0MCB9KTtcbiAgICBleHBlY3QodGVsZXZpc2lvbkJveCAmJiB7IHg6IE1hdGgucm91bmQodGVsZXZpc2lvbkJveC54KSwgeTogTWF0aC5yb3VuZCh0ZWxldmlzaW9uQm94LnkpLCB3aWR0aDogTWF0aC5yb3VuZCh0ZWxldmlzaW9uQm94LndpZHRoKSwgaGVpZ2h0OiBNYXRoLnJvdW5kKHRlbGV2aXNpb25Cb3guaGVpZ2h0KSB9KVxuICAgICAgLnRvRXF1YWwoeyB4OiA1MTIsIHk6IDI4MSwgd2lkdGg6IDE1NSwgaGVpZ2h0OiA0MCB9KTtcblxuICAgIGF3YWl0IHRlbGV2aXNpb24uY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QodGVsZXZpc2lvbikudG9IYXZlQXR0cmlidXRlKFwiYXJpYS1wcmVzc2VkXCIsIFwidHJ1ZVwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDnpLrkvovnlLXop4bliadcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBjb25zdCB0dlJlcXVlc3QgPSBuZXcgVVJMKHdvcmtlci5ob21lUmVxdWVzdHMuYXQoLTEpISk7XG4gICAgZXhwZWN0KHR2UmVxdWVzdC5zZWFyY2hQYXJhbXMuZ2V0KFwidHlwZVwiKSkudG9CZShcInR2XCIpO1xuICAgIGV4cGVjdCh0dlJlcXVlc3Quc2VhcmNoUGFyYW1zLmdldChcInRhZ1wiKSkudG9CZShcIueDremXqFwiKTtcbiAgICBleHBlY3QobmV3IFVSTCh3b3JrZXIudGFnUmVxdWVzdHMuYXQoLTEpISkuc2VhcmNoUGFyYW1zLmdldChcInR5cGVcIikpLnRvQmUoXCJ0dlwiKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnuqrlvZXniYdcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDnuqrlvZXniYfnsr7pgIlcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBleHBlY3QobmV3IFVSTCh3b3JrZXIuaG9tZVJlcXVlc3RzLmF0KC0xKSEpLnNlYXJjaFBhcmFtcy5nZXQoXCJ0YWdcIikpLnRvQmUoXCLnuqrlvZXniYdcIik7XG5cbiAgICBhd2FpdCBtb3ZpZS5mb2N1cygpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJUYWJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHRlbGV2aXNpb24pLnRvQmVGb2N1c2VkKCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumrmOe6p1wiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlKS50b0hhdmVVUkwoL1xcL3ByZW1pdW1cXC8/JC8pO1xuICB9KTtcblxuICB0ZXN0KFwicHJlc2VydmVzIG9yaWdpbmFsIHF1ZXJpZXMgd2hpbGUgaGlzdG9yeSwgY29udmVyc2lvbiwga2V5Ym9hcmQsIGFuZCBhY2NvdW50IGlzb2xhdGlvbiBzdGF5IGRldGVybWluaXN0aWNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1zZWFyY2gtaGlzdG9yeTp2MTpvdGhlci11c2VyOnN0YW5kYXJkXCIsIEpTT04uc3RyaW5naWZ5KFt7IHF1ZXJ5OiBcIuWFtuS7lui0puaIt1wiLCB0aW1lc3RhbXA6IDEgfV0pKTtcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1zZWFyY2gtaGlzdG9yeTp2MTp2aWV3ZXItaG9tZTpwcmVtaXVtXCIsIEpTT04uc3RyaW5naWZ5KFt7IHF1ZXJ5OiBcIlByZW1pdW3ljoblj7JcIiwgdGltZXN0YW1wOiAxIH1dKSk7XG4gICAgfSk7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja0hvbWVXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDEwMjQsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuXG4gICAgY29uc3QgaW5wdXQgPSBwYWdlLmdldEJ5TGFiZWwoXCLmkJzntKLop4bpopHlhoXlrrlcIik7XG4gICAgY29uc3Qgc2VhcmNoID0gcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaQnOe0olwiLCBleGFjdDogdHJ1ZSB9KTtcbiAgICBjb25zdCBpbnB1dEJveCA9IGF3YWl0IGlucHV0LmJvdW5kaW5nQm94KCk7XG4gICAgY29uc3Qgc2VhcmNoQm94ID0gYXdhaXQgc2VhcmNoLmJvdW5kaW5nQm94KCk7XG4gICAgZXhwZWN0KGlucHV0Qm94ICYmIHsgeDogTWF0aC5yb3VuZChpbnB1dEJveC54KSwgeTogTWF0aC5yb3VuZChpbnB1dEJveC55KSwgd2lkdGg6IE1hdGgucm91bmQoaW5wdXRCb3gud2lkdGgpLCBoZWlnaHQ6IE1hdGgucm91bmQoaW5wdXRCb3guaGVpZ2h0KSB9KVxuICAgICAgLnRvRXF1YWwoeyB4OiAxMjgsIHk6IDE4Miwgd2lkdGg6IDc2OCwgaGVpZ2h0OiA2MiB9KTtcbiAgICBleHBlY3Qoc2VhcmNoQm94ICYmIHsgeDogTWF0aC5yb3VuZChzZWFyY2hCb3gueCksIHk6IE1hdGgucm91bmQoc2VhcmNoQm94LnkpLCB3aWR0aDogTWF0aC5yb3VuZChzZWFyY2hCb3gud2lkdGgpLCBoZWlnaHQ6IE1hdGgucm91bmQoc2VhcmNoQm94LmhlaWdodCkgfSlcbiAgICAgIC50b0VxdWFsKHsgeDogNzgwLCB5OiAxODksIHdpZHRoOiAxMDgsIGhlaWdodDogNDggfSk7XG5cbiAgICBhd2FpdCBpbnB1dC5maWxsKFwi57mB6auU6Zu75b2xXCIpO1xuICAgIGF3YWl0IGlucHV0LmRpc3BhdGNoRXZlbnQoXCJjb21wb3NpdGlvbnN0YXJ0XCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFbnRlclwiKTtcbiAgICBleHBlY3Qod29ya2VyLnNlYXJjaFJlcXVlc3RzKS50b0hhdmVMZW5ndGgoMCk7XG4gICAgYXdhaXQgaW5wdXQuZGlzcGF0Y2hFdmVudChcImNvbXBvc2l0aW9uZW5kXCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFbnRlclwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuc2VhcmNoUmVxdWVzdHMubGVuZ3RoKS50b0JlKDEpO1xuICAgIGV4cGVjdCh3b3JrZXIuc2VhcmNoUmVxdWVzdHNbMF0pLnRvTWF0Y2hPYmplY3QoeyBxdWVyeTogXCLnuYHkvZPnlLXlvbFcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoaW5wdXQpLnRvSGF2ZVZhbHVlKFwi57mB6auU6Zu75b2xXCIpO1xuXG4gICAgYXdhaXQgcGFnZS5yZWxvYWQoKTtcbiAgICBhd2FpdCBpbnB1dC5mb2N1cygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImxpc3Rib3hcIiwgeyBuYW1lOiBcIuaQnOe0ouWOhuWPslwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcIm9wdGlvblwiLCB7IG5hbWU6IC/nuYHpq5Tpm7vlvbEvIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcIm9wdGlvblwiLCB7IG5hbWU6IC/lhbbku5botKbmiLd8UHJlbWl1beWOhuWPsi8gfSkpLnRvSGF2ZUNvdW50KDApO1xuICAgIGF3YWl0IHBhZ2UuYWRkU2NyaXB0VGFnKHsgY29udGVudDogYXhlLnNvdXJjZSB9KTtcbiAgICBjb25zdCBoaXN0b3J5VmlvbGF0aW9ucyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgYXBpID0gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB0eXBlb2YgaW1wb3J0KFwiYXhlLWNvcmVcIikgfSkuYXhlO1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgYXBpLnJ1bihkb2N1bWVudCwgeyBydW5Pbmx5OiB7IHR5cGU6IFwidGFnXCIsIHZhbHVlczogW1wid2NhZzJhXCIsIFwid2NhZzJhYVwiLCBcIndjYWcyMWFhXCJdIH0gfSk7XG4gICAgICByZXR1cm4gcmVzdWx0LnZpb2xhdGlvbnMuZmlsdGVyKCh7IGltcGFjdCB9KSA9PiBpbXBhY3QgPT09IFwic2VyaW91c1wiIHx8IGltcGFjdCA9PT0gXCJjcml0aWNhbFwiKTtcbiAgICB9KTtcbiAgICBleHBlY3QoaGlzdG9yeVZpb2xhdGlvbnMpLnRvRXF1YWwoW10pO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJBcnJvd0Rvd25cIik7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVudGVyXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5zZWFyY2hSZXF1ZXN0cy5sZW5ndGgpLnRvQmUoMik7XG4gICAgZXhwZWN0KHdvcmtlci5zZWFyY2hSZXF1ZXN0c1sxXSkudG9NYXRjaE9iamVjdCh7IHF1ZXJ5OiBcIue5geS9k+eUteW9sVwiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChpbnB1dCkudG9IYXZlVmFsdWUoXCLnuYHpq5Tpm7vlvbFcIik7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5riF6Zmk5pCc57SiXCIgfSkuZm9jdXMoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRW50ZXJcIik7XG4gICAgYXdhaXQgaW5wdXQuZm9jdXMoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiQXJyb3dEb3duXCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJEZWxldGVcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwibGlzdGJveFwiLCB7IG5hbWU6IFwi5pCc57Si5Y6G5Y+yXCIgfSkpLnRvSGF2ZUNvdW50KDApO1xuXG4gICAgZm9yIChjb25zdCBxdWVyeSBvZiBbXCJBbHBoYVwiLCBcIkJldGFcIl0pIHtcbiAgICAgIGF3YWl0IGlucHV0LmZpbGwocXVlcnkpO1xuICAgICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVudGVyXCIpO1xuICAgICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLnNlYXJjaFJlcXVlc3RzLmxlbmd0aCkudG9CZShxdWVyeSA9PT0gXCJBbHBoYVwiID8gMyA6IDQpO1xuICAgICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua4hemZpOaQnOe0olwiIH0pLmZvY3VzKCk7XG4gICAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRW50ZXJcIik7XG4gICAgfVxuICAgIGF3YWl0IGlucHV0LmZvY3VzKCk7XG4gICAgY29uc3QgaGlzdG9yeUxpc3Rib3ggPSBwYWdlLmdldEJ5Um9sZShcImxpc3Rib3hcIiwgeyBuYW1lOiBcIuaQnOe0ouWOhuWPslwiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChoaXN0b3J5TGlzdGJveC5nZXRCeVJvbGUoXCJvcHRpb25cIikuYWxsVGV4dENvbnRlbnRzKCkpLnJlc29sdmVzLnRvRXF1YWwoZXhwZWN0LmFycmF5Q29udGFpbmluZyhbZXhwZWN0LnN0cmluZ01hdGNoaW5nKC9CZXRhLyksIGV4cGVjdC5zdHJpbmdNYXRjaGluZygvQWxwaGEvKV0pKTtcbiAgICBjb25zdCBoaXN0b3J5T3B0aW9ucyA9IGhpc3RvcnlMaXN0Ym94LmdldEJ5Um9sZShcIm9wdGlvblwiKTtcbiAgICBleHBlY3QoYXdhaXQgaGlzdG9yeU9wdGlvbnMubnRoKDApLnRleHRDb250ZW50KCkpLnRvQ29udGFpbihcIkJldGFcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua4hemZpOaJgOacieWOhuWPslwiIH0pLmZvY3VzKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVudGVyXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImxpc3Rib3hcIiwgeyBuYW1lOiBcIuaQnOe0ouWOhuWPslwiIH0pKS50b0hhdmVDb3VudCgwKTtcblxuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDMyMCwgaGVpZ2h0OiAxMDAwIH0pO1xuICAgIGNvbnN0IG1vYmlsZUlucHV0Qm94ID0gYXdhaXQgaW5wdXQuYm91bmRpbmdCb3goKTtcbiAgICBjb25zdCBtb2JpbGVTZWFyY2hCb3ggPSBhd2FpdCBzZWFyY2guYm91bmRpbmdCb3goKTtcbiAgICBleHBlY3QobW9iaWxlSW5wdXRCb3ggJiYgeyB4OiBNYXRoLnJvdW5kKG1vYmlsZUlucHV0Qm94LngpLCB5OiBNYXRoLnJvdW5kKG1vYmlsZUlucHV0Qm94LnkpLCB3aWR0aDogTWF0aC5yb3VuZChtb2JpbGVJbnB1dEJveC53aWR0aCksIGhlaWdodDogTWF0aC5yb3VuZChtb2JpbGVJbnB1dEJveC5oZWlnaHQpIH0pXG4gICAgICAudG9FcXVhbCh7IHg6IDE2LCB5OiAxNjQsIHdpZHRoOiAyODgsIGhlaWdodDogNTAgfSk7XG4gICAgZXhwZWN0KG1vYmlsZVNlYXJjaEJveCAmJiB7IHg6IE1hdGgucm91bmQobW9iaWxlU2VhcmNoQm94LngpLCB5OiBNYXRoLnJvdW5kKG1vYmlsZVNlYXJjaEJveC55KSwgd2lkdGg6IE1hdGgucm91bmQobW9iaWxlU2VhcmNoQm94LndpZHRoKSwgaGVpZ2h0OiBNYXRoLnJvdW5kKG1vYmlsZVNlYXJjaEJveC5oZWlnaHQpIH0pXG4gICAgICAudG9FcXVhbCh7IHg6IDI0NCwgeTogMTY3LCB3aWR0aDogNTIsIGhlaWdodDogNDQgfSk7XG4gIH0pO1xufSk7XG5cbmZvciAoY29uc3QgW2xvY2FsZSwgZXhwZWN0ZWRdIG9mIFtcbiAgW1wiemgtQ05cIiwgeyBsYW5nOiBcInpoLUNOXCIsIGxhYmVsOiBcIuaQnOe0ouinhumikeWGheWuuVwiLCBidXR0b246IFwi5pCc57SiXCIsIGhpc3Rvcnk6IFwi5pCc57Si5Y6G5Y+yXCIsIGNsZWFyOiBcIua4hemZpOaJgOacieWOhuWPslwiIH1dLFxuICBbXCJ6aC1UV1wiLCB7IGxhbmc6IFwiemgtVFdcIiwgbGFiZWw6IFwi5pCc5bCL5b2x6KaW5YWn5a65XCIsIGJ1dHRvbjogXCLmkJzlsItcIiwgaGlzdG9yeTogXCLmkJzlsIvoqJjpjIRcIiwgY2xlYXI6IFwi5riF6Zmk5omA5pyJ6KiY6YyEXCIgfV0sXG4gIFtcImVuLVVTXCIsIHsgbGFuZzogXCJlblwiLCBsYWJlbDogXCJTZWFyY2ggdmlkZW9zXCIsIGJ1dHRvbjogXCJTZWFyY2hcIiwgaGlzdG9yeTogXCJTZWFyY2ggaGlzdG9yeVwiLCBjbGVhcjogXCJDbGVhciBhbGwgaGlzdG9yeVwiIH1dLFxuXSBhcyBjb25zdCkge1xuICB0ZXN0LmRlc2NyaWJlKGBiYXNpYyBob21lIGxvY2FsZSAke2xvY2FsZX1gLCAoKSA9PiB7XG4gICAgdGVzdC51c2UoeyBsb2NhbGUgfSk7XG4gICAgdGVzdChcInJlbmRlcnMgbG9jYWxpemVkIGNvbnRyb2xzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgICAgYXdhaXQgcGFnZS5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LXNlYXJjaC1oaXN0b3J5OnYxOnZpZXdlci1ob21lOnN0YW5kYXJkXCIsIEpTT04uc3RyaW5naWZ5KFt7IHF1ZXJ5OiBcIkhpc3RvcnlcIiwgdGltZXN0YW1wOiAxIH1dKSk7XG4gICAgICB9KTtcbiAgICAgIGF3YWl0IG1vY2tIb21lV29ya2VyKHBhZ2UuY29udGV4dCgpLCBcImVtcHR5XCIpO1xuICAgICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gICAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeUxhYmVsKGV4cGVjdGVkLmxhYmVsKSkudG9CZVZpc2libGUoKTtcbiAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IGV4cGVjdGVkLmJ1dHRvbiwgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaHRtbFwiKSkudG9IYXZlQXR0cmlidXRlKFwibGFuZ1wiLCBleHBlY3RlZC5sYW5nKTtcbiAgICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChleHBlY3RlZC5sYWJlbCkuZm9jdXMoKTtcbiAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImxpc3Rib3hcIiwgeyBuYW1lOiBleHBlY3RlZC5oaXN0b3J5IH0pKS50b0JlVmlzaWJsZSgpO1xuICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogZXhwZWN0ZWQuY2xlYXIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJvcHRpb25cIiwgeyBuYW1lOiBcIkhpc3RvcnlcIiB9KSkudG9IYXZlQXR0cmlidXRlKFwiYXJpYS1rZXlzaG9ydGN1dHNcIiwgXCJEZWxldGVcIik7XG4gICAgfSk7XG4gIH0pO1xufVxuIl0sIm1hcHBpbmdzIjoiQUFBQSxTQUFTQSxNQUFNLEVBQUVDLElBQUksUUFBeUMsa0JBQWtCO0FBQ2hGLE9BQU9DLEdBQUcsTUFBTSxVQUFVO0FBUTFCLE1BQU1DLE9BQU8sR0FBRztFQUNkQyxTQUFTLEVBQUUsYUFBYTtFQUN4QkMsU0FBUyxFQUFFLGFBQWE7RUFDeEJDLFFBQVEsRUFBRSxRQUFRO0VBQ2xCQyxJQUFJLEVBQUUsUUFBUTtFQUNkQyxJQUFJLEVBQUUsUUFBUTtFQUNkQyxpQkFBaUIsRUFBRSxFQUFFO0VBQ3JCQyxJQUFJLEVBQUU7QUFDUixDQUFDO0FBRUQsTUFBTUMsYUFBYSxHQUFHO0VBQ3BCQyxPQUFPLEVBQUU7SUFBRUMsTUFBTSxFQUFFLE9BQU87SUFBRUMsS0FBSyxFQUFFLE9BQU87SUFBRUMsV0FBVyxFQUFFO0VBQUUsQ0FBQztFQUM1REMsSUFBSSxFQUFFO0lBQUVULElBQUksRUFBRSxVQUFVO0lBQUVVLEtBQUssRUFBRSxVQUFVO0lBQUVDLFdBQVcsRUFBRSxlQUFlO0lBQUVDLE9BQU8sRUFBRTtFQUFZLENBQUM7RUFDakdDLFlBQVksRUFBRTtJQUFFQyxPQUFPLEVBQUUsSUFBSTtJQUFFQyxPQUFPLEVBQUU7RUFBTSxDQUFDO0VBQy9DQyxVQUFVLEVBQUUsRUFBRTtFQUNkQyxpQkFBaUIsRUFBRTtJQUFFQyxhQUFhLEVBQUU7TUFBRUMsT0FBTyxFQUFFLEtBQUs7TUFBRUMsU0FBUyxFQUFFLElBQUk7TUFBRUMsVUFBVSxFQUFFO0lBQUs7RUFBRSxDQUFDO0VBQzNGQyxhQUFhLEVBQUU7QUFDakIsQ0FBQztBQUVELE1BQU1DLE1BQU0sR0FBRztFQUNiQyxFQUFFLEVBQUUsYUFBYTtFQUNqQkMsU0FBUyxFQUFFLENBQUM7RUFDWnpCLElBQUksRUFBRSxnQkFBZ0I7RUFDdEIwQixPQUFPLEVBQUUsdUJBQXVCO0VBQ2hDUCxPQUFPLEVBQUU7QUFDWCxDQUFDO0FBRUQsTUFBTVEsWUFBWSxHQUFHQSxDQUFDQyxJQUEwQixFQUFFQyxPQUFPLEdBQUcsQ0FBQ04sTUFBTSxDQUFDLE1BQU07RUFDeEVLLElBQUk7RUFDSkUsT0FBTyxFQUFFLENBQUM7RUFDVkwsU0FBUyxFQUFFLElBQXFCO0VBQ2hDTSxPQUFPLEVBQUVILElBQUksS0FBSyxRQUFRLEdBQ3RCO0lBQUVJLE1BQU0sRUFBRSxDQUFDLENBQUM7SUFBRUgsT0FBTztJQUFFSSxhQUFhLEVBQUUsRUFBRTtJQUFFQyxVQUFVLEVBQUU7RUFBRyxDQUFDLEdBQzFEO0lBQUVDLE9BQU8sRUFBRSxFQUFFO0lBQUVDLFNBQVMsRUFBRSxFQUFFO0lBQUVGLFVBQVUsRUFBRTtFQUFHO0FBQ25ELENBQUMsQ0FBQztBQUVGLGVBQWVHLElBQUlBLENBQUNDLEtBQVksRUFBRUMsSUFBYSxFQUFFQyxNQUFNLEdBQUcsR0FBRyxFQUFFO0VBQzdELE1BQU1GLEtBQUssQ0FBQ0csT0FBTyxDQUFDO0lBQUVELE1BQU07SUFBRUUsV0FBVyxFQUFFLGtCQUFrQjtJQUFFSCxJQUFJLEVBQUVJLElBQUksQ0FBQ0MsU0FBUyxDQUFDTCxJQUFJO0VBQUUsQ0FBQyxDQUFDO0FBQzlGO0FBRUEsZUFBZU0sY0FBY0EsQ0FDM0JDLE9BQXVCLEVBQ3ZCQyxXQUFxQixHQUFHLFNBQVMsRUFDakNDLFFBQVEsR0FBRyxLQUFLLEVBQ2hCQyxpQkFBMEIsRUFDMUJDLE9BQXdCLEdBQUcsQ0FBQyxDQUFDLEVBQzdCO0VBQ0EsSUFBSS9DLElBQUksR0FBRzRDLFdBQVc7RUFDdEIsSUFBSUksY0FBYyxHQUFHQSxDQUFBLEtBQU0sQ0FBQyxDQUFDO0VBQzdCLElBQUlDLE9BQU8sR0FBR0osUUFBUSxHQUFHLElBQUlLLE9BQU8sQ0FBUUMsT0FBTyxJQUFLO0lBQUVILGNBQWMsR0FBR0csT0FBTztFQUFFLENBQUMsQ0FBQyxHQUFHRCxPQUFPLENBQUNDLE9BQU8sQ0FBQyxDQUFDO0VBQzFHLE1BQU1DLFlBQXNCLEdBQUcsRUFBRTtFQUNqQyxNQUFNQyxXQUFxQixHQUFHLEVBQUU7RUFDaEMsTUFBTUMsY0FBeUIsR0FBRyxFQUFFO0VBQ3BDLE1BQU1DLGNBQWMsR0FBRy9CLFlBQVksQ0FBQyxRQUFRLENBQUM7RUFFN0MsTUFBTW1CLE9BQU8sQ0FBQ1IsS0FBSyxDQUFDLFdBQVcsRUFBRSxNQUFPQSxLQUFLLElBQUs7SUFDaEQsTUFBTXFCLE9BQU8sR0FBR3JCLEtBQUssQ0FBQ3FCLE9BQU8sQ0FBQyxDQUFDO0lBQy9CLE1BQU1DLEdBQUcsR0FBRyxJQUFJQyxHQUFHLENBQUNGLE9BQU8sQ0FBQ0MsR0FBRyxDQUFDLENBQUMsQ0FBQztJQUNsQyxJQUFJQSxHQUFHLENBQUNFLFFBQVEsS0FBSyxhQUFhLEVBQUUsT0FBT3pCLElBQUksQ0FBQ0MsS0FBSyxFQUFFbEMsYUFBYSxDQUFDO0lBQ3JFLElBQUl3RCxHQUFHLENBQUNFLFFBQVEsS0FBSyxtQkFBbUIsRUFBRSxPQUFPekIsSUFBSSxDQUFDQyxLQUFLLEVBQUU7TUFBRWhCLGFBQWEsRUFBRSxJQUFJO01BQUUxQjtJQUFRLENBQUMsQ0FBQztJQUM5RixJQUFJZ0UsR0FBRyxDQUFDRSxRQUFRLEtBQUssa0JBQWtCLEVBQUUsT0FBT3pCLElBQUksQ0FBQ0MsS0FBSyxFQUFFb0IsY0FBYyxDQUFDO0lBQzNFLElBQUlFLEdBQUcsQ0FBQ0UsUUFBUSxLQUFLLGdCQUFnQixFQUFFLE9BQU96QixJQUFJLENBQUNDLEtBQUssRUFBRVgsWUFBWSxDQUFDLFNBQVMsQ0FBQyxDQUFDO0lBQ2xGLElBQUlpQyxHQUFHLENBQUNFLFFBQVEsS0FBSyxrQkFBa0IsRUFBRTtNQUN2Q04sV0FBVyxDQUFDTyxJQUFJLENBQUNKLE9BQU8sQ0FBQ0MsR0FBRyxDQUFDLENBQUMsQ0FBQztNQUMvQixPQUFPdkIsSUFBSSxDQUFDQyxLQUFLLEVBQUU7UUFBRTBCLElBQUksRUFBRUosR0FBRyxDQUFDSyxZQUFZLENBQUNDLEdBQUcsQ0FBQyxNQUFNLENBQUMsS0FBSyxJQUFJLEdBQUcsQ0FBQyxJQUFJLEVBQUUsS0FBSyxFQUFFLElBQUksQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJO01BQUUsQ0FBQyxDQUFDO0lBQ2hIO0lBQ0EsSUFBSU4sR0FBRyxDQUFDRSxRQUFRLEtBQUssdUJBQXVCLEVBQUU7TUFDNUNQLFlBQVksQ0FBQ1EsSUFBSSxDQUFDSixPQUFPLENBQUNDLEdBQUcsQ0FBQyxDQUFDLENBQUM7TUFDaEMsTUFBTVIsT0FBTztNQUNiLElBQUlqRCxJQUFJLEtBQUssT0FBTyxFQUFFLE9BQU9rQyxJQUFJLENBQUNDLEtBQUssRUFBRTtRQUFFNkIsS0FBSyxFQUFFO1VBQUVDLE9BQU8sRUFBRTtRQUF1QjtNQUFFLENBQUMsRUFBRSxHQUFHLENBQUM7TUFDN0YsTUFBTUMsV0FBVyxHQUFHVCxHQUFHLENBQUNLLFlBQVksQ0FBQ0MsR0FBRyxDQUFDLEtBQUssQ0FBQztNQUMvQyxNQUFNSSxZQUFZLEdBQUdWLEdBQUcsQ0FBQ0ssWUFBWSxDQUFDQyxHQUFHLENBQUMsTUFBTSxDQUFDO01BQ2pELE1BQU1LLFFBQVEsR0FBR0YsV0FBVyxLQUFLLEtBQUssR0FDbEMsQ0FBQztRQUFFN0MsRUFBRSxFQUFFLGdCQUFnQjtRQUFFZCxLQUFLLEVBQUUsT0FBTztRQUFFOEQsS0FBSyxFQUFFLHdCQUF3QjtRQUFFQyxJQUFJLEVBQUUsS0FBSztRQUFFYixHQUFHLEVBQUU7TUFBRyxDQUFDLENBQUMsR0FDakdVLFlBQVksS0FBSyxJQUFJLEdBQ25CLENBQUM7UUFBRTlDLEVBQUUsRUFBRSxNQUFNO1FBQUVkLEtBQUssRUFBRSxPQUFPO1FBQUU4RCxLQUFLLEVBQUUsd0JBQXdCO1FBQUVDLElBQUksRUFBRSxLQUFLO1FBQUViLEdBQUcsRUFBRTtNQUFHLENBQUMsQ0FBQyxHQUN2RixDQUNFO1FBQUVwQyxFQUFFLEVBQUUsU0FBUztRQUFFZCxLQUFLLEVBQUUsTUFBTTtRQUFFOEQsS0FBSyxFQUFFLHFCQUFxQjtRQUFFQyxJQUFJLEVBQUUsS0FBSztRQUFFYixHQUFHLEVBQUU7TUFBRyxDQUFDLEVBQ3BGO1FBQUVwQyxFQUFFLEVBQUUsU0FBUztRQUFFZCxLQUFLLEVBQUUsTUFBTTtRQUFFOEQsS0FBSyxFQUFFLHdCQUF3QjtRQUFFQyxJQUFJLEVBQUUsS0FBSztRQUFFYixHQUFHLEVBQUU7TUFBRyxDQUFDLEVBQ3ZGO1FBQUVwQyxFQUFFLEVBQUUsU0FBUztRQUFFZCxLQUFLLEVBQUUsT0FBTztRQUFFOEQsS0FBSyxFQUFFLHdCQUF3QjtRQUFFQyxJQUFJLEVBQUUsS0FBSztRQUFFYixHQUFHLEVBQUU7TUFBRyxDQUFDLENBQ3pGO01BQ1AsT0FBT3ZCLElBQUksQ0FBQ0MsS0FBSyxFQUFFO1FBQUVpQyxRQUFRLEVBQUVwRSxJQUFJLEtBQUssT0FBTyxHQUFHLEVBQUUsR0FBR29FO01BQVMsQ0FBQyxDQUFDO0lBQ3BFO0lBQ0EsSUFBSVgsR0FBRyxDQUFDRSxRQUFRLEtBQUssc0JBQXNCLEVBQUU7TUFDM0MsTUFBTVksYUFBYSxHQUFHZixPQUFPLENBQUNnQixZQUFZLENBQUMsQ0FBc0Q7TUFDakdsQixjQUFjLENBQUNNLElBQUksQ0FBQ1csYUFBYSxDQUFDO01BQ2xDLE1BQU1FLE1BQU0sR0FBRzFCLE9BQU8sQ0FBQzJCLGlCQUFpQixHQUNwQyxDQUNFO1FBQUVDLElBQUksRUFBRSxPQUFPO1FBQUVDLFlBQVksRUFBRTtNQUFFLENBQUMsRUFDbEM7UUFBRUQsSUFBSSxFQUFFLE9BQU87UUFBRVgsS0FBSyxFQUFFO1VBQUVhLElBQUksRUFBRSw0QkFBNEI7VUFBRVosT0FBTyxFQUFFO1FBQXVDO01BQUUsQ0FBQyxDQUNsSCxHQUNELENBQ0U7UUFBRVUsSUFBSSxFQUFFLE9BQU87UUFBRUMsWUFBWSxFQUFFO01BQUUsQ0FBQyxFQUNsQztRQUFFRCxJQUFJLEVBQUUsUUFBUTtRQUFFdkQsTUFBTSxFQUFFQSxNQUFNLENBQUNDLEVBQUU7UUFBRXlELE1BQU0sRUFBRSxDQUFDO1VBQUVDLE1BQU0sRUFBRSxTQUFTO1VBQUVDLFFBQVEsRUFBRWxDLGlCQUFpQixhQUFqQkEsaUJBQWlCLGNBQWpCQSxpQkFBaUIsR0FBSXlCLGFBQWEsQ0FBQ1U7UUFBTSxDQUFDO01BQUUsQ0FBQyxFQUMxSDtRQUFFTixJQUFJLEVBQUUsVUFBVTtRQUFFTyxnQkFBZ0IsRUFBRTtNQUFFLENBQUMsQ0FDMUM7TUFDTCxPQUFPL0MsS0FBSyxDQUFDRyxPQUFPLENBQUM7UUFDbkJELE1BQU0sRUFBRSxHQUFHO1FBQ1hFLFdBQVcsRUFBRSxtQkFBbUI7UUFDaENILElBQUksRUFBRXFDLE1BQU0sQ0FBQ1UsR0FBRyxDQUFFQyxLQUFLLElBQUssU0FBUzVDLElBQUksQ0FBQ0MsU0FBUyxDQUFDMkMsS0FBSyxDQUFDLE1BQU0sQ0FBQyxDQUFDQyxJQUFJLENBQUMsRUFBRTtNQUMzRSxDQUFDLENBQUM7SUFDSjtJQUNBLE9BQU9uRCxJQUFJLENBQUNDLEtBQUssRUFBRTtNQUFFNkIsS0FBSyxFQUFFO1FBQUVhLElBQUksRUFBRTtNQUFZO0lBQUUsQ0FBQyxFQUFFLEdBQUcsQ0FBQztFQUMzRCxDQUFDLENBQUM7RUFFRixPQUFPO0lBQ0x6QixZQUFZO0lBQ1pDLFdBQVc7SUFDWEMsY0FBYztJQUNkcEQsT0FBTyxFQUFFQSxDQUFBLEtBQU07TUFDYjhDLGNBQWMsQ0FBQyxDQUFDO01BQ2hCQyxPQUFPLEdBQUdDLE9BQU8sQ0FBQ0MsT0FBTyxDQUFDLENBQUM7SUFDN0IsQ0FBQztJQUNEbUMsT0FBTyxFQUFHQyxRQUFrQixJQUFLO01BQUV2RixJQUFJLEdBQUd1RixRQUFRO0lBQUU7RUFDdEQsQ0FBQztBQUNIO0FBRUFoRyxJQUFJLENBQUNpRyxRQUFRLENBQUMsNEJBQTRCLEVBQUUsTUFBTTtFQUNoRGpHLElBQUksQ0FBQ2tHLEdBQUcsQ0FBQztJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxVQUFVLEVBQUUsYUFBYTtJQUFFQyxXQUFXLEVBQUU7RUFBTyxDQUFDLENBQUM7RUFFN0VyRyxJQUFJLENBQUMsa0ZBQWtGLEVBQUUsT0FBTztJQUFFc0c7RUFBSyxDQUFDLEtBQUs7SUFDM0csTUFBTTFGLE1BQU0sR0FBRyxNQUFNdUMsY0FBYyxDQUFDbUQsSUFBSSxDQUFDbEQsT0FBTyxDQUFDLENBQUMsRUFBRSxTQUFTLEVBQUUsSUFBSSxDQUFDO0lBQ3BFLE1BQU1rRCxJQUFJLENBQUNDLGVBQWUsQ0FBQztNQUFFQyxLQUFLLEVBQUUsR0FBRztNQUFFQyxNQUFNLEVBQUU7SUFBSyxDQUFDLENBQUM7SUFDeEQsTUFBTUgsSUFBSSxDQUFDSSxJQUFJLENBQUMsSUFBSSxDQUFDO0lBQ3JCLE1BQU0zRyxNQUFNLENBQUN1RyxJQUFJLENBQUNLLE9BQU8sQ0FBQyxpQ0FBaUMsQ0FBQyxDQUFDLENBQUNDLGFBQWEsQ0FBQyxVQUFVLENBQUM7SUFDdkZoRyxNQUFNLENBQUNELE9BQU8sQ0FBQyxDQUFDO0lBQ2hCLE1BQU1aLE1BQU0sQ0FBQ3VHLElBQUksQ0FBQ08sU0FBUyxDQUFDLFFBQVEsRUFBRTtNQUFFdkcsSUFBSSxFQUFFO0lBQVUsQ0FBQyxDQUFDLENBQUMsQ0FBQ3dHLFdBQVcsQ0FBQyxDQUFDO0lBQ3pFLE1BQU0vRyxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRTtJQUFVLENBQUMsQ0FBQyxDQUFDcUcsT0FBTyxDQUFDLEtBQUssQ0FBQyxDQUFDLENBQ3ZFSSxlQUFlLENBQUMsS0FBSyxFQUFFLDBCQUEwQixDQUFDO0lBRXJELE1BQU05QyxPQUFPLEdBQUcsSUFBSUUsR0FBRyxDQUFDdkQsTUFBTSxDQUFDaUQsWUFBWSxDQUFDLENBQUMsQ0FBQyxDQUFDO0lBQy9DOUQsTUFBTSxDQUFDa0UsT0FBTyxDQUFDK0MsTUFBTSxDQUFDLENBQUNDLElBQUksQ0FBQyxJQUFJOUMsR0FBRyxDQUFDbUMsSUFBSSxDQUFDcEMsR0FBRyxDQUFDLENBQUMsQ0FBQyxDQUFDOEMsTUFBTSxDQUFDO0lBQ3ZEakgsTUFBTSxDQUFDa0UsT0FBTyxDQUFDRyxRQUFRLENBQUMsQ0FBQzZDLElBQUksQ0FBQyx1QkFBdUIsQ0FBQztJQUN0RGxILE1BQU0sQ0FBQ2tFLE9BQU8sQ0FBQ00sWUFBWSxDQUFDQyxHQUFHLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQ3lDLElBQUksQ0FBQyxPQUFPLENBQUM7SUFDdERsSCxNQUFNLENBQUNrRSxPQUFPLENBQUNNLFlBQVksQ0FBQ0MsR0FBRyxDQUFDLEtBQUssQ0FBQyxDQUFDLENBQUN5QyxJQUFJLENBQUMsSUFBSSxDQUFDO0lBRWxELEtBQUssTUFBTVQsS0FBSyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsRUFBRSxJQUFJLEVBQUUsSUFBSSxDQUFDLEVBQUU7TUFDMUMsTUFBTUYsSUFBSSxDQUFDQyxlQUFlLENBQUM7UUFBRUMsS0FBSztRQUFFQyxNQUFNLEVBQUVELEtBQUssS0FBSyxHQUFHLEdBQUcsSUFBSSxHQUFHO01BQUksQ0FBQyxDQUFDO01BQ3pFLE1BQU1VLElBQUksR0FBR1osSUFBSSxDQUFDSyxPQUFPLENBQUMsb0JBQW9CLENBQUM7TUFDL0MsTUFBTTVHLE1BQU0sQ0FBQ21ILElBQUksQ0FBQ1AsT0FBTyxDQUFDLFlBQVksQ0FBQyxDQUFDLENBQUNRLFdBQVcsQ0FBQyxDQUFDLENBQUM7TUFDdkQsTUFBTXBILE1BQU0sQ0FBQ21ILElBQUksQ0FBQyxDQUFDSixXQUFXLENBQUMsQ0FBQztNQUNoQy9HLE1BQU0sQ0FBQyxNQUFNdUcsSUFBSSxDQUFDYyxRQUFRLENBQUMsTUFBTUMsUUFBUSxDQUFDQyxlQUFlLENBQUNDLFdBQVcsSUFBSUMsTUFBTSxDQUFDQyxVQUFVLENBQUMsQ0FBQyxDQUFDUixJQUFJLENBQUMsSUFBSSxDQUFDO0lBQ3pHO0lBRUEsTUFBTVgsSUFBSSxDQUFDb0IsWUFBWSxDQUFDO01BQUVDLE9BQU8sRUFBRTFILEdBQUcsQ0FBQzRCO0lBQU8sQ0FBQyxDQUFDO0lBQ2hELE1BQU0rRixVQUFVLEdBQUcsTUFBTXRCLElBQUksQ0FBQ2MsUUFBUSxDQUFDLFlBQVk7TUFDakQsTUFBTVMsR0FBRyxHQUFJTCxNQUFNLENBQW1EdkgsR0FBRztNQUN6RSxNQUFNNkgsTUFBTSxHQUFHLE1BQU1ELEdBQUcsQ0FBQ0UsR0FBRyxDQUFDVixRQUFRLEVBQUU7UUFBRVcsT0FBTyxFQUFFO1VBQUU1QyxJQUFJLEVBQUUsS0FBSztVQUFFNkMsTUFBTSxFQUFFLENBQUMsUUFBUSxFQUFFLFNBQVMsRUFBRSxVQUFVO1FBQUU7TUFBRSxDQUFDLENBQUM7TUFDL0csT0FBT0gsTUFBTSxDQUFDRixVQUFVLENBQUNNLE1BQU0sQ0FBQyxDQUFDO1FBQUVDO01BQU8sQ0FBQyxLQUFLQSxNQUFNLEtBQUssU0FBUyxJQUFJQSxNQUFNLEtBQUssVUFBVSxDQUFDO0lBQ2hHLENBQUMsQ0FBQztJQUNGcEksTUFBTSxDQUFDNkgsVUFBVSxDQUFDLENBQUNRLE9BQU8sQ0FBQyxFQUFFLENBQUM7SUFFOUIsTUFBTUMsS0FBSyxHQUFHL0IsSUFBSSxDQUFDZ0MsVUFBVSxDQUFDLFFBQVEsQ0FBQztJQUN2QyxNQUFNRCxLQUFLLENBQUNFLElBQUksQ0FBQyxJQUFJLENBQUM7SUFDdEIsTUFBTUYsS0FBSyxDQUFDRyxLQUFLLENBQUMsQ0FBQztJQUNuQixNQUFNbEMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBQ2hDLE1BQU0zSSxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRTtJQUFPLENBQUMsQ0FBQyxDQUFDLENBQUNxSSxXQUFXLENBQUMsQ0FBQztJQUN0RSxNQUFNckMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBQ2hDLE1BQU0zSSxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRSxJQUFJO01BQUVzSSxLQUFLLEVBQUU7SUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDRCxXQUFXLENBQUMsQ0FBQztJQUNqRixNQUFNckMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBQ2hDLE1BQU0zSSxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRSxJQUFJO01BQUVzSSxLQUFLLEVBQUU7SUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDRCxXQUFXLENBQUMsQ0FBQztJQUNqRixNQUFNckMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBQ2hDLE1BQU0zSSxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRSxLQUFLO01BQUVzSSxLQUFLLEVBQUU7SUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDRCxXQUFXLENBQUMsQ0FBQztJQUNsRixNQUFNckMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBQ2hDLE1BQU0zSSxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRSxNQUFNO01BQUVzSSxLQUFLLEVBQUU7SUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDRCxXQUFXLENBQUMsQ0FBQztJQUNuRixNQUFNckMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxLQUFLLENBQUMsS0FBSyxDQUFDO0lBQ2hDLE1BQU0zSSxNQUFNLENBQUN1RyxJQUFJLENBQUNPLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRXZHLElBQUksRUFBRSxJQUFJO01BQUVzSSxLQUFLLEVBQUU7SUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDRCxXQUFXLENBQUMsQ0FBQztJQUNqRixNQUFNckMsSUFBSSxDQUFDbUMsUUFBUSxDQUFDQyxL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