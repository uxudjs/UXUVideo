// 0d9721ed8dc51de07bcfe19a634faace42803395
import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const runtime = {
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
const sources = Array.from({
  length: 7
}, (_, index) => ({
  id: `source-${String.fromCharCode(97 + index)}`,
  updatedAt: 1,
  name: `Source ${String.fromCharCode(65 + index)}`,
  baseUrl: `https://catalog-${index}.example`,
  enabled: true,
  group: "normal",
  priority: index + 1
}));
const groupedSources = sources.map((source, index) => ({
  id: `movie-${String.fromCharCode(97 + index)}`,
  source: source.id,
  sourceName: source.name,
  typeName: index < 4 ? "Movie" : "Series",
  remarks: `${1080 - index * 10}P`
}));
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
async function clearCandidateScrollFixture(page) {
  await page.evaluate(async () => {
    await new Promise(resolveDelay => setTimeout(resolveDelay, 150));
    window.scrollTo(0, 0);
    const suffix = `${location.pathname}${location.search}`;
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key !== null && key !== void 0 && key.startsWith("scroll-pos:") && key.endsWith(suffix)) sessionStorage.removeItem(key);
    }
    await new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())));
  });
}
async function expectPlayerNavbarClear(page, label) {
  await page.evaluate(async () => {
    window.scrollTo(0, 0);
    await new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())));
  });
  const geometry = await page.evaluate(() => {
    const bounds = element => {
      const rect = element.getBoundingClientRect();
      return {
        top: rect.top,
        bottom: rect.bottom
      };
    };
    const navbar = document.querySelector(".player-navbar");
    const glass = document.querySelector(".player-navbar-glass");
    const control = document.querySelector(".player-viewport-control");
    const player = document.querySelector(".media-player");
    const next = control && control.getClientRects().length > 0 ? control : player;
    return {
      navbar: bounds(navbar),
      glass: bounds(glass),
      next: bounds(next),
      nextSelector: next === control ? ".player-viewport-control" : ".media-player"
    };
  });
  expect(geometry.navbar.bottom, `${label}: .player-navbar must not cover ${geometry.nextSelector}; ${JSON.stringify(geometry)}`).toBeLessThanOrEqual(geometry.next.top + 1);
  expect(geometry.next.top - geometry.glass.bottom, `${label}: .player-navbar-glass needs at least 8px before ${geometry.nextSelector}; ${JSON.stringify(geometry)}`).toBeGreaterThanOrEqual(7);
}
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockPlayerWorker(context) {
  const documents = {
    config: {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {},
        sources,
        subscriptions: [],
        tombstones: []
      }
    },
    library: {
      kind: "library",
      version: 1,
      updatedAt: 1,
      payload: {
        history: [{
          id: "source-a:history-movie",
          updatedAt: 1,
          videoId: "history-movie",
          title: "历史影片",
          source: "source-a",
          episodeIndex: 49,
          playbackPosition: 12,
          duration: 100,
          mode: "standard"
        }],
        favorites: [],
        tombstones: []
      }
    }
  };
  const apiOrigins = [];
  await context.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    apiOrigins.push(url.origin);
    if (url.pathname === "/api/config") return json(route, runtime);
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "player-account",
        profileId: "player-account",
        username: "viewer",
        name: "Viewer",
        role: "viewer",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (url.pathname === "/api/app-update") return json(route, {
      currentVersion: "2.0.0",
      latestVersion: "2.0.0",
      status: "up-to-date",
      checkedRemotely: true
    });
    const kind = url.pathname === "/api/user/config" ? "config" : url.pathname === "/api/user/sync" ? "library" : null;
    if (kind && method === "GET") return json(route, documents[kind]);
    if (kind && method === "POST") {
      const body = request.postDataJSON();
      documents[kind] = {
        kind,
        version: documents[kind].version + 1,
        updatedAt: Date.now(),
        payload: body.payload
      };
      return json(route, documents[kind]);
    }
    if (url.pathname === "/api/detail") {
      const body = request.postDataJSON();
      const empty = body.id === "empty-movie";
      return json(route, {
        success: true,
        data: {
          vod_id: body.id,
          vod_name: body.id === "history-movie" ? "历史影片" : "示例影片",
          source: body.source.id,
          vod_pic: "/placeholder-poster.svg",
          vod_remarks: "用于固定播放页壳层。",
          vod_content: "用于固定播放页壳层的合成简介。",
          vod_year: "2026",
          vod_area: "测试区域",
          vod_lang: "普通话",
          vod_actor: "示例演员，演员乙",
          vod_director: "示例导演",
          type_name: "剧情",
          episodes: empty ? [] : Array.from({
            length: 51
          }, (_, index) => ({
            name: `第 ${index + 1} 集`,
            url: `https://media.example/${body.source.id}/${index + 1}.mp4`,
            index
          }))
        }
      });
    }
    if (url.pathname === "/api/proxy") return route.fulfill({
      status: 206,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Range": "bytes 0-3/4"
      },
      body: "test"
    });
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    documents,
    apiOrigins
  };
}
test.describe("KVideo T21 player shell", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    serviceWorkers: "block"
  });
  test.beforeEach(async ({
    page
  }) => {
    await page.addInitScript(() => {
      const addEventListener = HTMLMediaElement.prototype.addEventListener;
      HTMLMediaElement.prototype.addEventListener = function addStableMediaListener(type, listener, options) {
        if (type === "error") return;
        return addEventListener.call(this, type, listener, options);
      };
    });
  });
  test("switches grouped sources and 51 episodes while keeping cinema navigation and content aligned", async ({
    page
  }) => {
    await page.addInitScript(items => sessionStorage.setItem("uxuv-grouped-sources:v1:player-group", JSON.stringify(items)), groupedSources);
    const worker = await mockPlayerWorker(page.context());
    await page.goto("./player/?id=movie-a&source=source-a&title=示例影片&episode=50&gs=player-group");
    await expect(page.getByRole("heading", {
      name: "示例影片"
    })).toBeVisible();
    await expect(page.getByLabel("视频播放器")).not.toHaveAttribute("controls");
    await expect(page.getByRole("button", {
      name: "播放",
      exact: true
    })).toHaveCount(2);
    await expect(page.getByRole("button", {
      name: "播放",
      exact: true
    }).first()).toBeVisible();
    await expect(page.getByRole("radio", {
      name: /第 51 集/
    })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("button", {
      name: "1-50"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "51-51"
    })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", {
      name: "切换为列表"
    }).click();
    await expect(page.getByRole("radio", {
      name: "第 1 集"
    })).toBeVisible();
    await expect.poll(() => page.getByRole("radio", {
      name: /第 51 集/
    }).evaluate(element => {
      const item = element.getBoundingClientRect();
      const strip = element.parentElement.getBoundingClientRect();
      return item.left >= strip.left - 1 && item.right <= strip.right + 1;
    })).toBe(true);
    await page.getByRole("radio", {
      name: "第 1 集"
    }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", {
      name: "第 2 集"
    })).toBeFocused();
    await page.locator(".current-source").click();
    await expect(page.getByRole("heading", {
      name: "Movie"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "Source F"
    })).toHaveCount(0);
    await page.getByRole("button", {
      name: /展开更多/
    }).click();
    await page.getByRole("button", {
      name: "Source B"
    }).click();
    await expect(page).toHaveURL(/source=source-b/);
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", /source-b%2F51\.mp4/);
    await page.getByRole("button", {
      name: "切换为列表"
    }).click();
    const actor = page.getByRole("link", {
      name: "示例演员"
    });
    await expect(actor).toHaveAttribute("href", /movie\.douban\.com\/celebrities\/search\?search_text=/);
    await expect(page.getByRole("link", {
      name: "示例导演"
    })).toHaveAttribute("target", "_blank");
    await page.getByRole("button", {
      name: "收藏",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "取消收藏"
    })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => {
      var _worker$documents$lib;
      return (_worker$documents$lib = worker.documents.library.payload.favorites) === null || _worker$documents$lib === void 0 ? void 0 : _worker$documents$lib.length;
    }).toBe(1);
    await expect(page.locator(".player-favorite-row")).toHaveCount(0);
    await expect(page.getByRole("link", {
      name: "打开设置"
    })).toHaveText("V");
    await expect(page.getByRole("link", {
      name: "打开设置"
    })).toHaveAttribute("href", "/settings");
    await expect(page.getByLabel("语言")).toHaveCount(0);
    await page.setViewportSize({
      width: 1440,
      height: 900
    });
    await page.getByRole("button", {
      name: "影院"
    }).click();
    const geometry = await page.evaluate(() => {
      const rect = selector => {
        const bounds = document.querySelector(selector).getBoundingClientRect();
        return {
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
          bottom: bounds.bottom
        };
      };
      return {
        navbar: rect(".player-navbar-glass"),
        control: rect(".player-viewport-control"),
        player: rect(".media-player"),
        episodes: rect(".episode-panel"),
        metadata: rect(".desktop-metadata"),
        actionOrder: [".player-navbar-favorite button", ".player-navbar-actions .nav-user", ".player-navbar-actions .theme-switcher button"].map(selector => rect(selector).left)
      };
    });
    for (const boundary of [geometry.control, geometry.player, geometry.episodes, geometry.metadata]) {
      expect(Math.abs(boundary.left - geometry.navbar.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(boundary.right - geometry.navbar.right)).toBeLessThanOrEqual(1);
    }
    expect(geometry.episodes.top).toBeGreaterThanOrEqual(geometry.player.bottom);
    expect(geometry.actionOrder[0]).toBeLessThan(geometry.actionOrder[1]);
    expect(geometry.actionOrder[1]).toBeLessThan(geometry.actionOrder[2]);
    const episodeStrip = page.locator(".episode-options");
    await episodeStrip.evaluate(element => {
      element.scrollLeft = 0;
    });
    await episodeStrip.dispatchEvent("wheel", {
      deltaY: 240,
      shiftKey: true
    });
    await expect.poll(() => episodeStrip.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      const overflow = await page.evaluate(() => ({
        viewport: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        offenders: [...document.querySelectorAll("body *")].flatMap(element => {
          const bounds = element.getBoundingClientRect();
          return bounds.right > innerWidth + 1 || bounds.left < -1 ? [{
            className: typeof element.className === "string" ? element.className : element.tagName,
            left: bounds.left,
            right: bounds.right,
            scrollWidth: element.scrollWidth
          }] : [];
        }).slice(0, 8)
      }));
      expect(overflow.scrollWidth, `horizontal overflow at ${width}px: ${JSON.stringify(overflow)}`).toBe(width);
      const edges = await page.evaluate(() => {
        const selectors = [".player-navbar-glass", ".media-player", ".episode-panel", ".player-viewport-control", ".desktop-metadata"];
        return selectors.flatMap(selector => {
          const element = document.querySelector(selector);
          if (!element || element.getClientRects().length === 0) return [];
          const bounds = element.getBoundingClientRect();
          return [{
            selector,
            left: bounds.left,
            right: bounds.right
          }];
        });
      });
      for (const edge of edges.slice(1)) {
        expect(Math.abs(edge.left - edges[0].left), `${edge.selector} left edge at ${width}px`).toBeLessThanOrEqual(1);
        expect(Math.abs(edge.right - edges[0].right), `${edge.selector} right edge at ${width}px`).toBeLessThanOrEqual(1);
      }
    }
    await page.setViewportSize({
      width: 320,
      height: 900
    });
    await expect.poll(() => episodeStrip.evaluate(element => ({
      overflow: getComputedStyle(element).overflowX,
      touchAction: getComputedStyle(element).touchAction
    }))).toMatchObject({
      overflow: "auto",
      touchAction: "pan-x"
    });
    await page.setViewportSize({
      width: 768,
      height: 900
    });
    await page.getByRole("tab", {
      name: "简介"
    }).click();
    await page.evaluate(() => localStorage.setItem("uxuv-locale:player-account", "zh-TW"));
    await page.reload();
    await page.getByRole("tab", {
      name: "簡介"
    }).click();
    await expect(page.getByRole("tab", {
      name: "簡介"
    })).toHaveAttribute("aria-selected", "true");
    await page.evaluate(() => localStorage.setItem("uxuv-locale:player-account", "en"));
    await page.reload();
    await expect(page.getByRole("tab", {
      name: "Info"
    })).toBeVisible();
    await page.addScriptTag({
      content: axe.source
    });
    expect((await page.evaluate(async () => (await window.axe.run(document)).violations)).filter(({
      impact
    }) => impact === "serious" || impact === "critical")).toEqual([]);
    expect(worker.apiOrigins.every(origin => origin === "http://127.0.0.1:4173")).toBe(true);
  });
  test("migrates legacy grouped URLs and preserves empty, missing, and history episode states", async ({
    page
  }) => {
    await mockPlayerWorker(page.context());
    const legacy = encodeURIComponent(JSON.stringify(groupedSources.slice(0, 2)));
    await page.goto(`./player/?id=movie-a&source=source-a&title=示例影片&groupedSources=${legacy}`);
    await expect(page.getByRole("heading", {
      name: "示例影片"
    })).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.has("groupedSources")).toBe(false);
    await expect.poll(() => new URL(page.url()).searchParams.has("gs")).toBe(true);
    expect(await page.evaluate(() => Object.keys(sessionStorage).some(key => key.startsWith("uxuv-grouped-sources:v1:")))).toBe(true);
    await page.getByRole("button", {
      name: "打开观看历史"
    }).click();
    await expect(page.getByRole("link", {
      name: /继续播放 历史影片/
    })).toHaveAttribute("href", /episode=49/);
    await page.getByRole("dialog", {
      name: "观看历史"
    }).getByRole("button", {
      name: "关闭观看历史"
    }).click();
    await page.goto("./player/?id=empty-movie&source=source-a&title=空影片");
    await expect(page.getByText("当前视频没有可播放的剧集。")).toBeVisible();
    await page.goto("./player/");
    await expect(page.getByRole("heading", {
      name: "无法开始播放"
    })).toBeVisible();
  });
  test("captures the final API 2 ready-player candidates in all languages and breakpoints", async ({
    page
  }) => {
    await page.addInitScript(items => sessionStorage.setItem("uxuv-grouped-sources:v1:player-candidate", JSON.stringify(items)), groupedSources);
    await mockPlayerWorker(page.context());
    mkdirSync(candidateDir, {
      recursive: true
    });
    await page.emulateMedia({
      colorScheme: "dark",
      reducedMotion: "reduce"
    });
    const playerUrl = "./player/?id=movie-a&source=source-a&title=示例影片&episode=0&gs=player-candidate";
    await page.goto(playerUrl);
    for (const locale of ["zh-CN", "zh-TW", "en"]) {
      await page.evaluate(({
        key,
        value
      }) => {
        localStorage.setItem(key, value);
        localStorage.setItem("uxuv-player-viewport:v1:player-account:standard", "standard");
      }, {
        key: "uxuv-locale:player-account",
        value: locale
      });
      for (const width of [320, 768, 1024, 1440]) {
        await page.setViewportSize({
          width,
          height: 900
        });
        await clearCandidateScrollFixture(page);
        await page.goto(playerUrl);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator(".player-ready")).toBeVisible();
        await page.locator("video").evaluate(video => {
          video.dispatchEvent(new Event("loadedmetadata"));
          video.dispatchEvent(new Event("canplay"));
        });
        await expect(page.locator('.media-player[data-phase="ready"]')).toBeVisible();
        await expect(page.getByText("示例影片 第 1 集", {
          exact: true
        })).toBeVisible();
        await expect(page.locator(".player-skip-rule-trigger")).toBeVisible();
        await expect(page.getByRole("radio", {
          name: /第 1 集/
        }).first()).toBeVisible();
        await expect(page.locator(".app-update-trigger")).toContainText("2.0.0");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await settleCandidate(page);
        await expectPlayerNavbarClear(page, `${locale} at ${width}px`);
        const panelContainment = await page.evaluate(() => {
          const panel = document.querySelector(".episode-panel");
          const style = getComputedStyle(panel);
          const panelBox = panel.getBoundingClientRect();
          const contentRight = panelBox.left + panel.clientLeft + panel.clientWidth - Number.parseFloat(style.paddingRight || "0");
          const sourceControl = panel.querySelector(".source-selector > .player-panel-heading > button");
          const episodeControl = panel.querySelector(".episode-selector > .player-panel-heading > div button:last-child");
          const episodeButtons = [...panel.querySelectorAll(".episode-options button")];
          return {
            clientWidth: panel.clientWidth,
            scrollWidth: panel.scrollWidth,
            contentRight,
            sourceControlRight: sourceControl.getBoundingClientRect().right,
            episodeControlRight: episodeControl.getBoundingClientRect().right,
            episodeButtonRight: Math.max(...episodeButtons.map(button => button.getBoundingClientRect().right))
          };
        });
        expect(panelContainment.scrollWidth, `${locale}/${width}: episode panel has internal horizontal overflow: ${JSON.stringify(panelContainment)}`).toBeLessThanOrEqual(panelContainment.clientWidth + 1);
        for (const [name, right] of [["source control", panelContainment.sourceControlRight], ["episode control", panelContainment.episodeControlRight], ["episode option", panelContainment.episodeButtonRight]]) {
          expect(right, `${locale}/${width}: ${name} exceeds panel content: ${JSON.stringify(panelContainment)}`).toBeLessThanOrEqual(panelContainment.contentRight + 1);
        }
        const floatingControls = await page.evaluate(() => {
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
          const history = rect(".history-sidebar-toggle");
          const skip = rect(".player-skip-rule-trigger");
          const currentSource = rect(".current-source");
          const overlapWidth = Math.max(0, Math.min(history.right, skip.right) - Math.max(history.left, skip.left));
          const overlapHeight = Math.max(0, Math.min(history.bottom, skip.bottom) - Math.max(history.top, skip.top));
          const sourceOverlapWidth = Math.max(0, Math.min(history.right, currentSource.right) - Math.max(history.left, currentSource.left));
          const sourceVerticalOverlap = Math.max(0, Math.min(history.bottom, currentSource.bottom) - Math.max(history.top, currentSource.top));
          return {
            history,
            skip,
            currentSource,
            overlapArea: overlapWidth * overlapHeight,
            sourceVerticalOverlap,
            sourceOverlapArea: sourceOverlapWidth * sourceVerticalOverlap,
            sourceGap: history.left - currentSource.right
          };
        });
        expect(floatingControls.overlapArea, `${locale}/${width}: history toggle overlaps skip trigger: ${JSON.stringify(floatingControls)}`).toBe(0);
        expect(floatingControls.sourceOverlapArea, `${locale}/${width}: history toggle overlaps current source: ${JSON.stringify(floatingControls)}`).toBe(0);
        if (floatingControls.sourceVerticalOverlap > 0) {
          expect(floatingControls.sourceGap, `${locale}/${width}: missing 8px history/current-source gap: ${JSON.stringify(floatingControls)}`).toBeGreaterThanOrEqual(7);
        }
        if (width <= 520) {
          expect(floatingControls.history.left - floatingControls.skip.right, `${locale}/${width}: missing 8px history/skip gap: ${JSON.stringify(floatingControls)}`).toBeGreaterThanOrEqual(7);
          expect(floatingControls.skip.height).toBeGreaterThanOrEqual(44);
          expect(floatingControls.history.width).toBe(50);
          expect(floatingControls.history.height).toBe(50);
        }
        await expect.poll(() => page.evaluate(() => ({
          x: scrollX,
          y: scrollY
        }))).toEqual({
          x: 0,
          y: 0
        });
        await page.screenshot({
          path: resolve(candidateDir, `routes-player-ready-${locale}-${width}.png`),
          fullPage: true,
          animations: "disabled"
        });
      }
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await page.setViewportSize({
      width: 640,
      height: 900
    });
    await settleCandidate(page);
    await expectPlayerNavbarClear(page, "200% text at 640px");
    const reflow = await page.evaluate(() => {
      const rect = element => {
        const bounds = element.getBoundingClientRect();
        return {
          selector: element.className,
          left: bounds.left,
          right: bounds.right,
          width: bounds.width,
          height: bounds.height
        };
      };
      return {
        viewport: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        regions: [".player-navbar-actions", ".theme-switcher", ".history-sidebar-toggle"].map(selector => rect(document.querySelector(selector))),
        actionTargets: [...document.querySelectorAll(".player-navbar-actions button, .player-navbar-actions a")].map(rect),
        floatingTargets: [".favorites-sidebar-toggle", ".history-sidebar-toggle"].map(selector => rect(document.querySelector(selector))),
        offenders: [...document.querySelectorAll("body *")].flatMap(element => {
          const bounds = element.getBoundingClientRect();
          return bounds.right > innerWidth + 1 || bounds.left < -1 ? [{
            className: typeof element.className === "string" ? element.className : element.tagName,
            left: bounds.left,
            right: bounds.right,
            scrollWidth: element.scrollWidth
          }] : [];
        }).slice(0, 8)
      };
    });
    expect(reflow.scrollWidth, `horizontal overflow at 200%: ${JSON.stringify(reflow)}`).toBe(640);
    for (const region of reflow.regions) {
      expect(region.left, `200% region starts outside viewport: ${JSON.stringify(region)}`).toBeGreaterThanOrEqual(-1);
      expect(region.right, `200% region ends outside viewport: ${JSON.stringify(region)}`).toBeLessThanOrEqual(641);
    }
    for (const target of reflow.actionTargets) {
      expect(Math.min(target.width, target.height), `player action target below 44px: ${JSON.stringify(target)}`).toBeGreaterThanOrEqual(44);
    }
    for (const target of reflow.floatingTargets) {
      expect(Math.min(target.width, target.height), `floating target below its existing 50px box: ${JSON.stringify(target)}`).toBeGreaterThanOrEqual(50);
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwibWtkaXJTeW5jIiwiZGlybmFtZSIsInJlc29sdmUiLCJmaWxlVVJMVG9QYXRoIiwicnVudGltZSIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsInNvdXJjZXMiLCJBcnJheSIsImZyb20iLCJsZW5ndGgiLCJfIiwiaW5kZXgiLCJpZCIsIlN0cmluZyIsImZyb21DaGFyQ29kZSIsInVwZGF0ZWRBdCIsImJhc2VVcmwiLCJncm91cCIsInByaW9yaXR5IiwiZ3JvdXBlZFNvdXJjZXMiLCJtYXAiLCJzb3VyY2UiLCJzb3VyY2VOYW1lIiwidHlwZU5hbWUiLCJyZW1hcmtzIiwiY2FuZGlkYXRlRGlyIiwiaW1wb3J0IiwibWV0YSIsInVybCIsInByb2Nlc3MiLCJlbnYiLCJVWFVWX1dSSVRFX1ZJU1VBTF9DQU5ESURBVEUiLCJzZXR0bGVDYW5kaWRhdGUiLCJwYWdlIiwiYWRkU3R5bGVUYWciLCJjb250ZW50IiwiZXZhbHVhdGUiLCJfZG9jdW1lbnQkYWN0aXZlRWxlbWUiLCJkb2N1bWVudCIsImZvbnRzIiwicmVhZHkiLCJQcm9taXNlIiwiYWxsIiwiaW1hZ2VzIiwiaW1hZ2UiLCJkZWNvZGUiLCJjYXRjaCIsInVuZGVmaW5lZCIsIndpbmRvdyIsInNjcm9sbFRvIiwiYWN0aXZlRWxlbWVudCIsImJsdXIiLCJyZXNvbHZlRnJhbWUiLCJyZXF1ZXN0QW5pbWF0aW9uRnJhbWUiLCJtb3VzZSIsIm1vdmUiLCJjbGVhckNhbmRpZGF0ZVNjcm9sbEZpeHR1cmUiLCJyZXNvbHZlRGVsYXkiLCJzZXRUaW1lb3V0Iiwic3VmZml4IiwibG9jYXRpb24iLCJwYXRobmFtZSIsInNlYXJjaCIsInNlc3Npb25TdG9yYWdlIiwia2V5Iiwic3RhcnRzV2l0aCIsImVuZHNXaXRoIiwicmVtb3ZlSXRlbSIsImV4cGVjdFBsYXllck5hdmJhckNsZWFyIiwibGFiZWwiLCJnZW9tZXRyeSIsImJvdW5kcyIsImVsZW1lbnQiLCJyZWN0IiwiZ2V0Qm91bmRpbmdDbGllbnRSZWN0IiwidG9wIiwiYm90dG9tIiwibmF2YmFyIiwicXVlcnlTZWxlY3RvciIsImdsYXNzIiwiY29udHJvbCIsInBsYXllciIsIm5leHQiLCJnZXRDbGllbnRSZWN0cyIsIm5leHRTZWxlY3RvciIsIkpTT04iLCJzdHJpbmdpZnkiLCJ0b0JlTGVzc1RoYW5PckVxdWFsIiwidG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCIsImpzb24iLCJyb3V0ZSIsImJvZHkiLCJzdGF0dXMiLCJmdWxmaWxsIiwiY29udGVudFR5cGUiLCJtb2NrUGxheWVyV29ya2VyIiwiY29udGV4dCIsImRvY3VtZW50cyIsImNvbmZpZyIsImtpbmQiLCJ2ZXJzaW9uIiwicGF5bG9hZCIsImZpZWxkcyIsInN1YnNjcmlwdGlvbnMiLCJ0b21ic3RvbmVzIiwibGlicmFyeSIsImhpc3RvcnkiLCJ2aWRlb0lkIiwiZXBpc29kZUluZGV4IiwicGxheWJhY2tQb3NpdGlvbiIsImR1cmF0aW9uIiwibW9kZSIsImZhdm9yaXRlcyIsImFwaU9yaWdpbnMiLCJyZXF1ZXN0IiwiVVJMIiwibWV0aG9kIiwicHVzaCIsIm9yaWdpbiIsInNlc3Npb24iLCJhY2NvdW50SWQiLCJwcm9maWxlSWQiLCJ1c2VybmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsImN1cnJlbnRWZXJzaW9uIiwibGF0ZXN0VmVyc2lvbiIsImNoZWNrZWRSZW1vdGVseSIsInBvc3REYXRhSlNPTiIsIkRhdGUiLCJub3ciLCJlbXB0eSIsInN1Y2Nlc3MiLCJkYXRhIiwidm9kX2lkIiwidm9kX25hbWUiLCJ2b2RfcGljIiwidm9kX3JlbWFya3MiLCJ2b2RfY29udGVudCIsInZvZF95ZWFyIiwidm9kX2FyZWEiLCJ2b2RfbGFuZyIsInZvZF9hY3RvciIsInZvZF9kaXJlY3RvciIsInR5cGVfbmFtZSIsImVwaXNvZGVzIiwiaGVhZGVycyIsImVycm9yIiwiY29kZSIsImRlc2NyaWJlIiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsImNvbG9yU2NoZW1lIiwic2VydmljZVdvcmtlcnMiLCJiZWZvcmVFYWNoIiwiYWRkSW5pdFNjcmlwdCIsImFkZEV2ZW50TGlzdGVuZXIiLCJIVE1MTWVkaWFFbGVtZW50IiwicHJvdG90eXBlIiwiYWRkU3RhYmxlTWVkaWFMaXN0ZW5lciIsInR5cGUiLCJsaXN0ZW5lciIsIm9wdGlvbnMiLCJjYWxsIiwiaXRlbXMiLCJzZXRJdGVtIiwiZ290byIsImdldEJ5Um9sZSIsInRvQmVWaXNpYmxlIiwiZ2V0QnlMYWJlbCIsIm5vdCIsInRvSGF2ZUF0dHJpYnV0ZSIsImV4YWN0IiwidG9IYXZlQ291bnQiLCJmaXJzdCIsImNsaWNrIiwicG9sbCIsIml0ZW0iLCJzdHJpcCIsInBhcmVudEVsZW1lbnQiLCJsZWZ0IiwicmlnaHQiLCJ0b0JlIiwiZm9jdXMiLCJrZXlib2FyZCIsInByZXNzIiwidG9CZUZvY3VzZWQiLCJsb2NhdG9yIiwidG9IYXZlVVJMIiwiYWN0b3IiLCJfd29ya2VyJGRvY3VtZW50cyRsaWIiLCJ0b0hhdmVUZXh0Iiwic2V0Vmlld3BvcnRTaXplIiwid2lkdGgiLCJoZWlnaHQiLCJzZWxlY3RvciIsIm1ldGFkYXRhIiwiYWN0aW9uT3JkZXIiLCJib3VuZGFyeSIsIk1hdGgiLCJhYnMiLCJ0b0JlTGVzc1RoYW4iLCJlcGlzb2RlU3RyaXAiLCJzY3JvbGxMZWZ0IiwiZGlzcGF0Y2hFdmVudCIsImRlbHRhWSIsInNoaWZ0S2V5IiwidG9CZUdyZWF0ZXJUaGFuIiwib3ZlcmZsb3ciLCJ2aWV3cG9ydCIsImlubmVyV2lkdGgiLCJzY3JvbGxXaWR0aCIsImRvY3VtZW50RWxlbWVudCIsIm9mZmVuZGVycyIsInF1ZXJ5U2VsZWN0b3JBbGwiLCJmbGF0TWFwIiwiY2xhc3NOYW1lIiwidGFnTmFtZSIsInNsaWNlIiwiZWRnZXMiLCJzZWxlY3RvcnMiLCJlZGdlIiwiZ2V0Q29tcHV0ZWRTdHlsZSIsIm92ZXJmbG93WCIsInRvdWNoQWN0aW9uIiwidG9NYXRjaE9iamVjdCIsImxvY2FsU3RvcmFnZSIsInJlbG9hZCIsImFkZFNjcmlwdFRhZyIsInJ1biIsInZpb2xhdGlvbnMiLCJmaWx0ZXIiLCJpbXBhY3QiLCJ0b0VxdWFsIiwiZXZlcnkiLCJsZWdhY3kiLCJlbmNvZGVVUklDb21wb25lbnQiLCJzZWFyY2hQYXJhbXMiLCJoYXMiLCJPYmplY3QiLCJrZXlzIiwic29tZSIsImdldEJ5VGV4dCIsInJlY3Vyc2l2ZSIsImVtdWxhdGVNZWRpYSIsInJlZHVjZWRNb3Rpb24iLCJwbGF5ZXJVcmwiLCJ2YWx1ZSIsInZpZGVvIiwiRXZlbnQiLCJ0b0NvbnRhaW5UZXh0IiwicGFuZWxDb250YWlubWVudCIsInBhbmVsIiwic3R5bGUiLCJwYW5lbEJveCIsImNvbnRlbnRSaWdodCIsImNsaWVudExlZnQiLCJjbGllbnRXaWR0aCIsIk51bWJlciIsInBhcnNlRmxvYXQiLCJwYWRkaW5nUmlnaHQiLCJzb3VyY2VDb250cm9sIiwiZXBpc29kZUNvbnRyb2wiLCJlcGlzb2RlQnV0dG9ucyIsInNvdXJjZUNvbnRyb2xSaWdodCIsImVwaXNvZGVDb250cm9sUmlnaHQiLCJlcGlzb2RlQnV0dG9uUmlnaHQiLCJtYXgiLCJidXR0b24iLCJmbG9hdGluZ0NvbnRyb2xzIiwiYm94Iiwic2tpcCIsImN1cnJlbnRTb3VyY2UiLCJvdmVybGFwV2lkdGgiLCJtaW4iLCJvdmVybGFwSGVpZ2h0Iiwic291cmNlT3ZlcmxhcFdpZHRoIiwic291cmNlVmVydGljYWxPdmVybGFwIiwib3ZlcmxhcEFyZWEiLCJzb3VyY2VPdmVybGFwQXJlYSIsInNvdXJjZUdhcCIsIngiLCJzY3JvbGxYIiwieSIsInNjcm9sbFkiLCJzY3JlZW5zaG90IiwicGF0aCIsImZ1bGxQYWdlIiwiYW5pbWF0aW9ucyIsImZvbnRTaXplIiwicmVmbG93IiwicmVnaW9ucyIsImFjdGlvblRhcmdldHMiLCJmbG9hdGluZ1RhcmdldHMiLCJyZWdpb24iLCJ0YXJnZXQiXSwic291cmNlcyI6WyJrdmlkZW8tcGxheWVyLXNoZWxsLmUyZS5zcGVjLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4cGVjdCwgdGVzdCwgdHlwZSBCcm93c2VyQ29udGV4dCwgdHlwZSBQYWdlLCB0eXBlIFJvdXRlIH0gZnJvbSBcIkBwbGF5d3JpZ2h0L3Rlc3RcIjtcbmltcG9ydCBheGUgZnJvbSBcImF4ZS1jb3JlXCI7XG5pbXBvcnQgeyBta2RpclN5bmMgfSBmcm9tIFwibm9kZTpmc1wiO1xuaW1wb3J0IHsgZGlybmFtZSwgcmVzb2x2ZSB9IGZyb20gXCJub2RlOnBhdGhcIjtcbmltcG9ydCB7IGZpbGVVUkxUb1BhdGggfSBmcm9tIFwibm9kZTp1cmxcIjtcblxuY29uc3QgcnVudGltZSA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMi4wLjBcIiwgcGFnZXM6IFwiMC4zLjBcIiwgYXBpQ29udHJhY3Q6IDIgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlByaXZhdGUgdmlkZW9cIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogZmFsc2UgfSwgYWRLZXl3b3JkczogW10sXG4gIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuXG50eXBlIEtpbmQgPSBcImNvbmZpZ1wiIHwgXCJsaWJyYXJ5XCI7XG50eXBlIFBheWxvYWQgPSB7IGZpZWxkcz86IFJlY29yZDxzdHJpbmcsIHVua25vd24+OyBzb3VyY2VzPzogUmVjb3JkPHN0cmluZywgdW5rbm93bj5bXTsgc3Vic2NyaXB0aW9ucz86IHVua25vd25bXTtcbiAgaGlzdG9yeT86IFJlY29yZDxzdHJpbmcsIHVua25vd24+W107IGZhdm9yaXRlcz86IFJlY29yZDxzdHJpbmcsIHVua25vd24+W107IHRvbWJzdG9uZXM6IHVua25vd25bXSB9O1xudHlwZSBEb2N1bWVudCA9IHsga2luZDogS2luZDsgdmVyc2lvbjogbnVtYmVyOyB1cGRhdGVkQXQ6IG51bWJlcjsgcGF5bG9hZDogUGF5bG9hZCB9O1xuY29uc3Qgc291cmNlcyA9IEFycmF5LmZyb20oeyBsZW5ndGg6IDcgfSwgKF8sIGluZGV4KSA9PiAoe1xuICBpZDogYHNvdXJjZS0ke1N0cmluZy5mcm9tQ2hhckNvZGUoOTcgKyBpbmRleCl9YCwgdXBkYXRlZEF0OiAxLCBuYW1lOiBgU291cmNlICR7U3RyaW5nLmZyb21DaGFyQ29kZSg2NSArIGluZGV4KX1gLFxuICBiYXNlVXJsOiBgaHR0cHM6Ly9jYXRhbG9nLSR7aW5kZXh9LmV4YW1wbGVgLCBlbmFibGVkOiB0cnVlLCBncm91cDogXCJub3JtYWxcIiwgcHJpb3JpdHk6IGluZGV4ICsgMSxcbn0pKTtcbmNvbnN0IGdyb3VwZWRTb3VyY2VzID0gc291cmNlcy5tYXAoKHNvdXJjZSwgaW5kZXgpID0+ICh7XG4gIGlkOiBgbW92aWUtJHtTdHJpbmcuZnJvbUNoYXJDb2RlKDk3ICsgaW5kZXgpfWAsIHNvdXJjZTogc291cmNlLmlkLCBzb3VyY2VOYW1lOiBzb3VyY2UubmFtZSxcbiAgdHlwZU5hbWU6IGluZGV4IDwgNCA/IFwiTW92aWVcIiA6IFwiU2VyaWVzXCIsIHJlbWFya3M6IGAkezEwODAgLSBpbmRleCAqIDEwfVBgLFxufSkpO1xuY29uc3QgY2FuZGlkYXRlRGlyID0gcmVzb2x2ZShkaXJuYW1lKGZpbGVVUkxUb1BhdGgoaW1wb3J0Lm1ldGEudXJsKSksIC4uLihcbiAgcHJvY2Vzcy5lbnYuVVhVVl9XUklURV9WSVNVQUxfQ0FORElEQVRFID09PSBcIjFcIlxuICAgID8gW1wiZml4dHVyZXNcIiwgXCJ1aS1yZXZpZXdcIiwgXCJzZWN0aW9uMjEtY2FuZGlkYXRlXCJdXG4gICAgOiBbXCJ3b3JrXCIsIFwic2VjdGlvbjIxLWNhbmRpZGF0ZS1kcmFmdFwiXVxuKSk7XG5cbmFzeW5jIGZ1bmN0aW9uIHNldHRsZUNhbmRpZGF0ZShwYWdlOiBQYWdlKSB7XG4gIGF3YWl0IHBhZ2UuYWRkU3R5bGVUYWcoeyBjb250ZW50OiBcIiosKjo6YmVmb3JlLCo6OmFmdGVye2FuaW1hdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7dHJhbnNpdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7Y2FyZXQtY29sb3I6dHJhbnNwYXJlbnQhaW1wb3J0YW50fS5zeW5jLXN0YXR1c3tkaXNwbGF5Om5vbmUhaW1wb3J0YW50fVwiIH0pO1xuICBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICBhd2FpdCBkb2N1bWVudC5mb250cy5yZWFkeTtcbiAgICBhd2FpdCBQcm9taXNlLmFsbChbLi4uZG9jdW1lbnQuaW1hZ2VzXS5tYXAoKGltYWdlKSA9PiBpbWFnZS5kZWNvZGUoKS5jYXRjaCgoKSA9PiB1bmRlZmluZWQpKSk7XG4gICAgd2luZG93LnNjcm9sbFRvKDAsIDApO1xuICAgIChkb2N1bWVudC5hY3RpdmVFbGVtZW50IGFzIEhUTUxFbGVtZW50IHwgbnVsbCk/LmJsdXIoKTtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZUZyYW1lKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCgpID0+IHJlc29sdmVGcmFtZSgpKSkpO1xuICB9KTtcbiAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKDAsIDApO1xufVxuXG5hc3luYyBmdW5jdGlvbiBjbGVhckNhbmRpZGF0ZVNjcm9sbEZpeHR1cmUocGFnZTogUGFnZSkge1xuICBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZURlbGF5KSA9PiBzZXRUaW1lb3V0KHJlc29sdmVEZWxheSwgMTUwKSk7XG4gICAgd2luZG93LnNjcm9sbFRvKDAsIDApO1xuICAgIGNvbnN0IHN1ZmZpeCA9IGAke2xvY2F0aW9uLnBhdGhuYW1lfSR7bG9jYXRpb24uc2VhcmNofWA7XG4gICAgZm9yIChsZXQgaW5kZXggPSBzZXNzaW9uU3RvcmFnZS5sZW5ndGggLSAxOyBpbmRleCA+PSAwOyBpbmRleCAtPSAxKSB7XG4gICAgICBjb25zdCBrZXkgPSBzZXNzaW9uU3RvcmFnZS5rZXkoaW5kZXgpO1xuICAgICAgaWYgKGtleT8uc3RhcnRzV2l0aChcInNjcm9sbC1wb3M6XCIpICYmIGtleS5lbmRzV2l0aChzdWZmaXgpKSBzZXNzaW9uU3RvcmFnZS5yZW1vdmVJdGVtKGtleSk7XG4gICAgfVxuICAgIGF3YWl0IG5ldyBQcm9taXNlPHZvaWQ+KChyZXNvbHZlRnJhbWUpID0+IHJlcXVlc3RBbmltYXRpb25GcmFtZSgoKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVzb2x2ZUZyYW1lKCkpKSk7XG4gIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBleHBlY3RQbGF5ZXJOYXZiYXJDbGVhcihwYWdlOiBQYWdlLCBsYWJlbDogc3RyaW5nKSB7XG4gIGF3YWl0IHBhZ2UuZXZhbHVhdGUoYXN5bmMgKCkgPT4ge1xuICAgIHdpbmRvdy5zY3JvbGxUbygwLCAwKTtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZUZyYW1lKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCgpID0+IHJlc29sdmVGcmFtZSgpKSkpO1xuICB9KTtcbiAgY29uc3QgZ2VvbWV0cnkgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICBjb25zdCBib3VuZHMgPSAoZWxlbWVudDogRWxlbWVudCkgPT4ge1xuICAgICAgY29uc3QgcmVjdCA9IGVsZW1lbnQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICByZXR1cm4geyB0b3A6IHJlY3QudG9wLCBib3R0b206IHJlY3QuYm90dG9tIH07XG4gICAgfTtcbiAgICBjb25zdCBuYXZiYXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5wbGF5ZXItbmF2YmFyXCIpITtcbiAgICBjb25zdCBnbGFzcyA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KFwiLnBsYXllci1uYXZiYXItZ2xhc3NcIikhO1xuICAgIGNvbnN0IGNvbnRyb2wgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5wbGF5ZXItdmlld3BvcnQtY29udHJvbFwiKTtcbiAgICBjb25zdCBwbGF5ZXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5tZWRpYS1wbGF5ZXJcIikhO1xuICAgIGNvbnN0IG5leHQgPSBjb250cm9sICYmIGNvbnRyb2wuZ2V0Q2xpZW50UmVjdHMoKS5sZW5ndGggPiAwID8gY29udHJvbCA6IHBsYXllcjtcbiAgICByZXR1cm4ge1xuICAgICAgbmF2YmFyOiBib3VuZHMobmF2YmFyKSxcbiAgICAgIGdsYXNzOiBib3VuZHMoZ2xhc3MpLFxuICAgICAgbmV4dDogYm91bmRzKG5leHQpLFxuICAgICAgbmV4dFNlbGVjdG9yOiBuZXh0ID09PSBjb250cm9sID8gXCIucGxheWVyLXZpZXdwb3J0LWNvbnRyb2xcIiA6IFwiLm1lZGlhLXBsYXllclwiLFxuICAgIH07XG4gIH0pO1xuICBleHBlY3QoXG4gICAgZ2VvbWV0cnkubmF2YmFyLmJvdHRvbSxcbiAgICBgJHtsYWJlbH06IC5wbGF5ZXItbmF2YmFyIG11c3Qgbm90IGNvdmVyICR7Z2VvbWV0cnkubmV4dFNlbGVjdG9yfTsgJHtKU09OLnN0cmluZ2lmeShnZW9tZXRyeSl9YCxcbiAgKS50b0JlTGVzc1RoYW5PckVxdWFsKGdlb21ldHJ5Lm5leHQudG9wICsgMSk7XG4gIGV4cGVjdChcbiAgICBnZW9tZXRyeS5uZXh0LnRvcCAtIGdlb21ldHJ5LmdsYXNzLmJvdHRvbSxcbiAgICBgJHtsYWJlbH06IC5wbGF5ZXItbmF2YmFyLWdsYXNzIG5lZWRzIGF0IGxlYXN0IDhweCBiZWZvcmUgJHtnZW9tZXRyeS5uZXh0U2VsZWN0b3J9OyAke0pTT04uc3RyaW5naWZ5KGdlb21ldHJ5KX1gLFxuICApLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoNyk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGpzb24ocm91dGU6IFJvdXRlLCBib2R5OiB1bmtub3duLCBzdGF0dXMgPSAyMDApIHtcbiAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1cywgY29udGVudFR5cGU6IFwiYXBwbGljYXRpb24vanNvblwiLCBib2R5OiBKU09OLnN0cmluZ2lmeShib2R5KSB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja1BsYXllcldvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCkge1xuICBjb25zdCBkb2N1bWVudHM6IFJlY29yZDxLaW5kLCBEb2N1bWVudD4gPSB7XG4gICAgY29uZmlnOiB7IGtpbmQ6IFwiY29uZmlnXCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDogeyBmaWVsZHM6IHt9LCBzb3VyY2VzLCBzdWJzY3JpcHRpb25zOiBbXSwgdG9tYnN0b25lczogW10gfSB9LFxuICAgIGxpYnJhcnk6IHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDogeyBoaXN0b3J5OiBbe1xuICAgICAgaWQ6IFwic291cmNlLWE6aGlzdG9yeS1tb3ZpZVwiLCB1cGRhdGVkQXQ6IDEsIHZpZGVvSWQ6IFwiaGlzdG9yeS1tb3ZpZVwiLCB0aXRsZTogXCLljoblj7LlvbHniYdcIiwgc291cmNlOiBcInNvdXJjZS1hXCIsXG4gICAgICBlcGlzb2RlSW5kZXg6IDQ5LCBwbGF5YmFja1Bvc2l0aW9uOiAxMiwgZHVyYXRpb246IDEwMCwgbW9kZTogXCJzdGFuZGFyZFwiLFxuICAgIH1dLCBmYXZvcml0ZXM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0sXG4gIH07XG4gIGNvbnN0IGFwaU9yaWdpbnM6IHN0cmluZ1tdID0gW107XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdCA9IHJvdXRlLnJlcXVlc3QoKTsgY29uc3QgdXJsID0gbmV3IFVSTChyZXF1ZXN0LnVybCgpKTsgY29uc3QgbWV0aG9kID0gcmVxdWVzdC5tZXRob2QoKTtcbiAgICBhcGlPcmlnaW5zLnB1c2godXJsLm9yaWdpbik7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2NvbmZpZ1wiKSByZXR1cm4ganNvbihyb3V0ZSwgcnVudGltZSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7XG4gICAgICBhY2NvdW50SWQ6IFwicGxheWVyLWFjY291bnRcIiwgcHJvZmlsZUlkOiBcInBsYXllci1hY2NvdW50XCIsIHVzZXJuYW1lOiBcInZpZXdlclwiLCBuYW1lOiBcIlZpZXdlclwiLCByb2xlOiBcInZpZXdlclwiLCBjdXN0b21QZXJtaXNzaW9uczogW10sIG1vZGU6IFwibWFuYWdlZFwiLFxuICAgIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2FwcC11cGRhdGVcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgY3VycmVudFZlcnNpb246IFwiMi4wLjBcIiwgbGF0ZXN0VmVyc2lvbjogXCIyLjAuMFwiLCBzdGF0dXM6IFwidXAtdG8tZGF0ZVwiLCBjaGVja2VkUmVtb3RlbHk6IHRydWUgfSk7XG4gICAgY29uc3Qga2luZDogS2luZCB8IG51bGwgPSB1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL2NvbmZpZ1wiID8gXCJjb25maWdcIiA6IHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvc3luY1wiID8gXCJsaWJyYXJ5XCIgOiBudWxsO1xuICAgIGlmIChraW5kICYmIG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGpzb24ocm91dGUsIGRvY3VtZW50c1traW5kXSk7XG4gICAgaWYgKGtpbmQgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyBwYXlsb2FkOiBQYXlsb2FkIH07XG4gICAgICBkb2N1bWVudHNba2luZF0gPSB7IGtpbmQsIHZlcnNpb246IGRvY3VtZW50c1traW5kXS52ZXJzaW9uICsgMSwgdXBkYXRlZEF0OiBEYXRlLm5vdygpLCBwYXlsb2FkOiBib2R5LnBheWxvYWQgfTtcbiAgICAgIHJldHVybiBqc29uKHJvdXRlLCBkb2N1bWVudHNba2luZF0pO1xuICAgIH1cbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvZGV0YWlsXCIpIHtcbiAgICAgIGNvbnN0IGJvZHkgPSByZXF1ZXN0LnBvc3REYXRhSlNPTigpIGFzIHsgaWQ6IHN0cmluZzsgc291cmNlOiB7IGlkOiBzdHJpbmcgfSB9O1xuICAgICAgY29uc3QgZW1wdHkgPSBib2R5LmlkID09PSBcImVtcHR5LW1vdmllXCI7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBzdWNjZXNzOiB0cnVlLCBkYXRhOiB7XG4gICAgICAgIHZvZF9pZDogYm9keS5pZCwgdm9kX25hbWU6IGJvZHkuaWQgPT09IFwiaGlzdG9yeS1tb3ZpZVwiID8gXCLljoblj7LlvbHniYdcIiA6IFwi56S65L6L5b2x54mHXCIsIHNvdXJjZTogYm9keS5zb3VyY2UuaWQsXG4gICAgICAgIHZvZF9waWM6IFwiL3BsYWNlaG9sZGVyLXBvc3Rlci5zdmdcIiwgdm9kX3JlbWFya3M6IFwi55So5LqO5Zu65a6a5pKt5pS+6aG15aOz5bGC44CCXCIsIHZvZF9jb250ZW50OiBcIueUqOS6juWbuuWumuaSreaUvumhteWjs+WxgueahOWQiOaIkOeugOS7i+OAglwiLFxuICAgICAgICB2b2RfeWVhcjogXCIyMDI2XCIsIHZvZF9hcmVhOiBcIua1i+ivleWMuuWfn1wiLCB2b2RfbGFuZzogXCLmma7pgJror51cIiwgdm9kX2FjdG9yOiBcIuekuuS+i+a8lOWRmO+8jOa8lOWRmOS5mVwiLCB2b2RfZGlyZWN0b3I6IFwi56S65L6L5a+85ryUXCIsXG4gICAgICAgIHR5cGVfbmFtZTogXCLliafmg4VcIiwgZXBpc29kZXM6IGVtcHR5ID8gW10gOiBBcnJheS5mcm9tKHsgbGVuZ3RoOiA1MSB9LCAoXywgaW5kZXgpID0+ICh7XG4gICAgICAgICAgbmFtZTogYOesrCAke2luZGV4ICsgMX0g6ZuGYCwgdXJsOiBgaHR0cHM6Ly9tZWRpYS5leGFtcGxlLyR7Ym9keS5zb3VyY2UuaWR9LyR7aW5kZXggKyAxfS5tcDRgLCBpbmRleCxcbiAgICAgICAgfSkpLFxuICAgICAgfSB9KTtcbiAgICB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3Byb3h5XCIpIHJldHVybiByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzOiAyMDYsIGhlYWRlcnM6IHsgXCJDb250ZW50LVR5cGVcIjogXCJ2aWRlby9tcDRcIiwgXCJDb250ZW50LVJhbmdlXCI6IFwiYnl0ZXMgMC0zLzRcIiB9LCBib2R5OiBcInRlc3RcIiB9KTtcbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG4gIHJldHVybiB7IGRvY3VtZW50cywgYXBpT3JpZ2lucyB9O1xufVxuXG50ZXN0LmRlc2NyaWJlKFwiS1ZpZGVvIFQyMSBwbGF5ZXIgc2hlbGxcIiwgKCkgPT4ge1xuICB0ZXN0LnVzZSh7IGxvY2FsZTogXCJ6aC1DTlwiLCB0aW1lem9uZUlkOiBcIkFzaWEvVGFpcGVpXCIsIGNvbG9yU2NoZW1lOiBcImRhcmtcIiwgc2VydmljZVdvcmtlcnM6IFwiYmxvY2tcIiB9KTtcbiAgdGVzdC5iZWZvcmVFYWNoKGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IHBhZ2UuYWRkSW5pdFNjcmlwdCgoKSA9PiB7XG4gICAgICBjb25zdCBhZGRFdmVudExpc3RlbmVyID0gSFRNTE1lZGlhRWxlbWVudC5wcm90b3R5cGUuYWRkRXZlbnRMaXN0ZW5lcjtcbiAgICAgIEhUTUxNZWRpYUVsZW1lbnQucHJvdG90eXBlLmFkZEV2ZW50TGlzdGVuZXIgPSBmdW5jdGlvbiBhZGRTdGFibGVNZWRpYUxpc3RlbmVyKHRoaXM6IEhUTUxNZWRpYUVsZW1lbnQsIHR5cGU6IHN0cmluZyxcbiAgICAgICAgbGlzdGVuZXI6IEV2ZW50TGlzdGVuZXJPckV2ZW50TGlzdGVuZXJPYmplY3QsIG9wdGlvbnM/OiBib29sZWFuIHwgQWRkRXZlbnRMaXN0ZW5lck9wdGlvbnMpIHtcbiAgICAgICAgaWYgKHR5cGUgPT09IFwiZXJyb3JcIikgcmV0dXJuO1xuICAgICAgICByZXR1cm4gYWRkRXZlbnRMaXN0ZW5lci5jYWxsKHRoaXMsIHR5cGUsIGxpc3RlbmVyIGFzIEV2ZW50TGlzdGVuZXIsIG9wdGlvbnMpO1xuICAgICAgfSBhcyB0eXBlb2YgSFRNTE1lZGlhRWxlbWVudC5wcm90b3R5cGUuYWRkRXZlbnRMaXN0ZW5lcjtcbiAgICB9KTtcbiAgfSk7XG5cbiAgdGVzdChcInN3aXRjaGVzIGdyb3VwZWQgc291cmNlcyBhbmQgNTEgZXBpc29kZXMgd2hpbGUga2VlcGluZyBjaW5lbWEgbmF2aWdhdGlvbiBhbmQgY29udGVudCBhbGlnbmVkXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IHBhZ2UuYWRkSW5pdFNjcmlwdCgoaXRlbXMpID0+IHNlc3Npb25TdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LWdyb3VwZWQtc291cmNlczp2MTpwbGF5ZXItZ3JvdXBcIiwgSlNPTi5zdHJpbmdpZnkoaXRlbXMpKSwgZ3JvdXBlZFNvdXJjZXMpO1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tQbGF5ZXJXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1tb3ZpZS1hJnNvdXJjZT1zb3VyY2UtYSZ0aXRsZT3npLrkvovlvbHniYcmZXBpc29kZT01MCZncz1wbGF5ZXItZ3JvdXBcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi56S65L6L5b2x54mHXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKSkubm90LnRvSGF2ZUF0dHJpYnV0ZShcImNvbnRyb2xzXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+XCIsIGV4YWN0OiB0cnVlIH0pKS50b0hhdmVDb3VudCgyKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUvlwiLCBleGFjdDogdHJ1ZSB9KS5maXJzdCgpKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcInJhZGlvXCIsIHsgbmFtZTogL+esrCA1MSDpm4YvIH0pKS50b0hhdmVBdHRyaWJ1dGUoXCJhcmlhLWN1cnJlbnRcIiwgXCJ0cnVlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiMS01MFwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiNTEtNTFcIiB9KSkudG9IYXZlQXR0cmlidXRlKFwiYXJpYS1jdXJyZW50XCIsIFwicGFnZVwiKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliIfmjaLkuLrliJfooahcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcInJhZGlvXCIsIHsgbmFtZTogXCLnrKwgMSDpm4ZcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBwYWdlLmdldEJ5Um9sZShcInJhZGlvXCIsIHsgbmFtZTogL+esrCA1MSDpm4YvIH0pLmV2YWx1YXRlKChlbGVtZW50KSA9PiB7XG4gICAgICBjb25zdCBpdGVtID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgIGNvbnN0IHN0cmlwID0gZWxlbWVudC5wYXJlbnRFbGVtZW50IS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgIHJldHVybiBpdGVtLmxlZnQgPj0gc3RyaXAubGVmdCAtIDEgJiYgaXRlbS5yaWdodCA8PSBzdHJpcC5yaWdodCArIDE7XG4gICAgfSkpLnRvQmUodHJ1ZSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJyYWRpb1wiLCB7IG5hbWU6IFwi56ysIDEg6ZuGXCIgfSkuZm9jdXMoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiQXJyb3dSaWdodFwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJyYWRpb1wiLCB7IG5hbWU6IFwi56ysIDIg6ZuGXCIgfSkpLnRvQmVGb2N1c2VkKCk7XG5cbiAgICBhd2FpdCBwYWdlLmxvY2F0b3IoXCIuY3VycmVudC1zb3VyY2VcIikuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJNb3ZpZVwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiU291cmNlIEZcIiB9KSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiAv5bGV5byA5pu05aSaLyB9KS5jbGljaygpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJTb3VyY2UgQlwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UpLnRvSGF2ZVVSTCgvc291cmNlPXNvdXJjZS1iLyk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1tZWRpYS1zb3VyY2VcIiwgL3NvdXJjZS1iJTJGNTFcXC5tcDQvKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5YiH5o2i5Li65YiX6KGoXCIgfSkuY2xpY2soKTtcblxuICAgIGNvbnN0IGFjdG9yID0gcGFnZS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogXCLnpLrkvovmvJTlkZhcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoYWN0b3IpLnRvSGF2ZUF0dHJpYnV0ZShcImhyZWZcIiwgL21vdmllXFwuZG91YmFuXFwuY29tXFwvY2VsZWJyaXRpZXNcXC9zZWFyY2hcXD9zZWFyY2hfdGV4dD0vKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogXCLnpLrkvovlr7zmvJRcIiB9KSkudG9IYXZlQXR0cmlidXRlKFwidGFyZ2V0XCIsIFwiX2JsYW5rXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmlLbol49cIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWPlua2iOaUtuiXj1wiIH0pKS50b0hhdmVBdHRyaWJ1dGUoXCJhcmlhLXByZXNzZWRcIiwgXCJ0cnVlXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudHMubGlicmFyeS5wYXlsb2FkLmZhdm9yaXRlcz8ubGVuZ3RoKS50b0JlKDEpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIucGxheWVyLWZhdm9yaXRlLXJvd1wiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwibGlua1wiLCB7IG5hbWU6IFwi5omT5byA6K6+572uXCIgfSkpLnRvSGF2ZVRleHQoXCJWXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImxpbmtcIiwgeyBuYW1lOiBcIuaJk+W8gOiuvue9rlwiIH0pKS50b0hhdmVBdHRyaWJ1dGUoXCJocmVmXCIsIFwiL3NldHRpbmdzXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5TGFiZWwoXCLor63oqIBcIikpLnRvSGF2ZUNvdW50KDApO1xuXG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMTQ0MCwgaGVpZ2h0OiA5MDAgfSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuW9semZolwiIH0pLmNsaWNrKCk7XG4gICAgY29uc3QgZ2VvbWV0cnkgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgIGNvbnN0IHJlY3QgPSAoc2VsZWN0b3I6IHN0cmluZykgPT4ge1xuICAgICAgICBjb25zdCBib3VuZHMgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKHNlbGVjdG9yKSEuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICAgIHJldHVybiB7IGxlZnQ6IGJvdW5kcy5sZWZ0LCByaWdodDogYm91bmRzLnJpZ2h0LCB0b3A6IGJvdW5kcy50b3AsIGJvdHRvbTogYm91bmRzLmJvdHRvbSB9O1xuICAgICAgfTtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIG5hdmJhcjogcmVjdChcIi5wbGF5ZXItbmF2YmFyLWdsYXNzXCIpLCBjb250cm9sOiByZWN0KFwiLnBsYXllci12aWV3cG9ydC1jb250cm9sXCIpLFxuICAgICAgICBwbGF5ZXI6IHJlY3QoXCIubWVkaWEtcGxheWVyXCIpLCBlcGlzb2RlczogcmVjdChcIi5lcGlzb2RlLXBhbmVsXCIpLCBtZXRhZGF0YTogcmVjdChcIi5kZXNrdG9wLW1ldGFkYXRhXCIpLFxuICAgICAgICBhY3Rpb25PcmRlcjogW1wiLnBsYXllci1uYXZiYXItZmF2b3JpdGUgYnV0dG9uXCIsIFwiLnBsYXllci1uYXZiYXItYWN0aW9ucyAubmF2LXVzZXJcIiwgXCIucGxheWVyLW5hdmJhci1hY3Rpb25zIC50aGVtZS1zd2l0Y2hlciBidXR0b25cIl1cbiAgICAgICAgICAubWFwKChzZWxlY3RvcikgPT4gcmVjdChzZWxlY3RvcikubGVmdCksXG4gICAgICB9O1xuICAgIH0pO1xuICAgIGZvciAoY29uc3QgYm91bmRhcnkgb2YgW2dlb21ldHJ5LmNvbnRyb2wsIGdlb21ldHJ5LnBsYXllciwgZ2VvbWV0cnkuZXBpc29kZXMsIGdlb21ldHJ5Lm1ldGFkYXRhXSkge1xuICAgICAgZXhwZWN0KE1hdGguYWJzKGJvdW5kYXJ5LmxlZnQgLSBnZW9tZXRyeS5uYXZiYXIubGVmdCkpLnRvQmVMZXNzVGhhbk9yRXF1YWwoMSk7XG4gICAgICBleHBlY3QoTWF0aC5hYnMoYm91bmRhcnkucmlnaHQgLSBnZW9tZXRyeS5uYXZiYXIucmlnaHQpKS50b0JlTGVzc1RoYW5PckVxdWFsKDEpO1xuICAgIH1cbiAgICBleHBlY3QoZ2VvbWV0cnkuZXBpc29kZXMudG9wKS50b0JlR3JlYXRlclRoYW5PckVxdWFsKGdlb21ldHJ5LnBsYXllci5ib3R0b20pO1xuICAgIGV4cGVjdChnZW9tZXRyeS5hY3Rpb25PcmRlclswXSkudG9CZUxlc3NUaGFuKGdlb21ldHJ5LmFjdGlvbk9yZGVyWzFdKTtcbiAgICBleHBlY3QoZ2VvbWV0cnkuYWN0aW9uT3JkZXJbMV0pLnRvQmVMZXNzVGhhbihnZW9tZXRyeS5hY3Rpb25PcmRlclsyXSk7XG5cbiAgICBjb25zdCBlcGlzb2RlU3RyaXAgPSBwYWdlLmxvY2F0b3IoXCIuZXBpc29kZS1vcHRpb25zXCIpO1xuICAgIGF3YWl0IGVwaXNvZGVTdHJpcC5ldmFsdWF0ZSgoZWxlbWVudCkgPT4geyBlbGVtZW50LnNjcm9sbExlZnQgPSAwOyB9KTtcbiAgICBhd2FpdCBlcGlzb2RlU3RyaXAuZGlzcGF0Y2hFdmVudChcIndoZWVsXCIsIHsgZGVsdGFZOiAyNDAsIHNoaWZ0S2V5OiB0cnVlIH0pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IGVwaXNvZGVTdHJpcC5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gZWxlbWVudC5zY3JvbGxMZWZ0KSkudG9CZUdyZWF0ZXJUaGFuKDApO1xuICAgIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aCwgaGVpZ2h0OiA5MDAgfSk7XG4gICAgICBjb25zdCBvdmVyZmxvdyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gKHtcbiAgICAgICAgdmlld3BvcnQ6IGlubmVyV2lkdGgsXG4gICAgICAgIHNjcm9sbFdpZHRoOiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGgsXG4gICAgICAgIG9mZmVuZGVyczogWy4uLmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KFwiYm9keSAqXCIpXS5mbGF0TWFwKChlbGVtZW50KSA9PiB7XG4gICAgICAgICAgY29uc3QgYm91bmRzID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgICAgICByZXR1cm4gYm91bmRzLnJpZ2h0ID4gaW5uZXJXaWR0aCArIDEgfHwgYm91bmRzLmxlZnQgPCAtMVxuICAgICAgICAgICAgPyBbeyBjbGFzc05hbWU6IHR5cGVvZiBlbGVtZW50LmNsYXNzTmFtZSA9PT0gXCJzdHJpbmdcIiA/IGVsZW1lbnQuY2xhc3NOYW1lIDogZWxlbWVudC50YWdOYW1lLFxuICAgICAgICAgICAgICBsZWZ0OiBib3VuZHMubGVmdCwgcmlnaHQ6IGJvdW5kcy5yaWdodCwgc2Nyb2xsV2lkdGg6IGVsZW1lbnQuc2Nyb2xsV2lkdGggfV0gOiBbXTtcbiAgICAgICAgfSkuc2xpY2UoMCwgOCksXG4gICAgICB9KSk7XG4gICAgICBleHBlY3Qob3ZlcmZsb3cuc2Nyb2xsV2lkdGgsIGBob3Jpem9udGFsIG92ZXJmbG93IGF0ICR7d2lkdGh9cHg6ICR7SlNPTi5zdHJpbmdpZnkob3ZlcmZsb3cpfWApLnRvQmUod2lkdGgpO1xuICAgICAgY29uc3QgZWRnZXMgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgICAgY29uc3Qgc2VsZWN0b3JzID0gW1wiLnBsYXllci1uYXZiYXItZ2xhc3NcIiwgXCIubWVkaWEtcGxheWVyXCIsIFwiLmVwaXNvZGUtcGFuZWxcIiwgXCIucGxheWVyLXZpZXdwb3J0LWNvbnRyb2xcIiwgXCIuZGVza3RvcC1tZXRhZGF0YVwiXTtcbiAgICAgICAgcmV0dXJuIHNlbGVjdG9ycy5mbGF0TWFwKChzZWxlY3RvcikgPT4ge1xuICAgICAgICAgIGNvbnN0IGVsZW1lbnQgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihzZWxlY3Rvcik7XG4gICAgICAgICAgaWYgKCFlbGVtZW50IHx8IGVsZW1lbnQuZ2V0Q2xpZW50UmVjdHMoKS5sZW5ndGggPT09IDApIHJldHVybiBbXTtcbiAgICAgICAgICBjb25zdCBib3VuZHMgPSBlbGVtZW50LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgICAgICAgIHJldHVybiBbeyBzZWxlY3RvciwgbGVmdDogYm91bmRzLmxlZnQsIHJpZ2h0OiBib3VuZHMucmlnaHQgfV07XG4gICAgICAgIH0pO1xuICAgICAgfSk7XG4gICAgICBmb3IgKGNvbnN0IGVkZ2Ugb2YgZWRnZXMuc2xpY2UoMSkpIHtcbiAgICAgICAgZXhwZWN0KE1hdGguYWJzKGVkZ2UubGVmdCAtIGVkZ2VzWzBdLmxlZnQpLCBgJHtlZGdlLnNlbGVjdG9yfSBsZWZ0IGVkZ2UgYXQgJHt3aWR0aH1weGApLnRvQmVMZXNzVGhhbk9yRXF1YWwoMSk7XG4gICAgICAgIGV4cGVjdChNYXRoLmFicyhlZGdlLnJpZ2h0IC0gZWRnZXNbMF0ucmlnaHQpLCBgJHtlZGdlLnNlbGVjdG9yfSByaWdodCBlZGdlIGF0ICR7d2lkdGh9cHhgKS50b0JlTGVzc1RoYW5PckVxdWFsKDEpO1xuICAgICAgfVxuICAgIH1cbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAzMjAsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IGVwaXNvZGVTdHJpcC5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gKHsgb3ZlcmZsb3c6IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkub3ZlcmZsb3dYLFxuICAgICAgdG91Y2hBY3Rpb246IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkudG91Y2hBY3Rpb24gfSkpKS50b01hdGNoT2JqZWN0KHsgb3ZlcmZsb3c6IFwiYXV0b1wiLCB0b3VjaEFjdGlvbjogXCJwYW4teFwiIH0pO1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDc2OCwgaGVpZ2h0OiA5MDAgfSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJ0YWJcIiwgeyBuYW1lOiBcIueugOS7i1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtbG9jYWxlOnBsYXllci1hY2NvdW50XCIsIFwiemgtVFdcIikpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJ0YWJcIiwgeyBuYW1lOiBcIuewoeS7i1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwidGFiXCIsIHsgbmFtZTogXCLnsKHku4tcIiB9KSkudG9IYXZlQXR0cmlidXRlKFwiYXJpYS1zZWxlY3RlZFwiLCBcInRydWVcIik7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtbG9jYWxlOnBsYXllci1hY2NvdW50XCIsIFwiZW5cIikpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwidGFiXCIsIHsgbmFtZTogXCJJbmZvXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgcGFnZS5hZGRTY3JpcHRUYWcoeyBjb250ZW50OiBheGUuc291cmNlIH0pO1xuICAgIGV4cGVjdCgoYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiAoYXdhaXQgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB0eXBlb2YgaW1wb3J0KFwiYXhlLWNvcmVcIikgfSkuYXhlLnJ1bihkb2N1bWVudCkpLnZpb2xhdGlvbnMpKVxuICAgICAgLmZpbHRlcigoeyBpbXBhY3QgfSkgPT4gaW1wYWN0ID09PSBcInNlcmlvdXNcIiB8fCBpbXBhY3QgPT09IFwiY3JpdGljYWxcIikpLnRvRXF1YWwoW10pO1xuICAgIGV4cGVjdCh3b3JrZXIuYXBpT3JpZ2lucy5ldmVyeSgob3JpZ2luKSA9PiBvcmlnaW4gPT09IFwiaHR0cDovLzEyNy4wLjAuMTo0MTczXCIpKS50b0JlKHRydWUpO1xuICB9KTtcblxuICB0ZXN0KFwibWlncmF0ZXMgbGVnYWN5IGdyb3VwZWQgVVJMcyBhbmQgcHJlc2VydmVzIGVtcHR5LCBtaXNzaW5nLCBhbmQgaGlzdG9yeSBlcGlzb2RlIHN0YXRlc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBtb2NrUGxheWVyV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBjb25zdCBsZWdhY3kgPSBlbmNvZGVVUklDb21wb25lbnQoSlNPTi5zdHJpbmdpZnkoZ3JvdXBlZFNvdXJjZXMuc2xpY2UoMCwgMikpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oYC4vcGxheWVyLz9pZD1tb3ZpZS1hJnNvdXJjZT1zb3VyY2UtYSZ0aXRsZT3npLrkvovlvbHniYcmZ3JvdXBlZFNvdXJjZXM9JHtsZWdhY3l9YCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi56S65L6L5b2x54mHXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gbmV3IFVSTChwYWdlLnVybCgpKS5zZWFyY2hQYXJhbXMuaGFzKFwiZ3JvdXBlZFNvdXJjZXNcIikpLnRvQmUoZmFsc2UpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IG5ldyBVUkwocGFnZS51cmwoKSkuc2VhcmNoUGFyYW1zLmhhcyhcImdzXCIpKS50b0JlKHRydWUpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IE9iamVjdC5rZXlzKHNlc3Npb25TdG9yYWdlKS5zb21lKChrZXkpID0+IGtleS5zdGFydHNXaXRoKFwidXh1di1ncm91cGVkLXNvdXJjZXM6djE6XCIpKSkpLnRvQmUodHJ1ZSk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5omT5byA6KeC55yL5Y6G5Y+yXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogL+e7p+e7reaSreaUviDljoblj7LlvbHniYcvIH0pKS50b0hhdmVBdHRyaWJ1dGUoXCJocmVmXCIsIC9lcGlzb2RlPTQ5Lyk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIuingueci+WOhuWPslwiIH0pLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5YWz6Zet6KeC55yL5Y6G5Y+yXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9ZW1wdHktbW92aWUmc291cmNlPXNvdXJjZS1hJnRpdGxlPeepuuW9seeJh1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLlvZPliY3op4bpopHmsqHmnInlj6/mkq3mlL7nmoTliafpm4bjgIJcIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuaXoOazleW8gOWni+aSreaUvlwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICB9KTtcblxuICB0ZXN0KFwiY2FwdHVyZXMgdGhlIGZpbmFsIEFQSSAyIHJlYWR5LXBsYXllciBjYW5kaWRhdGVzIGluIGFsbCBsYW5ndWFnZXMgYW5kIGJyZWFrcG9pbnRzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IHBhZ2UuYWRkSW5pdFNjcmlwdCgoaXRlbXMpID0+IHNlc3Npb25TdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LWdyb3VwZWQtc291cmNlczp2MTpwbGF5ZXItY2FuZGlkYXRlXCIsIEpTT04uc3RyaW5naWZ5KGl0ZW1zKSksIGdyb3VwZWRTb3VyY2VzKTtcbiAgICBhd2FpdCBtb2NrUGxheWVyV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBta2RpclN5bmMoY2FuZGlkYXRlRGlyLCB7IHJlY3Vyc2l2ZTogdHJ1ZSB9KTtcbiAgICBhd2FpdCBwYWdlLmVtdWxhdGVNZWRpYSh7IGNvbG9yU2NoZW1lOiBcImRhcmtcIiwgcmVkdWNlZE1vdGlvbjogXCJyZWR1Y2VcIiB9KTtcbiAgICBjb25zdCBwbGF5ZXJVcmwgPSBcIi4vcGxheWVyLz9pZD1tb3ZpZS1hJnNvdXJjZT1zb3VyY2UtYSZ0aXRsZT3npLrkvovlvbHniYcmZXBpc29kZT0wJmdzPXBsYXllci1jYW5kaWRhdGVcIjtcbiAgICBhd2FpdCBwYWdlLmdvdG8ocGxheWVyVXJsKTtcbiAgICBmb3IgKGNvbnN0IGxvY2FsZSBvZiBbXCJ6aC1DTlwiLCBcInpoLVRXXCIsIFwiZW5cIl0gYXMgY29uc3QpIHtcbiAgICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKHsga2V5LCB2YWx1ZSB9KSA9PiB7XG4gICAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKGtleSwgdmFsdWUpO1xuICAgICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtcGxheWVyLXZpZXdwb3J0OnYxOnBsYXllci1hY2NvdW50OnN0YW5kYXJkXCIsIFwic3RhbmRhcmRcIik7XG4gICAgICB9LCB7IGtleTogXCJ1eHV2LWxvY2FsZTpwbGF5ZXItYWNjb3VudFwiLCB2YWx1ZTogbG9jYWxlIH0pO1xuICAgICAgZm9yIChjb25zdCB3aWR0aCBvZiBbMzIwLCA3NjgsIDEwMjQsIDE0NDBdKSB7XG4gICAgICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgICAgICBhd2FpdCBjbGVhckNhbmRpZGF0ZVNjcm9sbEZpeHR1cmUocGFnZSk7XG4gICAgICAgIGF3YWl0IHBhZ2UuZ290byhwbGF5ZXJVcmwpO1xuICAgICAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaHRtbFwiKSkudG9IYXZlQXR0cmlidXRlKFwibGFuZ1wiLCBsb2NhbGUpO1xuICAgICAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLnBsYXllci1yZWFkeVwiKSkudG9CZVZpc2libGUoKTtcbiAgICAgICAgYXdhaXQgcGFnZS5sb2NhdG9yKFwidmlkZW9cIikuZXZhbHVhdGUoKHZpZGVvKSA9PiB7XG4gICAgICAgICAgdmlkZW8uZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJsb2FkZWRtZXRhZGF0YVwiKSk7XG4gICAgICAgICAgdmlkZW8uZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJjYW5wbGF5XCIpKTtcbiAgICAgICAgfSk7XG4gICAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJy5tZWRpYS1wbGF5ZXJbZGF0YS1waGFzZT1cInJlYWR5XCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gICAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5VGV4dChcIuekuuS+i+W9seeJhyDnrKwgMSDpm4ZcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5wbGF5ZXItc2tpcC1ydWxlLXRyaWdnZXJcIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcInJhZGlvXCIsIHsgbmFtZTogL+esrCAxIOmbhi8gfSkuZmlyc3QoKSkudG9CZVZpc2libGUoKTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5hcHAtdXBkYXRlLXRyaWdnZXJcIikpLnRvQ29udGFpblRleHQoXCIyLjAuMFwiKTtcbiAgICAgICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IGlubmVyV2lkdGgpKS50b0JlKHRydWUpO1xuICAgICAgICBhd2FpdCBzZXR0bGVDYW5kaWRhdGUocGFnZSk7XG4gICAgICAgIGF3YWl0IGV4cGVjdFBsYXllck5hdmJhckNsZWFyKHBhZ2UsIGAke2xvY2FsZX0gYXQgJHt3aWR0aH1weGApO1xuICAgICAgICBjb25zdCBwYW5lbENvbnRhaW5tZW50ID0gYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7XG4gICAgICAgICAgY29uc3QgcGFuZWwgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5lcGlzb2RlLXBhbmVsXCIpITtcbiAgICAgICAgICBjb25zdCBzdHlsZSA9IGdldENvbXB1dGVkU3R5bGUocGFuZWwpO1xuICAgICAgICAgIGNvbnN0IHBhbmVsQm94ID0gcGFuZWwuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICAgICAgY29uc3QgY29udGVudFJpZ2h0ID0gcGFuZWxCb3gubGVmdCArIHBhbmVsLmNsaWVudExlZnQgKyBwYW5lbC5jbGllbnRXaWR0aFxuICAgICAgICAgICAgLSBOdW1iZXIucGFyc2VGbG9hdChzdHlsZS5wYWRkaW5nUmlnaHQgfHwgXCIwXCIpO1xuICAgICAgICAgIGNvbnN0IHNvdXJjZUNvbnRyb2wgPSBwYW5lbC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5zb3VyY2Utc2VsZWN0b3IgPiAucGxheWVyLXBhbmVsLWhlYWRpbmcgPiBidXR0b25cIikhO1xuICAgICAgICAgIGNvbnN0IGVwaXNvZGVDb250cm9sID0gcGFuZWwucXVlcnlTZWxlY3RvcjxIVE1MRWxlbWVudD4oXCIuZXBpc29kZS1zZWxlY3RvciA+IC5wbGF5ZXItcGFuZWwtaGVhZGluZyA+IGRpdiBidXR0b246bGFzdC1jaGlsZFwiKSE7XG4gICAgICAgICAgY29uc3QgZXBpc29kZUJ1dHRvbnMgPSBbLi4ucGFuZWwucXVlcnlTZWxlY3RvckFsbDxIVE1MRWxlbWVudD4oXCIuZXBpc29kZS1vcHRpb25zIGJ1dHRvblwiKV07XG4gICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGNsaWVudFdpZHRoOiBwYW5lbC5jbGllbnRXaWR0aCxcbiAgICAgICAgICAgIHNjcm9sbFdpZHRoOiBwYW5lbC5zY3JvbGxXaWR0aCxcbiAgICAgICAgICAgIGNvbnRlbnRSaWdodCxcbiAgICAgICAgICAgIHNvdXJjZUNvbnRyb2xSaWdodDogc291cmNlQ29udHJvbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKS5yaWdodCxcbiAgICAgICAgICAgIGVwaXNvZGVDb250cm9sUmlnaHQ6IGVwaXNvZGVDb250cm9sLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpLnJpZ2h0LFxuICAgICAgICAgICAgZXBpc29kZUJ1dHRvblJpZ2h0OiBNYXRoLm1heCguLi5lcGlzb2RlQnV0dG9ucy5tYXAoKGJ1dHRvbikgPT4gYnV0dG9uLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpLnJpZ2h0KSksXG4gICAgICAgICAgfTtcbiAgICAgICAgfSk7XG4gICAgICAgIGV4cGVjdChcbiAgICAgICAgICBwYW5lbENvbnRhaW5tZW50LnNjcm9sbFdpZHRoLFxuICAgICAgICAgIGAke2xvY2FsZX0vJHt3aWR0aH06IGVwaXNvZGUgcGFuZWwgaGFzIGludGVybmFsIGhvcml6b250YWwgb3ZlcmZsb3c6ICR7SlNPTi5zdHJpbmdpZnkocGFuZWxDb250YWlubWVudCl9YCxcbiAgICAgICAgKS50b0JlTGVzc1RoYW5PckVxdWFsKHBhbmVsQ29udGFpbm1lbnQuY2xpZW50V2lkdGggKyAxKTtcbiAgICAgICAgZm9yIChjb25zdCBbbmFtZSwgcmlnaHRdIG9mIFtcbiAgICAgICAgICBbXCJzb3VyY2UgY29udHJvbFwiLCBwYW5lbENvbnRhaW5tZW50LnNvdXJjZUNvbnRyb2xSaWdodF0sXG4gICAgICAgICAgW1wiZXBpc29kZSBjb250cm9sXCIsIHBhbmVsQ29udGFpbm1lbnQuZXBpc29kZUNvbnRyb2xSaWdodF0sXG4gICAgICAgICAgW1wiZXBpc29kZSBvcHRpb25cIiwgcGFuZWxDb250YWlubWVudC5lcGlzb2RlQnV0dG9uUmlnaHRdLFxuICAgICAgICBdIGFzIGNvbnN0KSB7XG4gICAgICAgICAgZXhwZWN0KFxuICAgICAgICAgICAgcmlnaHQsXG4gICAgICAgICAgICBgJHtsb2NhbGV9LyR7d2lkdGh9OiAke25hbWV9IGV4Y2VlZHMgcGFuZWwgY29udGVudDogJHtKU09OLnN0cmluZ2lmeShwYW5lbENvbnRhaW5tZW50KX1gLFxuICAgICAgICAgICkudG9CZUxlc3NUaGFuT3JFcXVhbChwYW5lbENvbnRhaW5tZW50LmNvbnRlbnRSaWdodCArIDEpO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGZsb2F0aW5nQ29udHJvbHMgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgICAgICBjb25zdCByZWN0ID0gKHNlbGVjdG9yOiBzdHJpbmcpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGJveCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KHNlbGVjdG9yKSEuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgICBsZWZ0OiBib3gubGVmdCxcbiAgICAgICAgICAgICAgcmlnaHQ6IGJveC5yaWdodCxcbiAgICAgICAgICAgICAgdG9wOiBib3gudG9wLFxuICAgICAgICAgICAgICBib3R0b206IGJveC5ib3R0b20sXG4gICAgICAgICAgICAgIHdpZHRoOiBib3gud2lkdGgsXG4gICAgICAgICAgICAgIGhlaWdodDogYm94LmhlaWdodCxcbiAgICAgICAgICAgIH07XG4gICAgICAgICAgfTtcbiAgICAgICAgICBjb25zdCBoaXN0b3J5ID0gcmVjdChcIi5oaXN0b3J5LXNpZGViYXItdG9nZ2xlXCIpO1xuICAgICAgICAgIGNvbnN0IHNraXAgPSByZWN0KFwiLnBsYXllci1za2lwLXJ1bGUtdHJpZ2dlclwiKTtcbiAgICAgICAgICBjb25zdCBjdXJyZW50U291cmNlID0gcmVjdChcIi5jdXJyZW50LXNvdXJjZVwiKTtcbiAgICAgICAgICBjb25zdCBvdmVybGFwV2lkdGggPSBNYXRoLm1heCgwLCBNYXRoLm1pbihoaXN0b3J5LnJpZ2h0LCBza2lwLnJpZ2h0KSAtIE1hdGgubWF4KGhpc3RvcnkubGVmdCwgc2tpcC5sZWZ0KSk7XG4gICAgICAgICAgY29uc3Qgb3ZlcmxhcEhlaWdodCA9IE1hdGgubWF4KDAsIE1hdGgubWluKGhpc3RvcnkuYm90dG9tLCBza2lwLmJvdHRvbSkgLSBNYXRoLm1heChoaXN0b3J5LnRvcCwgc2tpcC50b3ApKTtcbiAgICAgICAgICBjb25zdCBzb3VyY2VPdmVybGFwV2lkdGggPSBNYXRoLm1heCgwLFxuICAgICAgICAgICAgTWF0aC5taW4oaGlzdG9yeS5yaWdodCwgY3VycmVudFNvdXJjZS5yaWdodCkgLSBNYXRoLm1heChoaXN0b3J5LmxlZnQsIGN1cnJlbnRTb3VyY2UubGVmdCkpO1xuICAgICAgICAgIGNvbnN0IHNvdXJjZVZlcnRpY2FsT3ZlcmxhcCA9IE1hdGgubWF4KDAsXG4gICAgICAgICAgICBNYXRoLm1pbihoaXN0b3J5LmJvdHRvbSwgY3VycmVudFNvdXJjZS5ib3R0b20pIC0gTWF0aC5tYXgoaGlzdG9yeS50b3AsIGN1cnJlbnRTb3VyY2UudG9wKSk7XG4gICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhpc3RvcnksXG4gICAgICAgICAgICBza2lwLFxuICAgICAgICAgICAgY3VycmVudFNvdXJjZSxcbiAgICAgICAgICAgIG92ZXJsYXBBcmVhOiBvdmVybGFwV2lkdGggKiBvdmVybGFwSGVpZ2h0LFxuICAgICAgICAgICAgc291cmNlVmVydGljYWxPdmVybGFwLFxuICAgICAgICAgICAgc291cmNlT3ZlcmxhcEFyZWE6IHNvdXJjZU92ZXJsYXBXaWR0aCAqIHNvdXJjZVZlcnRpY2FsT3ZlcmxhcCxcbiAgICAgICAgICAgIHNvdXJjZUdhcDogaGlzdG9yeS5sZWZ0IC0gY3VycmVudFNvdXJjZS5yaWdodCxcbiAgICAgICAgICB9O1xuICAgICAgICB9KTtcbiAgICAgICAgZXhwZWN0KFxuICAgICAgICAgIGZsb2F0aW5nQ29udHJvbHMub3ZlcmxhcEFyZWEsXG4gICAgICAgICAgYCR7bG9jYWxlfS8ke3dpZHRofTogaGlzdG9yeSB0b2dnbGUgb3ZlcmxhcHMgc2tpcCB0cmlnZ2VyOiAke0pTT04uc3RyaW5naWZ5KGZsb2F0aW5nQ29udHJvbHMpfWAsXG4gICAgICAgICkudG9CZSgwKTtcbiAgICAgICAgZXhwZWN0KFxuICAgICAgICAgIGZsb2F0aW5nQ29udHJvbHMuc291cmNlT3ZlcmxhcEFyZWEsXG4gICAgICAgICAgYCR7bG9jYWxlfS8ke3dpZHRofTogaGlzdG9yeSB0b2dnbGUgb3ZlcmxhcHMgY3VycmVudCBzb3VyY2U6ICR7SlNPTi5zdHJpbmdpZnkoZmxvYXRpbmdDb250cm9scyl9YCxcbiAgICAgICAgKS50b0JlKDApO1xuICAgICAgICBpZiAoZmxvYXRpbmdDb250cm9scy5zb3VyY2VWZXJ0aWNhbE92ZXJsYXAgPiAwKSB7XG4gICAgICAgICAgZXhwZWN0KFxuICAgICAgICAgICAgZmxvYXRpbmdDb250cm9scy5zb3VyY2VHYXAsXG4gICAgICAgICAgICBgJHtsb2NhbGV9LyR7d2lkdGh9OiBtaXNzaW5nIDhweCBoaXN0b3J5L2N1cnJlbnQtc291cmNlIGdhcDogJHtKU09OLnN0cmluZ2lmeShmbG9hdGluZ0NvbnRyb2xzKX1gLFxuICAgICAgICAgICkudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCg3KTtcbiAgICAgICAgfVxuICAgICAgICBpZiAod2lkdGggPD0gNTIwKSB7XG4gICAgICAgICAgZXhwZWN0KFxuICAgICAgICAgICAgZmxvYXRpbmdDb250cm9scy5oaXN0b3J5LmxlZnQgLSBmbG9hdGluZ0NvbnRyb2xzLnNraXAucmlnaHQsXG4gICAgICAgICAgICBgJHtsb2NhbGV9LyR7d2lkdGh9OiBtaXNzaW5nIDhweCBoaXN0b3J5L3NraXAgZ2FwOiAke0pTT04uc3RyaW5naWZ5KGZsb2F0aW5nQ29udHJvbHMpfWAsXG4gICAgICAgICAgKS50b0JlR3JlYXRlclRoYW5PckVxdWFsKDcpO1xuICAgICAgICAgIGV4cGVjdChmbG9hdGluZ0NvbnRyb2xzLnNraXAuaGVpZ2h0KS50b0JlR3JlYXRlclRoYW5PckVxdWFsKDQ0KTtcbiAgICAgICAgICBleHBlY3QoZmxvYXRpbmdDb250cm9scy5oaXN0b3J5LndpZHRoKS50b0JlKDUwKTtcbiAgICAgICAgICBleHBlY3QoZmxvYXRpbmdDb250cm9scy5oaXN0b3J5LmhlaWdodCkudG9CZSg1MCk7XG4gICAgICAgIH1cbiAgICAgICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gcGFnZS5ldmFsdWF0ZSgoKSA9PiAoeyB4OiBzY3JvbGxYLCB5OiBzY3JvbGxZIH0pKSlcbiAgICAgICAgICAudG9FcXVhbCh7IHg6IDAsIHk6IDAgfSk7XG4gICAgICAgIGF3YWl0IHBhZ2Uuc2NyZWVuc2hvdCh7IHBhdGg6IHJlc29sdmUoY2FuZGlkYXRlRGlyLCBgcm91dGVzLXBsYXllci1yZWFkeS0ke2xvY2FsZX0tJHt3aWR0aH0ucG5nYCksIGZ1bGxQYWdlOiB0cnVlLCBhbmltYXRpb25zOiBcImRpc2FibGVkXCIgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4geyBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuZm9udFNpemUgPSBcIjIwMCVcIjsgfSk7XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogNjQwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBzZXR0bGVDYW5kaWRhdGUocGFnZSk7XG4gICAgYXdhaXQgZXhwZWN0UGxheWVyTmF2YmFyQ2xlYXIocGFnZSwgXCIyMDAlIHRleHQgYXQgNjQwcHhcIik7XG4gICAgY29uc3QgcmVmbG93ID0gYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7XG4gICAgICBjb25zdCByZWN0ID0gKGVsZW1lbnQ6IEhUTUxFbGVtZW50KSA9PiB7XG4gICAgICAgIGNvbnN0IGJvdW5kcyA9IGVsZW1lbnQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICAgIHJldHVybiB7IHNlbGVjdG9yOiBlbGVtZW50LmNsYXNzTmFtZSwgbGVmdDogYm91bmRzLmxlZnQsIHJpZ2h0OiBib3VuZHMucmlnaHQsIHdpZHRoOiBib3VuZHMud2lkdGgsIGhlaWdodDogYm91bmRzLmhlaWdodCB9O1xuICAgICAgfTtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHZpZXdwb3J0OiBpbm5lcldpZHRoLFxuICAgICAgICBzY3JvbGxXaWR0aDogZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoLFxuICAgICAgICByZWdpb25zOiBbXCIucGxheWVyLW5hdmJhci1hY3Rpb25zXCIsIFwiLnRoZW1lLXN3aXRjaGVyXCIsIFwiLmhpc3Rvcnktc2lkZWJhci10b2dnbGVcIl1cbiAgICAgICAgICAubWFwKChzZWxlY3RvcikgPT4gcmVjdChkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihzZWxlY3RvcikhKSksXG4gICAgICAgIGFjdGlvblRhcmdldHM6IFsuLi5kb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsPEhUTUxFbGVtZW50PihcIi5wbGF5ZXItbmF2YmFyLWFjdGlvbnMgYnV0dG9uLCAucGxheWVyLW5hdmJhci1hY3Rpb25zIGFcIildLm1hcChyZWN0KSxcbiAgICAgICAgZmxvYXRpbmdUYXJnZXRzOiBbXCIuZmF2b3JpdGVzLXNpZGViYXItdG9nZ2xlXCIsIFwiLmhpc3Rvcnktc2lkZWJhci10b2dnbGVcIl1cbiAgICAgICAgICAubWFwKChzZWxlY3RvcikgPT4gcmVjdChkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihzZWxlY3RvcikhKSksXG4gICAgICAgIG9mZmVuZGVyczogWy4uLmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KFwiYm9keSAqXCIpXS5mbGF0TWFwKChlbGVtZW50KSA9PiB7XG4gICAgICAgICAgY29uc3QgYm91bmRzID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgICAgICByZXR1cm4gYm91bmRzLnJpZ2h0ID4gaW5uZXJXaWR0aCArIDEgfHwgYm91bmRzLmxlZnQgPCAtMVxuICAgICAgICAgICAgPyBbeyBjbGFzc05hbWU6IHR5cGVvZiBlbGVtZW50LmNsYXNzTmFtZSA9PT0gXCJzdHJpbmdcIiA/IGVsZW1lbnQuY2xhc3NOYW1lIDogZWxlbWVudC50YWdOYW1lLFxuICAgICAgICAgICAgICBsZWZ0OiBib3VuZHMubGVmdCwgcmlnaHQ6IGJvdW5kcy5yaWdodCwgc2Nyb2xsV2lkdGg6IGVsZW1lbnQuc2Nyb2xsV2lkdGggfV0gOiBbXTtcbiAgICAgICAgfSkuc2xpY2UoMCwgOCksXG4gICAgICB9O1xuICAgIH0pO1xuICAgIGV4cGVjdChyZWZsb3cuc2Nyb2xsV2lkdGgsIGBob3Jpem9udGFsIG92ZXJmbG93IGF0IDIwMCU6ICR7SlNPTi5zdHJpbmdpZnkocmVmbG93KX1gKS50b0JlKDY0MCk7XG4gICAgZm9yIChjb25zdCByZWdpb24gb2YgcmVmbG93LnJlZ2lvbnMpIHtcbiAgICAgIGV4cGVjdChyZWdpb24ubGVmdCwgYDIwMCUgcmVnaW9uIHN0YXJ0cyBvdXRzaWRlIHZpZXdwb3J0OiAke0pTT04uc3RyaW5naWZ5KHJlZ2lvbil9YCkudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCgtMSk7XG4gICAgICBleHBlY3QocmVnaW9uLnJpZ2h0LCBgMjAwJSByZWdpb24gZW5kcyBvdXRzaWRlIHZpZXdwb3J0OiAke0pTT04uc3RyaW5naWZ5KHJlZ2lvbil9YCkudG9CZUxlc3NUaGFuT3JFcXVhbCg2NDEpO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiByZWZsb3cuYWN0aW9uVGFyZ2V0cykge1xuICAgICAgZXhwZWN0KE1hdGgubWluKHRhcmdldC53aWR0aCwgdGFyZ2V0LmhlaWdodCksIGBwbGF5ZXIgYWN0aW9uIHRhcmdldCBiZWxvdyA0NHB4OiAke0pTT04uc3RyaW5naWZ5KHRhcmdldCl9YCkudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCg0NCk7XG4gICAgfVxuICAgIGZvciAoY29uc3QgdGFyZ2V0IG9mIHJlZmxvdy5mbG9hdGluZ1RhcmdldHMpIHtcbiAgICAgIGV4cGVjdChNYXRoLm1pbih0YXJnZXQud2lkdGgsIHRhcmdldC5oZWlnaHQpLCBgZmxvYXRpbmcgdGFyZ2V0IGJlbG93IGl0cyBleGlzdGluZyA1MHB4IGJveDogJHtKU09OLnN0cmluZ2lmeSh0YXJnZXQpfWApLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoNTApO1xuICAgIH1cbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHsgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnN0eWxlLmZvbnRTaXplID0gXCJcIjsgfSk7XG4gIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUFvRCxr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