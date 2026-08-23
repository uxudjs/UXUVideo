// 47db52a39e8b9c0529fbb1e24284696ff61182d5
import { expect, test } from "@playwright/test";
const runtime = {
  release: {
    worker: "1.0.0",
    pages: "0.1.2",
    apiContract: 1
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
  id: "desktop-source",
  updatedAt: 1,
  name: "Desktop Source",
  baseUrl: "https://catalog.example",
  enabled: true,
  group: "normal",
  priority: 1
};
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context, videoTogether = runtime.thirdPartyScripts.videoTogether, videoTogetherUserEnabled = false) {
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/config") return json(route, {
      ...runtime,
      thirdPartyScripts: {
        videoTogether
      }
    });
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "desktop-account",
        profileId: "desktop-account",
        username: "viewer",
        name: "Viewer",
        role: "viewer",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (url.pathname === "/api/user/config") return json(route, {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: videoTogetherUserEnabled ? {
          videoTogetherEnabled: {
            value: true,
            updatedAt: 1
          }
        } : {},
        sources: [source],
        subscriptions: [],
        tombstones: []
      }
    });
    if (url.pathname === "/api/user/sync") return json(route, {
      kind: "library",
      version: 1,
      updatedAt: 1,
      payload: {
        history: [],
        favorites: [],
        tombstones: []
      }
    });
    if (url.pathname === "/api/detail") return json(route, {
      data: {
        vod_id: "desktop-movie",
        vod_name: "桌面播放器",
        source: source.id,
        vod_pic: "/placeholder-poster.svg",
        vod_content: "桌面播放器控制层固定测试。",
        episodes: [{
          name: "第 1 集",
          index: 0,
          url: "https://media.example/video.mp4"
        }]
      }
    });
    if (url.pathname === "/api/proxy") return route.fulfill({
      status: 206,
      contentType: "video/mp4",
      body: "test"
    });
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
}
async function installVirtualMediaClock(context, suppressErrors = true) {
  await context.addInitScript(shouldSuppressErrors => {
    const states = new WeakMap();
    let virtualDuration = 0;
    Object.defineProperty(window, "__setVirtualMediaDuration", {
      value: value => {
        virtualDuration = value;
      }
    });
    const addEventListener = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function addVirtualMediaListener(type, listener, options) {
      if (shouldSuppressErrors && type === "error") return;
      return addEventListener.call(this, type, listener, options);
    };
    const state = media => {
      let value = states.get(media);
      if (!value) {
        value = {
          paused: true,
          currentTime: 0,
          volume: 1,
          muted: false,
          playbackRate: 1,
          src: ""
        };
        states.set(media, value);
      }
      return value;
    };
    Object.defineProperties(HTMLMediaElement.prototype, {
      paused: {
        configurable: true,
        get() {
          return state(this).paused;
        }
      },
      duration: {
        configurable: true,
        get() {
          return virtualDuration;
        }
      },
      currentTime: {
        configurable: true,
        get() {
          return state(this).currentTime;
        },
        set(value) {
          state(this).currentTime = value;
          this.dispatchEvent(new Event("timeupdate"));
        }
      },
      volume: {
        configurable: true,
        get() {
          return state(this).volume;
        },
        set(value) {
          state(this).volume = value;
          this.dispatchEvent(new Event("volumechange"));
        }
      },
      muted: {
        configurable: true,
        get() {
          return state(this).muted;
        },
        set(value) {
          state(this).muted = value;
          this.dispatchEvent(new Event("volumechange"));
        }
      },
      playbackRate: {
        configurable: true,
        get() {
          return state(this).playbackRate;
        },
        set(value) {
          state(this).playbackRate = value;
          this.dispatchEvent(new Event("ratechange"));
        }
      },
      src: {
        configurable: true,
        get() {
          return state(this).src;
        },
        set(value) {
          state(this).src = value;
        }
      }
    });
    HTMLMediaElement.prototype.load = function load() {
      queueMicrotask(() => {
        this.dispatchEvent(new Event("durationchange"));
        this.dispatchEvent(new Event("loadedmetadata"));
        this.dispatchEvent(new Event("canplay"));
      });
    };
    HTMLMediaElement.prototype.play = function play() {
      state(this).paused = false;
      this.dispatchEvent(new Event("play"));
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function pause() {
      if (state(this).paused) return;
      state(this).paused = true;
      this.dispatchEvent(new Event("pause"));
    };
  }, suppressErrors);
}
async function installDeviceCapabilities(context, capabilities) {
  await context.addInitScript(options => {
    const evidence = {
      orientationLocks: 0,
      orientationUnlocks: 0,
      nativeFullscreenRequests: 0,
      standardPiPRequests: 0,
      androidPiPRequests: 0,
      castSessionRequests: 0,
      castLoad: null
    };
    Object.defineProperty(window, "__t23DeviceEvidence", {
      value: evidence
    });
    const orientation = screen.orientation;
    Object.defineProperty(orientation, "lock", {
      configurable: true,
      value: async () => {
        evidence.orientationLocks += 1;
      }
    });
    Object.defineProperty(orientation, "unlock", {
      configurable: true,
      value: () => {
        evidence.orientationUnlocks += 1;
      }
    });
    const fullscreenState = {
      element: null
    };
    Object.defineProperty(document, "fullscreenEnabled", {
      configurable: true,
      get: () => Boolean(options.systemFullscreen)
    });
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fullscreenState.element
    });
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      value: options.systemFullscreen ? function requestFullscreen() {
        evidence.nativeFullscreenRequests += 1;
        fullscreenState.element = this;
        document.dispatchEvent(new Event("fullscreenchange"));
        return Promise.resolve();
      } : undefined
    });
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: async () => {
        fullscreenState.element = null;
        document.dispatchEvent(new Event("fullscreenchange"));
      }
    });
    const pipState = {
      element: null
    };
    Object.defineProperty(document, "pictureInPictureEnabled", {
      configurable: true,
      get: () => Boolean(options.standardPiP)
    });
    Object.defineProperty(document, "pictureInPictureElement", {
      configurable: true,
      get: () => pipState.element
    });
    Object.defineProperty(HTMLVideoElement.prototype, "requestPictureInPicture", {
      configurable: true,
      value: options.standardPiP ? function requestPictureInPicture() {
        evidence.standardPiPRequests += 1;
        pipState.element = this;
        this.dispatchEvent(new Event("enterpictureinpicture"));
        return Promise.resolve({});
      } : undefined
    });
    Object.defineProperty(document, "exitPictureInPicture", {
      configurable: true,
      value: async () => {
        var _pipState$element;
        (_pipState$element = pipState.element) === null || _pipState$element === void 0 || _pipState$element.dispatchEvent(new Event("leavepictureinpicture"));
        pipState.element = null;
      }
    });
    if (options.androidPiP) {
      Object.defineProperty(window, "UXUVideoAndroid", {
        configurable: true,
        value: {
          isPictureInPictureSupported: () => true,
          enterPictureInPicture: () => {
            evidence.androidPiPRequests += 1;
            return true;
          }
        }
      });
    }
    if (options.cast) {
      var _chrome;
      class MediaInfo {
        constructor(contentId, contentType) {
          this.contentId = contentId;
          this.contentType = contentType;
        }
      }
      class LoadRequest {
        constructor(media) {
          this.media = media;
          this.currentTime = 0;
        }
      }
      const session = {
        loadMedia: async request => {
          evidence.castLoad = {
            url: request.media.contentId,
            currentTime: request.currentTime
          };
        }
      };
      const castContext = {
        setOptions: () => undefined,
        requestSession: async () => {
          evidence.castSessionRequests += 1;
        },
        getCurrentSession: () => session
      };
      Object.defineProperty(window, "cast", {
        configurable: true,
        value: {
          framework: {
            CastContext: {
              getInstance: () => castContext
            }
          }
        }
      });
      const chromeObject = (_chrome = window.chrome) !== null && _chrome !== void 0 ? _chrome : {};
      chromeObject.cast = {
        media: {
          DEFAULT_MEDIA_RECEIVER_APP_ID: "mock-receiver",
          MediaInfo,
          LoadRequest
        },
        AutoJoinPolicy: {
          ORIGIN_SCOPED: "origin_scoped"
        }
      };
      Object.defineProperty(window, "chrome", {
        configurable: true,
        value: chromeObject
      });
    }
  }, capabilities);
}
async function readDeviceEvidence(page) {
  return page.evaluate(() => window.__t23DeviceEvidence);
}
async function dispatchTouchEnd(page, side) {
  await page.locator("video").evaluate((video, selectedSide) => {
    const rect = video.getBoundingClientRect();
    const event = new Event("touchend", {
      bubbles: true,
      cancelable: true
    });
    Object.defineProperty(event, "changedTouches", {
      value: [{
        clientX: rect.left + rect.width * (selectedSide === "left" ? 0.25 : 0.75)
      }]
    });
    video.dispatchEvent(event);
  }, side);
}
async function installPlaybackLifecycleState(context) {
  await context.addInitScript(() => {
    let playbackNow = 100000;
    Date.now = () => playbackNow;
    Object.defineProperty(window, "__advancePlaybackNow", {
      value: milliseconds => {
        playbackNow += milliseconds;
      }
    });
    sessionStorage.setItem("uxuv-grouped-sources:v1:t24-sources", JSON.stringify({
      storedAt: playbackNow,
      data: [{
        id: "movie-a",
        source: "source-a",
        sourceName: "Source A",
        latency: 100
      }, {
        id: "movie-b",
        source: "source-b",
        sourceName: "Source B",
        latency: 20
      }, {
        id: "movie-c",
        source: "source-c",
        sourceName: "Source C",
        latency: 50
      }]
    }));
  });
}
async function mockPlaybackLifecycleWorker(context, proxyMode = "retry") {
  const lifecycleSources = [{
    id: "source-a",
    updatedAt: 1,
    name: "Source A",
    baseUrl: "https://a.example",
    enabled: true,
    group: "normal",
    priority: 1
  }, {
    id: "source-b",
    updatedAt: 1,
    name: "Source B",
    baseUrl: "https://b.example",
    enabled: true,
    group: "normal",
    priority: 2
  }, {
    id: "source-c",
    updatedAt: 1,
    name: "Source C",
    baseUrl: "https://c.example",
    enabled: true,
    group: "normal",
    priority: 3
  }];
  const evidence = {
    syncPosts: 0,
    detailSources: [],
    pingUrls: [],
    probeBatches: []
  };
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/config") return json(route, runtime);
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "lifecycle-account",
        profileId: "lifecycle-account",
        username: "viewer",
        name: "Viewer",
        role: "viewer",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (url.pathname === "/api/user/config") return json(route, {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {
          proxyMode: {
            value: proxyMode,
            updatedAt: 1
          },
          showModeIndicator: {
            value: true,
            updatedAt: 1
          }
        },
        sources: lifecycleSources,
        subscriptions: [],
        tombstones: []
      }
    });
    if (url.pathname === "/api/user/sync" && route.request().method() === "POST") {
      evidence.syncPosts += 1;
      const document = route.request().postDataJSON();
      return json(route, {
        ...document,
        version: Number(document.version || 0) + 1,
        updatedAt: Date.now()
      });
    }
    if (url.pathname === "/api/user/sync") return json(route, {
      kind: "library",
      version: 1,
      updatedAt: 1,
      payload: {
        history: [{
          id: "source-a:movie-a",
          updatedAt: 50000,
          videoId: "movie-a",
          title: "Lifecycle Video",
          source: "source-a",
          episodeIndex: 0,
          playbackPosition: 42,
          duration: 100,
          mode: "standard"
        }],
        favorites: [],
        tombstones: []
      }
    });
    if (url.pathname === "/api/ping") {
      const body = route.request().postDataJSON();
      const target = body.url || "";
      evidence.pingUrls.push(target);
      return json(route, {
        success: true,
        latency: target.includes("b.example") ? 20 : target.includes("c.example") ? 50 : 100
      });
    }
    if (url.pathname === "/api/probe-resolution") {
      const body = route.request().postDataJSON();
      const videos = body.videos || [];
      evidence.probeBatches.push(videos.map(({
        source
      }) => source));
      const labels = {
        "source-a": {
          width: 1920,
          height: 1080,
          label: "1080P"
        },
        "source-b": {
          width: 1280,
          height: 720,
          label: "720P"
        },
        "source-c": {
          width: 3840,
          height: 2160,
          label: "4K"
        }
      };
      const events = ["data: {\"type\":\"start\",\"capability\":{\"profile\":\"free\",\"limits\":{}}}\n\n", ...videos.map(({
        id,
        source
      }) => `data: ${JSON.stringify({
        id,
        source,
        resolution: labels[source]
      })}\n\n`), "data: {\"done\":true}\n\n"];
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.join("")
      });
    }
    if (url.pathname === "/api/detail") {
      var _body$source;
      const body = route.request().postDataJSON();
      const sourceId = ((_body$source = body.source) === null || _body$source === void 0 ? void 0 : _body$source.id) || "source-a";
      evidence.detailSources.push(sourceId);
      const suffix = sourceId.at(-1) || "a";
      return json(route, {
        data: {
          vod_id: `movie-${suffix}`,
          vod_name: "Lifecycle Video",
          source: sourceId,
          vod_pic: "/placeholder-poster.svg",
          vod_content: "Lifecycle fixture",
          episodes: [{
            name: "Episode 1",
            index: 0,
            url: `https://media-${suffix}.example/video.mp4`
          }]
        }
      });
    }
    if (url.pathname === "/api/proxy") return route.fulfill({
      status: 206,
      contentType: "video/mp4",
      headers: {
        "Accept-Ranges": "bytes",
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
  return evidence;
}
async function localLibrary(page) {
  return page.evaluate(() => {
    for (let index = 0; index < localStorage.length; index += 1) {
      const raw = localStorage.getItem(localStorage.key(index) || "");
      if (!raw) continue;
      try {
        var _value$payload;
        const value = JSON.parse(raw);
        if (value.kind === "library") return {
          revision: value.revision || 0,
          history: ((_value$payload = value.payload) === null || _value$payload === void 0 ? void 0 : _value$payload.history) || []
        };
      } catch {/* unrelated storage */}
    }
    return {
      revision: -1,
      history: []
    };
  });
}
test.describe("KVideo T22 desktop player", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    }
  });
  test("drives controls, virtual time, shortcuts, deterministic hiding, and reduced motion", async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await mockWorker(page.context());
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    const video = page.getByLabel("视频播放器");
    const player = page.locator(".media-player");
    const overlay = page.locator(".desktop-player-overlay");
    const bottom = page.locator(".desktop-player-controls");
    await expect(video).not.toHaveAttribute("controls");
    await expect(bottom.getByRole("button", {
      name: "播放"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "后退 10 秒"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "前进 10 秒"
    })).toBeVisible();
    await expect(bottom).toContainText("0:00 / 0:00");
    const bottomBox = await bottom.boundingBox();
    const playerBox = await player.boundingBox();
    expect(bottomBox).not.toBeNull();
    expect(playerBox).not.toBeNull();
    expect(bottomBox.y + bottomBox.height).toBeLessThanOrEqual(playerBox.y + playerBox.height);
    await page.evaluate(() => {
      var _document$querySelect;
      window.__setVirtualMediaDuration(600);
      (_document$querySelect = document.querySelector("video")) === null || _document$querySelect === void 0 || _document$querySelect.dispatchEvent(new Event("durationchange"));
    });
    await expect(bottom).toContainText("0:00 / 10:00");
    await bottom.getByRole("button", {
      name: "播放"
    }).click();
    await expect(bottom.getByRole("button", {
      name: "暂停"
    })).toBeVisible();
    await page.getByLabel("播放进度").fill("120");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(120);
    await page.getByRole("button", {
      name: "前进 10 秒"
    }).click();
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(130);
    await page.getByRole("button", {
      name: "后退 10 秒"
    }).click();
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(120);
    await page.getByRole("button", {
      name: "播放速度"
    }).click();
    await page.getByRole("menuitemradio", {
      name: "1.5x"
    }).click();
    await expect.poll(() => video.evaluate(element => element.playbackRate)).toBe(1.5);
    await page.evaluate(() => {
      var _document$activeEleme;
      return (_document$activeEleme = document.activeElement) === null || _document$activeEleme === void 0 ? void 0 : _document$activeEleme.blur();
    });
    await page.keyboard.press("m");
    await expect(bottom.getByRole("button", {
      name: "取消静音"
    })).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => video.evaluate(element => element.volume)).toBeCloseTo(0.9, 5);
    await page.keyboard.press("l");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(130);
    await page.keyboard.press("j");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(120);
    await page.waitForTimeout(250);
    await page.clock.install();
    const freezeAt = await page.evaluate(() => Date.now() + 100);
    await page.clock.pauseAt(freezeAt);
    await player.evaluate(element => {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        value: element
      });
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    await player.dispatchEvent("pointermove");
    await expect(overlay).toHaveClass(/is-visible/);
    await page.clock.fastForward(2999);
    await expect(overlay).toHaveClass(/is-visible/);
    await page.clock.fastForward(1);
    await expect(overlay).not.toHaveClass(/is-visible/);
    await expect(player).toHaveClass(/is-cursor-hidden/);
    await player.hover({
      position: {
        x: 301,
        y: 181
      }
    });
    await expect(overlay).toHaveClass(/is-visible/);
    await page.emulateMedia({
      reducedMotion: "reduce"
    });
    await expect.poll(() => overlay.evaluate(element => getComputedStyle(element).transitionDuration)).toBe("0s");
    await page.evaluate(() => {
      var _document$activeEleme2;
      return (_document$activeEleme2 = document.activeElement) === null || _document$activeEleme2 === void 0 ? void 0 : _document$activeEleme2.blur();
    });
    await page.keyboard.press("k");
    await expect(bottom.getByRole("button", {
      name: "播放"
    })).toBeVisible();
    await page.clock.fastForward(3000);
    await expect(overlay).toHaveClass(/is-visible/);
  });
});
test.describe("KVideo T23 mobile and device controls", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    }
  });
  test("drives touch, fullscreen, standard PiP, Cast, responsive captures, and TV arrow isolation", async ({
    page
  }, testInfo) => {
    await page.setViewportSize({
      width: 320,
      height: 720
    });
    await installVirtualMediaClock(page.context());
    await installDeviceCapabilities(page.context(), {
      standardPiP: true,
      cast: true,
      systemFullscreen: true
    });
    await mockWorker(page.context());
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    const video = page.getByLabel("视频播放器");
    const player = page.locator(".media-player");
    await expect(player).toHaveAttribute("data-input-mode", "touch");
    await expect(page.locator(".desktop-volume-control")).toBeHidden();
    await expect(page.locator(".desktop-duration")).toBeHidden();
    await video.evaluate(element => {
      element.currentTime = 100;
    });
    await dispatchTouchEnd(page, "right");
    await dispatchTouchEnd(page, "right");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(110);
    await dispatchTouchEnd(page, "left");
    await dispatchTouchEnd(page, "left");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(100);
    await page.setViewportSize({
      width: 320,
      height: 240
    });
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const backToTop = page.locator(".back-to-top");
    await expect(backToTop).toHaveAttribute("aria-label", "返回顶部");
    await expect(backToTop).toHaveAttribute("data-visible", "true");
    await page.getByRole("button", {
      name: "网页全屏"
    }).focus();
    await page.keyboard.press("Enter");
    await expect(player).toHaveClass(/is-web-fullscreen/);
    await expect(page.locator("body")).toHaveClass(/player-web-fullscreen-open/);
    await expect(backToTop).toBeHidden();
    await expect(backToTop).toHaveAttribute("tabindex", "-1");
    await expect.poll(async () => (await readDeviceEvidence(page)).orientationLocks).toBeGreaterThan(0);
    await page.getByRole("button", {
      name: "退出网页全屏"
    }).focus();
    await page.keyboard.press("Enter");
    await expect(player).not.toHaveClass(/is-web-fullscreen/);
    await expect(backToTop).not.toHaveAttribute("hidden", "");
    await expect(backToTop).not.toHaveAttribute("tabindex", "-1");
    await page.setViewportSize({
      width: 320,
      height: 720
    });
    await page.getByRole("button", {
      name: "系统全屏"
    }).click();
    await expect(player).toHaveAttribute("data-phase", "ready");
    await expect(page.locator("body")).not.toHaveClass(/player-web-fullscreen-open/);
    await expect(backToTop).not.toHaveAttribute("hidden", "");
    await expect(page.getByRole("button", {
      name: "退出系统全屏"
    })).toBeVisible();
    await page.getByRole("button", {
      name: "退出系统全屏"
    }).click();
    await expect.poll(async () => (await readDeviceEvidence(page)).nativeFullscreenRequests).toBe(1);
    await page.getByRole("button", {
      name: "画中画"
    }).click();
    await expect.poll(async () => (await readDeviceEvidence(page)).standardPiPRequests).toBe(1);
    await page.getByRole("button", {
      name: "投放"
    }).click();
    const castEvidence = await expect.poll(async () => (await readDeviceEvidence(page)).castLoad).not.toBeNull();
    void castEvidence;
    const loaded = (await readDeviceEvidence(page)).castLoad;
    const loadedUrl = new URL(loaded.url);
    expect(loadedUrl.origin).toBe("http://127.0.0.1:4173");
    expect(loadedUrl.pathname).toBe("/api/proxy");
    expect(loaded.url).not.toBe("https://media.example/video.mp4");
    await player.screenshot({
      path: testInfo.outputPath("player-320.png"),
      animations: "disabled"
    });
    await page.setViewportSize({
      width: 768,
      height: 720
    });
    await expect(player).toHaveAttribute("data-input-mode", "desktop");
    await player.screenshot({
      path: testInfo.outputPath("player-768.png"),
      animations: "disabled"
    });
    await page.setViewportSize({
      width: 1440,
      height: 900
    });
    await page.getByRole("button", {
      name: "投放"
    }).focus();
    const focusedBefore = await page.evaluate(() => {
      var _document$activeEleme3;
      return (_document$activeEleme3 = document.activeElement) === null || _document$activeEleme3 === void 0 ? void 0 : _document$activeEleme3.getAttribute("aria-label");
    });
    const timeBefore = await video.evaluate(element => element.currentTime);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(timeBefore + 10);
    expect(await page.evaluate(() => {
      var _document$activeEleme4;
      return (_document$activeEleme4 = document.activeElement) === null || _document$activeEleme4 === void 0 ? void 0 : _document$activeEleme4.getAttribute("aria-label");
    })).toBe(focusedBefore);
    const volumeSlider = page.getByLabel("音量");
    await volumeSlider.focus();
    const volumeBefore = await video.evaluate(element => element.volume);
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => video.evaluate(element => element.volume)).toBeLessThan(volumeBefore);
    await expect(volumeSlider).toBeFocused();
    await player.screenshot({
      path: testInfo.outputPath("player-tv-1440.png"),
      animations: "disabled"
    });
  });
  test("keeps unavailable PiP and Cast controls visible with reasons", async ({
    page
  }) => {
    await page.setViewportSize({
      width: 320,
      height: 720
    });
    await installVirtualMediaClock(page.context());
    await installDeviceCapabilities(page.context(), {});
    await mockWorker(page.context());
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    await expect(page.getByRole("button", {
      name: "画中画"
    })).toBeDisabled();
    await expect(page.getByRole("button", {
      name: "画中画"
    })).toHaveAttribute("title", "当前浏览器或设备不支持画中画");
    await expect(page.getByRole("button", {
      name: "投放"
    })).toBeDisabled();
    await expect(page.getByRole("button", {
      name: "投放"
    })).toHaveAttribute("title", "未检测到可用的 Google Cast 能力");
  });
  test("uses the Android bridge when standard PiP is unavailable", async ({
    page
  }) => {
    await page.setViewportSize({
      width: 320,
      height: 720
    });
    await installVirtualMediaClock(page.context());
    await installDeviceCapabilities(page.context(), {
      androidPiP: true
    });
    await mockWorker(page.context());
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    await expect(page.getByRole("button", {
      name: "画中画"
    })).toBeEnabled();
    await page.getByRole("button", {
      name: "画中画"
    }).click();
    await expect.poll(async () => (await readDeviceEvidence(page)).androidPiPRequests).toBe(1);
  });
});
test.describe("KVideo T24 playback lifecycle", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    }
  });
  test("resumes and throttles history, reports stalls and resolution, then switches failed sources once by latency", async ({
    page
  }) => {
    await installVirtualMediaClock(page.context(), false);
    await installPlaybackLifecycleState(page.context());
    const evidence = await mockPlaybackLifecycleWorker(page.context());
    await page.goto("./player/?id=movie-a&source=source-a&episode=0&title=Lifecycle%20Video&gs=t24-sources");
    const player = page.locator(".media-player");
    const video = page.getByLabel("视频播放器");
    await expect(player).toHaveAttribute("data-playback-strategy", "native-retry");
    await expect(page.locator(".player-proxy-badge")).toHaveText("智能重试");
    await expect.poll(() => video.evaluate(element => element.currentTime)).toBe(42);
    await expect.poll(() => evidence.probeBatches).toEqual([["source-a", "source-b", "source-c"]]);
    await expect.poll(() => new Set(evidence.pingUrls)).toEqual(new Set(["https://a.example", "https://b.example", "https://c.example"]));
    await page.locator(".current-source").click();
    const sourceOptions = page.locator(".source-group > button");
    await expect(sourceOptions.nth(0)).toContainText("Source B");
    await expect(sourceOptions.nth(0)).toContainText("20 ms · 720P");
    await expect(sourceOptions.nth(1)).toContainText("Source C");
    await expect(sourceOptions.nth(2)).toContainText("Source A");
    await page.evaluate(() => {
      var _document$querySelect2;
      window.__setVirtualMediaDuration(100);
      (_document$querySelect2 = document.querySelector("video")) === null || _document$querySelect2 === void 0 || _document$querySelect2.dispatchEvent(new Event("durationchange"));
    });
    await video.evaluate(element => {
      element.currentTime = 50;
    });
    const firstLocal = await expect.poll(async () => localLibrary(page)).toMatchObject({
      history: [{
        playbackPosition: 50
      }]
    });
    void firstLocal;
    const firstRevision = (await localLibrary(page)).revision;
    await video.evaluate(element => {
      element.currentTime = 51;
    });
    expect((await localLibrary(page)).revision).toBe(firstRevision);
    await page.evaluate(() => window.__advancePlaybackNow(5000));
    await video.evaluate(element => {
      element.currentTime = 56;
    });
    await expect.poll(async () => (await localLibrary(page)).revision).toBe(firstRevision + 1);
    expect(evidence.syncPosts).toBe(0);
    await video.evaluate(element => {
      Object.defineProperty(element, "videoWidth", {
        configurable: true,
        value: 1920
      });
      Object.defineProperty(element, "videoHeight", {
        configurable: true,
        value: 1080
      });
      element.dispatchEvent(new Event("resize"));
    });
    await expect(page.locator(".player-resolution-badge")).toHaveText("1080P");
    await expect.poll(() => page.evaluate(() => [...Array(sessionStorage.length).keys()].map(index => sessionStorage.getItem(sessionStorage.key(index) || "") || "").some(value => value.includes('"origin":"played"')))).toBe(true);
    await page.locator(".desktop-player-controls").getByRole("button", {
      name: "播放"
    }).click();
    await video.dispatchEvent("waiting");
    const stalledStatus = page.locator(".media-stalled");
    await expect(stalledStatus).toHaveText("正在缓冲…");
    await video.evaluate(element => {
      element.currentTime = 57;
    });
    await expect(stalledStatus).toBeHidden();
    await video.dispatchEvent("error");
    await expect(video).toHaveAttribute("data-media-source", "https://media-a.example/video.mp4");
    await expect(page.locator(".desktop-player-time")).toContainText("0:57");
    expect(new URL(page.url()).searchParams.get("source")).toBe("source-a");
    await video.dispatchEvent("error");
    await page.waitForURL(/source=source-b/);
    expect(new URL(page.url()).searchParams.get("t")).toBe("57");
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", /media-b\.example/);
    await page.evaluate(() => {
      window.__setVirtualMediaDuration(100);
    });
    await expect.poll(() => page.getByLabel("视频播放器").evaluate(element => element.currentTime)).toBe(57);
    await page.evaluate(() => window.__advancePlaybackNow(5000));
    await page.getByLabel("视频播放器").evaluate(element => {
      element.currentTime = 60;
    });
    await expect.poll(async () => (await localLibrary(page)).history).toMatchObject([{
      id: "source-a:movie-a",
      source: "source-b",
      playbackPosition: 60
    }]);
    expect((await localLibrary(page)).history).toHaveLength(1);
    await page.getByLabel("视频播放器").dispatchEvent("error");
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", "https://media-b.example/video.mp4");
    await page.getByLabel("视频播放器").dispatchEvent("error");
    await page.waitForURL(/source=source-c/);
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", /media-c\.example/);
    await page.getByLabel("视频播放器").dispatchEvent("error");
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", "https://media-c.example/video.mp4");
    await page.getByLabel("视频播放器").dispatchEvent("error");
    await expect(page.locator(".media-error")).toContainText("媒体播放失败");
    await page.waitForTimeout(250);
    expect(new URL(page.url()).searchParams.get("source")).toBe("source-c");
    expect(new Set(evidence.detailSources)).toEqual(new Set(["source-a", "source-b", "source-c"]));
    expect(evidence.syncPosts).toBe(0);
  });
  for (const scenario of [{
    mode: "none",
    strategy: "native-none",
    label: "仅直连",
    direct: true
  }, {
    mode: "always",
    strategy: "native-always",
    label: "始终中继",
    direct: false
  }]) test(`${scenario.mode} mode uses its selected primary media route`, async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await installPlaybackLifecycleState(page.context());
    await mockPlaybackLifecycleWorker(page.context(), scenario.mode);
    await page.goto("./player/?id=movie-a&source=source-a&episode=0&title=Lifecycle%20Video&gs=t24-sources");
    await expect(page.locator(".media-player")).toHaveAttribute("data-playback-strategy", scenario.strategy);
    await expect(page.locator(".player-proxy-badge")).toHaveText(scenario.label);
    const mediaSource = await page.getByLabel("视频播放器").getAttribute("data-media-source");
    const mediaUrl = new URL(mediaSource, page.url());
    expect(mediaUrl.origin).toBe(scenario.direct ? "https://media-a.example" : new URL(page.url()).origin);
    expect(mediaUrl.pathname).toBe(scenario.direct ? "/video.mp4" : "/api/proxy");
  });
});
async function installDanmakuCanvasEvidence(context) {
  await context.addInitScript(() => {
    const draws = [];
    Object.defineProperty(window, "__t25DanmakuDraws", {
      value: draws
    });
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function recordDanmakuDraw(text, x, y, maximumWidth) {
      draws.push({
        text,
        x,
        y,
        alpha: this.globalAlpha,
        font: this.font
      });
      if (draws.length > 500) draws.splice(0, draws.length - 500);
      if (maximumWidth === undefined) return fillText.call(this, text, x, y);
      return fillText.call(this, text, x, y, maximumWidth);
    };
  });
}
async function mockDanmakuWorker(context, fixture) {
  const apiUrls = [];
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/config") return json(route, {
      ...runtime
    });
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "danmaku-account",
        profileId: "danmaku-account",
        username: "viewer",
        name: "Viewer",
        role: "viewer",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (url.pathname === "/api/user/config") return json(route, {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {
          danmakuEnabled: {
            value: true,
            updatedAt: 1
          },
          danmakuOpacity: {
            value: 0.4,
            updatedAt: 1
          },
          danmakuFontSize: {
            value: 24,
            updatedAt: 1
          },
          danmakuDisplayArea: {
            value: 0.25,
            updatedAt: 1
          },
          danmakuApis: {
            value: [{
              id: "user-api",
              name: "User API",
              url: "https://user-danmaku.example"
            }],
            updatedAt: 1
          },
          activeDanmakuApiId: {
            value: "user-api",
            updatedAt: 1
          }
        },
        sources: [source],
        subscriptions: [],
        tombstones: []
      }
    });
    if (url.pathname === "/api/user/sync") return json(route, {
      kind: "library",
      version: 1,
      updatedAt: 1,
      payload: {
        history: [],
        favorites: [],
        tombstones: []
      }
    });
    if (url.pathname === "/api/detail") return json(route, {
      data: {
        vod_id: "danmaku-video",
        vod_name: "Danmaku Video",
        source: source.id,
        vod_pic: "/placeholder-poster.svg",
        vod_content: "Danmaku fixture",
        episodes: [{
          name: "Episode 1",
          index: 0,
          url: "https://media.example/video.mp4"
        }]
      }
    });
    if (url.pathname === "/api/danmaku") {
      apiUrls.push(url.searchParams.get("apiUrl") || "");
      if (fixture === "error") return json(route, {
        error: {
          code: "UPSTREAM_FAILED"
        }
      }, 502);
      if (url.searchParams.get("action") === "search" && !url.searchParams.get("keyword")) {
        return json(route, {
          error: {
            code: "INVALID_DANMAKU_REQUEST"
          }
        }, 400);
      }
      if (url.searchParams.get("action") === "search") return json(route, {
        animes: [{
          animeId: "anime-1",
          animeTitle: "Danmaku Video",
          episodes: [{
            episodeId: "episode-1",
            episodeTitle: "Episode 1"
          }]
        }]
      });
      return json(route, fixture === "empty" ? {
        comments: []
      } : {
        comments: [{
          p: "0.1,1,16777215",
          m: "scroll-comment"
        }, {
          p: "0.2,5,16711680",
          m: "top-comment"
        }, {
          p: "0.3,4,255",
          m: "bottom-comment"
        }]
      });
    }
    if (url.pathname === "/api/proxy") return route.fulfill({
      status: 206,
      contentType: "video/mp4",
      body: "test"
    });
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return apiUrls;
}
async function latestDanmakuDraw(page, text) {
  return page.evaluate(target => {
    var _reverse$find;
    const draws = window.__t25DanmakuDraws;
    return (_reverse$find = [...draws].reverse().find(draw => draw.text === target)) !== null && _reverse$find !== void 0 ? _reverse$find : null;
  }, text);
}
test.describe("KVideo T25 danmaku canvas", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    }
  });
  test("uses the selected user API and renders bounded scrolling, top, and bottom tracks across playback changes", async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await installDanmakuCanvasEvidence(page.context());
    const apiUrls = await mockDanmakuWorker(page.context(), "comments");
    await page.goto("./player/?id=danmaku-video&source=desktop-source&episode=0");
    const player = page.locator(".media-player");
    const video = page.locator("video");
    await expect(player).toHaveAttribute("data-danmaku-status", "ready");
    expect(new Set(apiUrls)).toEqual(new Set(["https://user-danmaku.example"]));
    expect(await page.locator("body").innerText()).not.toContain("user-danmaku.example");
    await video.evaluate(element => void element.play());
    await video.evaluate(element => {
      element.currentTime = 1;
    });
    const canvas = page.locator(".danmaku-canvas");
    await expect.poll(async () => Number(await canvas.getAttribute("data-active-count"))).toBe(3);
    const scroll = await expect.poll(() => latestDanmakuDraw(page, "scroll-comment")).not.toBeNull();
    void scroll;
    const top = await latestDanmakuDraw(page, "top-comment");
    const bottom = await latestDanmakuDraw(page, "bottom-comment");
    const scrolling = await latestDanmakuDraw(page, "scroll-comment");
    expect(scrolling.alpha).toBeCloseTo(0.4, 5);
    expect(scrolling.font).toContain("24px");
    expect(bottom.y).toBeGreaterThan(top.y);
    const canvasHeight = await canvas.evaluate(element => element.height / window.devicePixelRatio);
    expect(bottom.y).toBeLessThanOrEqual(canvasHeight * 0.25);
    await video.evaluate(element => element.pause());
    const pausedX = (await latestDanmakuDraw(page, "scroll-comment")).x;
    await page.waitForTimeout(100);
    expect((await latestDanmakuDraw(page, "scroll-comment")).x).toBeCloseTo(pausedX, 5);
    const bitmapWidth = await canvas.getAttribute("width");
    await player.locator(".desktop-device-controls .desktop-icon-button").nth(2).click();
    await expect(player).toHaveClass(/is-web-fullscreen/);
    await expect.poll(() => canvas.getAttribute("width")).not.toBe(bitmapWidth);
    await video.evaluate(element => {
      element.currentTime = 10;
    });
    await expect(canvas).toHaveAttribute("data-active-count", "0");
  });
  for (const fixture of ["empty", "error"]) test(`${fixture} danmaku remains non-blocking`, async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await mockDanmakuWorker(page.context(), fixture);
    await page.goto("./player/?id=danmaku-video&source=desktop-source&episode=0");
    const player = page.locator(".media-player");
    const video = page.locator("video");
    await expect(player).toHaveAttribute("data-danmaku-status", fixture);
    await expect(player).toHaveAttribute("data-phase", "ready");
    await video.evaluate(element => void element.play());
    await expect.poll(() => video.evaluate(element => element.paused)).toBe(false);
    await expect(page.locator(".danmaku-canvas")).toHaveCount(0);
  });
});
async function mockPlaybackAutomationWorker(context, autoNextEpisode = true) {
  let config = {
    kind: "config",
    version: 1,
    updatedAt: 1,
    payload: {
      fields: {
        autoNextEpisode: {
          value: autoNextEpisode,
          updatedAt: 1
        },
        videoSkipRules: {
          value: {
            "standard:desktop-source:automation-video": {
              introEnabled: true,
              introSeconds: 10,
              outroEnabled: true,
              outroSeconds: 5,
              updatedAt: 1
            }
          },
          updatedAt: 1
        },
        adFilterMode: {
          value: "heuristic",
          updatedAt: 1
        },
        adKeywords: {
          value: ["sponsor"],
          updatedAt: 1
        }
      },
      sources: [source],
      subscriptions: [],
      tombstones: []
    }
  };
  const library = {
    kind: "library",
    version: 1,
    updatedAt: 1,
    payload: {
      history: [],
      favorites: [],
      tombstones: []
    }
  };
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === "/api/config") return json(route, {
      ...runtime,
      adKeywords: ["runtime-promo"]
    });
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "automation-account",
        profileId: "automation-account",
        username: "viewer",
        name: "Viewer",
        role: "viewer",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (url.pathname === "/api/user/config" && method === "POST") {
      const body = route.request().postDataJSON();
      config = {
        kind: "config",
        version: config.version + 1,
        updatedAt: Date.now(),
        payload: body.payload
      };
      return json(route, config);
    }
    if (url.pathname === "/api/user/config") return json(route, config);
    if (url.pathname === "/api/user/sync" && method === "POST") {
      const body = route.request().postDataJSON();
      return json(route, {
        ...body,
        version: Number(body.version || 0) + 1,
        updatedAt: Date.now()
      });
    }
    if (url.pathname === "/api/user/sync") return json(route, library);
    if (url.pathname === "/api/detail") return json(route, {
      data: {
        vod_id: "automation-video",
        vod_name: "Playback Automation",
        source: source.id,
        vod_pic: "/placeholder-poster.svg",
        vod_content: "Playback automation fixture",
        episodes: [1, 2, 3].map((number, index) => ({
          name: `Episode ${number}`,
          index,
          url: `https://media.example/video-${number}.mp4`
        }))
      }
    });
    if (url.pathname === "/api/proxy") return route.fulfill({
      status: 206,
      contentType: "video/mp4",
      body: "test"
    });
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
}
async function setAutomationDuration(page, duration) {
  await page.evaluate(value => {
    var _document$querySelect3;
    window.__setVirtualMediaDuration(value);
    (_document$querySelect3 = document.querySelector("video")) === null || _document$querySelect3 === void 0 || _document$querySelect3.dispatchEvent(new Event("durationchange"));
  }, duration);
}
test.describe("KVideo T26 playback automation", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    }
  });
  test("skips bounded intro and advances once at outro or ended without crossing the final episode", async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await mockPlaybackAutomationWorker(page.context());
    await page.goto("./player/?id=automation-video&source=desktop-source&episode=0");
    await setAutomationDuration(page, 100);
    await expect.poll(() => page.getByLabel("视频播放器").evaluate(video => video.currentTime)).toBe(10);
    await page.getByLabel("视频播放器").evaluate(video => void video.play());
    await page.getByLabel("视频播放器").evaluate(video => {
      video.currentTime = 96;
    });
    await expect.poll(() => new URL(page.url()).searchParams.get("episode")).toBe("1");
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", /video-2\.mp4/);
    await expect.poll(() => page.getByLabel("视频播放器").evaluate(video => video.currentTime)).toBe(10);
    await page.getByLabel("视频播放器").dispatchEvent("ended");
    await expect.poll(() => new URL(page.url()).searchParams.get("episode")).toBe("2");
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", /video-3\.mp4/);
    await page.getByLabel("视频播放器").dispatchEvent("ended");
    await page.waitForTimeout(100);
    expect(new URL(page.url()).searchParams.get("episode")).toBe("2");
  });
  test("finishes the current episode when automatic next is disabled", async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await mockPlaybackAutomationWorker(page.context(), false);
    await page.goto("./player/?id=automation-video&source=desktop-source&episode=0");
    await setAutomationDuration(page, 100);
    await page.getByLabel("视频播放器").evaluate(video => void video.play());
    await page.getByLabel("视频播放器").evaluate(video => {
      video.currentTime = 96;
    });
    await expect.poll(() => page.getByLabel("视频播放器").evaluate(video => video.currentTime)).toBe(100);
    await page.getByLabel("视频播放器").dispatchEvent("ended");
    await page.waitForTimeout(100);
    expect(new URL(page.url()).searchParams.get("episode")).toBe("0");
  });
  test("switches all four ad modes live and keeps bounded options on the same-origin media route", async ({
    page
  }) => {
    await installVirtualMediaClock(page.context());
    await mockPlaybackAutomationWorker(page.context());
    await page.goto("./player/?id=automation-video&source=desktop-source&episode=0");
    const player = page.locator(".media-player");
    const video = page.getByLabel("视频播放器");
    await expect(player).toHaveAttribute("data-ad-filter-mode", "heuristic");
    let mediaUrl = new URL(await video.getAttribute("data-media-source"), page.url());
    expect(mediaUrl.origin).toBe(new URL(page.url()).origin);
    expect(mediaUrl.pathname).toBe("/api/proxy");
    expect(mediaUrl.searchParams.get("ad")).toBe("heuristic");
    expect(mediaUrl.searchParams.getAll("adkw")).toEqual(["runtime-promo", "sponsor"]);
    await page.getByRole("button", {
      name: /广告过滤: 启发式/
    }).click();
    await page.getByRole("menuitemradio", {
      name: "激进"
    }).click();
    await expect(player).toHaveAttribute("data-ad-filter-mode", "aggressive");
    mediaUrl = new URL(await video.getAttribute("data-media-source"), page.url());
    expect(mediaUrl.searchParams.get("ad")).toBe("aggressive");
    await page.locator(".desktop-ad-filter-trigger").click();
    await page.getByRole("menuitemradio", {
      name: "关闭"
    }).click();
    await expect(player).toHaveAttribute("data-ad-filter-mode", "off");
    mediaUrl = new URL(await video.getAttribute("data-media-source"), page.url());
    expect(mediaUrl.searchParams.get("ad")).toBe("off");
  });
});
const enabledVideoTogether = {
  enabled: true,
  scriptUrl: "https://scripts.example/video-together.js",
  settingUrl: "https://scripts.example/settings"
};
async function installVideoTogetherBridge(context) {
  await context.addInitScript(() => {
    const evidence = {
      created: 0,
      joined: [],
      settings: 0
    };
    Object.defineProperty(window, "__t38VideoTogetherEvidence", {
      value: evidence
    });
    Object.defineProperty(window, "__UXU_VIDEO_TOGETHER_MOCK__", {
      value: {
        createRoom: async () => {
          evidence.created += 1;
          return {
            roomId: "ROOM-123"
          };
        },
        joinRoom: async roomId => {
          if (roomId === "FAIL") throw new Error("mock failure");
          evidence.joined.push(roomId);
        },
        openSettings: async () => {
          evidence.settings += 1;
        }
      }
    });
  });
}
async function installOfficialVideoTogetherEvidence(context) {
  await context.addInitScript(() => {
    const evidence = {
      created: [],
      joined: []
    };
    Object.defineProperty(window, "__t39OfficialVideoTogetherEvidence", {
      value: evidence
    });
  });
}
async function readOfficialVideoTogetherEvidence(page) {
  return page.evaluate(() => window.__t39OfficialVideoTogetherEvidence);
}
async function readVideoTogetherEvidence(page) {
  return page.evaluate(() => window.__t38VideoTogetherEvidence);
}
test.describe("KVideo T38 VideoTogether controller", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    },
    userAgent: "Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36"
  });
  test("keeps the disabled entry explanatory, localized, and TV-keyboard operable without loading a script", async ({
    page
  }) => {
    const requestUrls = [];
    page.on("request", request => requestUrls.push(request.url()));
    await installVirtualMediaClock(page.context());
    await mockWorker(page.context(), runtime.thirdPartyScripts.videoTogether, true);
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    const trigger = page.getByRole("button", {
      name: "一起看"
    });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", {
      name: "VideoTogether 一起看"
    });
    await expect(dialog).toHaveAttribute("data-videotogether-state", "disabled");
    await expect(dialog).toContainText("部署管理员尚未通过 Worker RuntimeConfig 与 CSP 启用第三方脚本");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await page.evaluate(() => localStorage.setItem("uxuv-locale:desktop-account", "zh-TW"));
    await page.reload();
    await expect(page.getByLabel("語言")).toHaveCount(0);
    await page.getByRole("button", {
      name: "一起看"
    }).click();
    await expect(page.getByRole("dialog", {
      name: "VideoTogether 一起看"
    })).toContainText("部署管理員尚未透過 Worker RuntimeConfig 與 CSP 啟用第三方腳本");
    await page.getByRole("dialog", {
      name: "VideoTogether 一起看"
    }).getByRole("button", {
      name: "關閉"
    }).click();
    await page.evaluate(() => localStorage.setItem("uxuv-locale:desktop-account", "en"));
    await page.reload();
    await expect(page.getByLabel("Language")).toHaveCount(0);
    await page.getByRole("button", {
      name: "Watch together"
    }).click();
    await expect(page.getByRole("dialog", {
      name: "VideoTogether"
    })).toContainText("has not enabled the third-party script through Worker RuntimeConfig and CSP");
    expect(requestUrls.some(url => url.includes("video-together.js"))).toBe(false);
  });
  test("creates, joins, configures, rejects failures, and keeps room state out of storage and requests", async ({
    page
  }) => {
    let scriptRequests = 0;
    const requestEvidence = [];
    page.on("request", request => requestEvidence.push({
      url: request.url(),
      body: request.postData()
    }));
    await page.context().route(enabledVideoTogether.scriptUrl, async route => {
      scriptRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: "text/javascript",
        body: ""
      });
    });
    await installVirtualMediaClock(page.context());
    await installVideoTogetherBridge(page.context());
    await mockWorker(page.context(), enabledVideoTogether, true);
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    await page.getByRole("button", {
      name: "一起看"
    }).click();
    const dialog = page.getByRole("dialog", {
      name: "VideoTogether 一起看"
    });
    await expect(dialog).toHaveAttribute("data-videotogether-state", "ready");
    const roomInput = page.getByLabel("房间 ID");
    await expect(roomInput).toBeFocused();
    await roomInput.fill("ROOM-123");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("button", {
      name: "创建房间"
    })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(roomInput).toHaveValue("ROOM-123");
    await expect(dialog).toContainText("房间已创建: ROOM-123");
    await roomInput.fill("ROOM-456");
    await page.getByRole("button", {
      name: "加入房间"
    }).click();
    await expect(dialog).toContainText("已加入房间: ROOM-456");
    await roomInput.fill("FAIL");
    await page.getByRole("button", {
      name: "加入房间"
    }).click();
    await expect(dialog.getByRole("alert")).toHaveText("操作失败，请检查配置后重试。");
    await roomInput.fill("ab");
    await page.getByRole("button", {
      name: "加入房间"
    }).click();
    await expect(dialog.getByRole("alert")).toHaveText("房间 ID 只能包含字母、数字、下划线和连字符。");
    await page.getByRole("button", {
      name: "配置"
    }).click();
    expect(await readVideoTogetherEvidence(page)).toEqual({
      created: 1,
      joined: ["ROOM-456"],
      settings: 1
    });
    expect(scriptRequests).toBe(0);
    expect(page.url()).not.toMatch(/ROOM-|roomId/i);
    const stored = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    expect(stored).not.toMatch(/ROOM-123|ROOM-456/);
    expect(JSON.stringify(requestEvidence)).not.toMatch(/ROOM-123|ROOM-456|\bFAIL\b/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", {
      name: "一起看"
    })).toBeFocused();
  });
  test("reports a locally intercepted script-load failure without exposing room controls", async ({
    page
  }) => {
    let scriptRequests = 0;
    await page.context().route(enabledVideoTogether.scriptUrl, async route => {
      scriptRequests += 1;
      await route.abort("blockedbyclient");
    });
    await installVirtualMediaClock(page.context());
    await mockWorker(page.context(), enabledVideoTogether, true);
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    await page.getByRole("button", {
      name: "一起看"
    }).click();
    const dialog = page.getByRole("dialog", {
      name: "VideoTogether 一起看"
    });
    await expect(dialog).toHaveAttribute("data-videotogether-state", "error");
    await expect(dialog.getByRole("alert")).toHaveText("VideoTogether 加载失败或未提供兼容接口。");
    await expect(page.getByLabel("房间 ID")).toHaveCount(0);
    expect(scriptRequests).toBeGreaterThan(0);
  });
  test("adapts the official asynchronous videoTogetherExtension API", async ({
    page
  }) => {
    await page.context().route(enabledVideoTogether.scriptUrl, async route => {
      await route.fulfill({
        status: 200,
        contentType: "text/javascript",
        body: `setTimeout(() => {
        window.videoTogetherExtension = {
          CreateRoom: async (name, password) => window.__t39OfficialVideoTogetherEvidence.created.push([name, password]),
          JoinRoom: async (name, password) => window.__t39OfficialVideoTogetherEvidence.joined.push([name, password]),
        };
      }, 25);`
      });
    });
    await installVirtualMediaClock(page.context());
    await installOfficialVideoTogetherEvidence(page.context());
    await mockWorker(page.context(), enabledVideoTogether, true);
    await page.goto("./player/?id=desktop-movie&source=desktop-source&episode=0");
    await page.getByRole("button", {
      name: "一起看"
    }).click();
    const dialog = page.getByRole("dialog", {
      name: "VideoTogether 一起看"
    });
    await expect(dialog).toHaveAttribute("data-videotogether-state", "ready");
    const roomInput = page.getByLabel("房间 ID");
    await roomInput.fill("ab");
    await page.getByRole("button", {
      name: "创建房间"
    }).click();
    await expect(dialog.getByRole("alert")).toHaveText("房间 ID 只能包含字母、数字、下划线和连字符。");
    expect(await readOfficialVideoTogetherEvidence(page)).toEqual({
      created: [],
      joined: []
    });
    await roomInput.fill("ROOM-OFFICIAL");
    await page.getByRole("button", {
      name: "创建房间"
    }).click();
    await expect(dialog).toContainText("房间已创建: ROOM-OFFICIAL");
    await page.getByRole("button", {
      name: "加入房间"
    }).click();
    await expect(dialog).toContainText("已加入房间: ROOM-OFFICIAL");
    expect(await readOfficialVideoTogetherEvidence(page)).toEqual({
      created: [["ROOM-OFFICIAL", ""]],
      joined: [["ROOM-OFFICIAL", ""]]
    });
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwicnVudGltZSIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsInNvdXJjZSIsImlkIiwidXBkYXRlZEF0IiwiYmFzZVVybCIsImdyb3VwIiwicHJpb3JpdHkiLCJqc29uIiwicm91dGUiLCJib2R5Iiwic3RhdHVzIiwiZnVsZmlsbCIsImNvbnRlbnRUeXBlIiwiSlNPTiIsInN0cmluZ2lmeSIsIm1vY2tXb3JrZXIiLCJjb250ZXh0IiwidmlkZW9Ub2dldGhlclVzZXJFbmFibGVkIiwidXJsIiwiVVJMIiwicmVxdWVzdCIsInBhdGhuYW1lIiwic2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwicm9sZSIsImN1c3RvbVBlcm1pc3Npb25zIiwibW9kZSIsImtpbmQiLCJ2ZXJzaW9uIiwicGF5bG9hZCIsImZpZWxkcyIsInZpZGVvVG9nZXRoZXJFbmFibGVkIiwidmFsdWUiLCJzb3VyY2VzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwiZGF0YSIsInZvZF9pZCIsInZvZF9uYW1lIiwidm9kX3BpYyIsInZvZF9jb250ZW50IiwiZXBpc29kZXMiLCJpbmRleCIsImVycm9yIiwiY29kZSIsImluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayIsInN1cHByZXNzRXJyb3JzIiwiYWRkSW5pdFNjcmlwdCIsInNob3VsZFN1cHByZXNzRXJyb3JzIiwic3RhdGVzIiwiV2Vha01hcCIsInZpcnR1YWxEdXJhdGlvbiIsIk9iamVjdCIsImRlZmluZVByb3BlcnR5Iiwid2luZG93IiwiYWRkRXZlbnRMaXN0ZW5lciIsIkhUTUxNZWRpYUVsZW1lbnQiLCJwcm90b3R5cGUiLCJhZGRWaXJ0dWFsTWVkaWFMaXN0ZW5lciIsInR5cGUiLCJsaXN0ZW5lciIsIm9wdGlvbnMiLCJjYWxsIiwic3RhdGUiLCJtZWRpYSIsImdldCIsInBhdXNlZCIsImN1cnJlbnRUaW1lIiwidm9sdW1lIiwibXV0ZWQiLCJwbGF5YmFja1JhdGUiLCJzcmMiLCJzZXQiLCJkZWZpbmVQcm9wZXJ0aWVzIiwiY29uZmlndXJhYmxlIiwiZHVyYXRpb24iLCJkaXNwYXRjaEV2ZW50IiwiRXZlbnQiLCJsb2FkIiwicXVldWVNaWNyb3Rhc2siLCJwbGF5IiwiUHJvbWlzZSIsInJlc29sdmUiLCJwYXVzZSIsImluc3RhbGxEZXZpY2VDYXBhYmlsaXRpZXMiLCJldmlkZW5jZSIsIm9yaWVudGF0aW9uTG9ja3MiLCJvcmllbnRhdGlvblVubG9ja3MiLCJuYXRpdmVGdWxsc2NyZWVuUmVxdWVzdHMiLCJzdGFuZGFyZFBpUFJlcXVlc3RzIiwiYW5kcm9pZFBpUFJlcXVlc3RzIiwiY2FzdFNlc3Npb25SZXF1ZXN0cyIsImNhc3RMb2FkIiwib3JpZW50YXRpb24iLCJzY3JlZW4iLCJmdWxsc2NyZWVuU3RhdGUiLCJlbGVtZW50IiwiZG9jdW1lbnQiLCJCb29sZWFuIiwic3lzdGVtRnVsbHNjcmVlbiIsIkhUTUxFbGVtZW50IiwicmVxdWVzdEZ1bGxzY3JlZW4iLCJ1bmRlZmluZWQiLCJwaXBTdGF0ZSIsInN0YW5kYXJkUGlQIiwiSFRNTFZpZGVvRWxlbWVudCIsInJlcXVlc3RQaWN0dXJlSW5QaWN0dXJlIiwiX3BpcFN0YXRlJGVsZW1lbnQiLCJhbmRyb2lkUGlQIiwiaXNQaWN0dXJlSW5QaWN0dXJlU3VwcG9ydGVkIiwiZW50ZXJQaWN0dXJlSW5QaWN0dXJlIiwiY2FzdCIsIl9jaHJvbWUiLCJNZWRpYUluZm8iLCJjb25zdHJ1Y3RvciIsImNvbnRlbnRJZCIsIkxvYWRSZXF1ZXN0IiwibG9hZE1lZGlhIiwiY2FzdENvbnRleHQiLCJzZXRPcHRpb25zIiwicmVxdWVzdFNlc3Npb24iLCJnZXRDdXJyZW50U2Vzc2lvbiIsImZyYW1ld29yayIsIkNhc3RDb250ZXh0IiwiZ2V0SW5zdGFuY2UiLCJjaHJvbWVPYmplY3QiLCJjaHJvbWUiLCJERUZBVUxUX01FRElBX1JFQ0VJVkVSX0FQUF9JRCIsIkF1dG9Kb2luUG9saWN5IiwiT1JJR0lOX1NDT1BFRCIsInJlYWREZXZpY2VFdmlkZW5jZSIsInBhZ2UiLCJldmFsdWF0ZSIsIl9fdDIzRGV2aWNlRXZpZGVuY2UiLCJkaXNwYXRjaFRvdWNoRW5kIiwic2lkZSIsImxvY2F0b3IiLCJ2aWRlbyIsInNlbGVjdGVkU2lkZSIsInJlY3QiLCJnZXRCb3VuZGluZ0NsaWVudFJlY3QiLCJldmVudCIsImJ1YmJsZXMiLCJjYW5jZWxhYmxlIiwiY2xpZW50WCIsImxlZnQiLCJ3aWR0aCIsImluc3RhbGxQbGF5YmFja0xpZmVjeWNsZVN0YXRlIiwicGxheWJhY2tOb3ciLCJEYXRlIiwibm93IiwibWlsbGlzZWNvbmRzIiwic2Vzc2lvblN0b3JhZ2UiLCJzZXRJdGVtIiwic3RvcmVkQXQiLCJzb3VyY2VOYW1lIiwibGF0ZW5jeSIsIm1vY2tQbGF5YmFja0xpZmVjeWNsZVdvcmtlciIsInByb3h5TW9kZSIsImxpZmVjeWNsZVNvdXJjZXMiLCJzeW5jUG9zdHMiLCJkZXRhaWxTb3VyY2VzIiwicGluZ1VybHMiLCJwcm9iZUJhdGNoZXMiLCJzaG93TW9kZUluZGljYXRvciIsIm1ldGhvZCIsInBvc3REYXRhSlNPTiIsIk51bWJlciIsInZpZGVvSWQiLCJlcGlzb2RlSW5kZXgiLCJwbGF5YmFja1Bvc2l0aW9uIiwidGFyZ2V0IiwicHVzaCIsInN1Y2Nlc3MiLCJpbmNsdWRlcyIsInZpZGVvcyIsIm1hcCIsImxhYmVscyIsImhlaWdodCIsImxhYmVsIiwiZXZlbnRzIiwicmVzb2x1dGlvbiIsImpvaW4iLCJfYm9keSRzb3VyY2UiLCJzb3VyY2VJZCIsInN1ZmZpeCIsImF0IiwiaGVhZGVycyIsImxvY2FsTGlicmFyeSIsImxvY2FsU3RvcmFnZSIsImxlbmd0aCIsInJhdyIsImdldEl0ZW0iLCJrZXkiLCJfdmFsdWUkcGF5bG9hZCIsInBhcnNlIiwicmV2aXNpb24iLCJkZXNjcmliZSIsInVzZSIsImxvY2FsZSIsInRpbWV6b25lSWQiLCJjb2xvclNjaGVtZSIsInZpZXdwb3J0IiwiZ290byIsImdldEJ5TGFiZWwiLCJwbGF5ZXIiLCJvdmVybGF5IiwiYm90dG9tIiwibm90IiwidG9IYXZlQXR0cmlidXRlIiwiZ2V0QnlSb2xlIiwidG9CZVZpc2libGUiLCJ0b0NvbnRhaW5UZXh0IiwiYm90dG9tQm94IiwiYm91bmRpbmdCb3giLCJwbGF5ZXJCb3giLCJ0b0JlTnVsbCIsInkiLCJ0b0JlTGVzc1RoYW5PckVxdWFsIiwiX2RvY3VtZW50JHF1ZXJ5U2VsZWN0IiwiX19zZXRWaXJ0dWFsTWVkaWFEdXJhdGlvbiIsInF1ZXJ5U2VsZWN0b3IiLCJjbGljayIsImZpbGwiLCJwb2xsIiwidG9CZSIsIl9kb2N1bWVudCRhY3RpdmVFbGVtZSIsImFjdGl2ZUVsZW1lbnQiLCJibHVyIiwia2V5Ym9hcmQiLCJwcmVzcyIsInRvQmVDbG9zZVRvIiwid2FpdEZvclRpbWVvdXQiLCJjbG9jayIsImluc3RhbGwiLCJmcmVlemVBdCIsInBhdXNlQXQiLCJ0b0hhdmVDbGFzcyIsImZhc3RGb3J3YXJkIiwiaG92ZXIiLCJwb3NpdGlvbiIsIngiLCJlbXVsYXRlTWVkaWEiLCJyZWR1Y2VkTW90aW9uIiwiZ2V0Q29tcHV0ZWRTdHlsZSIsInRyYW5zaXRpb25EdXJhdGlvbiIsIl9kb2N1bWVudCRhY3RpdmVFbGVtZTIiLCJ0ZXN0SW5mbyIsInNldFZpZXdwb3J0U2l6ZSIsInRvQmVIaWRkZW4iLCJzY3JvbGxUbyIsImRvY3VtZW50RWxlbWVudCIsInNjcm9sbEhlaWdodCIsImJhY2tUb1RvcCIsImZvY3VzIiwidG9CZUdyZWF0ZXJUaGFuIiwiY2FzdEV2aWRlbmNlIiwibG9hZGVkIiwibG9hZGVkVXJsIiwib3JpZ2luIiwic2NyZWVuc2hvdCIsInBhdGgiLCJvdXRwdXRQYXRoIiwiYW5pbWF0aW9ucyIsImZvY3VzZWRCZWZvcmUiLCJfZG9jdW1lbnQkYWN0aXZlRWxlbWUzIiwiZ2V0QXR0cmlidXRlIiwidGltZUJlZm9yZSIsIl9kb2N1bWVudCRhY3RpdmVFbGVtZTQiLCJ2b2x1bWVTbGlkZXIiLCJ2b2x1bWVCZWZvcmUiLCJ0b0JlTGVzc1RoYW4iLCJ0b0JlRm9jdXNlZCIsInRvQmVEaXNhYmxlZCIsInRvQmVFbmFibGVkIiwidG9IYXZlVGV4dCIsInRvRXF1YWwiLCJTZXQiLCJzb3VyY2VPcHRpb25zIiwibnRoIiwiX2RvY3VtZW50JHF1ZXJ5U2VsZWN0MiIsImZpcnN0TG9jYWwiLCJ0b01hdGNoT2JqZWN0IiwiZmlyc3RSZXZpc2lvbiIsIl9fYWR2YW5jZVBsYXliYWNrTm93IiwiQXJyYXkiLCJrZXlzIiwic29tZSIsInN0YWxsZWRTdGF0dXMiLCJzZWFyY2hQYXJhbXMiLCJ3YWl0Rm9yVVJMIiwidG9IYXZlTGVuZ3RoIiwic2NlbmFyaW8iLCJzdHJhdGVneSIsImRpcmVjdCIsIm1lZGlhU291cmNlIiwibWVkaWFVcmwiLCJpbnN0YWxsRGFubWFrdUNhbnZhc0V2aWRlbmNlIiwiZHJhd3MiLCJmaWxsVGV4dCIsIkNhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCIsInJlY29yZERhbm1ha3VEcmF3IiwidGV4dCIsIm1heGltdW1XaWR0aCIsImFscGhhIiwiZ2xvYmFsQWxwaGEiLCJmb250Iiwic3BsaWNlIiwibW9ja0Rhbm1ha3VXb3JrZXIiLCJmaXh0dXJlIiwiYXBpVXJscyIsImRhbm1ha3VFbmFibGVkIiwiZGFubWFrdU9wYWNpdHkiLCJkYW5tYWt1Rm9udFNpemUiLCJkYW5tYWt1RGlzcGxheUFyZWEiLCJkYW5tYWt1QXBpcyIsImFjdGl2ZURhbm1ha3VBcGlJZCIsImFuaW1lcyIsImFuaW1lSWQiLCJhbmltZVRpdGxlIiwiZXBpc29kZUlkIiwiZXBpc29kZVRpdGxlIiwiY29tbWVudHMiLCJwIiwibSIsImxhdGVzdERhbm1ha3VEcmF3IiwiX3JldmVyc2UkZmluZCIsIl9fdDI1RGFubWFrdURyYXdzIiwicmV2ZXJzZSIsImZpbmQiLCJkcmF3IiwiaW5uZXJUZXh0IiwidG9Db250YWluIiwiY2FudmFzIiwic2Nyb2xsIiwidG9wIiwic2Nyb2xsaW5nIiwiY2FudmFzSGVpZ2h0IiwiZGV2aWNlUGl4ZWxSYXRpbyIsInBhdXNlZFgiLCJiaXRtYXBXaWR0aCIsInRvSGF2ZUNvdW50IiwibW9ja1BsYXliYWNrQXV0b21hdGlvbldvcmtlciIsImF1dG9OZXh0RXBpc29kZSIsImNvbmZpZyIsInZpZGVvU2tpcFJ1bGVzIiwiaW50cm9FbmFibGVkIiwiaW50cm9TZWNvbmRzIiwib3V0cm9FbmFibGVkIiwib3V0cm9TZWNvbmRzIiwiYWRGaWx0ZXJNb2RlIiwibGlicmFyeSIsIm51bWJlciIsInNldEF1dG9tYXRpb25EdXJhdGlvbiIsIl9kb2N1bWVudCRxdWVyeVNlbGVjdDMiLCJnZXRBbGwiLCJlbmFibGVkVmlkZW9Ub2dldGhlciIsImluc3RhbGxWaWRlb1RvZ2V0aGVyQnJpZGdlIiwiY3JlYXRlZCIsImpvaW5lZCIsInNldHRpbmdzIiwiY3JlYXRlUm9vbSIsInJvb21JZCIsImpvaW5Sb29tIiwiRXJyb3IiLCJvcGVuU2V0dGluZ3MiLCJpbnN0YWxsT2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2UiLCJyZWFkT2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2UiLCJfX3QzOU9mZmljaWFsVmlkZW9Ub2dldGhlckV2aWRlbmNlIiwicmVhZFZpZGVvVG9nZXRoZXJFdmlkZW5jZSIsIl9fdDM4VmlkZW9Ub2dldGhlckV2aWRlbmNlIiwidXNlckFnZW50IiwicmVxdWVzdFVybHMiLCJvbiIsInRyaWdnZXIiLCJkaWFsb2ciLCJyZWxvYWQiLCJzY3JpcHRSZXF1ZXN0cyIsInJlcXVlc3RFdmlkZW5jZSIsInBvc3REYXRhIiwicm9vbUlucHV0IiwidG9IYXZlVmFsdWUiLCJ0b01hdGNoIiwic3RvcmVkIiwiZW50cmllcyIsImFib3J0Il0sInNvdXJjZXMiOlsia3ZpZGVvLWRlc2t0b3AtcGxheWVyLmUyZS5zcGVjLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4cGVjdCwgdGVzdCwgdHlwZSBCcm93c2VyQ29udGV4dCwgdHlwZSBSb3V0ZSB9IGZyb20gXCJAcGxheXdyaWdodC90ZXN0XCI7XG5cbmNvbnN0IHJ1bnRpbWUgPSB7XG4gIHJlbGVhc2U6IHsgd29ya2VyOiBcIjEuMC4wXCIsIHBhZ2VzOiBcIjAuMS4yXCIsIGFwaUNvbnRyYWN0OiAxIH0sXG4gIHNpdGU6IHsgbmFtZTogXCJVWFVWaWRlb1wiLCB0aXRsZTogXCJVWFVWaWRlb1wiLCBkZXNjcmlwdGlvbjogXCJQcml2YXRlIHZpZGVvXCIsIGljb25Vcmw6IFwiL2ljb24ucG5nXCIgfSxcbiAgY2FwYWJpbGl0aWVzOiB7IHByZW1pdW06IHRydWUsIGRhbm1ha3U6IGZhbHNlIH0sIGFkS2V5d29yZHM6IFtdLFxuICB0aGlyZFBhcnR5U2NyaXB0czogeyB2aWRlb1RvZ2V0aGVyOiB7IGVuYWJsZWQ6IGZhbHNlLCBzY3JpcHRVcmw6IG51bGwsIHNldHRpbmdVcmw6IG51bGwgfSB9LCBhdXRoZW50aWNhdGVkOiB0cnVlLFxufTtcbmNvbnN0IHNvdXJjZSA9IHsgaWQ6IFwiZGVza3RvcC1zb3VyY2VcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIkRlc2t0b3AgU291cmNlXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9jYXRhbG9nLmV4YW1wbGVcIixcbiAgZW5hYmxlZDogdHJ1ZSwgZ3JvdXA6IFwibm9ybWFsXCIsIHByaW9yaXR5OiAxIH07XG5cbmFzeW5jIGZ1bmN0aW9uIGpzb24ocm91dGU6IFJvdXRlLCBib2R5OiB1bmtub3duLCBzdGF0dXMgPSAyMDApIHtcbiAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1cywgY29udGVudFR5cGU6IFwiYXBwbGljYXRpb24vanNvblwiLCBib2R5OiBKU09OLnN0cmluZ2lmeShib2R5KSB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja1dvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCxcbiAgdmlkZW9Ub2dldGhlcjogeyBlbmFibGVkOiBib29sZWFuOyBzY3JpcHRVcmw6IHN0cmluZyB8IG51bGw7IHNldHRpbmdVcmw6IHN0cmluZyB8IG51bGwgfVxuICAgID0gcnVudGltZS50aGlyZFBhcnR5U2NyaXB0cy52aWRlb1RvZ2V0aGVyLFxuICB2aWRlb1RvZ2V0aGVyVXNlckVuYWJsZWQgPSBmYWxzZSkge1xuICBhd2FpdCBjb250ZXh0LnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHVybCA9IG5ldyBVUkwocm91dGUucmVxdWVzdCgpLnVybCgpKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCB7XG4gICAgICAuLi5ydW50aW1lLFxuICAgICAgdGhpcmRQYXJ0eVNjcmlwdHM6IHsgdmlkZW9Ub2dldGhlciB9LFxuICAgIH0pO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9hdXRoL3Nlc3Npb25cIikgcmV0dXJuIGpzb24ocm91dGUsIHsgYXV0aGVudGljYXRlZDogdHJ1ZSwgc2Vzc2lvbjoge1xuICAgICAgYWNjb3VudElkOiBcImRlc2t0b3AtYWNjb3VudFwiLCBwcm9maWxlSWQ6IFwiZGVza3RvcC1hY2NvdW50XCIsIHVzZXJuYW1lOiBcInZpZXdlclwiLCBuYW1lOiBcIlZpZXdlclwiLFxuICAgICAgcm9sZTogXCJ2aWV3ZXJcIiwgY3VzdG9tUGVybWlzc2lvbnM6IFtdLCBtb2RlOiBcIm1hbmFnZWRcIixcbiAgICB9IH0pO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL2NvbmZpZ1wiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBraW5kOiBcImNvbmZpZ1wiLCB2ZXJzaW9uOiAxLCB1cGRhdGVkQXQ6IDEsXG4gICAgICBwYXlsb2FkOiB7IGZpZWxkczogdmlkZW9Ub2dldGhlclVzZXJFbmFibGVkID8geyB2aWRlb1RvZ2V0aGVyRW5hYmxlZDogeyB2YWx1ZTogdHJ1ZSwgdXBkYXRlZEF0OiAxIH0gfSA6IHt9LFxuICAgICAgICBzb3VyY2VzOiBbc291cmNlXSwgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvc3luY1wiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBraW5kOiBcImxpYnJhcnlcIiwgdmVyc2lvbjogMSwgdXBkYXRlZEF0OiAxLFxuICAgICAgcGF5bG9hZDogeyBoaXN0b3J5OiBbXSwgZmF2b3JpdGVzOiBbXSwgdG9tYnN0b25lczogW10gfSB9KTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvZGV0YWlsXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGRhdGE6IHtcbiAgICAgIHZvZF9pZDogXCJkZXNrdG9wLW1vdmllXCIsIHZvZF9uYW1lOiBcIuahjOmdouaSreaUvuWZqFwiLCBzb3VyY2U6IHNvdXJjZS5pZCwgdm9kX3BpYzogXCIvcGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLFxuICAgICAgdm9kX2NvbnRlbnQ6IFwi5qGM6Z2i5pKt5pS+5Zmo5o6n5Yi25bGC5Zu65a6a5rWL6K+V44CCXCIsIGVwaXNvZGVzOiBbeyBuYW1lOiBcIuesrCAxIOmbhlwiLCBpbmRleDogMCwgdXJsOiBcImh0dHBzOi8vbWVkaWEuZXhhbXBsZS92aWRlby5tcDRcIiB9XSxcbiAgICB9IH0pO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9wcm94eVwiKSByZXR1cm4gcm91dGUuZnVsZmlsbCh7IHN0YXR1czogMjA2LCBjb250ZW50VHlwZTogXCJ2aWRlby9tcDRcIiwgYm9keTogXCJ0ZXN0XCIgfSk7XG4gICAgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2soY29udGV4dDogQnJvd3NlckNvbnRleHQsIHN1cHByZXNzRXJyb3JzID0gdHJ1ZSkge1xuICBhd2FpdCBjb250ZXh0LmFkZEluaXRTY3JpcHQoKHNob3VsZFN1cHByZXNzRXJyb3JzKSA9PiB7XG4gICAgdHlwZSBNZWRpYVN0YXRlID0geyBwYXVzZWQ6IGJvb2xlYW47IGN1cnJlbnRUaW1lOiBudW1iZXI7IHZvbHVtZTogbnVtYmVyOyBtdXRlZDogYm9vbGVhbjsgcGxheWJhY2tSYXRlOiBudW1iZXI7IHNyYzogc3RyaW5nIH07XG4gICAgY29uc3Qgc3RhdGVzID0gbmV3IFdlYWtNYXA8SFRNTE1lZGlhRWxlbWVudCwgTWVkaWFTdGF0ZT4oKTtcbiAgICBsZXQgdmlydHVhbER1cmF0aW9uID0gMDtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkod2luZG93LCBcIl9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb25cIiwgeyB2YWx1ZTogKHZhbHVlOiBudW1iZXIpID0+IHsgdmlydHVhbER1cmF0aW9uID0gdmFsdWU7IH0gfSk7XG4gICAgY29uc3QgYWRkRXZlbnRMaXN0ZW5lciA9IEhUTUxNZWRpYUVsZW1lbnQucHJvdG90eXBlLmFkZEV2ZW50TGlzdGVuZXI7XG4gICAgSFRNTE1lZGlhRWxlbWVudC5wcm90b3R5cGUuYWRkRXZlbnRMaXN0ZW5lciA9IGZ1bmN0aW9uIGFkZFZpcnR1YWxNZWRpYUxpc3RlbmVyKHRoaXM6IEhUTUxNZWRpYUVsZW1lbnQsIHR5cGU6IHN0cmluZyxcbiAgICAgIGxpc3RlbmVyOiBFdmVudExpc3RlbmVyT3JFdmVudExpc3RlbmVyT2JqZWN0LCBvcHRpb25zPzogYm9vbGVhbiB8IEFkZEV2ZW50TGlzdGVuZXJPcHRpb25zKSB7XG4gICAgICBpZiAoc2hvdWxkU3VwcHJlc3NFcnJvcnMgJiYgdHlwZSA9PT0gXCJlcnJvclwiKSByZXR1cm47XG4gICAgICByZXR1cm4gYWRkRXZlbnRMaXN0ZW5lci5jYWxsKHRoaXMsIHR5cGUsIGxpc3RlbmVyIGFzIEV2ZW50TGlzdGVuZXIsIG9wdGlvbnMpO1xuICAgIH0gYXMgdHlwZW9mIEhUTUxNZWRpYUVsZW1lbnQucHJvdG90eXBlLmFkZEV2ZW50TGlzdGVuZXI7XG4gICAgY29uc3Qgc3RhdGUgPSAobWVkaWE6IEhUTUxNZWRpYUVsZW1lbnQpID0+IHtcbiAgICAgIGxldCB2YWx1ZSA9IHN0YXRlcy5nZXQobWVkaWEpO1xuICAgICAgaWYgKCF2YWx1ZSkgeyB2YWx1ZSA9IHsgcGF1c2VkOiB0cnVlLCBjdXJyZW50VGltZTogMCwgdm9sdW1lOiAxLCBtdXRlZDogZmFsc2UsIHBsYXliYWNrUmF0ZTogMSwgc3JjOiBcIlwiIH07IHN0YXRlcy5zZXQobWVkaWEsIHZhbHVlKTsgfVxuICAgICAgcmV0dXJuIHZhbHVlO1xuICAgIH07XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXMoSFRNTE1lZGlhRWxlbWVudC5wcm90b3R5cGUsIHtcbiAgICAgIHBhdXNlZDogeyBjb25maWd1cmFibGU6IHRydWUsIGdldCgpIHsgcmV0dXJuIHN0YXRlKHRoaXMgYXMgSFRNTE1lZGlhRWxlbWVudCkucGF1c2VkOyB9IH0sXG4gICAgICBkdXJhdGlvbjogeyBjb25maWd1cmFibGU6IHRydWUsIGdldCgpIHsgcmV0dXJuIHZpcnR1YWxEdXJhdGlvbjsgfSB9LFxuICAgICAgY3VycmVudFRpbWU6IHsgY29uZmlndXJhYmxlOiB0cnVlLCBnZXQoKSB7IHJldHVybiBzdGF0ZSh0aGlzIGFzIEhUTUxNZWRpYUVsZW1lbnQpLmN1cnJlbnRUaW1lOyB9LCBzZXQodmFsdWU6IG51bWJlcikge1xuICAgICAgICBzdGF0ZSh0aGlzIGFzIEhUTUxNZWRpYUVsZW1lbnQpLmN1cnJlbnRUaW1lID0gdmFsdWU7IHRoaXMuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJ0aW1ldXBkYXRlXCIpKTtcbiAgICAgIH0gfSxcbiAgICAgIHZvbHVtZTogeyBjb25maWd1cmFibGU6IHRydWUsIGdldCgpIHsgcmV0dXJuIHN0YXRlKHRoaXMgYXMgSFRNTE1lZGlhRWxlbWVudCkudm9sdW1lOyB9LCBzZXQodmFsdWU6IG51bWJlcikge1xuICAgICAgICBzdGF0ZSh0aGlzIGFzIEhUTUxNZWRpYUVsZW1lbnQpLnZvbHVtZSA9IHZhbHVlOyB0aGlzLmRpc3BhdGNoRXZlbnQobmV3IEV2ZW50KFwidm9sdW1lY2hhbmdlXCIpKTtcbiAgICAgIH0gfSxcbiAgICAgIG11dGVkOiB7IGNvbmZpZ3VyYWJsZTogdHJ1ZSwgZ2V0KCkgeyByZXR1cm4gc3RhdGUodGhpcyBhcyBIVE1MTWVkaWFFbGVtZW50KS5tdXRlZDsgfSwgc2V0KHZhbHVlOiBib29sZWFuKSB7XG4gICAgICAgIHN0YXRlKHRoaXMgYXMgSFRNTE1lZGlhRWxlbWVudCkubXV0ZWQgPSB2YWx1ZTsgdGhpcy5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcInZvbHVtZWNoYW5nZVwiKSk7XG4gICAgICB9IH0sXG4gICAgICBwbGF5YmFja1JhdGU6IHsgY29uZmlndXJhYmxlOiB0cnVlLCBnZXQoKSB7IHJldHVybiBzdGF0ZSh0aGlzIGFzIEhUTUxNZWRpYUVsZW1lbnQpLnBsYXliYWNrUmF0ZTsgfSwgc2V0KHZhbHVlOiBudW1iZXIpIHtcbiAgICAgICAgc3RhdGUodGhpcyBhcyBIVE1MTWVkaWFFbGVtZW50KS5wbGF5YmFja1JhdGUgPSB2YWx1ZTsgdGhpcy5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcInJhdGVjaGFuZ2VcIikpO1xuICAgICAgfSB9LFxuICAgICAgc3JjOiB7IGNvbmZpZ3VyYWJsZTogdHJ1ZSwgZ2V0KCkgeyByZXR1cm4gc3RhdGUodGhpcyBhcyBIVE1MTWVkaWFFbGVtZW50KS5zcmM7IH0sIHNldCh2YWx1ZTogc3RyaW5nKSB7XG4gICAgICAgIHN0YXRlKHRoaXMgYXMgSFRNTE1lZGlhRWxlbWVudCkuc3JjID0gdmFsdWU7XG4gICAgICB9IH0sXG4gICAgfSk7XG4gICAgSFRNTE1lZGlhRWxlbWVudC5wcm90b3R5cGUubG9hZCA9IGZ1bmN0aW9uIGxvYWQoKSB7XG4gICAgICBxdWV1ZU1pY3JvdGFzaygoKSA9PiB7XG4gICAgICAgIHRoaXMuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJkdXJhdGlvbmNoYW5nZVwiKSk7XG4gICAgICAgIHRoaXMuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJsb2FkZWRtZXRhZGF0YVwiKSk7XG4gICAgICAgIHRoaXMuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJjYW5wbGF5XCIpKTtcbiAgICAgIH0pO1xuICAgIH07XG4gICAgSFRNTE1lZGlhRWxlbWVudC5wcm90b3R5cGUucGxheSA9IGZ1bmN0aW9uIHBsYXkoKSB7XG4gICAgICBzdGF0ZSh0aGlzKS5wYXVzZWQgPSBmYWxzZTsgdGhpcy5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcInBsYXlcIikpOyByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKCk7XG4gICAgfTtcbiAgICBIVE1MTWVkaWFFbGVtZW50LnByb3RvdHlwZS5wYXVzZSA9IGZ1bmN0aW9uIHBhdXNlKCkge1xuICAgICAgaWYgKHN0YXRlKHRoaXMpLnBhdXNlZCkgcmV0dXJuO1xuICAgICAgc3RhdGUodGhpcykucGF1c2VkID0gdHJ1ZTsgdGhpcy5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcInBhdXNlXCIpKTtcbiAgICB9O1xuICB9LCBzdXBwcmVzc0Vycm9ycyk7XG59XG5cbmludGVyZmFjZSBEZXZpY2VDYXBhYmlsaXRpZXMge1xuICBzdGFuZGFyZFBpUD86IGJvb2xlYW47XG4gIGFuZHJvaWRQaVA/OiBib29sZWFuO1xuICBjYXN0PzogYm9vbGVhbjtcbiAgc3lzdGVtRnVsbHNjcmVlbj86IGJvb2xlYW47XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGluc3RhbGxEZXZpY2VDYXBhYmlsaXRpZXMoY29udGV4dDogQnJvd3NlckNvbnRleHQsIGNhcGFiaWxpdGllczogRGV2aWNlQ2FwYWJpbGl0aWVzKSB7XG4gIGF3YWl0IGNvbnRleHQuYWRkSW5pdFNjcmlwdCgob3B0aW9ucykgPT4ge1xuICAgIGNvbnN0IGV2aWRlbmNlID0geyBvcmllbnRhdGlvbkxvY2tzOiAwLCBvcmllbnRhdGlvblVubG9ja3M6IDAsIG5hdGl2ZUZ1bGxzY3JlZW5SZXF1ZXN0czogMCxcbiAgICAgIHN0YW5kYXJkUGlQUmVxdWVzdHM6IDAsIGFuZHJvaWRQaVBSZXF1ZXN0czogMCwgY2FzdFNlc3Npb25SZXF1ZXN0czogMCwgY2FzdExvYWQ6IG51bGwgYXMgbnVsbCB8IHsgdXJsOiBzdHJpbmc7IGN1cnJlbnRUaW1lOiBudW1iZXIgfSB9O1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eSh3aW5kb3csIFwiX190MjNEZXZpY2VFdmlkZW5jZVwiLCB7IHZhbHVlOiBldmlkZW5jZSB9KTtcblxuICAgIGNvbnN0IG9yaWVudGF0aW9uID0gc2NyZWVuLm9yaWVudGF0aW9uIGFzIFNjcmVlbk9yaWVudGF0aW9uICYgeyBsb2NrPzogKCkgPT4gUHJvbWlzZTx2b2lkPjsgdW5sb2NrPzogKCkgPT4gdm9pZCB9O1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShvcmllbnRhdGlvbiwgXCJsb2NrXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZTogYXN5bmMgKCkgPT4geyBldmlkZW5jZS5vcmllbnRhdGlvbkxvY2tzICs9IDE7IH0gfSk7XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KG9yaWVudGF0aW9uLCBcInVubG9ja1wiLCB7IGNvbmZpZ3VyYWJsZTogdHJ1ZSwgdmFsdWU6ICgpID0+IHsgZXZpZGVuY2Uub3JpZW50YXRpb25VbmxvY2tzICs9IDE7IH0gfSk7XG5cbiAgICBjb25zdCBmdWxsc2NyZWVuU3RhdGU6IHsgZWxlbWVudDogRWxlbWVudCB8IG51bGwgfSA9IHsgZWxlbWVudDogbnVsbCB9O1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShkb2N1bWVudCwgXCJmdWxsc2NyZWVuRW5hYmxlZFwiLCB7IGNvbmZpZ3VyYWJsZTogdHJ1ZSwgZ2V0OiAoKSA9PiBCb29sZWFuKG9wdGlvbnMuc3lzdGVtRnVsbHNjcmVlbikgfSk7XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KGRvY3VtZW50LCBcImZ1bGxzY3JlZW5FbGVtZW50XCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCBnZXQ6ICgpID0+IGZ1bGxzY3JlZW5TdGF0ZS5lbGVtZW50IH0pO1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShIVE1MRWxlbWVudC5wcm90b3R5cGUsIFwicmVxdWVzdEZ1bGxzY3JlZW5cIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiBvcHRpb25zLnN5c3RlbUZ1bGxzY3JlZW5cbiAgICAgID8gZnVuY3Rpb24gcmVxdWVzdEZ1bGxzY3JlZW4odGhpczogSFRNTEVsZW1lbnQpIHtcbiAgICAgICAgZXZpZGVuY2UubmF0aXZlRnVsbHNjcmVlblJlcXVlc3RzICs9IDE7XG4gICAgICAgIGZ1bGxzY3JlZW5TdGF0ZS5lbGVtZW50ID0gdGhpcztcbiAgICAgICAgZG9jdW1lbnQuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJmdWxsc2NyZWVuY2hhbmdlXCIpKTtcbiAgICAgICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSgpO1xuICAgICAgfSA6IHVuZGVmaW5lZCB9KTtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoZG9jdW1lbnQsIFwiZXhpdEZ1bGxzY3JlZW5cIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiBhc3luYyAoKSA9PiB7XG4gICAgICBmdWxsc2NyZWVuU3RhdGUuZWxlbWVudCA9IG51bGw7XG4gICAgICBkb2N1bWVudC5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcImZ1bGxzY3JlZW5jaGFuZ2VcIikpO1xuICAgIH0gfSk7XG5cbiAgICBjb25zdCBwaXBTdGF0ZTogeyBlbGVtZW50OiBFbGVtZW50IHwgbnVsbCB9ID0geyBlbGVtZW50OiBudWxsIH07XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KGRvY3VtZW50LCBcInBpY3R1cmVJblBpY3R1cmVFbmFibGVkXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCBnZXQ6ICgpID0+IEJvb2xlYW4ob3B0aW9ucy5zdGFuZGFyZFBpUCkgfSk7XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KGRvY3VtZW50LCBcInBpY3R1cmVJblBpY3R1cmVFbGVtZW50XCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCBnZXQ6ICgpID0+IHBpcFN0YXRlLmVsZW1lbnQgfSk7XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KEhUTUxWaWRlb0VsZW1lbnQucHJvdG90eXBlLCBcInJlcXVlc3RQaWN0dXJlSW5QaWN0dXJlXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZTogb3B0aW9ucy5zdGFuZGFyZFBpUFxuICAgICAgPyBmdW5jdGlvbiByZXF1ZXN0UGljdHVyZUluUGljdHVyZSh0aGlzOiBIVE1MVmlkZW9FbGVtZW50KSB7XG4gICAgICAgIGV2aWRlbmNlLnN0YW5kYXJkUGlQUmVxdWVzdHMgKz0gMTtcbiAgICAgICAgcGlwU3RhdGUuZWxlbWVudCA9IHRoaXM7XG4gICAgICAgIHRoaXMuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJlbnRlcnBpY3R1cmVpbnBpY3R1cmVcIikpO1xuICAgICAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKHt9KTtcbiAgICAgIH0gOiB1bmRlZmluZWQgfSk7XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KGRvY3VtZW50LCBcImV4aXRQaWN0dXJlSW5QaWN0dXJlXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZTogYXN5bmMgKCkgPT4ge1xuICAgICAgcGlwU3RhdGUuZWxlbWVudD8uZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJsZWF2ZXBpY3R1cmVpbnBpY3R1cmVcIikpO1xuICAgICAgcGlwU3RhdGUuZWxlbWVudCA9IG51bGw7XG4gICAgfSB9KTtcblxuICAgIGlmIChvcHRpb25zLmFuZHJvaWRQaVApIHtcbiAgICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eSh3aW5kb3csIFwiVVhVVmlkZW9BbmRyb2lkXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZToge1xuICAgICAgICBpc1BpY3R1cmVJblBpY3R1cmVTdXBwb3J0ZWQ6ICgpID0+IHRydWUsXG4gICAgICAgIGVudGVyUGljdHVyZUluUGljdHVyZTogKCkgPT4geyBldmlkZW5jZS5hbmRyb2lkUGlQUmVxdWVzdHMgKz0gMTsgcmV0dXJuIHRydWU7IH0sXG4gICAgICB9IH0pO1xuICAgIH1cblxuICAgIGlmIChvcHRpb25zLmNhc3QpIHtcbiAgICAgIGNsYXNzIE1lZGlhSW5mbyB7XG4gICAgICAgIGNvbnN0cnVjdG9yKHB1YmxpYyBjb250ZW50SWQ6IHN0cmluZywgcHVibGljIGNvbnRlbnRUeXBlOiBzdHJpbmcpIHt9XG4gICAgICB9XG4gICAgICBjbGFzcyBMb2FkUmVxdWVzdCB7XG4gICAgICAgIGN1cnJlbnRUaW1lID0gMDtcbiAgICAgICAgY29uc3RydWN0b3IocHVibGljIG1lZGlhOiBNZWRpYUluZm8pIHt9XG4gICAgICB9XG4gICAgICBjb25zdCBzZXNzaW9uID0geyBsb2FkTWVkaWE6IGFzeW5jIChyZXF1ZXN0OiBMb2FkUmVxdWVzdCkgPT4ge1xuICAgICAgICBldmlkZW5jZS5jYXN0TG9hZCA9IHsgdXJsOiByZXF1ZXN0Lm1lZGlhLmNvbnRlbnRJZCwgY3VycmVudFRpbWU6IHJlcXVlc3QuY3VycmVudFRpbWUgfTtcbiAgICAgIH0gfTtcbiAgICAgIGNvbnN0IGNhc3RDb250ZXh0ID0ge1xuICAgICAgICBzZXRPcHRpb25zOiAoKSA9PiB1bmRlZmluZWQsXG4gICAgICAgIHJlcXVlc3RTZXNzaW9uOiBhc3luYyAoKSA9PiB7IGV2aWRlbmNlLmNhc3RTZXNzaW9uUmVxdWVzdHMgKz0gMTsgfSxcbiAgICAgICAgZ2V0Q3VycmVudFNlc3Npb246ICgpID0+IHNlc3Npb24sXG4gICAgICB9O1xuICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHdpbmRvdywgXCJjYXN0XCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZTogeyBmcmFtZXdvcms6IHsgQ2FzdENvbnRleHQ6IHsgZ2V0SW5zdGFuY2U6ICgpID0+IGNhc3RDb250ZXh0IH0gfSB9IH0pO1xuICAgICAgY29uc3QgY2hyb21lT2JqZWN0ID0gKHdpbmRvdyBhcyBXaW5kb3cgJiB7IGNocm9tZT86IFJlY29yZDxzdHJpbmcsIHVua25vd24+IH0pLmNocm9tZSA/PyB7fTtcbiAgICAgIGNocm9tZU9iamVjdC5jYXN0ID0geyBtZWRpYTogeyBERUZBVUxUX01FRElBX1JFQ0VJVkVSX0FQUF9JRDogXCJtb2NrLXJlY2VpdmVyXCIsIE1lZGlhSW5mbywgTG9hZFJlcXVlc3QgfSxcbiAgICAgICAgQXV0b0pvaW5Qb2xpY3k6IHsgT1JJR0lOX1NDT1BFRDogXCJvcmlnaW5fc2NvcGVkXCIgfSB9O1xuICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHdpbmRvdywgXCJjaHJvbWVcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiBjaHJvbWVPYmplY3QgfSk7XG4gICAgfVxuICB9LCBjYXBhYmlsaXRpZXMpO1xufVxuXG5hc3luYyBmdW5jdGlvbiByZWFkRGV2aWNlRXZpZGVuY2UocGFnZTogaW1wb3J0KFwiQHBsYXl3cmlnaHQvdGVzdFwiKS5QYWdlKSB7XG4gIHJldHVybiBwYWdlLmV2YWx1YXRlKCgpID0+ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fdDIzRGV2aWNlRXZpZGVuY2U6IHtcbiAgICBvcmllbnRhdGlvbkxvY2tzOiBudW1iZXI7IG9yaWVudGF0aW9uVW5sb2NrczogbnVtYmVyOyBuYXRpdmVGdWxsc2NyZWVuUmVxdWVzdHM6IG51bWJlcjtcbiAgICBzdGFuZGFyZFBpUFJlcXVlc3RzOiBudW1iZXI7IGFuZHJvaWRQaVBSZXF1ZXN0czogbnVtYmVyOyBjYXN0U2Vzc2lvblJlcXVlc3RzOiBudW1iZXI7XG4gICAgY2FzdExvYWQ6IG51bGwgfCB7IHVybDogc3RyaW5nOyBjdXJyZW50VGltZTogbnVtYmVyIH07XG4gIH0gfSkuX190MjNEZXZpY2VFdmlkZW5jZSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGRpc3BhdGNoVG91Y2hFbmQocGFnZTogaW1wb3J0KFwiQHBsYXl3cmlnaHQvdGVzdFwiKS5QYWdlLCBzaWRlOiBcImxlZnRcIiB8IFwicmlnaHRcIikge1xuICBhd2FpdCBwYWdlLmxvY2F0b3IoXCJ2aWRlb1wiKS5ldmFsdWF0ZSgodmlkZW8sIHNlbGVjdGVkU2lkZSkgPT4ge1xuICAgIGNvbnN0IHJlY3QgPSB2aWRlby5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCBldmVudCA9IG5ldyBFdmVudChcInRvdWNoZW5kXCIsIHsgYnViYmxlczogdHJ1ZSwgY2FuY2VsYWJsZTogdHJ1ZSB9KTtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoZXZlbnQsIFwiY2hhbmdlZFRvdWNoZXNcIiwgeyB2YWx1ZTogW3sgY2xpZW50WDogcmVjdC5sZWZ0ICsgcmVjdC53aWR0aCAqIChzZWxlY3RlZFNpZGUgPT09IFwibGVmdFwiID8gMC4yNSA6IDAuNzUpIH1dIH0pO1xuICAgIHZpZGVvLmRpc3BhdGNoRXZlbnQoZXZlbnQpO1xuICB9LCBzaWRlKTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gaW5zdGFsbFBsYXliYWNrTGlmZWN5Y2xlU3RhdGUoY29udGV4dDogQnJvd3NlckNvbnRleHQpIHtcbiAgYXdhaXQgY29udGV4dC5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICBsZXQgcGxheWJhY2tOb3cgPSAxMDBfMDAwO1xuICAgIERhdGUubm93ID0gKCkgPT4gcGxheWJhY2tOb3c7XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHdpbmRvdywgXCJfX2FkdmFuY2VQbGF5YmFja05vd1wiLCB7IHZhbHVlOiAobWlsbGlzZWNvbmRzOiBudW1iZXIpID0+IHsgcGxheWJhY2tOb3cgKz0gbWlsbGlzZWNvbmRzOyB9IH0pO1xuICAgIHNlc3Npb25TdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LWdyb3VwZWQtc291cmNlczp2MTp0MjQtc291cmNlc1wiLCBKU09OLnN0cmluZ2lmeSh7IHN0b3JlZEF0OiBwbGF5YmFja05vdywgZGF0YTogW1xuICAgICAgeyBpZDogXCJtb3ZpZS1hXCIsIHNvdXJjZTogXCJzb3VyY2UtYVwiLCBzb3VyY2VOYW1lOiBcIlNvdXJjZSBBXCIsIGxhdGVuY3k6IDEwMCB9LFxuICAgICAgeyBpZDogXCJtb3ZpZS1iXCIsIHNvdXJjZTogXCJzb3VyY2UtYlwiLCBzb3VyY2VOYW1lOiBcIlNvdXJjZSBCXCIsIGxhdGVuY3k6IDIwIH0sXG4gICAgICB7IGlkOiBcIm1vdmllLWNcIiwgc291cmNlOiBcInNvdXJjZS1jXCIsIHNvdXJjZU5hbWU6IFwiU291cmNlIENcIiwgbGF0ZW5jeTogNTAgfSxcbiAgICBdIH0pKTtcbiAgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tQbGF5YmFja0xpZmVjeWNsZVdvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCwgcHJveHlNb2RlOiBcIm5vbmVcIiB8IFwicmV0cnlcIiB8IFwiYWx3YXlzXCIgPSBcInJldHJ5XCIpIHtcbiAgY29uc3QgbGlmZWN5Y2xlU291cmNlcyA9IFtcbiAgICB7IGlkOiBcInNvdXJjZS1hXCIsIHVwZGF0ZWRBdDogMSwgbmFtZTogXCJTb3VyY2UgQVwiLCBiYXNlVXJsOiBcImh0dHBzOi8vYS5leGFtcGxlXCIsIGVuYWJsZWQ6IHRydWUsIGdyb3VwOiBcIm5vcm1hbFwiLCBwcmlvcml0eTogMSB9LFxuICAgIHsgaWQ6IFwic291cmNlLWJcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIlNvdXJjZSBCXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9iLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSwgZ3JvdXA6IFwibm9ybWFsXCIsIHByaW9yaXR5OiAyIH0sXG4gICAgeyBpZDogXCJzb3VyY2UtY1wiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiU291cmNlIENcIiwgYmFzZVVybDogXCJodHRwczovL2MuZXhhbXBsZVwiLCBlbmFibGVkOiB0cnVlLCBncm91cDogXCJub3JtYWxcIiwgcHJpb3JpdHk6IDMgfSxcbiAgXTtcbiAgY29uc3QgZXZpZGVuY2UgPSB7IHN5bmNQb3N0czogMCwgZGV0YWlsU291cmNlczogW10gYXMgc3RyaW5nW10sIHBpbmdVcmxzOiBbXSBhcyBzdHJpbmdbXSwgcHJvYmVCYXRjaGVzOiBbXSBhcyBzdHJpbmdbXVtdIH07XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgdXJsID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHJ1bnRpbWUpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9hdXRoL3Nlc3Npb25cIikgcmV0dXJuIGpzb24ocm91dGUsIHsgYXV0aGVudGljYXRlZDogdHJ1ZSwgc2Vzc2lvbjoge1xuICAgICAgYWNjb3VudElkOiBcImxpZmVjeWNsZS1hY2NvdW50XCIsIHByb2ZpbGVJZDogXCJsaWZlY3ljbGUtYWNjb3VudFwiLCB1c2VybmFtZTogXCJ2aWV3ZXJcIiwgbmFtZTogXCJWaWV3ZXJcIixcbiAgICAgIHJvbGU6IFwidmlld2VyXCIsIGN1c3RvbVBlcm1pc3Npb25zOiBbXSwgbW9kZTogXCJtYW5hZ2VkXCIsXG4gICAgfSB9KTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvdXNlci9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogMSwgdXBkYXRlZEF0OiAxLFxuICAgICAgcGF5bG9hZDogeyBmaWVsZHM6IHsgcHJveHlNb2RlOiB7IHZhbHVlOiBwcm94eU1vZGUsIHVwZGF0ZWRBdDogMSB9LCBzaG93TW9kZUluZGljYXRvcjogeyB2YWx1ZTogdHJ1ZSwgdXBkYXRlZEF0OiAxIH0gfSxcbiAgICAgICAgc291cmNlczogbGlmZWN5Y2xlU291cmNlcywgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvc3luY1wiICYmIHJvdXRlLnJlcXVlc3QoKS5tZXRob2QoKSA9PT0gXCJQT1NUXCIpIHtcbiAgICAgIGV2aWRlbmNlLnN5bmNQb3N0cyArPSAxO1xuICAgICAgY29uc3QgZG9jdW1lbnQgPSByb3V0ZS5yZXF1ZXN0KCkucG9zdERhdGFKU09OKCkgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyAuLi5kb2N1bWVudCwgdmVyc2lvbjogTnVtYmVyKGRvY3VtZW50LnZlcnNpb24gfHwgMCkgKyAxLCB1cGRhdGVkQXQ6IERhdGUubm93KCkgfSk7XG4gICAgfVxuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICAgIHBheWxvYWQ6IHsgaGlzdG9yeTogW3sgaWQ6IFwic291cmNlLWE6bW92aWUtYVwiLCB1cGRhdGVkQXQ6IDUwXzAwMCwgdmlkZW9JZDogXCJtb3ZpZS1hXCIsIHRpdGxlOiBcIkxpZmVjeWNsZSBWaWRlb1wiLFxuICAgICAgICBzb3VyY2U6IFwic291cmNlLWFcIiwgZXBpc29kZUluZGV4OiAwLCBwbGF5YmFja1Bvc2l0aW9uOiA0MiwgZHVyYXRpb246IDEwMCwgbW9kZTogXCJzdGFuZGFyZFwiIH1dLCBmYXZvcml0ZXM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0pO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9waW5nXCIpIHtcbiAgICAgIGNvbnN0IGJvZHkgPSByb3V0ZS5yZXF1ZXN0KCkucG9zdERhdGFKU09OKCkgYXMgeyB1cmw/OiBzdHJpbmcgfTtcbiAgICAgIGNvbnN0IHRhcmdldCA9IGJvZHkudXJsIHx8IFwiXCI7XG4gICAgICBldmlkZW5jZS5waW5nVXJscy5wdXNoKHRhcmdldCk7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBzdWNjZXNzOiB0cnVlLCBsYXRlbmN5OiB0YXJnZXQuaW5jbHVkZXMoXCJiLmV4YW1wbGVcIikgPyAyMCA6IHRhcmdldC5pbmNsdWRlcyhcImMuZXhhbXBsZVwiKSA/IDUwIDogMTAwIH0pO1xuICAgIH1cbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvcHJvYmUtcmVzb2x1dGlvblwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcm91dGUucmVxdWVzdCgpLnBvc3REYXRhSlNPTigpIGFzIHsgdmlkZW9zPzogQXJyYXk8eyBpZDogc3RyaW5nOyBzb3VyY2U6IHN0cmluZyB9PiB9O1xuICAgICAgY29uc3QgdmlkZW9zID0gYm9keS52aWRlb3MgfHwgW107XG4gICAgICBldmlkZW5jZS5wcm9iZUJhdGNoZXMucHVzaCh2aWRlb3MubWFwKCh7IHNvdXJjZSB9KSA9PiBzb3VyY2UpKTtcbiAgICAgIGNvbnN0IGxhYmVsczogUmVjb3JkPHN0cmluZywgeyB3aWR0aDogbnVtYmVyOyBoZWlnaHQ6IG51bWJlcjsgbGFiZWw6IHN0cmluZyB9PiA9IHtcbiAgICAgICAgXCJzb3VyY2UtYVwiOiB7IHdpZHRoOiAxOTIwLCBoZWlnaHQ6IDEwODAsIGxhYmVsOiBcIjEwODBQXCIgfSxcbiAgICAgICAgXCJzb3VyY2UtYlwiOiB7IHdpZHRoOiAxMjgwLCBoZWlnaHQ6IDcyMCwgbGFiZWw6IFwiNzIwUFwiIH0sXG4gICAgICAgIFwic291cmNlLWNcIjogeyB3aWR0aDogMzg0MCwgaGVpZ2h0OiAyMTYwLCBsYWJlbDogXCI0S1wiIH0sXG4gICAgICB9O1xuICAgICAgY29uc3QgZXZlbnRzID0gW1wiZGF0YToge1xcXCJ0eXBlXFxcIjpcXFwic3RhcnRcXFwiLFxcXCJjYXBhYmlsaXR5XFxcIjp7XFxcInByb2ZpbGVcXFwiOlxcXCJmcmVlXFxcIixcXFwibGltaXRzXFxcIjp7fX19XFxuXFxuXCIsXG4gICAgICAgIC4uLnZpZGVvcy5tYXAoKHsgaWQsIHNvdXJjZSB9KSA9PiBgZGF0YTogJHtKU09OLnN0cmluZ2lmeSh7IGlkLCBzb3VyY2UsIHJlc29sdXRpb246IGxhYmVsc1tzb3VyY2VdIH0pfVxcblxcbmApLCBcImRhdGE6IHtcXFwiZG9uZVxcXCI6dHJ1ZX1cXG5cXG5cIl07XG4gICAgICByZXR1cm4gcm91dGUuZnVsZmlsbCh7IHN0YXR1czogMjAwLCBjb250ZW50VHlwZTogXCJ0ZXh0L2V2ZW50LXN0cmVhbVwiLCBib2R5OiBldmVudHMuam9pbihcIlwiKSB9KTtcbiAgICB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2RldGFpbFwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcm91dGUucmVxdWVzdCgpLnBvc3REYXRhSlNPTigpIGFzIHsgc291cmNlPzogeyBpZD86IHN0cmluZyB9IH07XG4gICAgICBjb25zdCBzb3VyY2VJZCA9IGJvZHkuc291cmNlPy5pZCB8fCBcInNvdXJjZS1hXCI7XG4gICAgICBldmlkZW5jZS5kZXRhaWxTb3VyY2VzLnB1c2goc291cmNlSWQpO1xuICAgICAgY29uc3Qgc3VmZml4ID0gc291cmNlSWQuYXQoLTEpIHx8IFwiYVwiO1xuICAgICAgcmV0dXJuIGpzb24ocm91dGUsIHsgZGF0YTogeyB2b2RfaWQ6IGBtb3ZpZS0ke3N1ZmZpeH1gLCB2b2RfbmFtZTogXCJMaWZlY3ljbGUgVmlkZW9cIiwgc291cmNlOiBzb3VyY2VJZCxcbiAgICAgICAgdm9kX3BpYzogXCIvcGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLCB2b2RfY29udGVudDogXCJMaWZlY3ljbGUgZml4dHVyZVwiLFxuICAgICAgICBlcGlzb2RlczogW3sgbmFtZTogXCJFcGlzb2RlIDFcIiwgaW5kZXg6IDAsIHVybDogYGh0dHBzOi8vbWVkaWEtJHtzdWZmaXh9LmV4YW1wbGUvdmlkZW8ubXA0YCB9XSB9IH0pO1xuICAgIH1cbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvcHJveHlcIikgcmV0dXJuIHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IDIwNiwgY29udGVudFR5cGU6IFwidmlkZW8vbXA0XCIsIGhlYWRlcnM6IHtcbiAgICAgIFwiQWNjZXB0LVJhbmdlc1wiOiBcImJ5dGVzXCIsIFwiQ29udGVudC1SYW5nZVwiOiBcImJ5dGVzIDAtMy80XCIsXG4gICAgfSwgYm9keTogXCJ0ZXN0XCIgfSk7XG4gICAgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gIH0pO1xuICByZXR1cm4gZXZpZGVuY2U7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGxvY2FsTGlicmFyeShwYWdlOiBpbXBvcnQoXCJAcGxheXdyaWdodC90ZXN0XCIpLlBhZ2UpIHtcbiAgcmV0dXJuIHBhZ2UuZXZhbHVhdGUoKCkgPT4ge1xuICAgIGZvciAobGV0IGluZGV4ID0gMDsgaW5kZXggPCBsb2NhbFN0b3JhZ2UubGVuZ3RoOyBpbmRleCArPSAxKSB7XG4gICAgICBjb25zdCByYXcgPSBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShsb2NhbFN0b3JhZ2Uua2V5KGluZGV4KSB8fCBcIlwiKTtcbiAgICAgIGlmICghcmF3KSBjb250aW51ZTtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHZhbHVlID0gSlNPTi5wYXJzZShyYXcpIGFzIHsga2luZD86IHN0cmluZzsgcmV2aXNpb24/OiBudW1iZXI7IHBheWxvYWQ/OiB7IGhpc3Rvcnk/OiB1bmtub3duW10gfSB9O1xuICAgICAgICBpZiAodmFsdWUua2luZCA9PT0gXCJsaWJyYXJ5XCIpIHJldHVybiB7IHJldmlzaW9uOiB2YWx1ZS5yZXZpc2lvbiB8fCAwLCBoaXN0b3J5OiB2YWx1ZS5wYXlsb2FkPy5oaXN0b3J5IHx8IFtdIH07XG4gICAgICB9IGNhdGNoIHsgLyogdW5yZWxhdGVkIHN0b3JhZ2UgKi8gfVxuICAgIH1cbiAgICByZXR1cm4geyByZXZpc2lvbjogLTEsIGhpc3Rvcnk6IFtdIH07XG4gIH0pO1xufVxuXG50ZXN0LmRlc2NyaWJlKFwiS1ZpZGVvIFQyMiBkZXNrdG9wIHBsYXllclwiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiwgY29sb3JTY2hlbWU6IFwiZGFya1wiLCB2aWV3cG9ydDogeyB3aWR0aDogMTQ0MCwgaGVpZ2h0OiA5MDAgfSB9KTtcblxuICB0ZXN0KFwiZHJpdmVzIGNvbnRyb2xzLCB2aXJ0dWFsIHRpbWUsIHNob3J0Y3V0cywgZGV0ZXJtaW5pc3RpYyBoaWRpbmcsIGFuZCByZWR1Y2VkIG1vdGlvblwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2socGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1kZXNrdG9wLW1vdmllJnNvdXJjZT1kZXNrdG9wLXNvdXJjZSZlcGlzb2RlPTBcIik7XG4gICAgY29uc3QgdmlkZW8gPSBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIik7XG4gICAgY29uc3QgcGxheWVyID0gcGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKTtcbiAgICBjb25zdCBvdmVybGF5ID0gcGFnZS5sb2NhdG9yKFwiLmRlc2t0b3AtcGxheWVyLW92ZXJsYXlcIik7XG4gICAgY29uc3QgYm90dG9tID0gcGFnZS5sb2NhdG9yKFwiLmRlc2t0b3AtcGxheWVyLWNvbnRyb2xzXCIpO1xuICAgIGF3YWl0IGV4cGVjdCh2aWRlbykubm90LnRvSGF2ZUF0dHJpYnV0ZShcImNvbnRyb2xzXCIpO1xuICAgIGF3YWl0IGV4cGVjdChib3R0b20uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL5cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWQjumAgCAxMCDnp5JcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWJjei/myAxMCDnp5JcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoYm90dG9tKS50b0NvbnRhaW5UZXh0KFwiMDowMCAvIDA6MDBcIik7XG4gICAgY29uc3QgYm90dG9tQm94ID0gYXdhaXQgYm90dG9tLmJvdW5kaW5nQm94KCk7XG4gICAgY29uc3QgcGxheWVyQm94ID0gYXdhaXQgcGxheWVyLmJvdW5kaW5nQm94KCk7XG4gICAgZXhwZWN0KGJvdHRvbUJveCkubm90LnRvQmVOdWxsKCk7XG4gICAgZXhwZWN0KHBsYXllckJveCkubm90LnRvQmVOdWxsKCk7XG4gICAgZXhwZWN0KGJvdHRvbUJveCEueSArIGJvdHRvbUJveCEuaGVpZ2h0KS50b0JlTGVzc1RoYW5PckVxdWFsKHBsYXllckJveCEueSArIHBsYXllckJveCEuaGVpZ2h0KTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb246ICh2YWx1ZTogbnVtYmVyKSA9PiB2b2lkIH0pLl9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb24oNjAwKTtcbiAgICAgIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoXCJ2aWRlb1wiKT8uZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJkdXJhdGlvbmNoYW5nZVwiKSk7XG4gICAgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGJvdHRvbSkudG9Db250YWluVGV4dChcIjA6MDAgLyAxMDowMFwiKTtcblxuICAgIGF3YWl0IGJvdHRvbS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUvlwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGJvdHRvbS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaaguWBnFwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaSreaUvui/m+W6plwiKS5maWxsKFwiMTIwXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSkpLnRvQmUoMTIwKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5YmN6L+bIDEwIOenklwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lKSkudG9CZSgxMzApO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlkI7pgIAgMTAg56eSXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB2aWRlby5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUpKS50b0JlKDEyMCk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+6YCf5bqmXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcIm1lbnVpdGVtcmFkaW9cIiwgeyBuYW1lOiBcIjEuNXhcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5wbGF5YmFja1JhdGUpKS50b0JlKDEuNSk7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiAoZG9jdW1lbnQuYWN0aXZlRWxlbWVudCBhcyBIVE1MRWxlbWVudCB8IG51bGwpPy5ibHVyKCkpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJtXCIpO1xuICAgIGF3YWl0IGV4cGVjdChib3R0b20uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlj5bmtojpnZnpn7NcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiQXJyb3dEb3duXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS52b2x1bWUpKS50b0JlQ2xvc2VUbygwLjksIDUpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJsXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSkpLnRvQmUoMTMwKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwialwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB2aWRlby5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUpKS50b0JlKDEyMCk7XG5cbiAgICBhd2FpdCBwYWdlLndhaXRGb3JUaW1lb3V0KDI1MCk7XG4gICAgYXdhaXQgcGFnZS5jbG9jay5pbnN0YWxsKCk7XG4gICAgY29uc3QgZnJlZXplQXQgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IERhdGUubm93KCkgKyAxMDApO1xuICAgIGF3YWl0IHBhZ2UuY2xvY2sucGF1c2VBdChmcmVlemVBdCk7XG4gICAgYXdhaXQgcGxheWVyLmV2YWx1YXRlKChlbGVtZW50KSA9PiB7XG4gICAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoZG9jdW1lbnQsIFwiZnVsbHNjcmVlbkVsZW1lbnRcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiBlbGVtZW50IH0pO1xuICAgICAgZG9jdW1lbnQuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJmdWxsc2NyZWVuY2hhbmdlXCIpKTtcbiAgICB9KTtcbiAgICBhd2FpdCBwbGF5ZXIuZGlzcGF0Y2hFdmVudChcInBvaW50ZXJtb3ZlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChvdmVybGF5KS50b0hhdmVDbGFzcygvaXMtdmlzaWJsZS8pO1xuICAgIGF3YWl0IHBhZ2UuY2xvY2suZmFzdEZvcndhcmQoMjk5OSk7XG4gICAgYXdhaXQgZXhwZWN0KG92ZXJsYXkpLnRvSGF2ZUNsYXNzKC9pcy12aXNpYmxlLyk7XG4gICAgYXdhaXQgcGFnZS5jbG9jay5mYXN0Rm9yd2FyZCgxKTtcbiAgICBhd2FpdCBleHBlY3Qob3ZlcmxheSkubm90LnRvSGF2ZUNsYXNzKC9pcy12aXNpYmxlLyk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikudG9IYXZlQ2xhc3MoL2lzLWN1cnNvci1oaWRkZW4vKTtcbiAgICBhd2FpdCBwbGF5ZXIuaG92ZXIoeyBwb3NpdGlvbjogeyB4OiAzMDEsIHk6IDE4MSB9IH0pO1xuICAgIGF3YWl0IGV4cGVjdChvdmVybGF5KS50b0hhdmVDbGFzcygvaXMtdmlzaWJsZS8pO1xuXG4gICAgYXdhaXQgcGFnZS5lbXVsYXRlTWVkaWEoeyByZWR1Y2VkTW90aW9uOiBcInJlZHVjZVwiIH0pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IG92ZXJsYXkuZXZhbHVhdGUoKGVsZW1lbnQpID0+IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkudHJhbnNpdGlvbkR1cmF0aW9uKSkudG9CZShcIjBzXCIpO1xuICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gKGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgYXMgSFRNTEVsZW1lbnQgfCBudWxsKT8uYmx1cigpKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwia1wiKTtcbiAgICBhd2FpdCBleHBlY3QoYm90dG9tLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+XCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgcGFnZS5jbG9jay5mYXN0Rm9yd2FyZCgzMDAwKTtcbiAgICBhd2FpdCBleHBlY3Qob3ZlcmxheSkudG9IYXZlQ2xhc3MoL2lzLXZpc2libGUvKTtcbiAgfSk7XG59KTtcblxudGVzdC5kZXNjcmliZShcIktWaWRlbyBUMjMgbW9iaWxlIGFuZCBkZXZpY2UgY29udHJvbHNcIiwgKCkgPT4ge1xuICB0ZXN0LnVzZSh7IGxvY2FsZTogXCJ6aC1DTlwiLCB0aW1lem9uZUlkOiBcIkFzaWEvVGFpcGVpXCIsIGNvbG9yU2NoZW1lOiBcImRhcmtcIiwgdmlld3BvcnQ6IHsgd2lkdGg6IDE0NDAsIGhlaWdodDogOTAwIH0gfSk7XG5cbiAgdGVzdChcImRyaXZlcyB0b3VjaCwgZnVsbHNjcmVlbiwgc3RhbmRhcmQgUGlQLCBDYXN0LCByZXNwb25zaXZlIGNhcHR1cmVzLCBhbmQgVFYgYXJyb3cgaXNvbGF0aW9uXCIsIGFzeW5jICh7IHBhZ2UgfSwgdGVzdEluZm8pID0+IHtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAzMjAsIGhlaWdodDogNzIwIH0pO1xuICAgIGF3YWl0IGluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayhwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgaW5zdGFsbERldmljZUNhcGFiaWxpdGllcyhwYWdlLmNvbnRleHQoKSwgeyBzdGFuZGFyZFBpUDogdHJ1ZSwgY2FzdDogdHJ1ZSwgc3lzdGVtRnVsbHNjcmVlbjogdHJ1ZSB9KTtcbiAgICBhd2FpdCBtb2NrV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9ZGVza3RvcC1tb3ZpZSZzb3VyY2U9ZGVza3RvcC1zb3VyY2UmZXBpc29kZT0wXCIpO1xuICAgIGNvbnN0IHZpZGVvID0gcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpO1xuICAgIGNvbnN0IHBsYXllciA9IHBhZ2UubG9jYXRvcihcIi5tZWRpYS1wbGF5ZXJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1pbnB1dC1tb2RlXCIsIFwidG91Y2hcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5kZXNrdG9wLXZvbHVtZS1jb250cm9sXCIpKS50b0JlSGlkZGVuKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5kZXNrdG9wLWR1cmF0aW9uXCIpKS50b0JlSGlkZGVuKCk7XG4gICAgYXdhaXQgdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IHsgKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUgPSAxMDA7IH0pO1xuICAgIGF3YWl0IGRpc3BhdGNoVG91Y2hFbmQocGFnZSwgXCJyaWdodFwiKTtcbiAgICBhd2FpdCBkaXNwYXRjaFRvdWNoRW5kKHBhZ2UsIFwicmlnaHRcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lKSkudG9CZSgxMTApO1xuICAgIGF3YWl0IGRpc3BhdGNoVG91Y2hFbmQocGFnZSwgXCJsZWZ0XCIpO1xuICAgIGF3YWl0IGRpc3BhdGNoVG91Y2hFbmQocGFnZSwgXCJsZWZ0XCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSkpLnRvQmUoMTAwKTtcblxuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDMyMCwgaGVpZ2h0OiAyNDAgfSk7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBzY3JvbGxUbygwLCBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsSGVpZ2h0KSk7XG4gICAgY29uc3QgYmFja1RvVG9wID0gcGFnZS5sb2NhdG9yKFwiLmJhY2stdG8tdG9wXCIpO1xuICAgIGF3YWl0IGV4cGVjdChiYWNrVG9Ub3ApLnRvSGF2ZUF0dHJpYnV0ZShcImFyaWEtbGFiZWxcIiwgXCLov5Tlm57pobbpg6hcIik7XG4gICAgYXdhaXQgZXhwZWN0KGJhY2tUb1RvcCkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS12aXNpYmxlXCIsIFwidHJ1ZVwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi572R6aG15YWo5bGPXCIgfSkuZm9jdXMoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRW50ZXJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikudG9IYXZlQ2xhc3MoL2lzLXdlYi1mdWxsc2NyZWVuLyk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImJvZHlcIikpLnRvSGF2ZUNsYXNzKC9wbGF5ZXItd2ViLWZ1bGxzY3JlZW4tb3Blbi8pO1xuICAgIGF3YWl0IGV4cGVjdChiYWNrVG9Ub3ApLnRvQmVIaWRkZW4oKTtcbiAgICBhd2FpdCBleHBlY3QoYmFja1RvVG9wKS50b0hhdmVBdHRyaWJ1dGUoXCJ0YWJpbmRleFwiLCBcIi0xXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCByZWFkRGV2aWNlRXZpZGVuY2UocGFnZSkpLm9yaWVudGF0aW9uTG9ja3MpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YCA5Ye6572R6aG15YWo5bGPXCIgfSkuZm9jdXMoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRW50ZXJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikubm90LnRvSGF2ZUNsYXNzKC9pcy13ZWItZnVsbHNjcmVlbi8pO1xuICAgIGF3YWl0IGV4cGVjdChiYWNrVG9Ub3ApLm5vdC50b0hhdmVBdHRyaWJ1dGUoXCJoaWRkZW5cIiwgXCJcIik7XG4gICAgYXdhaXQgZXhwZWN0KGJhY2tUb1RvcCkubm90LnRvSGF2ZUF0dHJpYnV0ZShcInRhYmluZGV4XCIsIFwiLTFcIik7XG5cbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAzMjAsIGhlaWdodDogNzIwIH0pO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLns7vnu5/lhajlsY9cIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtcGhhc2VcIiwgXCJyZWFkeVwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiYm9keVwiKSkubm90LnRvSGF2ZUNsYXNzKC9wbGF5ZXItd2ViLWZ1bGxzY3JlZW4tb3Blbi8pO1xuICAgIGF3YWl0IGV4cGVjdChiYWNrVG9Ub3ApLm5vdC50b0hhdmVBdHRyaWJ1dGUoXCJoaWRkZW5cIiwgXCJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLpgIDlh7rns7vnu5/lhajlsY9cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YCA5Ye657O757uf5YWo5bGPXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbChhc3luYyAoKSA9PiAoYXdhaXQgcmVhZERldmljZUV2aWRlbmNlKHBhZ2UpKS5uYXRpdmVGdWxsc2NyZWVuUmVxdWVzdHMpLnRvQmUoMSk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55S75Lit55S7XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbChhc3luYyAoKSA9PiAoYXdhaXQgcmVhZERldmljZUV2aWRlbmNlKHBhZ2UpKS5zdGFuZGFyZFBpUFJlcXVlc3RzKS50b0JlKDEpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmipXmlL5cIiB9KS5jbGljaygpO1xuICAgIGNvbnN0IGNhc3RFdmlkZW5jZSA9IGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCByZWFkRGV2aWNlRXZpZGVuY2UocGFnZSkpLmNhc3RMb2FkKS5ub3QudG9CZU51bGwoKTtcbiAgICB2b2lkIGNhc3RFdmlkZW5jZTtcbiAgICBjb25zdCBsb2FkZWQgPSAoYXdhaXQgcmVhZERldmljZUV2aWRlbmNlKHBhZ2UpKS5jYXN0TG9hZCE7XG4gICAgY29uc3QgbG9hZGVkVXJsID0gbmV3IFVSTChsb2FkZWQudXJsKTtcbiAgICBleHBlY3QobG9hZGVkVXJsLm9yaWdpbikudG9CZShcImh0dHA6Ly8xMjcuMC4wLjE6NDE3M1wiKTtcbiAgICBleHBlY3QobG9hZGVkVXJsLnBhdGhuYW1lKS50b0JlKFwiL2FwaS9wcm94eVwiKTtcbiAgICBleHBlY3QobG9hZGVkLnVybCkubm90LnRvQmUoXCJodHRwczovL21lZGlhLmV4YW1wbGUvdmlkZW8ubXA0XCIpO1xuXG4gICAgYXdhaXQgcGxheWVyLnNjcmVlbnNob3QoeyBwYXRoOiB0ZXN0SW5mby5vdXRwdXRQYXRoKFwicGxheWVyLTMyMC5wbmdcIiksIGFuaW1hdGlvbnM6IFwiZGlzYWJsZWRcIiB9KTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiA3NjgsIGhlaWdodDogNzIwIH0pO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtaW5wdXQtbW9kZVwiLCBcImRlc2t0b3BcIik7XG4gICAgYXdhaXQgcGxheWVyLnNjcmVlbnNob3QoeyBwYXRoOiB0ZXN0SW5mby5vdXRwdXRQYXRoKFwicGxheWVyLTc2OC5wbmdcIiksIGFuaW1hdGlvbnM6IFwiZGlzYWJsZWRcIiB9KTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAxNDQwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5oqV5pS+XCIgfSkuZm9jdXMoKTtcbiAgICBjb25zdCBmb2N1c2VkQmVmb3JlID0gYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBkb2N1bWVudC5hY3RpdmVFbGVtZW50Py5nZXRBdHRyaWJ1dGUoXCJhcmlhLWxhYmVsXCIpKTtcbiAgICBjb25zdCB0aW1lQmVmb3JlID0gYXdhaXQgdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiQXJyb3dSaWdodFwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB2aWRlby5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUpKS50b0JlKHRpbWVCZWZvcmUgKyAxMCk7XG4gICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuYWN0aXZlRWxlbWVudD8uZ2V0QXR0cmlidXRlKFwiYXJpYS1sYWJlbFwiKSkpLnRvQmUoZm9jdXNlZEJlZm9yZSk7XG4gICAgY29uc3Qgdm9sdW1lU2xpZGVyID0gcGFnZS5nZXRCeUxhYmVsKFwi6Z+z6YePXCIpO1xuICAgIGF3YWl0IHZvbHVtZVNsaWRlci5mb2N1cygpO1xuICAgIGNvbnN0IHZvbHVtZUJlZm9yZSA9IGF3YWl0IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS52b2x1bWUpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJBcnJvd0Rvd25cIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLnZvbHVtZSkpLnRvQmVMZXNzVGhhbih2b2x1bWVCZWZvcmUpO1xuICAgIGF3YWl0IGV4cGVjdCh2b2x1bWVTbGlkZXIpLnRvQmVGb2N1c2VkKCk7XG4gICAgYXdhaXQgcGxheWVyLnNjcmVlbnNob3QoeyBwYXRoOiB0ZXN0SW5mby5vdXRwdXRQYXRoKFwicGxheWVyLXR2LTE0NDAucG5nXCIpLCBhbmltYXRpb25zOiBcImRpc2FibGVkXCIgfSk7XG4gIH0pO1xuXG4gIHRlc3QoXCJrZWVwcyB1bmF2YWlsYWJsZSBQaVAgYW5kIENhc3QgY29udHJvbHMgdmlzaWJsZSB3aXRoIHJlYXNvbnNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMzIwLCBoZWlnaHQ6IDcyMCB9KTtcbiAgICBhd2FpdCBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2socGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IGluc3RhbGxEZXZpY2VDYXBhYmlsaXRpZXMocGFnZS5jb250ZXh0KCksIHt9KTtcbiAgICBhd2FpdCBtb2NrV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9ZGVza3RvcC1tb3ZpZSZzb3VyY2U9ZGVza3RvcC1zb3VyY2UmZXBpc29kZT0wXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55S75Lit55S7XCIgfSkpLnRvQmVEaXNhYmxlZCgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55S75Lit55S7XCIgfSkpLnRvSGF2ZUF0dHJpYnV0ZShcInRpdGxlXCIsIFwi5b2T5YmN5rWP6KeI5Zmo5oiW6K6+5aSH5LiN5pSv5oyB55S75Lit55S7XCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5oqV5pS+XCIgfSkpLnRvQmVEaXNhYmxlZCgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5oqV5pS+XCIgfSkpLnRvSGF2ZUF0dHJpYnV0ZShcInRpdGxlXCIsIFwi5pyq5qOA5rWL5Yiw5Y+v55So55qEIEdvb2dsZSBDYXN0IOiDveWKm1wiKTtcbiAgfSk7XG5cbiAgdGVzdChcInVzZXMgdGhlIEFuZHJvaWQgYnJpZGdlIHdoZW4gc3RhbmRhcmQgUGlQIGlzIHVuYXZhaWxhYmxlXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDMyMCwgaGVpZ2h0OiA3MjAgfSk7XG4gICAgYXdhaXQgaW5zdGFsbFZpcnR1YWxNZWRpYUNsb2NrKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBpbnN0YWxsRGV2aWNlQ2FwYWJpbGl0aWVzKHBhZ2UuY29udGV4dCgpLCB7IGFuZHJvaWRQaVA6IHRydWUgfSk7XG4gICAgYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPWRlc2t0b3AtbW92aWUmc291cmNlPWRlc2t0b3Atc291cmNlJmVwaXNvZGU9MFwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueUu+S4reeUu1wiIH0pKS50b0JlRW5hYmxlZCgpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnlLvkuK3nlLtcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCByZWFkRGV2aWNlRXZpZGVuY2UocGFnZSkpLmFuZHJvaWRQaVBSZXF1ZXN0cykudG9CZSgxKTtcbiAgfSk7XG59KTtcblxudGVzdC5kZXNjcmliZShcIktWaWRlbyBUMjQgcGxheWJhY2sgbGlmZWN5Y2xlXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBsb2NhbGU6IFwiemgtQ05cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiLCBjb2xvclNjaGVtZTogXCJkYXJrXCIsIHZpZXdwb3J0OiB7IHdpZHRoOiAxNDQwLCBoZWlnaHQ6IDkwMCB9IH0pO1xuXG4gIHRlc3QoXCJyZXN1bWVzIGFuZCB0aHJvdHRsZXMgaGlzdG9yeSwgcmVwb3J0cyBzdGFsbHMgYW5kIHJlc29sdXRpb24sIHRoZW4gc3dpdGNoZXMgZmFpbGVkIHNvdXJjZXMgb25jZSBieSBsYXRlbmN5XCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IGluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayhwYWdlLmNvbnRleHQoKSwgZmFsc2UpO1xuICAgIGF3YWl0IGluc3RhbGxQbGF5YmFja0xpZmVjeWNsZVN0YXRlKHBhZ2UuY29udGV4dCgpKTtcbiAgICBjb25zdCBldmlkZW5jZSA9IGF3YWl0IG1vY2tQbGF5YmFja0xpZmVjeWNsZVdvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPW1vdmllLWEmc291cmNlPXNvdXJjZS1hJmVwaXNvZGU9MCZ0aXRsZT1MaWZlY3ljbGUlMjBWaWRlbyZncz10MjQtc291cmNlc1wiKTtcbiAgICBjb25zdCBwbGF5ZXIgPSBwYWdlLmxvY2F0b3IoXCIubWVkaWEtcGxheWVyXCIpO1xuICAgIGNvbnN0IHZpZGVvID0gcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtcGxheWJhY2stc3RyYXRlZ3lcIiwgXCJuYXRpdmUtcmV0cnlcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5wbGF5ZXItcHJveHktYmFkZ2VcIikpLnRvSGF2ZVRleHQoXCLmmbrog73ph43or5VcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lKSkudG9CZSg0Mik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gZXZpZGVuY2UucHJvYmVCYXRjaGVzKS50b0VxdWFsKFtbXCJzb3VyY2UtYVwiLCBcInNvdXJjZS1iXCIsIFwic291cmNlLWNcIl1dKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBuZXcgU2V0KGV2aWRlbmNlLnBpbmdVcmxzKSkudG9FcXVhbChuZXcgU2V0KFtcImh0dHBzOi8vYS5leGFtcGxlXCIsIFwiaHR0cHM6Ly9iLmV4YW1wbGVcIiwgXCJodHRwczovL2MuZXhhbXBsZVwiXSkpO1xuICAgIGF3YWl0IHBhZ2UubG9jYXRvcihcIi5jdXJyZW50LXNvdXJjZVwiKS5jbGljaygpO1xuICAgIGNvbnN0IHNvdXJjZU9wdGlvbnMgPSBwYWdlLmxvY2F0b3IoXCIuc291cmNlLWdyb3VwID4gYnV0dG9uXCIpO1xuICAgIGF3YWl0IGV4cGVjdChzb3VyY2VPcHRpb25zLm50aCgwKSkudG9Db250YWluVGV4dChcIlNvdXJjZSBCXCIpO1xuICAgIGF3YWl0IGV4cGVjdChzb3VyY2VPcHRpb25zLm50aCgwKSkudG9Db250YWluVGV4dChcIjIwIG1zIMK3IDcyMFBcIik7XG4gICAgYXdhaXQgZXhwZWN0KHNvdXJjZU9wdGlvbnMubnRoKDEpKS50b0NvbnRhaW5UZXh0KFwiU291cmNlIENcIik7XG4gICAgYXdhaXQgZXhwZWN0KHNvdXJjZU9wdGlvbnMubnRoKDIpKS50b0NvbnRhaW5UZXh0KFwiU291cmNlIEFcIik7XG5cbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb246ICh2YWx1ZTogbnVtYmVyKSA9PiB2b2lkIH0pLl9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb24oMTAwKTtcbiAgICAgIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoXCJ2aWRlb1wiKT8uZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJkdXJhdGlvbmNoYW5nZVwiKSk7XG4gICAgfSk7XG4gICAgYXdhaXQgdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IHsgKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUgPSA1MDsgfSk7XG4gICAgY29uc3QgZmlyc3RMb2NhbCA9IGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IGxvY2FsTGlicmFyeShwYWdlKSkudG9NYXRjaE9iamVjdCh7IGhpc3Rvcnk6IFt7IHBsYXliYWNrUG9zaXRpb246IDUwIH1dIH0pO1xuICAgIHZvaWQgZmlyc3RMb2NhbDtcbiAgICBjb25zdCBmaXJzdFJldmlzaW9uID0gKGF3YWl0IGxvY2FsTGlicmFyeShwYWdlKSkucmV2aXNpb247XG4gICAgYXdhaXQgdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IHsgKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUgPSA1MTsgfSk7XG4gICAgZXhwZWN0KChhd2FpdCBsb2NhbExpYnJhcnkocGFnZSkpLnJldmlzaW9uKS50b0JlKGZpcnN0UmV2aXNpb24pO1xuICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgX19hZHZhbmNlUGxheWJhY2tOb3c6IChtaWxsaXNlY29uZHM6IG51bWJlcikgPT4gdm9pZCB9KS5fX2FkdmFuY2VQbGF5YmFja05vdyg1XzAwMCkpO1xuICAgIGF3YWl0IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiB7IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lID0gNTY7IH0pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbExpYnJhcnkocGFnZSkpLnJldmlzaW9uKS50b0JlKGZpcnN0UmV2aXNpb24gKyAxKTtcbiAgICBleHBlY3QoZXZpZGVuY2Uuc3luY1Bvc3RzKS50b0JlKDApO1xuXG4gICAgYXdhaXQgdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IHtcbiAgICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShlbGVtZW50LCBcInZpZGVvV2lkdGhcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiAxOTIwIH0pO1xuICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KGVsZW1lbnQsIFwidmlkZW9IZWlnaHRcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiAxMDgwIH0pO1xuICAgICAgZWxlbWVudC5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcInJlc2l6ZVwiKSk7XG4gICAgfSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5wbGF5ZXItcmVzb2x1dGlvbi1iYWRnZVwiKSkudG9IYXZlVGV4dChcIjEwODBQXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHBhZ2UuZXZhbHVhdGUoKCkgPT4gWy4uLkFycmF5KHNlc3Npb25TdG9yYWdlLmxlbmd0aCkua2V5cygpXVxuICAgICAgLm1hcCgoaW5kZXgpID0+IHNlc3Npb25TdG9yYWdlLmdldEl0ZW0oc2Vzc2lvblN0b3JhZ2Uua2V5KGluZGV4KSB8fCBcIlwiKSB8fCBcIlwiKS5zb21lKCh2YWx1ZSkgPT4gdmFsdWUuaW5jbHVkZXMoJ1wib3JpZ2luXCI6XCJwbGF5ZWRcIicpKSkpLnRvQmUodHJ1ZSk7XG5cbiAgICBhd2FpdCBwYWdlLmxvY2F0b3IoXCIuZGVza3RvcC1wbGF5ZXItY29udHJvbHNcIikuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL5cIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IHZpZGVvLmRpc3BhdGNoRXZlbnQoXCJ3YWl0aW5nXCIpO1xuICAgIGNvbnN0IHN0YWxsZWRTdGF0dXMgPSBwYWdlLmxvY2F0b3IoXCIubWVkaWEtc3RhbGxlZFwiKTtcbiAgICBhd2FpdCBleHBlY3Qoc3RhbGxlZFN0YXR1cykudG9IYXZlVGV4dChcIuato+WcqOe8k+WGsuKAplwiKTtcbiAgICBhd2FpdCB2aWRlby5ldmFsdWF0ZSgoZWxlbWVudCkgPT4geyAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSA9IDU3OyB9KTtcbiAgICBhd2FpdCBleHBlY3Qoc3RhbGxlZFN0YXR1cykudG9CZUhpZGRlbigpO1xuXG4gICAgYXdhaXQgdmlkZW8uZGlzcGF0Y2hFdmVudChcImVycm9yXCIpO1xuICAgIGF3YWl0IGV4cGVjdCh2aWRlbykudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1tZWRpYS1zb3VyY2VcIiwgXCJodHRwczovL21lZGlhLWEuZXhhbXBsZS92aWRlby5tcDRcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5kZXNrdG9wLXBsYXllci10aW1lXCIpKS50b0NvbnRhaW5UZXh0KFwiMDo1N1wiKTtcbiAgICBleHBlY3QobmV3IFVSTChwYWdlLnVybCgpKS5zZWFyY2hQYXJhbXMuZ2V0KFwic291cmNlXCIpKS50b0JlKFwic291cmNlLWFcIik7XG4gICAgYXdhaXQgdmlkZW8uZGlzcGF0Y2hFdmVudChcImVycm9yXCIpO1xuICAgIGF3YWl0IHBhZ2Uud2FpdEZvclVSTCgvc291cmNlPXNvdXJjZS1iLyk7XG4gICAgZXhwZWN0KG5ldyBVUkwocGFnZS51cmwoKSkuc2VhcmNoUGFyYW1zLmdldChcInRcIikpLnRvQmUoXCI1N1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLW1lZGlhLXNvdXJjZVwiLCAvbWVkaWEtYlxcLmV4YW1wbGUvKTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHtcbiAgICAgICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb246ICh2YWx1ZTogbnVtYmVyKSA9PiB2b2lkIH0pLl9fc2V0VmlydHVhbE1lZGlhRHVyYXRpb24oMTAwKTtcbiAgICB9KTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikuZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lKSkudG9CZSg1Nyk7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiAod2luZG93IGFzIHVua25vd24gYXMgeyBfX2FkdmFuY2VQbGF5YmFja05vdzogKG1pbGxpc2Vjb25kczogbnVtYmVyKSA9PiB2b2lkIH0pLl9fYWR2YW5jZVBsYXliYWNrTm93KDVfMDAwKSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpLmV2YWx1YXRlKChlbGVtZW50KSA9PiB7IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lID0gNjA7IH0pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbExpYnJhcnkocGFnZSkpLmhpc3RvcnkpLnRvTWF0Y2hPYmplY3QoW3sgaWQ6IFwic291cmNlLWE6bW92aWUtYVwiLCBzb3VyY2U6IFwic291cmNlLWJcIiwgcGxheWJhY2tQb3NpdGlvbjogNjAgfV0pO1xuICAgIGV4cGVjdCgoYXdhaXQgbG9jYWxMaWJyYXJ5KHBhZ2UpKS5oaXN0b3J5KS50b0hhdmVMZW5ndGgoMSk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikuZGlzcGF0Y2hFdmVudChcImVycm9yXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbWVkaWEtc291cmNlXCIsIFwiaHR0cHM6Ly9tZWRpYS1iLmV4YW1wbGUvdmlkZW8ubXA0XCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5kaXNwYXRjaEV2ZW50KFwiZXJyb3JcIik7XG4gICAgYXdhaXQgcGFnZS53YWl0Rm9yVVJMKC9zb3VyY2U9c291cmNlLWMvKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLW1lZGlhLXNvdXJjZVwiLCAvbWVkaWEtY1xcLmV4YW1wbGUvKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikuZGlzcGF0Y2hFdmVudChcImVycm9yXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbWVkaWEtc291cmNlXCIsIFwiaHR0cHM6Ly9tZWRpYS1jLmV4YW1wbGUvdmlkZW8ubXA0XCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5kaXNwYXRjaEV2ZW50KFwiZXJyb3JcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5tZWRpYS1lcnJvclwiKSkudG9Db250YWluVGV4dChcIuWqkuS9k+aSreaUvuWksei0pVwiKTtcbiAgICBhd2FpdCBwYWdlLndhaXRGb3JUaW1lb3V0KDI1MCk7XG4gICAgZXhwZWN0KG5ldyBVUkwocGFnZS51cmwoKSkuc2VhcmNoUGFyYW1zLmdldChcInNvdXJjZVwiKSkudG9CZShcInNvdXJjZS1jXCIpO1xuICAgIGV4cGVjdChuZXcgU2V0KGV2aWRlbmNlLmRldGFpbFNvdXJjZXMpKS50b0VxdWFsKG5ldyBTZXQoW1wic291cmNlLWFcIiwgXCJzb3VyY2UtYlwiLCBcInNvdXJjZS1jXCJdKSk7XG4gICAgZXhwZWN0KGV2aWRlbmNlLnN5bmNQb3N0cykudG9CZSgwKTtcbiAgfSk7XG5cbiAgZm9yIChjb25zdCBzY2VuYXJpbyBvZiBbXG4gICAgeyBtb2RlOiBcIm5vbmVcIiBhcyBjb25zdCwgc3RyYXRlZ3k6IFwibmF0aXZlLW5vbmVcIiwgbGFiZWw6IFwi5LuF55u06L+eXCIsIGRpcmVjdDogdHJ1ZSB9LFxuICAgIHsgbW9kZTogXCJhbHdheXNcIiBhcyBjb25zdCwgc3RyYXRlZ3k6IFwibmF0aXZlLWFsd2F5c1wiLCBsYWJlbDogXCLlp4vnu4jkuK3nu6dcIiwgZGlyZWN0OiBmYWxzZSB9LFxuICBdKSB0ZXN0KGAke3NjZW5hcmlvLm1vZGV9IG1vZGUgdXNlcyBpdHMgc2VsZWN0ZWQgcHJpbWFyeSBtZWRpYSByb3V0ZWAsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IGluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayhwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgaW5zdGFsbFBsYXliYWNrTGlmZWN5Y2xlU3RhdGUocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IG1vY2tQbGF5YmFja0xpZmVjeWNsZVdvcmtlcihwYWdlLmNvbnRleHQoKSwgc2NlbmFyaW8ubW9kZSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPW1vdmllLWEmc291cmNlPXNvdXJjZS1hJmVwaXNvZGU9MCZ0aXRsZT1MaWZlY3ljbGUlMjBWaWRlbyZncz10MjQtc291cmNlc1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1wbGF5YmFjay1zdHJhdGVneVwiLCBzY2VuYXJpby5zdHJhdGVneSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5wbGF5ZXItcHJveHktYmFkZ2VcIikpLnRvSGF2ZVRleHQoc2NlbmFyaW8ubGFiZWwpO1xuICAgIGNvbnN0IG1lZGlhU291cmNlID0gYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpLmdldEF0dHJpYnV0ZShcImRhdGEtbWVkaWEtc291cmNlXCIpO1xuICAgIGNvbnN0IG1lZGlhVXJsID0gbmV3IFVSTChtZWRpYVNvdXJjZSEsIHBhZ2UudXJsKCkpO1xuICAgIGV4cGVjdChtZWRpYVVybC5vcmlnaW4pLnRvQmUoc2NlbmFyaW8uZGlyZWN0ID8gXCJodHRwczovL21lZGlhLWEuZXhhbXBsZVwiIDogbmV3IFVSTChwYWdlLnVybCgpKS5vcmlnaW4pO1xuICAgIGV4cGVjdChtZWRpYVVybC5wYXRobmFtZSkudG9CZShzY2VuYXJpby5kaXJlY3QgPyBcIi92aWRlby5tcDRcIiA6IFwiL2FwaS9wcm94eVwiKTtcbiAgfSk7XG59KTtcblxudHlwZSBEYW5tYWt1Rml4dHVyZSA9IFwiY29tbWVudHNcIiB8IFwiZW1wdHlcIiB8IFwiZXJyb3JcIjtcblxuYXN5bmMgZnVuY3Rpb24gaW5zdGFsbERhbm1ha3VDYW52YXNFdmlkZW5jZShjb250ZXh0OiBCcm93c2VyQ29udGV4dCkge1xuICBhd2FpdCBjb250ZXh0LmFkZEluaXRTY3JpcHQoKCkgPT4ge1xuICAgIGNvbnN0IGRyYXdzOiBBcnJheTx7IHRleHQ6IHN0cmluZzsgeDogbnVtYmVyOyB5OiBudW1iZXI7IGFscGhhOiBudW1iZXI7IGZvbnQ6IHN0cmluZyB9PiA9IFtdO1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eSh3aW5kb3csIFwiX190MjVEYW5tYWt1RHJhd3NcIiwgeyB2YWx1ZTogZHJhd3MgfSk7XG4gICAgY29uc3QgZmlsbFRleHQgPSBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQucHJvdG90eXBlLmZpbGxUZXh0O1xuICAgIENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRC5wcm90b3R5cGUuZmlsbFRleHQgPSBmdW5jdGlvbiByZWNvcmREYW5tYWt1RHJhdyh0aGlzOiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQsXG4gICAgICB0ZXh0OiBzdHJpbmcsIHg6IG51bWJlciwgeTogbnVtYmVyLCBtYXhpbXVtV2lkdGg/OiBudW1iZXIpIHtcbiAgICAgIGRyYXdzLnB1c2goeyB0ZXh0LCB4LCB5LCBhbHBoYTogdGhpcy5nbG9iYWxBbHBoYSwgZm9udDogdGhpcy5mb250IH0pO1xuICAgICAgaWYgKGRyYXdzLmxlbmd0aCA+IDUwMCkgZHJhd3Muc3BsaWNlKDAsIGRyYXdzLmxlbmd0aCAtIDUwMCk7XG4gICAgICBpZiAobWF4aW11bVdpZHRoID09PSB1bmRlZmluZWQpIHJldHVybiBmaWxsVGV4dC5jYWxsKHRoaXMsIHRleHQsIHgsIHkpO1xuICAgICAgcmV0dXJuIGZpbGxUZXh0LmNhbGwodGhpcywgdGV4dCwgeCwgeSwgbWF4aW11bVdpZHRoKTtcbiAgICB9O1xuICB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja0Rhbm1ha3VXb3JrZXIoY29udGV4dDogQnJvd3NlckNvbnRleHQsIGZpeHR1cmU6IERhbm1ha3VGaXh0dXJlKSB7XG4gIGNvbnN0IGFwaVVybHM6IHN0cmluZ1tdID0gW107XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgdXJsID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHtcbiAgICAgIC4uLnJ1bnRpbWUsXG4gICAgfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7XG4gICAgICBhY2NvdW50SWQ6IFwiZGFubWFrdS1hY2NvdW50XCIsIHByb2ZpbGVJZDogXCJkYW5tYWt1LWFjY291bnRcIiwgdXNlcm5hbWU6IFwidmlld2VyXCIsIG5hbWU6IFwiVmlld2VyXCIsXG4gICAgICByb2xlOiBcInZpZXdlclwiLCBjdXN0b21QZXJtaXNzaW9uczogW10sIG1vZGU6IFwibWFuYWdlZFwiLFxuICAgIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGtpbmQ6IFwiY29uZmlnXCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICAgIHBheWxvYWQ6IHsgZmllbGRzOiB7XG4gICAgICAgIGRhbm1ha3VFbmFibGVkOiB7IHZhbHVlOiB0cnVlLCB1cGRhdGVkQXQ6IDEgfSwgZGFubWFrdU9wYWNpdHk6IHsgdmFsdWU6IDAuNCwgdXBkYXRlZEF0OiAxIH0sXG4gICAgICAgIGRhbm1ha3VGb250U2l6ZTogeyB2YWx1ZTogMjQsIHVwZGF0ZWRBdDogMSB9LCBkYW5tYWt1RGlzcGxheUFyZWE6IHsgdmFsdWU6IDAuMjUsIHVwZGF0ZWRBdDogMSB9LFxuICAgICAgICBkYW5tYWt1QXBpczogeyB2YWx1ZTogW3sgaWQ6IFwidXNlci1hcGlcIiwgbmFtZTogXCJVc2VyIEFQSVwiLCB1cmw6IFwiaHR0cHM6Ly91c2VyLWRhbm1ha3UuZXhhbXBsZVwiIH1dLCB1cGRhdGVkQXQ6IDEgfSxcbiAgICAgICAgYWN0aXZlRGFubWFrdUFwaUlkOiB7IHZhbHVlOiBcInVzZXItYXBpXCIsIHVwZGF0ZWRBdDogMSB9LFxuICAgICAgfSwgc291cmNlczogW3NvdXJjZV0sIHN1YnNjcmlwdGlvbnM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0pO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICAgIHBheWxvYWQ6IHsgaGlzdG9yeTogW10sIGZhdm9yaXRlczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2RldGFpbFwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBkYXRhOiB7XG4gICAgICB2b2RfaWQ6IFwiZGFubWFrdS12aWRlb1wiLCB2b2RfbmFtZTogXCJEYW5tYWt1IFZpZGVvXCIsIHNvdXJjZTogc291cmNlLmlkLCB2b2RfcGljOiBcIi9wbGFjZWhvbGRlci1wb3N0ZXIuc3ZnXCIsXG4gICAgICB2b2RfY29udGVudDogXCJEYW5tYWt1IGZpeHR1cmVcIiwgZXBpc29kZXM6IFt7IG5hbWU6IFwiRXBpc29kZSAxXCIsIGluZGV4OiAwLCB1cmw6IFwiaHR0cHM6Ly9tZWRpYS5leGFtcGxlL3ZpZGVvLm1wNFwiIH1dLFxuICAgIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2Rhbm1ha3VcIikge1xuICAgICAgYXBpVXJscy5wdXNoKHVybC5zZWFyY2hQYXJhbXMuZ2V0KFwiYXBpVXJsXCIpIHx8IFwiXCIpO1xuICAgICAgaWYgKGZpeHR1cmUgPT09IFwiZXJyb3JcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJVUFNUUkVBTV9GQUlMRURcIiB9IH0sIDUwMik7XG4gICAgICBpZiAodXJsLnNlYXJjaFBhcmFtcy5nZXQoXCJhY3Rpb25cIikgPT09IFwic2VhcmNoXCIgJiYgIXVybC5zZWFyY2hQYXJhbXMuZ2V0KFwia2V5d29yZFwiKSkge1xuICAgICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIklOVkFMSURfREFOTUFLVV9SRVFVRVNUXCIgfSB9LCA0MDApO1xuICAgICAgfVxuICAgICAgaWYgKHVybC5zZWFyY2hQYXJhbXMuZ2V0KFwiYWN0aW9uXCIpID09PSBcInNlYXJjaFwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhbmltZXM6IFt7XG4gICAgICAgIGFuaW1lSWQ6IFwiYW5pbWUtMVwiLCBhbmltZVRpdGxlOiBcIkRhbm1ha3UgVmlkZW9cIixcbiAgICAgICAgZXBpc29kZXM6IFt7IGVwaXNvZGVJZDogXCJlcGlzb2RlLTFcIiwgZXBpc29kZVRpdGxlOiBcIkVwaXNvZGUgMVwiIH1dLFxuICAgICAgfV0gfSk7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgZml4dHVyZSA9PT0gXCJlbXB0eVwiID8geyBjb21tZW50czogW10gfSA6IHsgY29tbWVudHM6IFtcbiAgICAgICAgeyBwOiBcIjAuMSwxLDE2Nzc3MjE1XCIsIG06IFwic2Nyb2xsLWNvbW1lbnRcIiB9LFxuICAgICAgICB7IHA6IFwiMC4yLDUsMTY3MTE2ODBcIiwgbTogXCJ0b3AtY29tbWVudFwiIH0sXG4gICAgICAgIHsgcDogXCIwLjMsNCwyNTVcIiwgbTogXCJib3R0b20tY29tbWVudFwiIH0sXG4gICAgICBdIH0pO1xuICAgIH1cbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvcHJveHlcIikgcmV0dXJuIHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IDIwNiwgY29udGVudFR5cGU6IFwidmlkZW8vbXA0XCIsIGJvZHk6IFwidGVzdFwiIH0pO1xuICAgIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICB9KTtcbiAgcmV0dXJuIGFwaVVybHM7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGxhdGVzdERhbm1ha3VEcmF3KHBhZ2U6IGltcG9ydChcIkBwbGF5d3JpZ2h0L3Rlc3RcIikuUGFnZSwgdGV4dDogc3RyaW5nKSB7XG4gIHJldHVybiBwYWdlLmV2YWx1YXRlKCh0YXJnZXQpID0+IHtcbiAgICBjb25zdCBkcmF3cyA9ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fdDI1RGFubWFrdURyYXdzOiBBcnJheTx7XG4gICAgICB0ZXh0OiBzdHJpbmc7IHg6IG51bWJlcjsgeTogbnVtYmVyOyBhbHBoYTogbnVtYmVyOyBmb250OiBzdHJpbmc7XG4gICAgfT4gfSkuX190MjVEYW5tYWt1RHJhd3M7XG4gICAgcmV0dXJuIFsuLi5kcmF3c10ucmV2ZXJzZSgpLmZpbmQoKGRyYXcpID0+IGRyYXcudGV4dCA9PT0gdGFyZ2V0KSA/PyBudWxsO1xuICB9LCB0ZXh0KTtcbn1cblxudGVzdC5kZXNjcmliZShcIktWaWRlbyBUMjUgZGFubWFrdSBjYW52YXNcIiwgKCkgPT4ge1xuICB0ZXN0LnVzZSh7IGxvY2FsZTogXCJ6aC1DTlwiLCB0aW1lem9uZUlkOiBcIkFzaWEvVGFpcGVpXCIsIGNvbG9yU2NoZW1lOiBcImRhcmtcIiwgdmlld3BvcnQ6IHsgd2lkdGg6IDE0NDAsIGhlaWdodDogOTAwIH0gfSk7XG5cbiAgdGVzdChcInVzZXMgdGhlIHNlbGVjdGVkIHVzZXIgQVBJIGFuZCByZW5kZXJzIGJvdW5kZWQgc2Nyb2xsaW5nLCB0b3AsIGFuZCBib3R0b20gdHJhY2tzIGFjcm9zcyBwbGF5YmFjayBjaGFuZ2VzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IGluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayhwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgaW5zdGFsbERhbm1ha3VDYW52YXNFdmlkZW5jZShwYWdlLmNvbnRleHQoKSk7XG4gICAgY29uc3QgYXBpVXJscyA9IGF3YWl0IG1vY2tEYW5tYWt1V29ya2VyKHBhZ2UuY29udGV4dCgpLCBcImNvbW1lbnRzXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1kYW5tYWt1LXZpZGVvJnNvdXJjZT1kZXNrdG9wLXNvdXJjZSZlcGlzb2RlPTBcIik7XG4gICAgY29uc3QgcGxheWVyID0gcGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKTtcbiAgICBjb25zdCB2aWRlbyA9IHBhZ2UubG9jYXRvcihcInZpZGVvXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtZGFubWFrdS1zdGF0dXNcIiwgXCJyZWFkeVwiKTtcbiAgICBleHBlY3QobmV3IFNldChhcGlVcmxzKSkudG9FcXVhbChuZXcgU2V0KFtcImh0dHBzOi8vdXNlci1kYW5tYWt1LmV4YW1wbGVcIl0pKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5sb2NhdG9yKFwiYm9keVwiKS5pbm5lclRleHQoKSkubm90LnRvQ29udGFpbihcInVzZXItZGFubWFrdS5leGFtcGxlXCIpO1xuXG4gICAgYXdhaXQgdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IHZvaWQgKGVsZW1lbnQgYXMgSFRNTFZpZGVvRWxlbWVudCkucGxheSgpKTtcbiAgICBhd2FpdCB2aWRlby5ldmFsdWF0ZSgoZWxlbWVudCkgPT4geyAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSA9IDE7IH0pO1xuICAgIGNvbnN0IGNhbnZhcyA9IHBhZ2UubG9jYXRvcihcIi5kYW5tYWt1LWNhbnZhc1wiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbChhc3luYyAoKSA9PiBOdW1iZXIoYXdhaXQgY2FudmFzLmdldEF0dHJpYnV0ZShcImRhdGEtYWN0aXZlLWNvdW50XCIpKSkudG9CZSgzKTtcbiAgICBjb25zdCBzY3JvbGwgPSBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBsYXRlc3REYW5tYWt1RHJhdyhwYWdlLCBcInNjcm9sbC1jb21tZW50XCIpKS5ub3QudG9CZU51bGwoKTtcbiAgICB2b2lkIHNjcm9sbDtcbiAgICBjb25zdCB0b3AgPSAoYXdhaXQgbGF0ZXN0RGFubWFrdURyYXcocGFnZSwgXCJ0b3AtY29tbWVudFwiKSkhO1xuICAgIGNvbnN0IGJvdHRvbSA9IChhd2FpdCBsYXRlc3REYW5tYWt1RHJhdyhwYWdlLCBcImJvdHRvbS1jb21tZW50XCIpKSE7XG4gICAgY29uc3Qgc2Nyb2xsaW5nID0gKGF3YWl0IGxhdGVzdERhbm1ha3VEcmF3KHBhZ2UsIFwic2Nyb2xsLWNvbW1lbnRcIikpITtcbiAgICBleHBlY3Qoc2Nyb2xsaW5nLmFscGhhKS50b0JlQ2xvc2VUbygwLjQsIDUpO1xuICAgIGV4cGVjdChzY3JvbGxpbmcuZm9udCkudG9Db250YWluKFwiMjRweFwiKTtcbiAgICBleHBlY3QoYm90dG9tLnkpLnRvQmVHcmVhdGVyVGhhbih0b3AueSk7XG4gICAgY29uc3QgY2FudmFzSGVpZ2h0ID0gYXdhaXQgY2FudmFzLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MQ2FudmFzRWxlbWVudCkuaGVpZ2h0IC8gd2luZG93LmRldmljZVBpeGVsUmF0aW8pO1xuICAgIGV4cGVjdChib3R0b20ueSkudG9CZUxlc3NUaGFuT3JFcXVhbChjYW52YXNIZWlnaHQgKiAwLjI1KTtcblxuICAgIGF3YWl0IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiAoZWxlbWVudCBhcyBIVE1MVmlkZW9FbGVtZW50KS5wYXVzZSgpKTtcbiAgICBjb25zdCBwYXVzZWRYID0gKGF3YWl0IGxhdGVzdERhbm1ha3VEcmF3KHBhZ2UsIFwic2Nyb2xsLWNvbW1lbnRcIikpIS54O1xuICAgIGF3YWl0IHBhZ2Uud2FpdEZvclRpbWVvdXQoMTAwKTtcbiAgICBleHBlY3QoKGF3YWl0IGxhdGVzdERhbm1ha3VEcmF3KHBhZ2UsIFwic2Nyb2xsLWNvbW1lbnRcIikpIS54KS50b0JlQ2xvc2VUbyhwYXVzZWRYLCA1KTtcblxuICAgIGNvbnN0IGJpdG1hcFdpZHRoID0gYXdhaXQgY2FudmFzLmdldEF0dHJpYnV0ZShcIndpZHRoXCIpO1xuICAgIGF3YWl0IHBsYXllci5sb2NhdG9yKFwiLmRlc2t0b3AtZGV2aWNlLWNvbnRyb2xzIC5kZXNrdG9wLWljb24tYnV0dG9uXCIpLm50aCgyKS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIpLnRvSGF2ZUNsYXNzKC9pcy13ZWItZnVsbHNjcmVlbi8pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IGNhbnZhcy5nZXRBdHRyaWJ1dGUoXCJ3aWR0aFwiKSkubm90LnRvQmUoYml0bWFwV2lkdGgpO1xuICAgIGF3YWl0IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiB7IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lID0gMTA7IH0pO1xuICAgIGF3YWl0IGV4cGVjdChjYW52YXMpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYWN0aXZlLWNvdW50XCIsIFwiMFwiKTtcbiAgfSk7XG5cbiAgZm9yIChjb25zdCBmaXh0dXJlIG9mIFtcImVtcHR5XCIsIFwiZXJyb3JcIl0gYXMgY29uc3QpIHRlc3QoYCR7Zml4dHVyZX0gZGFubWFrdSByZW1haW5zIG5vbi1ibG9ja2luZ2AsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IGluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayhwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgbW9ja0Rhbm1ha3VXb3JrZXIocGFnZS5jb250ZXh0KCksIGZpeHR1cmUpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1kYW5tYWt1LXZpZGVvJnNvdXJjZT1kZXNrdG9wLXNvdXJjZSZlcGlzb2RlPTBcIik7XG4gICAgY29uc3QgcGxheWVyID0gcGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKTtcbiAgICBjb25zdCB2aWRlbyA9IHBhZ2UubG9jYXRvcihcInZpZGVvXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtZGFubWFrdS1zdGF0dXNcIiwgZml4dHVyZSk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1waGFzZVwiLCBcInJlYWR5XCIpO1xuICAgIGF3YWl0IHZpZGVvLmV2YWx1YXRlKChlbGVtZW50KSA9PiB2b2lkIChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLnBsYXkoKSk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gdmlkZW8uZXZhbHVhdGUoKGVsZW1lbnQpID0+IChlbGVtZW50IGFzIEhUTUxWaWRlb0VsZW1lbnQpLnBhdXNlZCkpLnRvQmUoZmFsc2UpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuZGFubWFrdS1jYW52YXNcIikpLnRvSGF2ZUNvdW50KDApO1xuICB9KTtcbn0pO1xuXG5hc3luYyBmdW5jdGlvbiBtb2NrUGxheWJhY2tBdXRvbWF0aW9uV29ya2VyKGNvbnRleHQ6IEJyb3dzZXJDb250ZXh0LCBhdXRvTmV4dEVwaXNvZGUgPSB0cnVlKSB7XG4gIGxldCBjb25maWcgPSB7IGtpbmQ6IFwiY29uZmlnXCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDogeyBmaWVsZHM6IHtcbiAgICBhdXRvTmV4dEVwaXNvZGU6IHsgdmFsdWU6IGF1dG9OZXh0RXBpc29kZSwgdXBkYXRlZEF0OiAxIH0sXG4gICAgdmlkZW9Ta2lwUnVsZXM6IHsgdmFsdWU6IHsgXCJzdGFuZGFyZDpkZXNrdG9wLXNvdXJjZTphdXRvbWF0aW9uLXZpZGVvXCI6IHtcbiAgICAgIGludHJvRW5hYmxlZDogdHJ1ZSwgaW50cm9TZWNvbmRzOiAxMCwgb3V0cm9FbmFibGVkOiB0cnVlLCBvdXRyb1NlY29uZHM6IDUsIHVwZGF0ZWRBdDogMSxcbiAgICB9IH0sIHVwZGF0ZWRBdDogMSB9LFxuICAgIGFkRmlsdGVyTW9kZTogeyB2YWx1ZTogXCJoZXVyaXN0aWNcIiwgdXBkYXRlZEF0OiAxIH0sIGFkS2V5d29yZHM6IHsgdmFsdWU6IFtcInNwb25zb3JcIl0sIHVwZGF0ZWRBdDogMSB9LFxuICB9LCBzb3VyY2VzOiBbc291cmNlXSwgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfTtcbiAgY29uc3QgbGlicmFyeSA9IHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICBwYXlsb2FkOiB7IGhpc3Rvcnk6IFtdLCBmYXZvcml0ZXM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH07XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgdXJsID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpO1xuICAgIGNvbnN0IG1ldGhvZCA9IHJvdXRlLnJlcXVlc3QoKS5tZXRob2QoKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IC4uLnJ1bnRpbWUsIGFkS2V5d29yZHM6IFtcInJ1bnRpbWUtcHJvbW9cIl0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7XG4gICAgICBhY2NvdW50SWQ6IFwiYXV0b21hdGlvbi1hY2NvdW50XCIsIHByb2ZpbGVJZDogXCJhdXRvbWF0aW9uLWFjY291bnRcIiwgdXNlcm5hbWU6IFwidmlld2VyXCIsIG5hbWU6IFwiVmlld2VyXCIsXG4gICAgICByb2xlOiBcInZpZXdlclwiLCBjdXN0b21QZXJtaXNzaW9uczogW10sIG1vZGU6IFwibWFuYWdlZFwiLFxuICAgIH0gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJvdXRlLnJlcXVlc3QoKS5wb3N0RGF0YUpTT04oKSBhcyB7IHBheWxvYWQ6IHR5cGVvZiBjb25maWcucGF5bG9hZCB9O1xuICAgICAgY29uZmlnID0geyBraW5kOiBcImNvbmZpZ1wiLCB2ZXJzaW9uOiBjb25maWcudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSwgcGF5bG9hZDogYm9keS5wYXlsb2FkIH07XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgY29uZmlnKTtcbiAgICB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBjb25maWcpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL3N5bmNcIiAmJiBtZXRob2QgPT09IFwiUE9TVFwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcm91dGUucmVxdWVzdCgpLnBvc3REYXRhSlNPTigpIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuICAgICAgcmV0dXJuIGpzb24ocm91dGUsIHsgLi4uYm9keSwgdmVyc2lvbjogTnVtYmVyKGJvZHkudmVyc2lvbiB8fCAwKSArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSB9KTtcbiAgICB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvc3luY1wiKSByZXR1cm4ganNvbihyb3V0ZSwgbGlicmFyeSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2RldGFpbFwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBkYXRhOiB7XG4gICAgICB2b2RfaWQ6IFwiYXV0b21hdGlvbi12aWRlb1wiLCB2b2RfbmFtZTogXCJQbGF5YmFjayBBdXRvbWF0aW9uXCIsIHNvdXJjZTogc291cmNlLmlkLFxuICAgICAgdm9kX3BpYzogXCIvcGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLCB2b2RfY29udGVudDogXCJQbGF5YmFjayBhdXRvbWF0aW9uIGZpeHR1cmVcIixcbiAgICAgIGVwaXNvZGVzOiBbMSwgMiwgM10ubWFwKChudW1iZXIsIGluZGV4KSA9PiAoeyBuYW1lOiBgRXBpc29kZSAke251bWJlcn1gLCBpbmRleCxcbiAgICAgICAgdXJsOiBgaHR0cHM6Ly9tZWRpYS5leGFtcGxlL3ZpZGVvLSR7bnVtYmVyfS5tcDRgIH0pKSxcbiAgICB9IH0pO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9wcm94eVwiKSByZXR1cm4gcm91dGUuZnVsZmlsbCh7IHN0YXR1czogMjA2LCBjb250ZW50VHlwZTogXCJ2aWRlby9tcDRcIiwgYm9keTogXCJ0ZXN0XCIgfSk7XG4gICAgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBzZXRBdXRvbWF0aW9uRHVyYXRpb24ocGFnZTogaW1wb3J0KFwiQHBsYXl3cmlnaHQvdGVzdFwiKS5QYWdlLCBkdXJhdGlvbjogbnVtYmVyKSB7XG4gIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKHZhbHVlKSA9PiB7XG4gICAgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgX19zZXRWaXJ0dWFsTWVkaWFEdXJhdGlvbjogKGR1cmF0aW9uOiBudW1iZXIpID0+IHZvaWQgfSkuX19zZXRWaXJ0dWFsTWVkaWFEdXJhdGlvbih2YWx1ZSk7XG4gICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvcihcInZpZGVvXCIpPy5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcImR1cmF0aW9uY2hhbmdlXCIpKTtcbiAgfSwgZHVyYXRpb24pO1xufVxuXG50ZXN0LmRlc2NyaWJlKFwiS1ZpZGVvIFQyNiBwbGF5YmFjayBhdXRvbWF0aW9uXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBsb2NhbGU6IFwiemgtQ05cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiLCBjb2xvclNjaGVtZTogXCJkYXJrXCIsIHZpZXdwb3J0OiB7IHdpZHRoOiAxNDQwLCBoZWlnaHQ6IDkwMCB9IH0pO1xuXG4gIHRlc3QoXCJza2lwcyBib3VuZGVkIGludHJvIGFuZCBhZHZhbmNlcyBvbmNlIGF0IG91dHJvIG9yIGVuZGVkIHdpdGhvdXQgY3Jvc3NpbmcgdGhlIGZpbmFsIGVwaXNvZGVcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgaW5zdGFsbFZpcnR1YWxNZWRpYUNsb2NrKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBtb2NrUGxheWJhY2tBdXRvbWF0aW9uV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9YXV0b21hdGlvbi12aWRlbyZzb3VyY2U9ZGVza3RvcC1zb3VyY2UmZXBpc29kZT0wXCIpO1xuICAgIGF3YWl0IHNldEF1dG9tYXRpb25EdXJhdGlvbihwYWdlLCAxMDApO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5ldmFsdWF0ZSgodmlkZW8pID0+ICh2aWRlbyBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSkpLnRvQmUoMTApO1xuXG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpLmV2YWx1YXRlKCh2aWRlbykgPT4gdm9pZCAodmlkZW8gYXMgSFRNTFZpZGVvRWxlbWVudCkucGxheSgpKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikuZXZhbHVhdGUoKHZpZGVvKSA9PiB7ICh2aWRlbyBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSA9IDk2OyB9KTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBuZXcgVVJMKHBhZ2UudXJsKCkpLnNlYXJjaFBhcmFtcy5nZXQoXCJlcGlzb2RlXCIpKS50b0JlKFwiMVwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLW1lZGlhLXNvdXJjZVwiLCAvdmlkZW8tMlxcLm1wNC8pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5ldmFsdWF0ZSgodmlkZW8pID0+ICh2aWRlbyBhcyBIVE1MVmlkZW9FbGVtZW50KS5jdXJyZW50VGltZSkpLnRvQmUoMTApO1xuXG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpLmRpc3BhdGNoRXZlbnQoXCJlbmRlZFwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBuZXcgVVJMKHBhZ2UudXJsKCkpLnNlYXJjaFBhcmFtcy5nZXQoXCJlcGlzb2RlXCIpKS50b0JlKFwiMlwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLW1lZGlhLXNvdXJjZVwiLCAvdmlkZW8tM1xcLm1wNC8pO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5kaXNwYXRjaEV2ZW50KFwiZW5kZWRcIik7XG4gICAgYXdhaXQgcGFnZS53YWl0Rm9yVGltZW91dCgxMDApO1xuICAgIGV4cGVjdChuZXcgVVJMKHBhZ2UudXJsKCkpLnNlYXJjaFBhcmFtcy5nZXQoXCJlcGlzb2RlXCIpKS50b0JlKFwiMlwiKTtcbiAgfSk7XG5cbiAgdGVzdChcImZpbmlzaGVzIHRoZSBjdXJyZW50IGVwaXNvZGUgd2hlbiBhdXRvbWF0aWMgbmV4dCBpcyBkaXNhYmxlZFwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2socGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IG1vY2tQbGF5YmFja0F1dG9tYXRpb25Xb3JrZXIocGFnZS5jb250ZXh0KCksIGZhbHNlKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9YXV0b21hdGlvbi12aWRlbyZzb3VyY2U9ZGVza3RvcC1zb3VyY2UmZXBpc29kZT0wXCIpO1xuICAgIGF3YWl0IHNldEF1dG9tYXRpb25EdXJhdGlvbihwYWdlLCAxMDApO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5ldmFsdWF0ZSgodmlkZW8pID0+IHZvaWQgKHZpZGVvIGFzIEhUTUxWaWRlb0VsZW1lbnQpLnBsYXkoKSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpLmV2YWx1YXRlKCh2aWRlbykgPT4geyAodmlkZW8gYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUgPSA5NjsgfSk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gcGFnZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpLmV2YWx1YXRlKCh2aWRlbykgPT4gKHZpZGVvIGFzIEhUTUxWaWRlb0VsZW1lbnQpLmN1cnJlbnRUaW1lKSkudG9CZSgxMDApO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKS5kaXNwYXRjaEV2ZW50KFwiZW5kZWRcIik7XG4gICAgYXdhaXQgcGFnZS53YWl0Rm9yVGltZW91dCgxMDApO1xuICAgIGV4cGVjdChuZXcgVVJMKHBhZ2UudXJsKCkpLnNlYXJjaFBhcmFtcy5nZXQoXCJlcGlzb2RlXCIpKS50b0JlKFwiMFwiKTtcbiAgfSk7XG5cbiAgdGVzdChcInN3aXRjaGVzIGFsbCBmb3VyIGFkIG1vZGVzIGxpdmUgYW5kIGtlZXBzIGJvdW5kZWQgb3B0aW9ucyBvbiB0aGUgc2FtZS1vcmlnaW4gbWVkaWEgcm91dGVcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgaW5zdGFsbFZpcnR1YWxNZWRpYUNsb2NrKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBtb2NrUGxheWJhY2tBdXRvbWF0aW9uV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9YXV0b21hdGlvbi12aWRlbyZzb3VyY2U9ZGVza3RvcC1zb3VyY2UmZXBpc29kZT0wXCIpO1xuICAgIGNvbnN0IHBsYXllciA9IHBhZ2UubG9jYXRvcihcIi5tZWRpYS1wbGF5ZXJcIik7XG4gICAgY29uc3QgdmlkZW8gPSBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1hZC1maWx0ZXItbW9kZVwiLCBcImhldXJpc3RpY1wiKTtcbiAgICBsZXQgbWVkaWFVcmwgPSBuZXcgVVJMKChhd2FpdCB2aWRlby5nZXRBdHRyaWJ1dGUoXCJkYXRhLW1lZGlhLXNvdXJjZVwiKSkhLCBwYWdlLnVybCgpKTtcbiAgICBleHBlY3QobWVkaWFVcmwub3JpZ2luKS50b0JlKG5ldyBVUkwocGFnZS51cmwoKSkub3JpZ2luKTtcbiAgICBleHBlY3QobWVkaWFVcmwucGF0aG5hbWUpLnRvQmUoXCIvYXBpL3Byb3h5XCIpO1xuICAgIGV4cGVjdChtZWRpYVVybC5zZWFyY2hQYXJhbXMuZ2V0KFwiYWRcIikpLnRvQmUoXCJoZXVyaXN0aWNcIik7XG4gICAgZXhwZWN0KG1lZGlhVXJsLnNlYXJjaFBhcmFtcy5nZXRBbGwoXCJhZGt3XCIpKS50b0VxdWFsKFtcInJ1bnRpbWUtcHJvbW9cIiwgXCJzcG9uc29yXCJdKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL+W5v+WRiui/h+a7pDog5ZCv5Y+R5byPLyB9KS5jbGljaygpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwibWVudWl0ZW1yYWRpb1wiLCB7IG5hbWU6IFwi5r+A6L+bXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWFkLWZpbHRlci1tb2RlXCIsIFwiYWdncmVzc2l2ZVwiKTtcbiAgICBtZWRpYVVybCA9IG5ldyBVUkwoKGF3YWl0IHZpZGVvLmdldEF0dHJpYnV0ZShcImRhdGEtbWVkaWEtc291cmNlXCIpKSEsIHBhZ2UudXJsKCkpO1xuICAgIGV4cGVjdChtZWRpYVVybC5zZWFyY2hQYXJhbXMuZ2V0KFwiYWRcIikpLnRvQmUoXCJhZ2dyZXNzaXZlXCIpO1xuXG4gICAgYXdhaXQgcGFnZS5sb2NhdG9yKFwiLmRlc2t0b3AtYWQtZmlsdGVyLXRyaWdnZXJcIikuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcIm1lbnVpdGVtcmFkaW9cIiwgeyBuYW1lOiBcIuWFs+mXrVwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllcikudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1hZC1maWx0ZXItbW9kZVwiLCBcIm9mZlwiKTtcbiAgICBtZWRpYVVybCA9IG5ldyBVUkwoKGF3YWl0IHZpZGVvLmdldEF0dHJpYnV0ZShcImRhdGEtbWVkaWEtc291cmNlXCIpKSEsIHBhZ2UudXJsKCkpO1xuICAgIGV4cGVjdChtZWRpYVVybC5zZWFyY2hQYXJhbXMuZ2V0KFwiYWRcIikpLnRvQmUoXCJvZmZcIik7XG4gIH0pO1xufSk7XG5cbmNvbnN0IGVuYWJsZWRWaWRlb1RvZ2V0aGVyID0ge1xuICBlbmFibGVkOiB0cnVlLFxuICBzY3JpcHRVcmw6IFwiaHR0cHM6Ly9zY3JpcHRzLmV4YW1wbGUvdmlkZW8tdG9nZXRoZXIuanNcIixcbiAgc2V0dGluZ1VybDogXCJodHRwczovL3NjcmlwdHMuZXhhbXBsZS9zZXR0aW5nc1wiLFxufTtcblxuYXN5bmMgZnVuY3Rpb24gaW5zdGFsbFZpZGVvVG9nZXRoZXJCcmlkZ2UoY29udGV4dDogQnJvd3NlckNvbnRleHQpIHtcbiAgYXdhaXQgY29udGV4dC5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICBjb25zdCBldmlkZW5jZSA9IHsgY3JlYXRlZDogMCwgam9pbmVkOiBbXSBhcyBzdHJpbmdbXSwgc2V0dGluZ3M6IDAgfTtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkod2luZG93LCBcIl9fdDM4VmlkZW9Ub2dldGhlckV2aWRlbmNlXCIsIHsgdmFsdWU6IGV2aWRlbmNlIH0pO1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eSh3aW5kb3csIFwiX19VWFVfVklERU9fVE9HRVRIRVJfTU9DS19fXCIsIHsgdmFsdWU6IHtcbiAgICAgIGNyZWF0ZVJvb206IGFzeW5jICgpID0+IHsgZXZpZGVuY2UuY3JlYXRlZCArPSAxOyByZXR1cm4geyByb29tSWQ6IFwiUk9PTS0xMjNcIiB9OyB9LFxuICAgICAgam9pblJvb206IGFzeW5jIChyb29tSWQ6IHN0cmluZykgPT4ge1xuICAgICAgICBpZiAocm9vbUlkID09PSBcIkZBSUxcIikgdGhyb3cgbmV3IEVycm9yKFwibW9jayBmYWlsdXJlXCIpO1xuICAgICAgICBldmlkZW5jZS5qb2luZWQucHVzaChyb29tSWQpO1xuICAgICAgfSxcbiAgICAgIG9wZW5TZXR0aW5nczogYXN5bmMgKCkgPT4geyBldmlkZW5jZS5zZXR0aW5ncyArPSAxOyB9LFxuICAgIH0gfSk7XG4gIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBpbnN0YWxsT2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2UoY29udGV4dDogQnJvd3NlckNvbnRleHQpIHtcbiAgYXdhaXQgY29udGV4dC5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICBjb25zdCBldmlkZW5jZSA9IHsgY3JlYXRlZDogW10gYXMgQXJyYXk8W3N0cmluZywgc3RyaW5nXT4sIGpvaW5lZDogW10gYXMgQXJyYXk8W3N0cmluZywgc3RyaW5nXT4gfTtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkod2luZG93LCBcIl9fdDM5T2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2VcIiwgeyB2YWx1ZTogZXZpZGVuY2UgfSk7XG4gIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiByZWFkT2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2UocGFnZTogaW1wb3J0KFwiQHBsYXl3cmlnaHQvdGVzdFwiKS5QYWdlKSB7XG4gIHJldHVybiBwYWdlLmV2YWx1YXRlKCgpID0+ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fdDM5T2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2U6IHtcbiAgICBjcmVhdGVkOiBBcnJheTxbc3RyaW5nLCBzdHJpbmddPjsgam9pbmVkOiBBcnJheTxbc3RyaW5nLCBzdHJpbmddPjtcbiAgfSB9KS5fX3QzOU9mZmljaWFsVmlkZW9Ub2dldGhlckV2aWRlbmNlKTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gcmVhZFZpZGVvVG9nZXRoZXJFdmlkZW5jZShwYWdlOiBpbXBvcnQoXCJAcGxheXdyaWdodC90ZXN0XCIpLlBhZ2UpIHtcbiAgcmV0dXJuIHBhZ2UuZXZhbHVhdGUoKCkgPT4gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgX190MzhWaWRlb1RvZ2V0aGVyRXZpZGVuY2U6IHtcbiAgICBjcmVhdGVkOiBudW1iZXI7IGpvaW5lZDogc3RyaW5nW107IHNldHRpbmdzOiBudW1iZXI7XG4gIH0gfSkuX190MzhWaWRlb1RvZ2V0aGVyRXZpZGVuY2UpO1xufVxuXG50ZXN0LmRlc2NyaWJlKFwiS1ZpZGVvIFQzOCBWaWRlb1RvZ2V0aGVyIGNvbnRyb2xsZXJcIiwgKCkgPT4ge1xuICB0ZXN0LnVzZSh7IGxvY2FsZTogXCJ6aC1DTlwiLCB0aW1lem9uZUlkOiBcIkFzaWEvVGFpcGVpXCIsIGNvbG9yU2NoZW1lOiBcImRhcmtcIiwgdmlld3BvcnQ6IHsgd2lkdGg6IDE0NDAsIGhlaWdodDogOTAwIH0sXG4gICAgdXNlckFnZW50OiBcIk1vemlsbGEvNS4wIChTTUFSVC1UVjsgTGludXg7IFRpemVuIDcuMCkgQXBwbGVXZWJLaXQvNTM3LjM2XCIgfSk7XG5cbiAgdGVzdChcImtlZXBzIHRoZSBkaXNhYmxlZCBlbnRyeSBleHBsYW5hdG9yeSwgbG9jYWxpemVkLCBhbmQgVFYta2V5Ym9hcmQgb3BlcmFibGUgd2l0aG91dCBsb2FkaW5nIGEgc2NyaXB0XCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGNvbnN0IHJlcXVlc3RVcmxzOiBzdHJpbmdbXSA9IFtdO1xuICAgIHBhZ2Uub24oXCJyZXF1ZXN0XCIsIChyZXF1ZXN0KSA9PiByZXF1ZXN0VXJscy5wdXNoKHJlcXVlc3QudXJsKCkpKTtcbiAgICBhd2FpdCBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2socGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCksIHJ1bnRpbWUudGhpcmRQYXJ0eVNjcmlwdHMudmlkZW9Ub2dldGhlciwgdHJ1ZSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPWRlc2t0b3AtbW92aWUmc291cmNlPWRlc2t0b3Atc291cmNlJmVwaXNvZGU9MFwiKTtcblxuICAgIGNvbnN0IHRyaWdnZXIgPSBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5LiA6LW355yLXCIgfSk7XG4gICAgYXdhaXQgdHJpZ2dlci5mb2N1cygpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFbnRlclwiKTtcbiAgICBjb25zdCBkaWFsb2cgPSBwYWdlLmdldEJ5Um9sZShcImRpYWxvZ1wiLCB7IG5hbWU6IFwiVmlkZW9Ub2dldGhlciDkuIDotbfnnItcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXZpZGVvdG9nZXRoZXItc3RhdGVcIiwgXCJkaXNhYmxlZFwiKTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nKS50b0NvbnRhaW5UZXh0KFwi6YOo572y566h55CG5ZGY5bCa5pyq6YCa6L+HIFdvcmtlciBSdW50aW1lQ29uZmlnIOS4jiBDU1Ag5ZCv55So56ys5LiJ5pa56ISa5pysXCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHRyaWdnZXIpLnRvQmVGb2N1c2VkKCk7XG5cbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1sb2NhbGU6ZGVza3RvcC1hY2NvdW50XCIsIFwiemgtVFdcIikpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlMYWJlbChcIuiqnuiogFwiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuS4gOi1t+eci1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJWaWRlb1RvZ2V0aGVyIOS4gOi1t+eci1wiIH0pKVxuICAgICAgLnRvQ29udGFpblRleHQoXCLpg6jnvbLnrqHnkIblk6HlsJrmnKrpgI/pgY4gV29ya2VyIFJ1bnRpbWVDb25maWcg6IiHIENTUCDllZ/nlKjnrKzkuInmlrnohbPmnKxcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIlZpZGVvVG9nZXRoZXIg5LiA6LW355yLXCIgfSkuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLpl5zplolcIiB9KS5jbGljaygpO1xuXG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtbG9jYWxlOmRlc2t0b3AtYWNjb3VudFwiLCBcImVuXCIpKTtcbiAgICBhd2FpdCBwYWdlLnJlbG9hZCgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5TGFiZWwoXCJMYW5ndWFnZVwiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIldhdGNoIHRvZ2V0aGVyXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIlZpZGVvVG9nZXRoZXJcIiB9KSlcbiAgICAgIC50b0NvbnRhaW5UZXh0KFwiaGFzIG5vdCBlbmFibGVkIHRoZSB0aGlyZC1wYXJ0eSBzY3JpcHQgdGhyb3VnaCBXb3JrZXIgUnVudGltZUNvbmZpZyBhbmQgQ1NQXCIpO1xuICAgIGV4cGVjdChyZXF1ZXN0VXJscy5zb21lKCh1cmwpID0+IHVybC5pbmNsdWRlcyhcInZpZGVvLXRvZ2V0aGVyLmpzXCIpKSkudG9CZShmYWxzZSk7XG4gIH0pO1xuXG4gIHRlc3QoXCJjcmVhdGVzLCBqb2lucywgY29uZmlndXJlcywgcmVqZWN0cyBmYWlsdXJlcywgYW5kIGtlZXBzIHJvb20gc3RhdGUgb3V0IG9mIHN0b3JhZ2UgYW5kIHJlcXVlc3RzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGxldCBzY3JpcHRSZXF1ZXN0cyA9IDA7XG4gICAgY29uc3QgcmVxdWVzdEV2aWRlbmNlOiBBcnJheTx7IHVybDogc3RyaW5nOyBib2R5OiBzdHJpbmcgfCBudWxsIH0+ID0gW107XG4gICAgcGFnZS5vbihcInJlcXVlc3RcIiwgKHJlcXVlc3QpID0+IHJlcXVlc3RFdmlkZW5jZS5wdXNoKHsgdXJsOiByZXF1ZXN0LnVybCgpLCBib2R5OiByZXF1ZXN0LnBvc3REYXRhKCkgfSkpO1xuICAgIGF3YWl0IHBhZ2UuY29udGV4dCgpLnJvdXRlKGVuYWJsZWRWaWRlb1RvZ2V0aGVyLnNjcmlwdFVybCwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgICBzY3JpcHRSZXF1ZXN0cyArPSAxO1xuICAgICAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1czogMjAwLCBjb250ZW50VHlwZTogXCJ0ZXh0L2phdmFzY3JpcHRcIiwgYm9keTogXCJcIiB9KTtcbiAgICB9KTtcbiAgICBhd2FpdCBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2socGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IGluc3RhbGxWaWRlb1RvZ2V0aGVyQnJpZGdlKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBtb2NrV29ya2VyKHBhZ2UuY29udGV4dCgpLCBlbmFibGVkVmlkZW9Ub2dldGhlciwgdHJ1ZSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPWRlc2t0b3AtbW92aWUmc291cmNlPWRlc2t0b3Atc291cmNlJmVwaXNvZGU9MFwiKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLkuIDotbfnnItcIiB9KS5jbGljaygpO1xuICAgIGNvbnN0IGRpYWxvZyA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJWaWRlb1RvZ2V0aGVyIOS4gOi1t+eci1wiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtdmlkZW90b2dldGhlci1zdGF0ZVwiLCBcInJlYWR5XCIpO1xuICAgIGNvbnN0IHJvb21JbnB1dCA9IHBhZ2UuZ2V0QnlMYWJlbChcIuaIv+mXtCBJRFwiKTtcbiAgICBhd2FpdCBleHBlY3Qocm9vbUlucHV0KS50b0JlRm9jdXNlZCgpO1xuICAgIGF3YWl0IHJvb21JbnB1dC5maWxsKFwiUk9PTS0xMjNcIik7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkFycm93UmlnaHRcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliJvlu7rmiL/pl7RcIiB9KSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRW50ZXJcIik7XG4gICAgYXdhaXQgZXhwZWN0KHJvb21JbnB1dCkudG9IYXZlVmFsdWUoXCJST09NLTEyM1wiKTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nKS50b0NvbnRhaW5UZXh0KFwi5oi/6Ze05bey5Yib5bu6OiBST09NLTEyM1wiKTtcblxuICAgIGF3YWl0IHJvb21JbnB1dC5maWxsKFwiUk9PTS00NTZcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWKoOWFpeaIv+mXtFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9Db250YWluVGV4dChcIuW3suWKoOWFpeaIv+mXtDogUk9PTS00NTZcIik7XG4gICAgYXdhaXQgcm9vbUlucHV0LmZpbGwoXCJGQUlMXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliqDlhaXmiL/pl7RcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cuZ2V0QnlSb2xlKFwiYWxlcnRcIikpLnRvSGF2ZVRleHQoXCLmk43kvZzlpLHotKXvvIzor7fmo4Dmn6XphY3nva7lkI7ph43or5XjgIJcIik7XG4gICAgYXdhaXQgcm9vbUlucHV0LmZpbGwoXCJhYlwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Yqg5YWl5oi/6Ze0XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nLmdldEJ5Um9sZShcImFsZXJ0XCIpKS50b0hhdmVUZXh0KFwi5oi/6Ze0IElEIOWPquiDveWMheWQq+Wtl+avjeOAgeaVsOWtl+OAgeS4i+WIkue6v+WSjOi/nuWtl+espuOAglwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YWN572uXCIgfSkuY2xpY2soKTtcblxuICAgIGV4cGVjdChhd2FpdCByZWFkVmlkZW9Ub2dldGhlckV2aWRlbmNlKHBhZ2UpKS50b0VxdWFsKHsgY3JlYXRlZDogMSwgam9pbmVkOiBbXCJST09NLTQ1NlwiXSwgc2V0dGluZ3M6IDEgfSk7XG4gICAgZXhwZWN0KHNjcmlwdFJlcXVlc3RzKS50b0JlKDApO1xuICAgIGV4cGVjdChwYWdlLnVybCgpKS5ub3QudG9NYXRjaCgvUk9PTS18cm9vbUlkL2kpO1xuICAgIGNvbnN0IHN0b3JlZCA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gSlNPTi5zdHJpbmdpZnkoT2JqZWN0LmVudHJpZXMobG9jYWxTdG9yYWdlKSkpO1xuICAgIGV4cGVjdChzdG9yZWQpLm5vdC50b01hdGNoKC9ST09NLTEyM3xST09NLTQ1Ni8pO1xuICAgIGV4cGVjdChKU09OLnN0cmluZ2lmeShyZXF1ZXN0RXZpZGVuY2UpKS5ub3QudG9NYXRjaCgvUk9PTS0xMjN8Uk9PTS00NTZ8XFxiRkFJTFxcYi8pO1xuXG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVzY2FwZVwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuS4gOi1t+eci1wiIH0pKS50b0JlRm9jdXNlZCgpO1xuICB9KTtcblxuICB0ZXN0KFwicmVwb3J0cyBhIGxvY2FsbHkgaW50ZXJjZXB0ZWQgc2NyaXB0LWxvYWQgZmFpbHVyZSB3aXRob3V0IGV4cG9zaW5nIHJvb20gY29udHJvbHNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgbGV0IHNjcmlwdFJlcXVlc3RzID0gMDtcbiAgICBhd2FpdCBwYWdlLmNvbnRleHQoKS5yb3V0ZShlbmFibGVkVmlkZW9Ub2dldGhlci5zY3JpcHRVcmwsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgICAgc2NyaXB0UmVxdWVzdHMgKz0gMTtcbiAgICAgIGF3YWl0IHJvdXRlLmFib3J0KFwiYmxvY2tlZGJ5Y2xpZW50XCIpO1xuICAgIH0pO1xuICAgIGF3YWl0IGluc3RhbGxWaXJ0dWFsTWVkaWFDbG9jayhwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSwgZW5hYmxlZFZpZGVvVG9nZXRoZXIsIHRydWUpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1kZXNrdG9wLW1vdmllJnNvdXJjZT1kZXNrdG9wLXNvdXJjZSZlcGlzb2RlPTBcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuS4gOi1t+eci1wiIH0pLmNsaWNrKCk7XG4gICAgY29uc3QgZGlhbG9nID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIlZpZGVvVG9nZXRoZXIg5LiA6LW355yLXCIgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9IYXZlQXR0cmlidXRlKFwiZGF0YS12aWRlb3RvZ2V0aGVyLXN0YXRlXCIsIFwiZXJyb3JcIik7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeVJvbGUoXCJhbGVydFwiKSkudG9IYXZlVGV4dChcIlZpZGVvVG9nZXRoZXIg5Yqg6L295aSx6LSl5oiW5pyq5o+Q5L6b5YW85a655o6l5Y+j44CCXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5TGFiZWwoXCLmiL/pl7QgSURcIikpLnRvSGF2ZUNvdW50KDApO1xuICAgIGV4cGVjdChzY3JpcHRSZXF1ZXN0cykudG9CZUdyZWF0ZXJUaGFuKDApO1xuICB9KTtcblxuICB0ZXN0KFwiYWRhcHRzIHRoZSBvZmZpY2lhbCBhc3luY2hyb25vdXMgdmlkZW9Ub2dldGhlckV4dGVuc2lvbiBBUElcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5jb250ZXh0KCkucm91dGUoZW5hYmxlZFZpZGVvVG9nZXRoZXIuc2NyaXB0VXJsLCBhc3luYyAocm91dGUpID0+IHtcbiAgICAgIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IDIwMCwgY29udGVudFR5cGU6IFwidGV4dC9qYXZhc2NyaXB0XCIsIGJvZHk6IGBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgd2luZG93LnZpZGVvVG9nZXRoZXJFeHRlbnNpb24gPSB7XG4gICAgICAgICAgQ3JlYXRlUm9vbTogYXN5bmMgKG5hbWUsIHBhc3N3b3JkKSA9PiB3aW5kb3cuX190MzlPZmZpY2lhbFZpZGVvVG9nZXRoZXJFdmlkZW5jZS5jcmVhdGVkLnB1c2goW25hbWUsIHBhc3N3b3JkXSksXG4gICAgICAgICAgSm9pblJvb206IGFzeW5jIChuYW1lLCBwYXNzd29yZCkgPT4gd2luZG93Ll9fdDM5T2ZmaWNpYWxWaWRlb1RvZ2V0aGVyRXZpZGVuY2Uuam9pbmVkLnB1c2goW25hbWUsIHBhc3N3b3JkXSksXG4gICAgICAgIH07XG4gICAgICB9LCAyNSk7YCB9KTtcbiAgICB9KTtcbiAgICBhd2FpdCBpbnN0YWxsVmlydHVhbE1lZGlhQ2xvY2socGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IGluc3RhbGxPZmZpY2lhbFZpZGVvVG9nZXRoZXJFdmlkZW5jZShwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSwgZW5hYmxlZFZpZGVvVG9nZXRoZXIsIHRydWUpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1kZXNrdG9wLW1vdmllJnNvdXJjZT1kZXNrdG9wLXNvdXJjZSZlcGlzb2RlPTBcIik7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5LiA6LW355yLXCIgfSkuY2xpY2soKTtcbiAgICBjb25zdCBkaWFsb2cgPSBwYWdlLmdldEJ5Um9sZShcImRpYWxvZ1wiLCB7IG5hbWU6IFwiVmlkZW9Ub2dldGhlciDkuIDotbfnnItcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXZpZGVvdG9nZXRoZXItc3RhdGVcIiwgXCJyZWFkeVwiKTtcbiAgICBjb25zdCByb29tSW5wdXQgPSBwYWdlLmdldEJ5TGFiZWwoXCLmiL/pl7QgSURcIik7XG4gICAgYXdhaXQgcm9vbUlucHV0LmZpbGwoXCJhYlwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Yib5bu65oi/6Ze0XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nLmdldEJ5Um9sZShcImFsZXJ0XCIpKS50b0hhdmVUZXh0KFwi5oi/6Ze0IElEIOWPquiDveWMheWQq+Wtl+avjeOAgeaVsOWtl+OAgeS4i+WIkue6v+WSjOi/nuWtl+espuOAglwiKTtcbiAgICBleHBlY3QoYXdhaXQgcmVhZE9mZmljaWFsVmlkZW9Ub2dldGhlckV2aWRlbmNlKHBhZ2UpKS50b0VxdWFsKHsgY3JlYXRlZDogW10sIGpvaW5lZDogW10gfSk7XG4gICAgYXdhaXQgcm9vbUlucHV0LmZpbGwoXCJST09NLU9GRklDSUFMXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliJvlu7rmiL/pl7RcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cpLnRvQ29udGFpblRleHQoXCLmiL/pl7Tlt7LliJvlu7o6IFJPT00tT0ZGSUNJQUxcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWKoOWFpeaIv+mXtFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9Db250YWluVGV4dChcIuW3suWKoOWFpeaIv+mXtDogUk9PTS1PRkZJQ0lBTFwiKTtcbiAgICBleHBlY3QoYXdhaXQgcmVhZE9mZmljaWFsVmlkZW9Ub2dldGhlckV2aWRlbmNlKHBhZ2UpKS50b0VxdWFsKHtcbiAgICAgIGNyZWF0ZWQ6IFtbXCJST09NLU9GRklDSUFMXCIsIFwiXCJdXSwgam9pbmVkOiBbW1wiUk9PTS1PRkZJQ0lBTFwiLCBcIlwiXV0sXG4gICAgfSk7XG4gIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUF5QyxrQkFBa0I7QUFFaEYsTUFBTUMsT0FBTyxHQUFHO0VBQ2RDLE9BQU8sRUFBRTtJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxLQUFLLEVBQUUsT0FBTztJQUFFQyxXQUFXLEVBQUU7RUFBRSxDQUFDO0VBQzVEQyxJQUFJLEVBQUU7SUFBRUMsSUFBSSxFQUFFLFVBQVU7SUFBRUMsS0FBSyxFQUFFLFVBQVU7SUFBRUMsV0FBVyxFQUFFLGVBQWU7SUFBRUMsT0FBTyxFQUFFO0VBQVksQ0FBQztFQUNqR0MsWUFBWSxFQUFFO0lBQUVDLE9BQU8sRUFBRSxJQUFJO0lBQUVDLE9BQU8sRUFBRTtFQUFNLENBQUM7RUFBRUMsVUFBVSxFQUFFLEVBQUU7RUFDL0RDLGlCQUFpQixFQUFFO0lBQUVDLGFBQWEsRUFBRTtNQUFFQyxPQUFPLEVBQUUsS0FBSztNQUFFQyxTQUFTLEVBQUUsSUFBSTtNQUFFQyxVQUFVLEVBQUU7SUFBSztFQUFFLENBQUM7RUFBRUMsYUFBYSxFQUFFO0FBQzlHLENBQUM7QUFDRCxNQUFNQyxNQUFNLEdBQUc7RUFBRUMsRUFBRSxFQUFFLGdCQUFnQjtFQUFFQyxTQUFTLEVBQUUsQ0FBQztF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