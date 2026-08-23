// 31d56bb02bbfd30437cb7c23fd2ed589990436e8
import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const session = {
  accountId: "viewer-results",
  profileId: "viewer-results",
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
const sources = [{
  id: "source-a",
  updatedAt: 1,
  name: "来源甲",
  baseUrl: "https://a.example",
  enabled: true
}, {
  id: "source-b",
  updatedAt: 1,
  name: "来源乙",
  baseUrl: "https://b.example",
  enabled: true
}];
const freeCapability = {
  profile: "free",
  limits: {
    sources: 12,
    searchConcurrency: 5,
    maxPages: 3,
    videos: 500,
    probeVideos: 6,
    probeConcurrency: 3,
    probeVariants: 2
  }
};
const candidateDir = resolve(dirname(fileURLToPath(import.meta.url)), ...(process.env.UXUV_WRITE_VISUAL_CANDIDATE === "1" ? ["fixtures", "ui-review", "section21-candidate"] : ["work", "section21-candidate-draft"]));
async function settleCandidate(page) {
  await page.addStyleTag({
    content: "*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}.sync-status{display:none!important}"
  });
  await page.evaluate(async () => {
    var _document$activeEleme;
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode().catch(() => undefined)));
    window.scrollTo(0, 0);
    (_document$activeEleme = document.activeElement) === null || _document$activeEleme === void 0 || _document$activeEleme.blur();
    await new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())));
  });
  await page.mouse.move(0, 0);
}
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context) {
  const pingRequests = [];
  const probeRequests = [];
  await context.addInitScript(capability => {
    const nativeFetch = window.fetch.bind(window);
    let release = () => {};
    Object.defineProperty(window, "__releaseT11Search", {
      configurable: true,
      value: () => release()
    });
    window.fetch = async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
      if (url.pathname !== "/api/search-parallel") return nativeFetch(input, init);
      const encoder = new TextEncoder();
      const event = value => encoder.encode(`data: ${JSON.stringify(value)}\n\n`);
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(event({
            type: "start",
            totalSources: 2,
            capability
          }));
          controller.enqueue(event({
            type: "videos",
            source: "source-a",
            videos: [{
              vod_id: "a-1",
              vod_name: "同名电影",
              vod_pic: "/placeholder-poster.svg",
              vod_remarks: "更新至 12 集",
              vod_year: "2026",
              type_name: "剧情",
              vod_lang: "国语",
              sourceDisplayName: "来源甲"
            }]
          }));
          release = () => {
            controller.enqueue(event({
              type: "videos",
              source: "source-b",
              videos: [{
                vod_id: "b-2",
                vod_name: " 同名电影 ",
                vod_pic: "/placeholder-poster.svg",
                vod_year: "2026",
                type_name: "剧情",
                vod_lang: "粤语",
                sourceDisplayName: "来源乙"
              }, {
                vod_id: "b-3",
                vod_name: "另一部电影",
                vod_pic: "/placeholder-poster.svg",
                vod_year: "2024",
                type_name: "纪录片",
                vod_lang: "英语",
                sourceDisplayName: "来源乙"
              }]
            }));
            controller.enqueue(event({
              type: "videos",
              source: "source-a",
              videos: [{
                vod_id: "a-1",
                vod_name: "同名电影",
                sourceDisplayName: "来源甲"
              }]
            }));
            controller.enqueue(event({
              type: "progress",
              completedSources: 2,
              totalVideosFound: 3
            }));
            controller.enqueue(event({
              type: "complete"
            }));
            controller.close();
          };
          Object.defineProperty(window, "__releaseT11Search", {
            configurable: true,
            value: () => release()
          });
        }
      });
      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream"
        }
      });
    };
  }, freeCapability);
  await context.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/config") return json(route, runtimeConfig);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session
    });
    if (path === "/api/user/config") return json(route, {
      kind: "config",
      version: 0,
      updatedAt: null,
      payload: {
        fields: {},
        sources,
        subscriptions: [],
        tombstones: []
      }
    });
    if (path === "/api/user/sync") return json(route, {
      kind: "library",
      version: 0,
      updatedAt: null,
      payload: {
        history: [],
        favorites: [],
        tombstones: []
      }
    });
    if (path === "/api/app-update") return json(route, {
      currentVersion: "2.0.0",
      latestVersion: "2.0.0",
      status: "up-to-date",
      checkedRemotely: true
    });
    if (path === "/api/douban/tags") return json(route, {
      tags: ["热门"]
    });
    if (path === "/api/douban/recommend") return json(route, {
      subjects: []
    });
    if (path === "/api/ping") {
      var _body$url;
      const body = route.request().postDataJSON();
      pingRequests.push(body);
      return json(route, {
        success: true,
        latency: (_body$url = body.url) !== null && _body$url !== void 0 && _body$url.includes("b.example") ? 40 : 180
      });
    }
    if (path === "/api/probe-resolution") {
      var _body$videos;
      const body = route.request().postDataJSON();
      probeRequests.push(body);
      const video = (_body$videos = body.videos) === null || _body$videos === void 0 ? void 0 : _body$videos[0];
      if ((video === null || video === void 0 ? void 0 : video.id) === "b-3") return json(route, {
        error: {
          code: "PROBE_FAILED",
          message: "探测失败"
        }
      }, 502);
      const events = [{
        type: "start",
        capability: freeCapability
      }, {
        id: video === null || video === void 0 ? void 0 : video.id,
        source: video === null || video === void 0 ? void 0 : video.source,
        resolution: {
          width: 1920,
          height: 1080,
          label: "1080P"
        }
      }, {
        done: true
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
    pingRequests,
    probeRequests
  };
}
async function search(page) {
  await page.getByLabel("搜索视频内容").fill("电影");
  await page.getByRole("button", {
    name: "搜索",
    exact: true
  }).click();
}
test.describe("KVideo T11 streamed result cards", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    serviceWorkers: "block"
  });
  test("renders stable incremental cards and fixed source, type, and language metadata", async ({
    page
  }) => {
    await mockWorker(page.context());
    await page.addInitScript(() => {
      localStorage.setItem("uxuv-search-display:v1:other-account:standard", "grouped");
      localStorage.setItem("uxuv-search-display:v1:viewer-results:standard", "normal");
    });
    await page.goto("./");
    await search(page);
    await expect(page.locator('[data-result-id="source-a:a-1"]')).toBeVisible();
    await expect(page.locator('[data-result-kind="video"]')).toHaveCount(1);
    await expect(page.getByText("来源甲", {
      exact: true
    })).toBeVisible();
    await page.locator('[data-result-id="source-a:a-1"]').hover();
    await expect(page.locator('[data-result-id="source-a:a-1"] .kvideo-result-type').getByText("剧情", {
      exact: true
    })).toBeVisible();
    await expect(page.locator(".kvideo-result-meta").getByText("国语", {
      exact: true
    })).toBeVisible();
    await page.evaluate(() => window.__releaseT11Search());
    await expect(page.locator('[data-result-kind="video"]')).toHaveCount(3);
    await expect(page.locator("[data-result-id]").evaluateAll(items => items.map(item => item.getAttribute("data-result-id")))).resolves.toEqual(["source-a:a-1", "source-b:b-2", "source-b:b-3"]);
    await expect(page.getByRole("heading", {
      name: "同名电影"
    })).toHaveCount(2);
    await page.addStyleTag({
      content: "*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important}"
    });
    const referenceGeometry = {
      320: {
        gridHeight: 957,
        card: [0, 0, 160, 311],
        poster: [17, 17, 126, 189],
        copy: [17, 206, 126, 88],
        title: [29, 218, 102, 40]
      },
      768: {
        gridHeight: 267,
        card: [0, 0, 136, 267],
        poster: [25, 25, 86, 129],
        copy: [25, 154, 86, 88],
        title: [37, 166, 62, 40]
      },
      1024: {
        gridHeight: 284,
        card: [0, 0, 147, 284],
        poster: [25, 25, 97, 146],
        copy: [25, 171, 97, 88],
        title: [37, 183, 73, 40]
      },
      1440: {
        gridHeight: 337,
        card: [0, 0, 183, 337],
        poster: [25, 25, 133, 199],
        copy: [25, 224, 133, 88],
        title: [37, 236, 109, 40]
      }
    };
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: width === 320 ? 1000 : 900
      });
      await page.mouse.move(width - 1, 0);
      const grid = page.locator(".kvideo-result-grid");
      const geometry = await grid.evaluate(element => {
        var _card$getBoundingClie, _card$querySelector, _card$querySelector2, _card$querySelector3;
        const root = element.getBoundingClientRect();
        const box = candidate => {
          if (!candidate) return null;
          const rectangle = candidate.getBoundingClientRect();
          return [Math.round(rectangle.x - root.x), Math.round(rectangle.y - root.y), Math.round(rectangle.width), Math.round(rectangle.height)];
        };
        const card = element.firstElementChild;
        return {
          raw: {
            gridHeight: root.height,
            cardHeight: (_card$getBoundingClie = card === null || card === void 0 ? void 0 : card.getBoundingClientRect().height) !== null && _card$getBoundingClie !== void 0 ? _card$getBoundingClie : 0
          },
          card: box(card),
          poster: box((_card$querySelector = card === null || card === void 0 ? void 0 : card.querySelector(".kvideo-result-poster")) !== null && _card$querySelector !== void 0 ? _card$querySelector : null),
          copy: box((_card$querySelector2 = card === null || card === void 0 ? void 0 : card.querySelector(".kvideo-result-copy")) !== null && _card$querySelector2 !== void 0 ? _card$querySelector2 : null),
          title: box((_card$querySelector3 = card === null || card === void 0 ? void 0 : card.querySelector("h3")) !== null && _card$querySelector3 !== void 0 ? _card$querySelector3 : null),
          state: card ? {
            hover: card.matches(":hover"),
            focus: card.matches(":focus-within"),
            transform: getComputedStyle(card).transform
          } : null
        };
      });
      const {
        gridHeight,
        ...expectedBoxes
      } = referenceGeometry[width];
      expect(geometry.state).toEqual({
        hover: false,
        focus: false,
        transform: "none"
      });
      expect({
        card: geometry.card,
        poster: geometry.poster,
        copy: geometry.copy,
        title: geometry.title
      }).toEqual(expectedBoxes);
      expect(Math.round(geometry.raw.gridHeight)).toBe(gridHeight);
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
  });
  test("groups trimmed case-insensitive titles and keeps the mode account-scoped", async ({
    page
  }) => {
    await page.addInitScript(() => localStorage.setItem("uxuv-search-display:v1:viewer-results:standard", "grouped"));
    await mockWorker(page.context());
    await page.setViewportSize({
      width: 1024,
      height: 900
    });
    await page.goto("./");
    await search(page);
    await page.evaluate(() => window.__releaseT11Search());
    await expect(page.locator('[data-result-kind="group"]')).toHaveCount(2);
    const group = page.locator('[data-result-kind="group"]').filter({
      hasText: "同名电影"
    });
    await expect(group).toContainText("2 源");
    const frozenReferenceLayout = await page.addStyleTag({
      content: ".kvideo-search-results .kvideo-result-grid{inline-size:100%}"
    });
    await expect(page.locator(".kvideo-result-grid")).toHaveScreenshot("slices/search-results-grouped-1024.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.015
    });
    await frozenReferenceLayout.evaluate(element => {
      var _element$parentNode;
      return (_element$parentNode = element.parentNode) === null || _element$parentNode === void 0 ? void 0 : _element$parentNode.removeChild(element);
    });
    await page.setViewportSize({
      width: 320,
      height: 1000
    });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const target = group.getByRole("link", {
      name: /同名电影/
    });
    await target.click();
    await expect(page).toHaveURL(/\/player\?.*id=a-1.*source=source-a/);
  });
  test("filters, stably sorts, pings, blocks categories, and probes without dropping failures", async ({
    page
  }) => {
    await page.addInitScript(() => localStorage.setItem("uxuv-search-display:v1:viewer-results:standard", "normal"));
    const worker = await mockWorker(page.context());
    await page.goto("./");
    await search(page);
    await page.evaluate(() => window.__releaseT11Search());
    await expect(page.locator('[data-result-kind="video"]')).toHaveCount(3);
    await expect(page.getByText(/每次最多探测 6 条/)).toBeVisible();
    await page.locator(".kvideo-result-controls-toggle").click();
    await expect(page.locator(".kvideo-result-controls-toggle")).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("button", {
      name: /来源乙2/
    }).click();
    await expect(page.locator('[data-result-kind="video"]')).toHaveCount(2);
    await page.getByRole("button", {
      name: /剧情2/
    }).click();
    await expect(page.locator('[data-result-kind="video"]')).toHaveCount(1);
    await page.getByRole("button", {
      name: /清除筛选/
    }).click();
    await page.getByRole("combobox", {
      name: "排序",
      exact: true
    }).selectOption("date-asc");
    await expect(page.locator("[data-result-id]").evaluateAll(items => items.map(item => item.getAttribute("data-result-id")))).resolves.toEqual(["source-b:b-3", "source-a:a-1", "source-b:b-2"]);
    await page.getByLabel("实时延迟").check();
    await expect.poll(() => worker.pingRequests.length).toBe(2);
    await page.getByRole("combobox", {
      name: "排序",
      exact: true
    }).selectOption("latency-asc");
    await expect(page.locator("[data-result-id]").evaluateAll(items => items.map(item => item.getAttribute("data-result-id")))).resolves.toEqual(["source-b:b-2", "source-b:b-3", "source-a:a-1"]);
    await expect(page.locator('[data-result-id="source-b:b-2"]')).toContainText("40 ms");
    const failedCard = page.locator('[data-result-id="source-b:b-3"]');
    await failedCard.hover();
    await failedCard.getByRole("button", {
      name: "探测清晰度 另一部电影"
    }).click();
    await expect(failedCard.getByRole("alert")).toContainText("探测失败");
    await expect(failedCard).toBeVisible();
    const successCard = page.locator('[data-result-id="source-a:a-1"]');
    await successCard.hover();
    await successCard.getByRole("button", {
      name: "探测清晰度 同名电影"
    }).click();
    await expect(successCard.getByRole("button", {
      name: "探测清晰度 同名电影"
    })).toHaveText("1080P");
    expect(worker.probeRequests).toHaveLength(2);
    await page.getByPlaceholder("例如：伦理").fill("纪录");
    await page.getByRole("button", {
      name: "屏蔽类别",
      exact: true
    }).click();
    await expect(page.locator('[data-result-id="source-b:b-3"]')).toHaveCount(0);
    await page.reload();
    expect(await page.evaluate(() => localStorage.getItem("uxuv-search-policy:v1:viewer-results:standard"))).toContain("纪录");
  });
  test("keeps the collapsed toolbar and capability hint usable across locales and breakpoints", async ({
    page
  }) => {
    await mockWorker(page.context());
    mkdirSync(candidateDir, {
      recursive: true
    });
    await page.emulateMedia({
      colorScheme: "dark",
      reducedMotion: "reduce"
    });
    await page.goto("./");
    for (const locale of ["zh-CN", "zh-TW", "en"]) {
      await page.evaluate(value => {
        localStorage.setItem("uxuv-locale:viewer-results", value);
        localStorage.setItem("uxuv-search-display:v1:viewer-results:standard", "normal");
      }, locale);
      for (const width of [320, 768, 1024, 1440]) {
        await page.setViewportSize({
          width,
          height: 1000
        });
        await page.goto("./");
        const searchInput = page.getByRole("combobox").first();
        await searchInput.fill("电影");
        await page.locator(".kvideo-search-submit").click();
        await page.evaluate(() => window.__releaseT11Search());
        await expect(page.locator('[data-result-kind="video"]')).toHaveCount(3);
        await expect(page.locator(".kvideo-result-controls-toggle")).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator(".app-update-trigger")).toContainText("2.0.0");
        const row = page.locator(".kvideo-result-policy-row");
        const [sortBox, blockBox] = await Promise.all([row.locator("select").boundingBox(), row.locator(".kvideo-block-category-compact").boundingBox()]);
        expect(sortBox).not.toBeNull();
        expect(blockBox).not.toBeNull();
        expect(Math.abs(sortBox.y - blockBox.y)).toBeLessThan(16);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const floatingSafeLane = await page.evaluate(() => {
          const rect = selector => {
            const box = document.querySelector(selector).getBoundingClientRect();
            return {
              left: box.left,
              right: box.right,
              top: box.top,
              bottom: box.bottom,
              width: box.width,
              height: box.height
            };
          };
          const overlapArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          const grid = rect(".kvideo-result-grid");
          const favorite = rect(".favorites-sidebar-toggle");
          const history = rect(".history-sidebar-toggle");
          const cards = [...document.querySelectorAll(".kvideo-result-card")].map(card => ({
            width: card.getBoundingClientRect().width,
            height: card.getBoundingClientRect().height
          }));
          return {
            grid,
            favorite,
            history,
            leftGap: grid.left - favorite.right,
            rightGap: history.left - grid.right,
            favoriteOverlapArea: overlapArea(favorite, grid),
            historyOverlapArea: overlapArea(history, grid),
            trackCount: getComputedStyle(document.querySelector(".kvideo-result-grid")).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
            cards
          };
        });
        expect(floatingSafeLane.favorite.width).toBe(50);
        expect(floatingSafeLane.favorite.height).toBe(50);
        expect(floatingSafeLane.history.width).toBe(50);
        expect(floatingSafeLane.history.height).toBe(50);
        expect(floatingSafeLane.leftGap, `${locale}/${width}: favorites control enters the search-result lane: ${JSON.stringify(floatingSafeLane)}`).toBeGreaterThanOrEqual(7);
        expect(floatingSafeLane.rightGap, `${locale}/${width}: history control enters the search-result lane: ${JSON.stringify(floatingSafeLane)}`).toBeGreaterThanOrEqual(7);
        expect(floatingSafeLane.favoriteOverlapArea).toBe(0);
        expect(floatingSafeLane.historyOverlapArea).toBe(0);
        expect(floatingSafeLane.cards).toHaveLength(3);
        expect(floatingSafeLane.cards.every(({
          width: cardWidth,
          height
        }) => cardWidth > 0 && height > 0)).toBe(true);
        if (width === 320) expect(floatingSafeLane.trackCount).toBe(1);
        const lines = await page.locator(".capability-hint").evaluate(element => {
          const style = getComputedStyle(element);
          return Math.ceil(element.getBoundingClientRect().height / Number.parseFloat(style.lineHeight));
        });
        expect(lines).toBeLessThanOrEqual(width === 320 ? 2 : 1);
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const actions = await page.locator(".kvideo-result-card").first().locator(".kvideo-result-probe, .kvideo-result-favorite").evaluateAll(elements => elements.map(element => {
          const box = element.getBoundingClientRect();
          return {
            top: box.top,
            bottom: box.bottom,
            width: box.width,
            height: box.height
          };
        }));
        expect(actions).toHaveLength(2);
        expect(actions.every(({
          width: actionWidth,
          height
        }) => actionWidth >= 44 && height >= 44)).toBe(true);
        expect(Math.max(actions[1].top - actions[0].bottom, actions[0].top - actions[1].bottom)).toBeGreaterThanOrEqual(8);
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "";
        });
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await settleCandidate(page);
        await page.screenshot({
          path: resolve(candidateDir, `routes-search-ready-${locale}-${width}.png`),
          fullPage: true,
          animations: "disabled"
        });
      }
    }
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwibWtkaXJTeW5jIiwiZGlybmFtZSIsInJlc29sdmUiLCJmaWxlVVJMVG9QYXRoIiwic2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwibmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsIm1vZGUiLCJydW50aW1lQ29uZmlnIiwicmVsZWFzZSIsIndvcmtlciIsInBhZ2VzIiwiYXBpQ29udHJhY3QiLCJzaXRlIiwidGl0bGUiLCJkZXNjcmlwdGlvbiIsImljb25VcmwiLCJjYXBhYmlsaXRpZXMiLCJwcmVtaXVtIiwiZGFubWFrdSIsImFkS2V5d29yZHMiLCJ0aGlyZFBhcnR5U2NyaXB0cyIsInZpZGVvVG9nZXRoZXIiLCJlbmFibGVkIiwic2NyaXB0VXJsIiwic2V0dGluZ1VybCIsImF1dGhlbnRpY2F0ZWQiLCJzb3VyY2VzIiwiaWQiLCJ1cGRhdGVkQXQiLCJiYXNlVXJsIiwiZnJlZUNhcGFiaWxpdHkiLCJwcm9maWxlIiwibGltaXRzIiwic2VhcmNoQ29uY3VycmVuY3kiLCJtYXhQYWdlcyIsInZpZGVvcyIsInByb2JlVmlkZW9zIiwicHJvYmVDb25jdXJyZW5jeSIsInByb2JlVmFyaWFudHMiLCJjYW5kaWRhdGVEaXIiLCJpbXBvcnQiLCJtZXRhIiwidXJsIiwicHJvY2VzcyIsImVudiIsIlVYVVZfV1JJVEVfVklTVUFMX0NBTkRJREFURSIsInNldHRsZUNhbmRpZGF0ZSIsInBhZ2UiLCJhZGRTdHlsZVRhZyIsImNvbnRlbnQiLCJldmFsdWF0ZSIsIl9kb2N1bWVudCRhY3RpdmVFbGVtZSIsImRvY3VtZW50IiwiZm9udHMiLCJyZWFkeSIsIlByb21pc2UiLCJhbGwiLCJpbWFnZXMiLCJtYXAiLCJpbWFnZSIsImRlY29kZSIsImNhdGNoIiwidW5kZWZpbmVkIiwid2luZG93Iiwic2Nyb2xsVG8iLCJhY3RpdmVFbGVtZW50IiwiYmx1ciIsInJlc29sdmVGcmFtZSIsInJlcXVlc3RBbmltYXRpb25GcmFtZSIsIm1vdXNlIiwibW92ZSIsImpzb24iLCJyb3V0ZSIsImJvZHkiLCJzdGF0dXMiLCJmdWxmaWxsIiwiY29udGVudFR5cGUiLCJKU09OIiwic3RyaW5naWZ5IiwibW9ja1dvcmtlciIsImNvbnRleHQiLCJwaW5nUmVxdWVzdHMiLCJwcm9iZVJlcXVlc3RzIiwiYWRkSW5pdFNjcmlwdCIsImNhcGFiaWxpdHkiLCJuYXRpdmVGZXRjaCIsImZldGNoIiwiYmluZCIsIk9iamVjdCIsImRlZmluZVByb3BlcnR5IiwiY29uZmlndXJhYmxlIiwidmFsdWUiLCJpbnB1dCIsImluaXQiLCJVUkwiLCJocmVmIiwibG9jYXRpb24iLCJwYXRobmFtZSIsImVuY29kZXIiLCJUZXh0RW5jb2RlciIsImV2ZW50IiwiZW5jb2RlIiwic3RyZWFtIiwiUmVhZGFibGVTdHJlYW0iLCJzdGFydCIsImNvbnRyb2xsZXIiLCJlbnF1ZXVlIiwidHlwZSIsInRvdGFsU291cmNlcyIsInNvdXJjZSIsInZvZF9pZCIsInZvZF9uYW1lIiwidm9kX3BpYyIsInZvZF9yZW1hcmtzIiwidm9kX3llYXIiLCJ0eXBlX25hbWUiLCJ2b2RfbGFuZyIsInNvdXJjZURpc3BsYXlOYW1lIiwiY29tcGxldGVkU291cmNlcyIsInRvdGFsVmlkZW9zRm91bmQiLCJjbG9zZSIsIlJlc3BvbnNlIiwiaGVhZGVycyIsInBhdGgiLCJyZXF1ZXN0Iiwia2luZCIsInZlcnNpb24iLCJwYXlsb2FkIiwiZmllbGRzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwiY3VycmVudFZlcnNpb24iLCJsYXRlc3RWZXJzaW9uIiwiY2hlY2tlZFJlbW90ZWx5IiwidGFncyIsInN1YmplY3RzIiwiX2JvZHkkdXJsIiwicG9zdERhdGFKU09OIiwicHVzaCIsInN1Y2Nlc3MiLCJsYXRlbmN5IiwiaW5jbHVkZXMiLCJfYm9keSR2aWRlb3MiLCJ2aWRlbyIsImVycm9yIiwiY29kZSIsIm1lc3NhZ2UiLCJldmVudHMiLCJyZXNvbHV0aW9uIiwid2lkdGgiLCJoZWlnaHQiLCJsYWJlbCIsImRvbmUiLCJqb2luIiwic2VhcmNoIiwiZ2V0QnlMYWJlbCIsImZpbGwiLCJnZXRCeVJvbGUiLCJleGFjdCIsImNsaWNrIiwiZGVzY3JpYmUiLCJ1c2UiLCJsb2NhbGUiLCJ0aW1lem9uZUlkIiwiY29sb3JTY2hlbWUiLCJzZXJ2aWNlV29ya2VycyIsImxvY2FsU3RvcmFnZSIsInNldEl0ZW0iLCJnb3RvIiwibG9jYXRvciIsInRvQmVWaXNpYmxlIiwidG9IYXZlQ291bnQiLCJnZXRCeVRleHQiLCJob3ZlciIsIl9fcmVsZWFzZVQxMVNlYXJjaCIsImV2YWx1YXRlQWxsIiwiaXRlbXMiLCJpdGVtIiwiZ2V0QXR0cmlidXRlIiwicmVzb2x2ZXMiLCJ0b0VxdWFsIiwicmVmZXJlbmNlR2VvbWV0cnkiLCJncmlkSGVpZ2h0IiwiY2FyZCIsInBvc3RlciIsImNvcHkiLCJzZXRWaWV3cG9ydFNpemUiLCJncmlkIiwiZ2VvbWV0cnkiLCJlbGVtZW50IiwiX2NhcmQkZ2V0Qm91bmRpbmdDbGllIiwiX2NhcmQkcXVlcnlTZWxlY3RvciIsIl9jYXJkJHF1ZXJ5U2VsZWN0b3IyIiwiX2NhcmQkcXVlcnlTZWxlY3RvcjMiLCJyb290IiwiZ2V0Qm91bmRpbmdDbGllbnRSZWN0IiwiYm94IiwiY2FuZGlkYXRlIiwicmVjdGFuZ2xlIiwiTWF0aCIsInJvdW5kIiwieCIsInkiLCJmaXJzdEVsZW1lbnRDaGlsZCIsInJhdyIsImNhcmRIZWlnaHQiLCJxdWVyeVNlbGVjdG9yIiwic3RhdGUiLCJtYXRjaGVzIiwiZm9jdXMiLCJ0cmFuc2Zvcm0iLCJnZXRDb21wdXRlZFN0eWxlIiwiZXhwZWN0ZWRCb3hlcyIsInRvQmUiLCJkb2N1bWVudEVsZW1lbnQiLCJzY3JvbGxXaWR0aCIsImlubmVyV2lkdGgiLCJhZGRTY3JpcHRUYWciLCJ2aW9sYXRpb25zIiwiYXBpIiwicmVzdWx0IiwicnVuIiwicnVuT25seSIsInZhbHVlcyIsImZpbHRlciIsImltcGFjdCIsImdyb3VwIiwiaGFzVGV4dCIsInRvQ29udGFpblRleHQiLCJmcm96ZW5SZWZlcmVuY2VMYXlvdXQiLCJ0b0hhdmVTY3JlZW5zaG90IiwiYW5pbWF0aW9ucyIsIm1heERpZmZQaXhlbFJhdGlvIiwiX2VsZW1lbnQkcGFyZW50Tm9kZSIsInBhcmVudE5vZGUiLCJyZW1vdmVDaGlsZCIsInBvbGwiLCJ0YXJnZXQiLCJ0b0hhdmVVUkwiLCJ0b0hhdmVBdHRyaWJ1dGUiLCJzZWxlY3RPcHRpb24iLCJjaGVjayIsImxlbmd0aCIsImZhaWxlZENhcmQiLCJzdWNjZXNzQ2FyZCIsInRvSGF2ZVRleHQiLCJ0b0hhdmVMZW5ndGgiLCJnZXRCeVBsYWNlaG9sZGVyIiwicmVsb2FkIiwiZ2V0SXRlbSIsInRvQ29udGFpbiIsInJlY3Vyc2l2ZSIsImVtdWxhdGVNZWRpYSIsInJlZHVjZWRNb3Rpb24iLCJzZWFyY2hJbnB1dCIsImZpcnN0Iiwicm93Iiwic29ydEJveCIsImJsb2NrQm94IiwiYm91bmRpbmdCb3giLCJub3QiLCJ0b0JlTnVsbCIsImFicyIsInRvQmVMZXNzVGhhbiIsImZsb2F0aW5nU2FmZUxhbmUiLCJyZWN0Iiwic2VsZWN0b3IiLCJsZWZ0IiwicmlnaHQiLCJ0b3AiLCJib3R0b20iLCJvdmVybGFwQXJlYSIsImEiLCJiIiwibWF4IiwibWluIiwiZmF2b3JpdGUiLCJjYXJkcyIsInF1ZXJ5U2VsZWN0b3JBbGwiLCJsZWZ0R2FwIiwicmlnaHRHYXAiLCJmYXZvcml0ZU92ZXJsYXBBcmVhIiwiaGlzdG9yeU92ZXJsYXBBcmVhIiwidHJhY2tDb3VudCIsImdyaWRUZW1wbGF0ZUNvbHVtbnMiLCJzcGxpdCIsIkJvb2xlYW4iLCJ0b0JlR3JlYXRlclRoYW5PckVxdWFsIiwiZXZlcnkiLCJjYXJkV2lkdGgiLCJsaW5lcyIsInN0eWxlIiwiY2VpbCIsIk51bWJlciIsInBhcnNlRmxvYXQiLCJsaW5lSGVpZ2h0IiwidG9CZUxlc3NUaGFuT3JFcXVhbCIsImZvbnRTaXplIiwiYWN0aW9ucyIsImVsZW1lbnRzIiwiYWN0aW9uV2lkdGgiLCJzY3JlZW5zaG90IiwiZnVsbFBhZ2UiXSwic291cmNlcyI6WyJrdmlkZW8tc2VhcmNoLXJlc3VsdHMuZTJlLnNwZWMudHMiXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgZXhwZWN0LCB0ZXN0LCB0eXBlIEJyb3dzZXJDb250ZXh0LCB0eXBlIFBhZ2UsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcbmltcG9ydCB7IG1rZGlyU3luYyB9IGZyb20gXCJub2RlOmZzXCI7XG5pbXBvcnQgeyBkaXJuYW1lLCByZXNvbHZlIH0gZnJvbSBcIm5vZGU6cGF0aFwiO1xuaW1wb3J0IHsgZmlsZVVSTFRvUGF0aCB9IGZyb20gXCJub2RlOnVybFwiO1xuXG5jb25zdCBzZXNzaW9uID0ge1xuICBhY2NvdW50SWQ6IFwidmlld2VyLXJlc3VsdHNcIixcbiAgcHJvZmlsZUlkOiBcInZpZXdlci1yZXN1bHRzXCIsXG4gIHVzZXJuYW1lOiBcInZpZXdlclwiLFxuICBuYW1lOiBcIlZpZXdlclwiLFxuICByb2xlOiBcInZpZXdlclwiLFxuICBjdXN0b21QZXJtaXNzaW9uczogW10sXG4gIG1vZGU6IFwibWFuYWdlZFwiLFxufTtcbmNvbnN0IHJ1bnRpbWVDb25maWcgPSB7XG4gIHJlbGVhc2U6IHsgd29ya2VyOiBcIjIuMC4wXCIsIHBhZ2VzOiBcIjAuMy4wXCIsIGFwaUNvbnRyYWN0OiAyIH0sXG4gIHNpdGU6IHsgbmFtZTogXCJVWFVWaWRlb1wiLCB0aXRsZTogXCJVWFVWaWRlb1wiLCBkZXNjcmlwdGlvbjogXCJQcml2YXRlIHZpZGVvXCIsIGljb25Vcmw6IFwiL2ljb24ucG5nXCIgfSxcbiAgY2FwYWJpbGl0aWVzOiB7IHByZW1pdW06IHRydWUsIGRhbm1ha3U6IGZhbHNlIH0sXG4gIGFkS2V5d29yZHM6IFtdLFxuICB0aGlyZFBhcnR5U2NyaXB0czogeyB2aWRlb1RvZ2V0aGVyOiB7IGVuYWJsZWQ6IGZhbHNlLCBzY3JpcHRVcmw6IG51bGwsIHNldHRpbmdVcmw6IG51bGwgfSB9LFxuICBhdXRoZW50aWNhdGVkOiB0cnVlLFxufTtcbmNvbnN0IHNvdXJjZXMgPSBbXG4gIHsgaWQ6IFwic291cmNlLWFcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIuadpea6kOeUslwiLCBiYXNlVXJsOiBcImh0dHBzOi8vYS5leGFtcGxlXCIsIGVuYWJsZWQ6IHRydWUgfSxcbiAgeyBpZDogXCJzb3VyY2UtYlwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwi5p2l5rqQ5LmZXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9iLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSB9LFxuXTtcbmNvbnN0IGZyZWVDYXBhYmlsaXR5ID0ge1xuICBwcm9maWxlOiBcImZyZWVcIiwgbGltaXRzOiB7IHNvdXJjZXM6IDEyLCBzZWFyY2hDb25jdXJyZW5jeTogNSwgbWF4UGFnZXM6IDMsIHZpZGVvczogNTAwLFxuICAgIHByb2JlVmlkZW9zOiA2LCBwcm9iZUNvbmN1cnJlbmN5OiAzLCBwcm9iZVZhcmlhbnRzOiAyIH0sXG59O1xuY29uc3QgY2FuZGlkYXRlRGlyID0gcmVzb2x2ZShkaXJuYW1lKGZpbGVVUkxUb1BhdGgoaW1wb3J0Lm1ldGEudXJsKSksIC4uLihcbiAgcHJvY2Vzcy5lbnYuVVhVVl9XUklURV9WSVNVQUxfQ0FORElEQVRFID09PSBcIjFcIlxuICAgID8gW1wiZml4dHVyZXNcIiwgXCJ1aS1yZXZpZXdcIiwgXCJzZWN0aW9uMjEtY2FuZGlkYXRlXCJdXG4gICAgOiBbXCJ3b3JrXCIsIFwic2VjdGlvbjIxLWNhbmRpZGF0ZS1kcmFmdFwiXVxuKSk7XG5cbmFzeW5jIGZ1bmN0aW9uIHNldHRsZUNhbmRpZGF0ZShwYWdlOiBQYWdlKSB7XG4gIGF3YWl0IHBhZ2UuYWRkU3R5bGVUYWcoeyBjb250ZW50OiBcIiosKjo6YmVmb3JlLCo6OmFmdGVye2FuaW1hdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7dHJhbnNpdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7Y2FyZXQtY29sb3I6dHJhbnNwYXJlbnQhaW1wb3J0YW50fS5zeW5jLXN0YXR1c3tkaXNwbGF5Om5vbmUhaW1wb3J0YW50fVwiIH0pO1xuICBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICBhd2FpdCBkb2N1bWVudC5mb250cy5yZWFkeTtcbiAgICBhd2FpdCBQcm9taXNlLmFsbChbLi4uZG9jdW1lbnQuaW1hZ2VzXS5tYXAoKGltYWdlKSA9PiBpbWFnZS5kZWNvZGUoKS5jYXRjaCgoKSA9PiB1bmRlZmluZWQpKSk7XG4gICAgd2luZG93LnNjcm9sbFRvKDAsIDApO1xuICAgIChkb2N1bWVudC5hY3RpdmVFbGVtZW50IGFzIEhUTUxFbGVtZW50IHwgbnVsbCk/LmJsdXIoKTtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZUZyYW1lKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCgpID0+IHJlc29sdmVGcmFtZSgpKSkpO1xuICB9KTtcbiAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKDAsIDApO1xufVxuXG5hc3luYyBmdW5jdGlvbiBqc29uKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7XG4gIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tXb3JrZXIoY29udGV4dDogQnJvd3NlckNvbnRleHQpIHtcbiAgY29uc3QgcGluZ1JlcXVlc3RzOiB1bmtub3duW10gPSBbXTtcbiAgY29uc3QgcHJvYmVSZXF1ZXN0czogdW5rbm93bltdID0gW107XG4gIGF3YWl0IGNvbnRleHQuYWRkSW5pdFNjcmlwdCgoY2FwYWJpbGl0eSkgPT4ge1xuICAgIGNvbnN0IG5hdGl2ZUZldGNoID0gd2luZG93LmZldGNoLmJpbmQod2luZG93KTtcbiAgICBsZXQgcmVsZWFzZSA9ICgpID0+IHt9O1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eSh3aW5kb3csIFwiX19yZWxlYXNlVDExU2VhcmNoXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZTogKCkgPT4gcmVsZWFzZSgpIH0pO1xuICAgIHdpbmRvdy5mZXRjaCA9IGFzeW5jIChpbnB1dCwgaW5pdCkgPT4ge1xuICAgICAgY29uc3QgdXJsID0gbmV3IFVSTCh0eXBlb2YgaW5wdXQgPT09IFwic3RyaW5nXCIgPyBpbnB1dCA6IGlucHV0IGluc3RhbmNlb2YgVVJMID8gaW5wdXQuaHJlZiA6IGlucHV0LnVybCwgbG9jYXRpb24uaHJlZik7XG4gICAgICBpZiAodXJsLnBhdGhuYW1lICE9PSBcIi9hcGkvc2VhcmNoLXBhcmFsbGVsXCIpIHJldHVybiBuYXRpdmVGZXRjaChpbnB1dCwgaW5pdCk7XG4gICAgICBjb25zdCBlbmNvZGVyID0gbmV3IFRleHRFbmNvZGVyKCk7XG4gICAgICBjb25zdCBldmVudCA9ICh2YWx1ZTogdW5rbm93bikgPT4gZW5jb2Rlci5lbmNvZGUoYGRhdGE6ICR7SlNPTi5zdHJpbmdpZnkodmFsdWUpfVxcblxcbmApO1xuICAgICAgY29uc3Qgc3RyZWFtID0gbmV3IFJlYWRhYmxlU3RyZWFtKHtcbiAgICAgICAgc3RhcnQoY29udHJvbGxlcikge1xuICAgICAgICAgIGNvbnRyb2xsZXIuZW5xdWV1ZShldmVudCh7IHR5cGU6IFwic3RhcnRcIiwgdG90YWxTb3VyY2VzOiAyLCBjYXBhYmlsaXR5IH0pKTtcbiAgICAgICAgICBjb250cm9sbGVyLmVucXVldWUoZXZlbnQoeyB0eXBlOiBcInZpZGVvc1wiLCBzb3VyY2U6IFwic291cmNlLWFcIiwgdmlkZW9zOiBbe1xuICAgICAgICAgICAgdm9kX2lkOiBcImEtMVwiLCB2b2RfbmFtZTogXCLlkIzlkI3nlLXlvbFcIiwgdm9kX3BpYzogXCIvcGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLCB2b2RfcmVtYXJrczogXCLmm7TmlrDoh7MgMTIg6ZuGXCIsXG4gICAgICAgICAgICB2b2RfeWVhcjogXCIyMDI2XCIsIHR5cGVfbmFtZTogXCLliafmg4VcIiwgdm9kX2xhbmc6IFwi5Zu96K+tXCIsIHNvdXJjZURpc3BsYXlOYW1lOiBcIuadpea6kOeUslwiLFxuICAgICAgICAgIH1dIH0pKTtcbiAgICAgICAgICByZWxlYXNlID0gKCkgPT4ge1xuICAgICAgICAgICAgY29udHJvbGxlci5lbnF1ZXVlKGV2ZW50KHsgdHlwZTogXCJ2aWRlb3NcIiwgc291cmNlOiBcInNvdXJjZS1iXCIsIHZpZGVvczogW1xuICAgICAgICAgICAgICB7IHZvZF9pZDogXCJiLTJcIiwgdm9kX25hbWU6IFwiIOWQjOWQjeeUteW9sSBcIiwgdm9kX3BpYzogXCIvcGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLCB2b2RfeWVhcjogXCIyMDI2XCIsIHR5cGVfbmFtZTogXCLliafmg4VcIiwgdm9kX2xhbmc6IFwi57Kk6K+tXCIsIHNvdXJjZURpc3BsYXlOYW1lOiBcIuadpea6kOS5mVwiIH0sXG4gICAgICAgICAgICAgIHsgdm9kX2lkOiBcImItM1wiLCB2b2RfbmFtZTogXCLlj6bkuIDpg6jnlLXlvbFcIiwgdm9kX3BpYzogXCIvcGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLCB2b2RfeWVhcjogXCIyMDI0XCIsIHR5cGVfbmFtZTogXCLnuqrlvZXniYdcIiwgdm9kX2xhbmc6IFwi6Iux6K+tXCIsIHNvdXJjZURpc3BsYXlOYW1lOiBcIuadpea6kOS5mVwiIH0sXG4gICAgICAgICAgICBdIH0pKTtcbiAgICAgICAgICAgIGNvbnRyb2xsZXIuZW5xdWV1ZShldmVudCh7IHR5cGU6IFwidmlkZW9zXCIsIHNvdXJjZTogXCJzb3VyY2UtYVwiLCB2aWRlb3M6IFt7IHZvZF9pZDogXCJhLTFcIiwgdm9kX25hbWU6IFwi5ZCM5ZCN55S15b2xXCIsIHNvdXJjZURpc3BsYXlOYW1lOiBcIuadpea6kOeUslwiIH1dIH0pKTtcbiAgICAgICAgICAgIGNvbnRyb2xsZXIuZW5xdWV1ZShldmVudCh7IHR5cGU6IFwicHJvZ3Jlc3NcIiwgY29tcGxldGVkU291cmNlczogMiwgdG90YWxWaWRlb3NGb3VuZDogMyB9KSk7XG4gICAgICAgICAgICBjb250cm9sbGVyLmVucXVldWUoZXZlbnQoeyB0eXBlOiBcImNvbXBsZXRlXCIgfSkpO1xuICAgICAgICAgICAgY29udHJvbGxlci5jbG9zZSgpO1xuICAgICAgICAgIH07XG4gICAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHdpbmRvdywgXCJfX3JlbGVhc2VUMTFTZWFyY2hcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiAoKSA9PiByZWxlYXNlKCkgfSk7XG4gICAgICAgIH0sXG4gICAgICB9KTtcbiAgICAgIHJldHVybiBuZXcgUmVzcG9uc2Uoc3RyZWFtLCB7IHN0YXR1czogMjAwLCBoZWFkZXJzOiB7IFwiQ29udGVudC1UeXBlXCI6IFwidGV4dC9ldmVudC1zdHJlYW1cIiB9IH0pO1xuICAgIH07XG4gIH0sIGZyZWVDYXBhYmlsaXR5KTtcbiAgYXdhaXQgY29udGV4dC5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCBwYXRoID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpLnBhdGhuYW1lO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lQ29uZmlnKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogMCwgdXBkYXRlZEF0OiBudWxsLCBwYXlsb2FkOiB7IGZpZWxkczoge30sIHNvdXJjZXMsIHN1YnNjcmlwdGlvbnM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9zeW5jXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGtpbmQ6IFwibGlicmFyeVwiLCB2ZXJzaW9uOiAwLCB1cGRhdGVkQXQ6IG51bGwsIHBheWxvYWQ6IHsgaGlzdG9yeTogW10sIGZhdm9yaXRlczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hcHAtdXBkYXRlXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGN1cnJlbnRWZXJzaW9uOiBcIjIuMC4wXCIsIGxhdGVzdFZlcnNpb246IFwiMi4wLjBcIiwgc3RhdHVzOiBcInVwLXRvLWRhdGVcIiwgY2hlY2tlZFJlbW90ZWx5OiB0cnVlIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZG91YmFuL3RhZ3NcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgdGFnczogW1wi54Ot6ZeoXCJdIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZG91YmFuL3JlY29tbWVuZFwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBzdWJqZWN0czogW10gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9waW5nXCIpIHtcbiAgICAgIGNvbnN0IGJvZHkgPSByb3V0ZS5yZXF1ZXN0KCkucG9zdERhdGFKU09OKCkgYXMgeyB1cmw/OiBzdHJpbmcgfTtcbiAgICAgIHBpbmdSZXF1ZXN0cy5wdXNoKGJvZHkpO1xuICAgICAgcmV0dXJuIGpzb24ocm91dGUsIHsgc3VjY2VzczogdHJ1ZSwgbGF0ZW5jeTogYm9keS51cmw/LmluY2x1ZGVzKFwiYi5leGFtcGxlXCIpID8gNDAgOiAxODAgfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvcHJvYmUtcmVzb2x1dGlvblwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcm91dGUucmVxdWVzdCgpLnBvc3REYXRhSlNPTigpIGFzIHsgdmlkZW9zPzogeyBpZD86IHN0cmluZzsgc291cmNlPzogc3RyaW5nIH1bXSB9O1xuICAgICAgcHJvYmVSZXF1ZXN0cy5wdXNoKGJvZHkpO1xuICAgICAgY29uc3QgdmlkZW8gPSBib2R5LnZpZGVvcz8uWzBdO1xuICAgICAgaWYgKHZpZGVvPy5pZCA9PT0gXCJiLTNcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJQUk9CRV9GQUlMRURcIiwgbWVzc2FnZTogXCLmjqLmtYvlpLHotKVcIiB9IH0sIDUwMik7XG4gICAgICBjb25zdCBldmVudHMgPSBbXG4gICAgICAgIHsgdHlwZTogXCJzdGFydFwiLCBjYXBhYmlsaXR5OiBmcmVlQ2FwYWJpbGl0eSB9LFxuICAgICAgICB7IGlkOiB2aWRlbz8uaWQsIHNvdXJjZTogdmlkZW8/LnNvdXJjZSwgcmVzb2x1dGlvbjogeyB3aWR0aDogMTkyMCwgaGVpZ2h0OiAxMDgwLCBsYWJlbDogXCIxMDgwUFwiIH0gfSxcbiAgICAgICAgeyBkb25lOiB0cnVlIH0sXG4gICAgICBdO1xuICAgICAgcmV0dXJuIHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IDIwMCwgY29udGVudFR5cGU6IFwidGV4dC9ldmVudC1zdHJlYW1cIixcbiAgICAgICAgYm9keTogZXZlbnRzLm1hcCgoZXZlbnQpID0+IGBkYXRhOiAke0pTT04uc3RyaW5naWZ5KGV2ZW50KX1cXG5cXG5gKS5qb2luKFwiXCIpIH0pO1xuICAgIH1cbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG4gIHJldHVybiB7IHBpbmdSZXF1ZXN0cywgcHJvYmVSZXF1ZXN0cyB9O1xufVxuXG5hc3luYyBmdW5jdGlvbiBzZWFyY2gocGFnZTogaW1wb3J0KFwiQHBsYXl3cmlnaHQvdGVzdFwiKS5QYWdlKSB7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaQnOe0ouinhumikeWGheWuuVwiKS5maWxsKFwi55S15b2xXCIpO1xuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pCc57SiXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG59XG5cbnRlc3QuZGVzY3JpYmUoXCJLVmlkZW8gVDExIHN0cmVhbWVkIHJlc3VsdCBjYXJkc1wiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiwgY29sb3JTY2hlbWU6IFwiZGFya1wiLCBzZXJ2aWNlV29ya2VyczogXCJibG9ja1wiIH0pO1xuXG4gIHRlc3QoXCJyZW5kZXJzIHN0YWJsZSBpbmNyZW1lbnRhbCBjYXJkcyBhbmQgZml4ZWQgc291cmNlLCB0eXBlLCBhbmQgbGFuZ3VhZ2UgbWV0YWRhdGFcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTpvdGhlci1hY2NvdW50OnN0YW5kYXJkXCIsIFwiZ3JvdXBlZFwiKTtcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTp2aWV3ZXItcmVzdWx0czpzdGFuZGFyZFwiLCBcIm5vcm1hbFwiKTtcbiAgICB9KTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcbiAgICBhd2FpdCBzZWFyY2gocGFnZSk7XG5cbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQtaWQ9XCJzb3VyY2UtYTphLTFcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQta2luZD1cInZpZGVvXCJdJykpLnRvSGF2ZUNvdW50KDEpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5VGV4dChcIuadpea6kOeUslwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2UubG9jYXRvcignW2RhdGEtcmVzdWx0LWlkPVwic291cmNlLWE6YS0xXCJdJykuaG92ZXIoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQtaWQ9XCJzb3VyY2UtYTphLTFcIl0gLmt2aWRlby1yZXN1bHQtdHlwZScpLmdldEJ5VGV4dChcIuWJp+aDhVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLXJlc3VsdC1tZXRhXCIpLmdldEJ5VGV4dChcIuWbveivrVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuXG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiAod2luZG93IGFzIHVua25vd24gYXMgeyBfX3JlbGVhc2VUMTFTZWFyY2g6ICgpID0+IHZvaWQgfSkuX19yZWxlYXNlVDExU2VhcmNoKCkpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXJlc3VsdC1raW5kPVwidmlkZW9cIl0nKSkudG9IYXZlQ291bnQoMyk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIltkYXRhLXJlc3VsdC1pZF1cIikuZXZhbHVhdGVBbGwoKGl0ZW1zKSA9PiBpdGVtcy5tYXAoKGl0ZW0pID0+IGl0ZW0uZ2V0QXR0cmlidXRlKFwiZGF0YS1yZXN1bHQtaWRcIikpKSlcbiAgICAgIC5yZXNvbHZlcy50b0VxdWFsKFtcInNvdXJjZS1hOmEtMVwiLCBcInNvdXJjZS1iOmItMlwiLCBcInNvdXJjZS1iOmItM1wiXSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi5ZCM5ZCN55S15b2xXCIgfSkpLnRvSGF2ZUNvdW50KDIpO1xuICAgIGF3YWl0IHBhZ2UuYWRkU3R5bGVUYWcoeyBjb250ZW50OiBcIiosKjo6YmVmb3JlLCo6OmFmdGVye2FuaW1hdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7dHJhbnNpdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnR9XCIgfSk7XG5cbiAgICBjb25zdCByZWZlcmVuY2VHZW9tZXRyeSA9IHtcbiAgICAgIDMyMDogeyBncmlkSGVpZ2h0OiA5NTcsIGNhcmQ6IFswLCAwLCAxNjAsIDMxMV0sIHBvc3RlcjogWzE3LCAxNywgMTI2LCAxODldLCBjb3B5OiBbMTcsIDIwNiwgMTI2LCA4OF0sIHRpdGxlOiBbMjksIDIxOCwgMTAyLCA0MF0gfSxcbiAgICAgIDc2ODogeyBncmlkSGVpZ2h0OiAyNjcsIGNhcmQ6IFswLCAwLCAxMzYsIDI2N10sIHBvc3RlcjogWzI1LCAyNSwgODYsIDEyOV0sIGNvcHk6IFsyNSwgMTU0LCA4NiwgODhdLCB0aXRsZTogWzM3LCAxNjYsIDYyLCA0MF0gfSxcbiAgICAgIDEwMjQ6IHsgZ3JpZEhlaWdodDogMjg0LCBjYXJkOiBbMCwgMCwgMTQ3LCAyODRdLCBwb3N0ZXI6IFsyNSwgMjUsIDk3LCAxNDZdLCBjb3B5OiBbMjUsIDE3MSwgOTcsIDg4XSwgdGl0bGU6IFszNywgMTgzLCA3MywgNDBdIH0sXG4gICAgICAxNDQwOiB7IGdyaWRIZWlnaHQ6IDMzNywgY2FyZDogWzAsIDAsIDE4MywgMzM3XSwgcG9zdGVyOiBbMjUsIDI1LCAxMzMsIDE5OV0sIGNvcHk6IFsyNSwgMjI0LCAxMzMsIDg4XSwgdGl0bGU6IFszNywgMjM2LCAxMDksIDQwXSB9LFxuICAgIH0gYXMgY29uc3Q7XG4gICAgZm9yIChjb25zdCB3aWR0aCBvZiBbMzIwLCA3NjgsIDEwMjQsIDE0NDBdIGFzIGNvbnN0KSB7XG4gICAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IHdpZHRoID09PSAzMjAgPyAxMDAwIDogOTAwIH0pO1xuICAgICAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKHdpZHRoIC0gMSwgMCk7XG4gICAgICBjb25zdCBncmlkID0gcGFnZS5sb2NhdG9yKFwiLmt2aWRlby1yZXN1bHQtZ3JpZFwiKTtcbiAgICAgIGNvbnN0IGdlb21ldHJ5ID0gYXdhaXQgZ3JpZC5ldmFsdWF0ZSgoZWxlbWVudCkgPT4ge1xuICAgICAgICBjb25zdCByb290ID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgICAgY29uc3QgYm94ID0gKGNhbmRpZGF0ZTogRWxlbWVudCB8IG51bGwpID0+IHtcbiAgICAgICAgICBpZiAoIWNhbmRpZGF0ZSkgcmV0dXJuIG51bGw7XG4gICAgICAgICAgY29uc3QgcmVjdGFuZ2xlID0gY2FuZGlkYXRlLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgICAgICAgIHJldHVybiBbTWF0aC5yb3VuZChyZWN0YW5nbGUueCAtIHJvb3QueCksIE1hdGgucm91bmQocmVjdGFuZ2xlLnkgLSByb290LnkpLCBNYXRoLnJvdW5kKHJlY3RhbmdsZS53aWR0aCksIE1hdGgucm91bmQocmVjdGFuZ2xlLmhlaWdodCldO1xuICAgICAgICB9O1xuICAgICAgICBjb25zdCBjYXJkID0gZWxlbWVudC5maXJzdEVsZW1lbnRDaGlsZDtcbiAgICAgICAgcmV0dXJuIHsgcmF3OiB7IGdyaWRIZWlnaHQ6IHJvb3QuaGVpZ2h0LCBjYXJkSGVpZ2h0OiBjYXJkPy5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5oZWlnaHQgPz8gMCB9LFxuICAgICAgICAgIGNhcmQ6IGJveChjYXJkKSwgcG9zdGVyOiBib3goY2FyZD8ucXVlcnlTZWxlY3RvcihcIi5rdmlkZW8tcmVzdWx0LXBvc3RlclwiKSA/PyBudWxsKSxcbiAgICAgICAgICBjb3B5OiBib3goY2FyZD8ucXVlcnlTZWxlY3RvcihcIi5rdmlkZW8tcmVzdWx0LWNvcHlcIikgPz8gbnVsbCksIHRpdGxlOiBib3goY2FyZD8ucXVlcnlTZWxlY3RvcihcImgzXCIpID8/IG51bGwpLFxuICAgICAgICAgIHN0YXRlOiBjYXJkID8geyBob3ZlcjogY2FyZC5tYXRjaGVzKFwiOmhvdmVyXCIpLCBmb2N1czogY2FyZC5tYXRjaGVzKFwiOmZvY3VzLXdpdGhpblwiKSwgdHJhbnNmb3JtOiBnZXRDb21wdXRlZFN0eWxlKGNhcmQpLnRyYW5zZm9ybSB9IDogbnVsbCB9O1xuICAgICAgfSk7XG4gICAgICBjb25zdCB7IGdyaWRIZWlnaHQsIC4uLmV4cGVjdGVkQm94ZXMgfSA9IHJlZmVyZW5jZUdlb21ldHJ5W3dpZHRoXTtcbiAgICAgIGV4cGVjdChnZW9tZXRyeS5zdGF0ZSkudG9FcXVhbCh7IGhvdmVyOiBmYWxzZSwgZm9jdXM6IGZhbHNlLCB0cmFuc2Zvcm06IFwibm9uZVwiIH0pO1xuICAgICAgZXhwZWN0KHsgY2FyZDogZ2VvbWV0cnkuY2FyZCwgcG9zdGVyOiBnZW9tZXRyeS5wb3N0ZXIsIGNvcHk6IGdlb21ldHJ5LmNvcHksIHRpdGxlOiBnZW9tZXRyeS50aXRsZSB9KS50b0VxdWFsKGV4cGVjdGVkQm94ZXMpO1xuICAgICAgZXhwZWN0KE1hdGgucm91bmQoZ2VvbWV0cnkucmF3LmdyaWRIZWlnaHQpKS50b0JlKGdyaWRIZWlnaHQpO1xuICAgICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IHdpbmRvdy5pbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICB9XG5cbiAgICBhd2FpdCBwYWdlLmFkZFNjcmlwdFRhZyh7IGNvbnRlbnQ6IGF4ZS5zb3VyY2UgfSk7XG4gICAgY29uc3QgdmlvbGF0aW9ucyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgYXBpID0gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB0eXBlb2YgaW1wb3J0KFwiYXhlLWNvcmVcIikgfSkuYXhlO1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgYXBpLnJ1bihkb2N1bWVudCwgeyBydW5Pbmx5OiB7IHR5cGU6IFwidGFnXCIsIHZhbHVlczogW1wid2NhZzJhXCIsIFwid2NhZzJhYVwiLCBcIndjYWcyMWFhXCJdIH0gfSk7XG4gICAgICByZXR1cm4gcmVzdWx0LnZpb2xhdGlvbnMuZmlsdGVyKCh7IGltcGFjdCB9KSA9PiBpbXBhY3QgPT09IFwic2VyaW91c1wiIHx8IGltcGFjdCA9PT0gXCJjcml0aWNhbFwiKTtcbiAgICB9KTtcbiAgICBleHBlY3QodmlvbGF0aW9ucykudG9FcXVhbChbXSk7XG4gIH0pO1xuXG4gIHRlc3QoXCJncm91cHMgdHJpbW1lZCBjYXNlLWluc2Vuc2l0aXZlIHRpdGxlcyBhbmQga2VlcHMgdGhlIG1vZGUgYWNjb3VudC1zY29wZWRcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5hZGRJbml0U2NyaXB0KCgpID0+IGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTp2aWV3ZXItcmVzdWx0czpzdGFuZGFyZFwiLCBcImdyb3VwZWRcIikpO1xuICAgIGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDEwMjQsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICAgIGF3YWl0IHNlYXJjaChwYWdlKTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fcmVsZWFzZVQxMVNlYXJjaDogKCkgPT4gdm9pZCB9KS5fX3JlbGVhc2VUMTFTZWFyY2goKSk7XG5cbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQta2luZD1cImdyb3VwXCJdJykpLnRvSGF2ZUNvdW50KDIpO1xuICAgIGNvbnN0IGdyb3VwID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQta2luZD1cImdyb3VwXCJdJykuZmlsdGVyKHsgaGFzVGV4dDogXCLlkIzlkI3nlLXlvbFcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoZ3JvdXApLnRvQ29udGFpblRleHQoXCIyIOa6kFwiKTtcbiAgICBjb25zdCBmcm96ZW5SZWZlcmVuY2VMYXlvdXQgPSBhd2FpdCBwYWdlLmFkZFN0eWxlVGFnKHtcbiAgICAgIGNvbnRlbnQ6IFwiLmt2aWRlby1zZWFyY2gtcmVzdWx0cyAua3ZpZGVvLXJlc3VsdC1ncmlke2lubGluZS1zaXplOjEwMCV9XCIsXG4gICAgfSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5rdmlkZW8tcmVzdWx0LWdyaWRcIikpLnRvSGF2ZVNjcmVlbnNob3QoXCJzbGljZXMvc2VhcmNoLXJlc3VsdHMtZ3JvdXBlZC0xMDI0LnBuZ1wiLCB7XG4gICAgICBhbmltYXRpb25zOiBcImRpc2FibGVkXCIsXG4gICAgICBtYXhEaWZmUGl4ZWxSYXRpbzogMC4wMTUsXG4gICAgfSk7XG4gICAgYXdhaXQgZnJvemVuUmVmZXJlbmNlTGF5b3V0LmV2YWx1YXRlKChlbGVtZW50KSA9PiBlbGVtZW50LnBhcmVudE5vZGU/LnJlbW92ZUNoaWxkKGVsZW1lbnQpKTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAzMjAsIGhlaWdodDogMTAwMCB9KTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcblxuICAgIGNvbnN0IHRhcmdldCA9IGdyb3VwLmdldEJ5Um9sZShcImxpbmtcIiwgeyBuYW1lOiAv5ZCM5ZCN55S15b2xLyB9KTtcbiAgICBhd2FpdCB0YXJnZXQuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZSkudG9IYXZlVVJMKC9cXC9wbGF5ZXJcXD8uKmlkPWEtMS4qc291cmNlPXNvdXJjZS1hLyk7XG4gIH0pO1xuXG4gIHRlc3QoXCJmaWx0ZXJzLCBzdGFibHkgc29ydHMsIHBpbmdzLCBibG9ja3MgY2F0ZWdvcmllcywgYW5kIHByb2JlcyB3aXRob3V0IGRyb3BwaW5nIGZhaWx1cmVzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IHBhZ2UuYWRkSW5pdFNjcmlwdCgoKSA9PiBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtc2VhcmNoLWRpc3BsYXk6djE6dmlld2VyLXJlc3VsdHM6c3RhbmRhcmRcIiwgXCJub3JtYWxcIikpO1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICAgIGF3YWl0IHNlYXJjaChwYWdlKTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fcmVsZWFzZVQxMVNlYXJjaDogKCkgPT4gdm9pZCB9KS5fX3JlbGVhc2VUMTFTZWFyY2goKSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtcmVzdWx0LWtpbmQ9XCJ2aWRlb1wiXScpKS50b0hhdmVDb3VudCgzKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoL+avj+asoeacgOWkmuaOoua1iyA2IOadoS8pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2UubG9jYXRvcihcIi5rdmlkZW8tcmVzdWx0LWNvbnRyb2xzLXRvZ2dsZVwiKS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLXJlc3VsdC1jb250cm9scy10b2dnbGVcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImFyaWEtZXhwYW5kZWRcIiwgXCJ0cnVlXCIpO1xuXG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiAv5p2l5rqQ5LmZMi8gfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQta2luZD1cInZpZGVvXCJdJykpLnRvSGF2ZUNvdW50KDIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL+WJp+aDhTIvIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtcmVzdWx0LWtpbmQ9XCJ2aWRlb1wiXScpKS50b0hhdmVDb3VudCgxKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IC/muIXpmaTnrZvpgIkvIH0pLmNsaWNrKCk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImNvbWJvYm94XCIsIHsgbmFtZTogXCLmjpLluo9cIiwgZXhhY3Q6IHRydWUgfSkuc2VsZWN0T3B0aW9uKFwiZGF0ZS1hc2NcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIltkYXRhLXJlc3VsdC1pZF1cIikuZXZhbHVhdGVBbGwoKGl0ZW1zKSA9PiBpdGVtcy5tYXAoKGl0ZW0pID0+IGl0ZW0uZ2V0QXR0cmlidXRlKFwiZGF0YS1yZXN1bHQtaWRcIikpKSlcbiAgICAgIC5yZXNvbHZlcy50b0VxdWFsKFtcInNvdXJjZS1iOmItM1wiLCBcInNvdXJjZS1hOmEtMVwiLCBcInNvdXJjZS1iOmItMlwiXSk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLlrp7ml7blu7bov59cIikuY2hlY2soKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIucGluZ1JlcXVlc3RzLmxlbmd0aCkudG9CZSgyKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImNvbWJvYm94XCIsIHsgbmFtZTogXCLmjpLluo9cIiwgZXhhY3Q6IHRydWUgfSkuc2VsZWN0T3B0aW9uKFwibGF0ZW5jeS1hc2NcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIltkYXRhLXJlc3VsdC1pZF1cIikuZXZhbHVhdGVBbGwoKGl0ZW1zKSA9PiBpdGVtcy5tYXAoKGl0ZW0pID0+IGl0ZW0uZ2V0QXR0cmlidXRlKFwiZGF0YS1yZXN1bHQtaWRcIikpKSlcbiAgICAgIC5yZXNvbHZlcy50b0VxdWFsKFtcInNvdXJjZS1iOmItMlwiLCBcInNvdXJjZS1iOmItM1wiLCBcInNvdXJjZS1hOmEtMVwiXSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtcmVzdWx0LWlkPVwic291cmNlLWI6Yi0yXCJdJykpLnRvQ29udGFpblRleHQoXCI0MCBtc1wiKTtcblxuICAgIGNvbnN0IGZhaWxlZENhcmQgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXJlc3VsdC1pZD1cInNvdXJjZS1iOmItM1wiXScpO1xuICAgIGF3YWl0IGZhaWxlZENhcmQuaG92ZXIoKTtcbiAgICBhd2FpdCBmYWlsZWRDYXJkLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5o6i5rWL5riF5pmw5bqmIOWPpuS4gOmDqOeUteW9sVwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGZhaWxlZENhcmQuZ2V0QnlSb2xlKFwiYWxlcnRcIikpLnRvQ29udGFpblRleHQoXCLmjqLmtYvlpLHotKVcIik7XG4gICAgYXdhaXQgZXhwZWN0KGZhaWxlZENhcmQpLnRvQmVWaXNpYmxlKCk7XG4gICAgY29uc3Qgc3VjY2Vzc0NhcmQgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXJlc3VsdC1pZD1cInNvdXJjZS1hOmEtMVwiXScpO1xuICAgIGF3YWl0IHN1Y2Nlc3NDYXJkLmhvdmVyKCk7XG4gICAgYXdhaXQgc3VjY2Vzc0NhcmQuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmjqLmtYvmuIXmmbDluqYg5ZCM5ZCN55S15b2xXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3Qoc3VjY2Vzc0NhcmQuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmjqLmtYvmuIXmmbDluqYg5ZCM5ZCN55S15b2xXCIgfSkpLnRvSGF2ZVRleHQoXCIxMDgwUFwiKTtcbiAgICBleHBlY3Qod29ya2VyLnByb2JlUmVxdWVzdHMpLnRvSGF2ZUxlbmd0aCgyKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlQbGFjZWhvbGRlcihcIuS+i+Wmgu+8muS8pueQhlwiKS5maWxsKFwi57qq5b2VXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlsY/olL3nsbvliKtcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1yZXN1bHQtaWQ9XCJzb3VyY2UtYjpiLTNcIl0nKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgcGFnZS5yZWxvYWQoKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtc2VhcmNoLXBvbGljeTp2MTp2aWV3ZXItcmVzdWx0czpzdGFuZGFyZFwiKSkpLnRvQ29udGFpbihcIue6quW9lVwiKTtcbiAgfSk7XG5cbiAgdGVzdChcImtlZXBzIHRoZSBjb2xsYXBzZWQgdG9vbGJhciBhbmQgY2FwYWJpbGl0eSBoaW50IHVzYWJsZSBhY3Jvc3MgbG9jYWxlcyBhbmQgYnJlYWtwb2ludHNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgbWtkaXJTeW5jKGNhbmRpZGF0ZURpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgYXdhaXQgcGFnZS5lbXVsYXRlTWVkaWEoeyBjb2xvclNjaGVtZTogXCJkYXJrXCIsIHJlZHVjZWRNb3Rpb246IFwicmVkdWNlXCIgfSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gICAgZm9yIChjb25zdCBsb2NhbGUgb2YgW1wiemgtQ05cIiwgXCJ6aC1UV1wiLCBcImVuXCJdIGFzIGNvbnN0KSB7XG4gICAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCh2YWx1ZSkgPT4ge1xuICAgICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtbG9jYWxlOnZpZXdlci1yZXN1bHRzXCIsIHZhbHVlKTtcbiAgICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LXNlYXJjaC1kaXNwbGF5OnYxOnZpZXdlci1yZXN1bHRzOnN0YW5kYXJkXCIsIFwibm9ybWFsXCIpO1xuICAgICAgfSwgbG9jYWxlKTtcbiAgICAgIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgICAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDEwMDAgfSk7XG4gICAgICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICAgICAgICBjb25zdCBzZWFyY2hJbnB1dCA9IHBhZ2UuZ2V0QnlSb2xlKFwiY29tYm9ib3hcIikuZmlyc3QoKTtcbiAgICAgICAgYXdhaXQgc2VhcmNoSW5wdXQuZmlsbChcIueUteW9sVwiKTtcbiAgICAgICAgYXdhaXQgcGFnZS5sb2NhdG9yKFwiLmt2aWRlby1zZWFyY2gtc3VibWl0XCIpLmNsaWNrKCk7XG4gICAgICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgX19yZWxlYXNlVDExU2VhcmNoOiAoKSA9PiB2b2lkIH0pLl9fcmVsZWFzZVQxMVNlYXJjaCgpKTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtcmVzdWx0LWtpbmQ9XCJ2aWRlb1wiXScpKS50b0hhdmVDb3VudCgzKTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5rdmlkZW8tcmVzdWx0LWNvbnRyb2xzLXRvZ2dsZVwiKSkudG9IYXZlQXR0cmlidXRlKFwiYXJpYS1leHBhbmRlZFwiLCBcImZhbHNlXCIpO1xuICAgICAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmFwcC11cGRhdGUtdHJpZ2dlclwiKSkudG9Db250YWluVGV4dChcIjIuMC4wXCIpO1xuICAgICAgICBjb25zdCByb3cgPSBwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLXJlc3VsdC1wb2xpY3ktcm93XCIpO1xuICAgICAgICBjb25zdCBbc29ydEJveCwgYmxvY2tCb3hdID0gYXdhaXQgUHJvbWlzZS5hbGwoW1xuICAgICAgICAgIHJvdy5sb2NhdG9yKFwic2VsZWN0XCIpLmJvdW5kaW5nQm94KCksIHJvdy5sb2NhdG9yKFwiLmt2aWRlby1ibG9jay1jYXRlZ29yeS1jb21wYWN0XCIpLmJvdW5kaW5nQm94KCksXG4gICAgICAgIF0pO1xuICAgICAgICBleHBlY3Qoc29ydEJveCkubm90LnRvQmVOdWxsKCk7XG4gICAgICAgIGV4cGVjdChibG9ja0JveCkubm90LnRvQmVOdWxsKCk7XG4gICAgICAgIGV4cGVjdChNYXRoLmFicyhzb3J0Qm94IS55IC0gYmxvY2tCb3ghLnkpKS50b0JlTGVzc1RoYW4oMTYpO1xuICAgICAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGggPD0gaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gICAgICAgIGNvbnN0IGZsb2F0aW5nU2FmZUxhbmUgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgICAgICBjb25zdCByZWN0ID0gKHNlbGVjdG9yOiBzdHJpbmcpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGJveCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KHNlbGVjdG9yKSEuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICAgICAgICByZXR1cm4geyBsZWZ0OiBib3gubGVmdCwgcmlnaHQ6IGJveC5yaWdodCwgdG9wOiBib3gudG9wLCBib3R0b206IGJveC5ib3R0b20sXG4gICAgICAgICAgICAgIHdpZHRoOiBib3gud2lkdGgsIGhlaWdodDogYm94LmhlaWdodCB9O1xuICAgICAgICAgIH07XG4gICAgICAgICAgY29uc3Qgb3ZlcmxhcEFyZWEgPSAoYTogUmV0dXJuVHlwZTx0eXBlb2YgcmVjdD4sIGI6IFJldHVyblR5cGU8dHlwZW9mIHJlY3Q+KSA9PlxuICAgICAgICAgICAgTWF0aC5tYXgoMCwgTWF0aC5taW4oYS5yaWdodCwgYi5yaWdodCkgLSBNYXRoLm1heChhLmxlZnQsIGIubGVmdCkpXG4gICAgICAgICAgICAgICogTWF0aC5tYXgoMCwgTWF0aC5taW4oYS5ib3R0b20sIGIuYm90dG9tKSAtIE1hdGgubWF4KGEudG9wLCBiLnRvcCkpO1xuICAgICAgICAgIGNvbnN0IGdyaWQgPSByZWN0KFwiLmt2aWRlby1yZXN1bHQtZ3JpZFwiKTtcbiAgICAgICAgICBjb25zdCBmYXZvcml0ZSA9IHJlY3QoXCIuZmF2b3JpdGVzLXNpZGViYXItdG9nZ2xlXCIpO1xuICAgICAgICAgIGNvbnN0IGhpc3RvcnkgPSByZWN0KFwiLmhpc3Rvcnktc2lkZWJhci10b2dnbGVcIik7XG4gICAgICAgICAgY29uc3QgY2FyZHMgPSBbLi4uZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbDxIVE1MRWxlbWVudD4oXCIua3ZpZGVvLXJlc3VsdC1jYXJkXCIpXVxuICAgICAgICAgICAgLm1hcCgoY2FyZCkgPT4gKHsgd2lkdGg6IGNhcmQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCkud2lkdGgsIGhlaWdodDogY2FyZC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5oZWlnaHQgfSkpO1xuICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICBncmlkLFxuICAgICAgICAgICAgZmF2b3JpdGUsXG4gICAgICAgICAgICBoaXN0b3J5LFxuICAgICAgICAgICAgbGVmdEdhcDogZ3JpZC5sZWZ0IC0gZmF2b3JpdGUucmlnaHQsXG4gICAgICAgICAgICByaWdodEdhcDogaGlzdG9yeS5sZWZ0IC0gZ3JpZC5yaWdodCxcbiAgICAgICAgICAgIGZhdm9yaXRlT3ZlcmxhcEFyZWE6IG92ZXJsYXBBcmVhKGZhdm9yaXRlLCBncmlkKSxcbiAgICAgICAgICAgIGhpc3RvcnlPdmVybGFwQXJlYTogb3ZlcmxhcEFyZWEoaGlzdG9yeSwgZ3JpZCksXG4gICAgICAgICAgICB0cmFja0NvdW50OiBnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KFwiLmt2aWRlby1yZXN1bHQtZ3JpZFwiKSEpXG4gICAgICAgICAgICAgIC5ncmlkVGVtcGxhdGVDb2x1bW5zLnNwbGl0KC9cXHMrLykuZmlsdGVyKEJvb2xlYW4pLmxlbmd0aCxcbiAgICAgICAgICAgIGNhcmRzLFxuICAgICAgICAgIH07XG4gICAgICAgIH0pO1xuICAgICAgICBleHBlY3QoZmxvYXRpbmdTYWZlTGFuZS5mYXZvcml0ZS53aWR0aCkudG9CZSg1MCk7XG4gICAgICAgIGV4cGVjdChmbG9hdGluZ1NhZmVMYW5lLmZhdm9yaXRlLmhlaWdodCkudG9CZSg1MCk7XG4gICAgICAgIGV4cGVjdChmbG9hdGluZ1NhZmVMYW5lLmhpc3Rvcnkud2lkdGgpLnRvQmUoNTApO1xuICAgICAgICBleHBlY3QoZmxvYXRpbmdTYWZlTGFuZS5oaXN0b3J5LmhlaWdodCkudG9CZSg1MCk7XG4gICAgICAgIGV4cGVjdChcbiAgICAgICAgICBmbG9hdGluZ1NhZmVMYW5lLmxlZnRHYXAsXG4gICAgICAgICAgYCR7bG9jYWxlfS8ke3dpZHRofTogZmF2b3JpdGVzIGNvbnRyb2wgZW50ZXJzIHRoZSBzZWFyY2gtcmVzdWx0IGxhbmU6ICR7SlNPTi5zdHJpbmdpZnkoZmxvYXRpbmdTYWZlTGFuZSl9YCxcbiAgICAgICAgKS50b0JlR3JlYXRlclRoYW5PckVxdWFsKDcpO1xuICAgICAgICBleHBlY3QoXG4gICAgICAgICAgZmxvYXRpbmdTYWZlTGFuZS5yaWdodEdhcCxcbiAgICAgICAgICBgJHtsb2NhbGV9LyR7d2lkdGh9OiBoaXN0b3J5IGNvbnRyb2wgZW50ZXJzIHRoZSBzZWFyY2gtcmVzdWx0IGxhbmU6ICR7SlNPTi5zdHJpbmdpZnkoZmxvYXRpbmdTYWZlTGFuZSl9YCxcbiAgICAgICAgKS50b0JlR3JlYXRlclRoYW5PckVxdWFsKDcpO1xuICAgICAgICBleHBlY3QoZmxvYXRpbmdTYWZlTGFuZS5mYXZvcml0ZU92ZXJsYXBBcmVhKS50b0JlKDApO1xuICAgICAgICBleHBlY3QoZmxvYXRpbmdTYWZlTGFuZS5oaXN0b3J5T3ZlcmxhcEFyZWEpLnRvQmUoMCk7XG4gICAgICAgIGV4cGVjdChmbG9hdGluZ1NhZmVMYW5lLmNhcmRzKS50b0hhdmVMZW5ndGgoMyk7XG4gICAgICAgIGV4cGVjdChmbG9hdGluZ1NhZmVMYW5lLmNhcmRzLmV2ZXJ5KCh7IHdpZHRoOiBjYXJkV2lkdGgsIGhlaWdodCB9KSA9PiBjYXJkV2lkdGggPiAwICYmIGhlaWdodCA+IDApKS50b0JlKHRydWUpO1xuICAgICAgICBpZiAod2lkdGggPT09IDMyMCkgZXhwZWN0KGZsb2F0aW5nU2FmZUxhbmUudHJhY2tDb3VudCkudG9CZSgxKTtcbiAgICAgICAgY29uc3QgbGluZXMgPSBhd2FpdCBwYWdlLmxvY2F0b3IoXCIuY2FwYWJpbGl0eS1oaW50XCIpLmV2YWx1YXRlKChlbGVtZW50KSA9PiB7XG4gICAgICAgICAgY29uc3Qgc3R5bGUgPSBnZXRDb21wdXRlZFN0eWxlKGVsZW1lbnQpO1xuICAgICAgICAgIHJldHVybiBNYXRoLmNlaWwoZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5oZWlnaHQgLyBOdW1iZXIucGFyc2VGbG9hdChzdHlsZS5saW5lSGVpZ2h0KSk7XG4gICAgICAgIH0pO1xuICAgICAgICBleHBlY3QobGluZXMpLnRvQmVMZXNzVGhhbk9yRXF1YWwod2lkdGggPT09IDMyMCA/IDIgOiAxKTtcbiAgICAgICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zdHlsZS5mb250U2l6ZSA9IFwiMjAwJVwiOyB9KTtcbiAgICAgICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IGlubmVyV2lkdGgpKS50b0JlKHRydWUpO1xuICAgICAgICBjb25zdCBhY3Rpb25zID0gYXdhaXQgcGFnZS5sb2NhdG9yKFwiLmt2aWRlby1yZXN1bHQtY2FyZFwiKS5maXJzdCgpXG4gICAgICAgICAgLmxvY2F0b3IoXCIua3ZpZGVvLXJlc3VsdC1wcm9iZSwgLmt2aWRlby1yZXN1bHQtZmF2b3JpdGVcIikuZXZhbHVhdGVBbGwoKGVsZW1lbnRzKSA9PiBlbGVtZW50cy5tYXAoKGVsZW1lbnQpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGJveCA9IGVsZW1lbnQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICAgICAgICByZXR1cm4geyB0b3A6IGJveC50b3AsIGJvdHRvbTogYm94LmJvdHRvbSwgd2lkdGg6IGJveC53aWR0aCwgaGVpZ2h0OiBib3guaGVpZ2h0IH07XG4gICAgICAgICAgfSkpO1xuICAgICAgICBleHBlY3QoYWN0aW9ucykudG9IYXZlTGVuZ3RoKDIpO1xuICAgICAgICBleHBlY3QoYWN0aW9ucy5ldmVyeSgoeyB3aWR0aDogYWN0aW9uV2lkdGgsIGhlaWdodCB9KSA9PiBhY3Rpb25XaWR0aCA+PSA0NCAmJiBoZWlnaHQgPj0gNDQpKS50b0JlKHRydWUpO1xuICAgICAgICBleHBlY3QoTWF0aC5tYXgoYWN0aW9uc1sxXS50b3AgLSBhY3Rpb25zWzBdLmJvdHRvbSwgYWN0aW9uc1swXS50b3AgLSBhY3Rpb25zWzFdLmJvdHRvbSkpLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoOCk7XG4gICAgICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4geyBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuZm9udFNpemUgPSBcIlwiOyB9KTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImxhbmdcIiwgbG9jYWxlKTtcbiAgICAgICAgYXdhaXQgc2V0dGxlQ2FuZGlkYXRlKHBhZ2UpO1xuICAgICAgICBhd2FpdCBwYWdlLnNjcmVlbnNob3QoeyBwYXRoOiByZXNvbHZlKGNhbmRpZGF0ZURpciwgYHJvdXRlcy1zZWFyY2gtcmVhZHktJHtsb2NhbGV9LSR7d2lkdGh9LnBuZ2ApLCBmdWxsUGFnZTogdHJ1ZSwgYW5pbWF0aW9uczogXCJkaXNhYmxlZFwiIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfSk7XG59KTtcbiJdLCJtYXBwaW5ncyI6IkFBQUEsU0FBU0EsTUFBTSxFQUFFQyxJQUFJLFFBQW9ELGtCQUFrQjtBQUMzRixPQUFPQyxHQUFHLE1BQU0sVUFBVTtBQUMxQixTQUFTQyxTQUFTLFFBQVEsU0FBUztBQUNuQyxTQUFTQyxPQUFPLEVBQUVDLE9BQU8sUUFBUSxXQUFXO0FBQzVDLFNBQVNDLGFBQWEsUUFBUSxVQUFVO0FBRXhDLE1BQU1DLE9BQU8sR0FBRztFQUNkQyxTQUFTLEVBQUUsZ0JBQWdCO0VBQzNCQyxTQUFTLEVBQUUsZ0JBQWdCO0VBQzNCQyxRQUFRLEVBQUUsUUFBUTtFQUNsQkMsSUFBSSxFQUFFLFFBQVE7RUFDZEMsSUFBSSxFQUFFLFFBQVE7RUFDZEMsaUJBQWlCLEVBQUUsRUFBRTtFQUNyQkMsSUFBSSxFQUFFO0FBQ1IsQ0FBQztBQUNELE1BQU1DLGFBQWEsR0FBRztFQUNwQkMsT0FBTyxFQUFFO0lBQUVDLE1BQU0sRUFBRSxPQUFPO0lBQUVDLEtBQUssRUFBRSxPQUFPO0lBQUVDLFdBQVcsRUFBRTtFQUFFLENBQUM7RUFDNURDLElBQUksRUFBRTtJQUFFVCxJQUFJLEVBQUUsVUFBVTtJQUFFVSxLQUFLLEVBQUUsVUFBVTtJQUFFQyxXQUFXLEVBQUUsZUFBZTtJQUFFQyxPQUFPLEVBQUU7RUFBWSxDQUFDO0VBQ2pHQyxZQUFZLEVBQUU7SUFBRUMsT0FBTyxFQUFFLElBQUk7SUFBRUMsT0FBTyxFQUFFO0VBQU0sQ0FBQztFQUMvQ0MsVUFBVSxFQUFFLEVBQUU7RUFDZEMsaUJBQWlCLEVBQUU7SUFBRUMsYUFBYSxFQUFFO01BQUVDLE9BQU8sRUFBRSxLQUFLO01BQUVDLFNBQVMsRUFBRSxJQUFJO01BQUVDLFVBQVUsRUFBRTtJQUFLO0VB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Q0FBQztRQUFFQyxJQUFJLEVBQUUsQ0FBQyxFQUFFLEVBQUUsR0FBRyxFQUFFLEdBQUcsRUFBRSxFQUFFLENBQUM7UUFBRTlLLEtBQUssRUFBRSxDQUFDLEVBQUUsRUFBRSxHQUFHLEVBQUUsR0FBRyxFQUFFLEVBQUU7TUFBRSxDQUFDO01BQ2pJLEdBQUcsRUFBRTtRQUFFMkssVUFBVSxFQUFFLEdBQUc7UUFBRUMsSUFBSSxFQUFFLENBQUMsQ0FBQyxFQUFFLENBQUMsRUFBRSxHQUFHLEVBQUUsR0FBRyxDQUFDO1FBQUVDLE1BQU0sRUFBRSxDQUFDLEVBQUUsRUFBRSxFQUFFLEVBQUUsRUFBRSxFQUFFLEdBQUcsQ0FBQztRQUFFQyxJQUFJLEVBQUUsQ0FBQyxFQUFFLEVBQUUsR0FBRyxFQUFFLEVBQUUsRUFBRSxFQUFFLENBQUM7UUFBRTlLLEtBQUssRUFBRSxDQUFDLEVBQUUsRUFBRSxHQUFHLEVBQUUsRUFBRSxFQUFFLEVBQUU7TUFBRSxDQUFDO01BQzlILElBQUksRUFBRTtRQUFFMkssVUFBVSxFQUFFLEdBQUc7UUFBRUMsSUFBSSxFQUFFLENBQUMsQ0FBQyxFQUFFLENBQUMsRUFBRSxHQUFHLEVBQUUsR0FBRyxDQUFDO1FBQUVDLE1BQU0sRUFBRSxDQUFDLEVBQUUsRUFBRSxFQUFFLEVBQUUsRUFBRSxFQUFFLEdBQUcsQ0FBQztRQUFFQyxJQUFJLEVBQUUsQ0FBQyxFQUFFLEVBQUUsR0FBRyxFQUFFLEVBQUUsRUFBRSxFQUFFLENBQUM7UUFBRTlLLEtBQUssRUFBRSxDQUFDLEVBQUUsRUFBRSxHQUFHLEVBQUUsRUFBRSxFQUFFLEVBQUU7TUFBRSxDQUFDO01BQy9ILElBQUksRUFBRTtRQUFFMkssVUFBVSxFQUFFLEdBQUc7UUFBRUMsSUFBSSxFQUFFLENBQUMsQ0FBQyxFQUFFLENBQUMsRUFBRSxHQUFHLEVBQUUsR0FBRyxDQUFDO1FBQUVDLE1BQU0sRUFBRSxDQUFDLEVBQUUsRUFBRSxFQUFFLEVBQUUsR0FBRyxFQUFFLEdBQUcsQ0FBQztRQUFFQyxJQUFJLEVBQUUsQ0FBQyxFQUFFLEVBQUUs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