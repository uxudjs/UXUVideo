// b68212322a2e3ae05bf5db1e80f8c9e79de4dc42
import { expect, test } from "@playwright/test";
import axe from "axe-core";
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
    danmaku: true
  },
  adKeywords: ["server-ad"],
  thirdPartyScripts: {
    videoTogether: {
      enabled: false,
      scriptUrl: null,
      settingUrl: null
    }
  },
  authenticated: true
};
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context) {
  let accountId = "account-a";
  let role = "super_admin";
  let danmakuRequests = 0;
  const documents = new Map();
  const document = id => {
    if (!documents.has(id)) documents.set(id, {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {},
        sources: [{
          id: "source-a",
          updatedAt: 1,
          name: "Fixture A",
          baseUrl: "https://catalog-a.example",
          enabled: true,
          searchPath: "/api.php/provide/vod/",
          detailPath: "/api.php/provide/vod/"
        }, {
          id: "source-b",
          updatedAt: 1,
          name: "Fixture B",
          baseUrl: "https://catalog-b.example",
          enabled: true,
          searchPath: "/api.php/provide/vod/",
          detailPath: "/api.php/provide/vod/"
        }],
        subscriptions: [],
        tombstones: []
      }
    });
    return documents.get(id);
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
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/config") return json(route, runtime);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId,
        profileId: accountId,
        username: accountId,
        name: accountId,
        role,
        customPermissions: [],
        mode: "managed"
      }
    });
    if (path === "/api/user/config" && request.method() === "GET") return json(route, document(accountId));
    if (path === "/api/user/config" && request.method() === "POST") {
      const body = request.postDataJSON();
      const current = document(accountId);
      documents.set(accountId, {
        kind: "config",
        version: current.version + 1,
        updatedAt: Date.now(),
        payload: body.payload
      });
      return json(route, documents.get(accountId));
    }
    if (path === "/api/user/sync") return json(route, library);
    if (path === "/api/detail") return json(route, {
      success: true,
      data: {
        vod_id: new URL(request.url()).searchParams.get("id") || "movie-1",
        vod_name: "Fixture movie",
        source: new URL(request.url()).searchParams.get("source") || "source-a",
        episodes: [{
          name: "Episode 1",
          url: "https://media.example/one.mp4",
          index: 0
        }]
      }
    });
    if (path === "/api/danmaku") {
      danmakuRequests += 1;
      return json(route, {
        data: []
      });
    }
    if (path === "/api/proxy") return route.fulfill({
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
    document,
    setAccount: next => {
      accountId = next;
    },
    setRole: next => {
      role = next;
    },
    danmakuRequests: () => danmakuRequests
  };
}
function localeChoice(page, value) {
  const label = value === "zh-CN" ? "简体中文" : value === "zh-TW" ? "繁體中文" : "English";
  return page.locator('[data-settings-section="display"]').getByRole("button", {
    name: new RegExp(label)
  });
}
test.describe("KVideo T18 player and danmaku settings", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("persists visible settings, rejects credential URLs, and updates the live player snapshot", async ({
    page
  }) => {
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    await localeChoice(page, "zh-TW").click();
    await expect(page.getByRole("heading", {
      name: "播放器設定"
    })).toBeVisible();
    await localeChoice(page, "en").click();
    const player = page.locator('[data-settings-section="player"]');
    const danmaku = page.locator('[data-settings-section="danmaku-apis"]');
    await expect(player.getByLabel("Auto-play next episode")).toBeChecked();
    await expect(player.getByLabel("Skip intro")).toHaveCount(0);
    await expect(player.getByLabel("Intro duration (seconds)")).toHaveCount(0);
    await expect(player.getByLabel("Skip outro")).toHaveCount(0);
    await expect(player.getByLabel("Outro remaining (seconds)")).toHaveCount(0);
    await expect(player.getByLabel("Enable VideoTogether")).not.toBeChecked();
    await expect(player.getByLabel("Enable danmaku")).toBeDisabled();
    await expect(player.locator(".player-danmaku-api")).toHaveCount(0);
    await expect(danmaku.locator(".danmaku-api-empty")).toContainText("No danmaku APIs");
    await player.getByLabel("Default fullscreen mode").selectOption("native");
    await player.getByRole("button", {
      name: "30 s"
    }).click();
    await player.getByLabel("Playback proxy mode").selectOption("always");
    await player.getByLabel("Auto-play next episode").uncheck();
    await player.getByLabel("Show playback mode").check();
    await player.getByLabel("Enable VideoTogether").check();
    await player.getByLabel("Ad filtering").selectOption("aggressive");
    await player.getByLabel("Ad keyword").fill("custom-ad");
    await player.getByRole("button", {
      name: "Add",
      exact: true
    }).click();
    await player.getByLabel(/Danmaku opacity/).fill("80");
    await player.getByLabel("Danmaku font size").selectOption("24");
    await player.getByLabel("Danmaku display area").selectOption("0.75");
    await danmaku.getByLabel("API name").fill("Unsafe");
    await danmaku.getByLabel("API URL (https://…)").fill("https://danmaku.example/custom?access_token=fixture");
    await danmaku.getByRole("button", {
      name: "Add",
      exact: true
    }).click();
    await expect(danmaku.getByRole("alert")).toContainText("must not contain token");
    await danmaku.getByLabel("API name").fill("Personal API");
    await danmaku.getByLabel("API URL (https://…)").fill("https://personal.example/danmaku");
    await danmaku.getByRole("button", {
      name: "Add",
      exact: true
    }).click();
    await expect(danmaku.locator(".danmaku-api-empty")).toHaveCount(0);
    const preferred = danmaku.getByRole("button", {
      name: "Set as preferred Personal API"
    });
    await expect(preferred).toHaveAttribute("aria-pressed", "false");
    await expect(player.getByLabel("Enable danmaku")).toBeDisabled();
    await preferred.click();
    await expect(player.getByLabel("Enable danmaku")).toBeEnabled();
    await player.getByLabel("Enable danmaku").check();
    await expect.poll(() => {
      var _worker$document$payl;
      return (_worker$document$payl = worker.document("account-a").payload.fields.proxyMode) === null || _worker$document$payl === void 0 ? void 0 : _worker$document$payl.value;
    }).toBe("always");
    await expect.poll(() => {
      var _worker$document$payl2;
      return (_worker$document$payl2 = worker.document("account-a").payload.fields.videoTogetherEnabled) === null || _worker$document$payl2 === void 0 ? void 0 : _worker$document$payl2.value;
    }).toBe(true);
    await expect.poll(() => {
      var _worker$document$payl3;
      return (_worker$document$payl3 = worker.document("account-a").payload.fields.activeDanmakuApiId) === null || _worker$document$payl3 === void 0 ? void 0 : _worker$document$payl3.value;
    }).toMatch(/^danmaku-/);
    expect(JSON.stringify(worker.document("account-a"))).not.toContain("access_token");
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 1000
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.addScriptTag({
      content: axe.source
    });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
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
    await page.goto("./player/?id=movie-1&source=source-a");
    const media = page.locator(".media-player");
    await expect(media).toHaveAttribute("data-proxy-mode", "always");
    await expect(media).toHaveAttribute("data-fullscreen-type", "native");
    await expect(media).toHaveAttribute("data-seek-step", "30");
    await expect(media).toHaveAttribute("data-auto-next-episode", "false");
    await expect(media).toHaveAttribute("data-auto-skip-intro", "false");
    await expect(media).toHaveAttribute("data-auto-skip-outro", "false");
    await expect(media).toHaveAttribute("data-ad-filter-mode", "aggressive");
    await expect(media).toHaveAttribute("data-danmaku-enabled", "true");
    await expect.poll(worker.danmakuRequests).toBeGreaterThan(0);
    await expect(page.getByRole("button", {
      name: "Watch together"
    })).toBeVisible();
    await expect(page.getByLabel("视频播放器")).toHaveAttribute("data-media-source", /\/api\/proxy\?.*one\.mp4/);
    await page.reload();
    await expect(page.locator(".media-player")).toHaveAttribute("data-proxy-mode", "always");
    await page.waitForLoadState("networkidle");
    const requestsWithSelection = worker.danmakuRequests();
    await page.goto("./settings/");
    await localeChoice(page, "en").click();
    const settingsPlayer = page.locator('[data-settings-section="player"]');
    const settingsDanmaku = page.locator('[data-settings-section="danmaku-apis"]');
    await settingsDanmaku.getByRole("button", {
      name: "Remove Personal API"
    }).click();
    await expect(settingsPlayer.getByLabel("Enable danmaku")).toBeDisabled();
    await expect(settingsPlayer.getByLabel("Enable danmaku")).not.toBeChecked();
    await expect.poll(() => {
      var _worker$document$payl4;
      return (_worker$document$payl4 = worker.document("account-a").payload.fields.activeDanmakuApiId) === null || _worker$document$payl4 === void 0 ? void 0 : _worker$document$payl4.value;
    }).toBeNull();
    await expect.poll(() => {
      var _worker$document$payl5;
      return (_worker$document$payl5 = worker.document("account-a").payload.fields.danmakuEnabled) === null || _worker$document$payl5 === void 0 ? void 0 : _worker$document$payl5.value;
    }).toBe(false);
    await page.goto("./player/?id=movie-1&source=source-a");
    await expect(page.locator(".media-player")).toHaveAttribute("data-danmaku-enabled", "false");
    await page.waitForLoadState("networkidle");
    expect(worker.danmakuRequests()).toBe(requestsWithSelection);
  });
  test("migrates a legacy snapshot once and keeps defaults isolated for a restricted second account", async ({
    page
  }) => {
    await page.addInitScript(() => localStorage.setItem("kvideo-settings", JSON.stringify({
      proxyMode: "always",
      autoSkipIntro: true,
      skipIntroSeconds: 45,
      danmakuOpacity: 0.8
    })));
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    await expect.poll(() => {
      var _worker$document$payl6;
      return (_worker$document$payl6 = worker.document("account-a").payload.fields.skipIntroSeconds) === null || _worker$document$payl6 === void 0 ? void 0 : _worker$document$payl6.value;
    }).toBe(45);
    expect(worker.document("account-a").payload.fields.videoSkipRules).toBeUndefined();
    expect(await page.evaluate(() => localStorage.getItem("uxuv-player-settings-account-migration-v1"))).toBe("account-a");
    await page.goto("./player/?id=movie-1&source=source-a");
    await expect(page.locator(".media-player")).toHaveAttribute("data-auto-skip-intro", "false");
    await page.goto("./settings");
    worker.setAccount("account-b");
    worker.setRole("viewer");
    await page.reload();
    const player = page.locator('[data-settings-section="player"]');
    await expect(player.locator(".settings-restriction")).toBeVisible();
    await expect(player.getByLabel("自动下一集")).toBeDisabled();
    await expect(player.getByLabel("跳过片头")).toHaveCount(0);
    await expect(player.getByLabel("代理播放模式")).toHaveValue("retry");
    expect(worker.document("account-b").payload.fields.proxyMode).toBeUndefined();
  });
  test("edits an isolated per-video rule without resetting playback and restores focus", async ({
    page
  }) => {
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    await localeChoice(page, "en").click();
    await page.goto("./player/?id=movie-1&source=source-a");
    const media = page.locator(".media-player");
    await expect(media).toHaveAttribute("data-auto-skip-intro", "false");
    const trigger = page.getByRole("button", {
      name: "Skip settings"
    });
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "Skip settings"
    });
    await expect(dialog.getByLabel("Skip intro")).toBeFocused();
    await dialog.getByLabel("Skip intro").check();
    await dialog.getByLabel("Intro duration (seconds)").fill("601");
    await dialog.getByRole("button", {
      name: "Save"
    }).click();
    await expect(dialog.getByRole("alert")).toContainText("0 to 600");
    await dialog.getByLabel("Intro duration (seconds)").fill("12");
    await dialog.getByLabel("Skip outro").check();
    await dialog.getByLabel("Outro remaining (seconds)").fill("34");
    await page.getByLabel("视频播放器").evaluate(video => {
      Object.defineProperty(video, "currentTime", {
        configurable: true,
        writable: true,
        value: 42
      });
    });
    await dialog.getByRole("button", {
      name: "Save"
    }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.getByLabel("视频播放器").evaluate(video => video.currentTime)).toBe(42);
    await expect(media).toHaveAttribute("data-auto-skip-intro", "true");
    await expect(media).toHaveAttribute("data-auto-skip-outro", "true");
    await expect.poll(() => {
      var _worker$document$payl7;
      return (_worker$document$payl7 = worker.document("account-a").payload.fields.videoSkipRules) === null || _worker$document$payl7 === void 0 ? void 0 : _worker$document$payl7.value;
    }).toMatchObject({
      "standard:source-a:movie-1": {
        introEnabled: true,
        introSeconds: 12,
        outroEnabled: true,
        outroSeconds: 34
      }
    });
    await trigger.click();
    await expect(dialog.getByLabel("Intro duration (seconds)")).toHaveValue("12");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.goto("./player/?id=movie-2&source=source-a");
    await expect(page.locator(".media-player")).toHaveAttribute("data-auto-skip-intro", "false");
    await page.goto("./player/?id=movie-1&source=source-b");
    await expect(page.locator(".media-player")).toHaveAttribute("data-auto-skip-intro", "false");
    await page.goto("./player/?id=movie-1&source=source-a");
    await expect(page.locator(".media-player")).toHaveAttribute("data-auto-skip-intro", "true");
    await page.setViewportSize({
      width: 320,
      height: 800
    });
    const restoredTrigger = page.getByRole("button", {
      name: "Skip settings"
    });
    await restoredTrigger.click();
    const restoredDialog = page.getByRole("dialog", {
      name: "Skip settings"
    });
    const undersized = await restoredDialog.locator("button, input[type=number], .player-skip-rule-toggle").evaluateAll(elements => elements.map(element => ({
      label: element.getAttribute("aria-label") || element.textContent,
      height: element.getBoundingClientRect().height
    })).filter(({
      height
    }) => height < 44));
    expect(undersized).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.addScriptTag({
      content: axe.source
    });
    const violations = await restoredDialog.evaluate(async element => {
      const result = await window.axe.run(element, {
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
    await restoredDialog.getByRole("button", {
      name: "Delete rule"
    }).click();
    await expect(restoredDialog).toBeHidden();
    await expect.poll(() => {
      var _worker$document$payl8;
      return (_worker$document$payl8 = worker.document("account-a").payload.fields.videoSkipRules) === null || _worker$document$payl8 === void 0 ? void 0 : _worker$document$payl8.value;
    }).toEqual({});
    await expect(page.locator(".media-player")).toHaveAttribute("data-auto-skip-intro", "false");
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwicnVudGltZSIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsImpzb24iLCJyb3V0ZSIsImJvZHkiLCJzdGF0dXMiLCJmdWxmaWxsIiwiY29udGVudFR5cGUiLCJKU09OIiwic3RyaW5naWZ5IiwibW9ja1dvcmtlciIsImNvbnRleHQiLCJhY2NvdW50SWQiLCJyb2xlIiwiZGFubWFrdVJlcXVlc3RzIiwiZG9jdW1lbnRzIiwiTWFwIiwiZG9jdW1lbnQiLCJpZCIsImhhcyIsInNldCIsImtpbmQiLCJ2ZXJzaW9uIiwidXBkYXRlZEF0IiwicGF5bG9hZCIsImZpZWxkcyIsInNvdXJjZXMiLCJiYXNlVXJsIiwic2VhcmNoUGF0aCIsImRldGFpbFBhdGgiLCJzdWJzY3JpcHRpb25zIiwidG9tYnN0b25lcyIsImdldCIsImxpYnJhcnkiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwicmVxdWVzdCIsInBhdGgiLCJVUkwiLCJ1cmwiLCJwYXRobmFtZSIsInNlc3Npb24iLCJwcm9maWxlSWQiLCJ1c2VybmFtZSIsImN1c3RvbVBlcm1pc3Npb25zIiwibW9kZSIsIm1ldGhvZCIsInBvc3REYXRhSlNPTiIsImN1cnJlbnQiLCJEYXRlIiwibm93Iiwic3VjY2VzcyIsImRhdGEiLCJ2b2RfaWQiLCJzZWFyY2hQYXJhbXMiLCJ2b2RfbmFtZSIsInNvdXJjZSIsImVwaXNvZGVzIiwiaW5kZXgiLCJoZWFkZXJzIiwiZXJyb3IiLCJjb2RlIiwic2V0QWNjb3VudCIsIm5leHQiLCJzZXRSb2xlIiwibG9jYWxlQ2hvaWNlIiwicGFnZSIsInZhbHVlIiwibGFiZWwiLCJsb2NhdG9yIiwiZ2V0QnlSb2xlIiwiUmVnRXhwIiwiZGVzY3JpYmUiLCJ1c2UiLCJsb2NhbGUiLCJ0aW1lem9uZUlkIiwiY29sb3JTY2hlbWUiLCJnb3RvIiwiY2xpY2siLCJ0b0JlVmlzaWJsZSIsInBsYXllciIsImdldEJ5TGFiZWwiLCJ0b0JlQ2hlY2tlZCIsInRvSGF2ZUNvdW50Iiwibm90IiwidG9CZURpc2FibGVkIiwidG9Db250YWluVGV4dCIsInNlbGVjdE9wdGlvbiIsInVuY2hlY2siLCJjaGVjayIsImZpbGwiLCJleGFjdCIsInByZWZlcnJlZCIsInRvSGF2ZUF0dHJpYnV0ZSIsInRvQmVFbmFibGVkIiwicG9sbCIsIl93b3JrZXIkZG9jdW1lbnQkcGF5bCIsInByb3h5TW9kZSIsInRvQmUiLCJfd29ya2VyJGRvY3VtZW50JHBheWwyIiwidmlkZW9Ub2dldGhlckVuYWJsZWQiLCJfd29ya2VyJGRvY3VtZW50JHBheWwzIiwiYWN0aXZlRGFubWFrdUFwaUlkIiwidG9NYXRjaCIsInRvQ29udGFpbiIsIndpZHRoIiwic2V0Vmlld3BvcnRTaXplIiwiaGVpZ2h0IiwiZXZhbHVhdGUiLCJkb2N1bWVudEVsZW1lbnQiLCJzY3JvbGxXaWR0aCIsImlubmVyV2lkdGgiLCJhZGRTY3JpcHRUYWciLCJjb250ZW50IiwidmlvbGF0aW9ucyIsInJlc3VsdCIsIndpbmRvdyIsInJ1biIsInJ1bk9ubHkiLCJ0eXBlIiwidmFsdWVzIiwiZmlsdGVyIiwiaW1wYWN0IiwidG9FcXVhbCIsIm1lZGlhIiwidG9CZUdyZWF0ZXJUaGFuIiwicmVsb2FkIiwid2FpdEZvckxvYWRTdGF0ZSIsInJlcXVlc3RzV2l0aFNlbGVjdGlvbiIsInNldHRpbmdzUGxheWVyIiwic2V0dGluZ3NEYW5tYWt1IiwiX3dvcmtlciRkb2N1bWVudCRwYXlsNCIsInRvQmVOdWxsIiwiX3dvcmtlciRkb2N1bWVudCRwYXlsNSIsImRhbm1ha3VFbmFibGVkIiwiYWRkSW5pdFNjcmlwdCIsImxvY2FsU3RvcmFnZSIsInNldEl0ZW0iLCJhdXRvU2tpcEludHJvIiwic2tpcEludHJvU2Vjb25kcyIsImRhbm1ha3VPcGFjaXR5IiwiX3dvcmtlciRkb2N1bWVudCRwYXlsNiIsInZpZGVvU2tpcFJ1bGVzIiwidG9CZVVuZGVmaW5lZCIsImdldEl0ZW0iLCJ0b0hhdmVWYWx1ZSIsInRyaWdnZXIiLCJkaWFsb2ciLCJ0b0JlRm9jdXNlZCIsInZpZGVvIiwiT2JqZWN0IiwiZGVmaW5lUHJvcGVydHkiLCJjb25maWd1cmFibGUiLCJ3cml0YWJsZSIsInRvQmVIaWRkZW4iLCJjdXJyZW50VGltZSIsIl93b3JrZXIkZG9jdW1lbnQkcGF5bDciLCJ0b01hdGNoT2JqZWN0IiwiaW50cm9FbmFibGVkIiwiaW50cm9TZWNvbmRzIiwib3V0cm9FbmFibGVkIiwib3V0cm9TZWNvbmRzIiwia2V5Ym9hcmQiLCJwcmVzcyIsInJlc3RvcmVkVHJpZ2dlciIsInJlc3RvcmVkRGlhbG9nIiwidW5kZXJzaXplZCIsImV2YWx1YXRlQWxsIiwiZWxlbWVudHMiLCJtYXAiLCJlbGVtZW50IiwiZ2V0QXR0cmlidXRlIiwidGV4dENvbnRlbnQiLCJnZXRCb3VuZGluZ0NsaWVudFJlY3QiLCJfd29ya2VyJGRvY3VtZW50JHBheWw4Il0sInNvdXJjZXMiOlsia3ZpZGVvLXBsYXllci1zZXR0aW5ncy5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgQnJvd3NlckNvbnRleHQsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcblxuY29uc3QgcnVudGltZSA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMS4wLjBcIiwgcGFnZXM6IFwiMC4xLjJcIiwgYXBpQ29udHJhY3Q6IDEgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlByaXZhdGUgdmlkZW9cIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogdHJ1ZSB9LCBhZEtleXdvcmRzOiBbXCJzZXJ2ZXItYWRcIl0sXG4gIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuXG50eXBlIENvbmZpZ0RvY3VtZW50ID0geyBraW5kOiBcImNvbmZpZ1wiOyB2ZXJzaW9uOiBudW1iZXI7IHVwZGF0ZWRBdDogbnVtYmVyOyBwYXlsb2FkOiB7XG4gIGZpZWxkczogUmVjb3JkPHN0cmluZywgeyB2YWx1ZTogdW5rbm93bjsgdXBkYXRlZEF0OiBudW1iZXIgfT47IHNvdXJjZXM6IHVua25vd25bXTsgc3Vic2NyaXB0aW9uczogdW5rbm93bltdOyB0b21ic3RvbmVzOiB1bmtub3duW107XG59IH07XG5cbmFzeW5jIGZ1bmN0aW9uIGpzb24ocm91dGU6IFJvdXRlLCBib2R5OiB1bmtub3duLCBzdGF0dXMgPSAyMDApIHtcbiAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1cywgY29udGVudFR5cGU6IFwiYXBwbGljYXRpb24vanNvblwiLCBib2R5OiBKU09OLnN0cmluZ2lmeShib2R5KSB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja1dvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCkge1xuICBsZXQgYWNjb3VudElkID0gXCJhY2NvdW50LWFcIjtcbiAgbGV0IHJvbGU6IFwidmlld2VyXCIgfCBcImFkbWluXCIgfCBcInN1cGVyX2FkbWluXCIgPSBcInN1cGVyX2FkbWluXCI7XG4gIGxldCBkYW5tYWt1UmVxdWVzdHMgPSAwO1xuICBjb25zdCBkb2N1bWVudHMgPSBuZXcgTWFwPHN0cmluZywgQ29uZmlnRG9jdW1lbnQ+KCk7XG4gIGNvbnN0IGRvY3VtZW50ID0gKGlkOiBzdHJpbmcpID0+IHtcbiAgICBpZiAoIWRvY3VtZW50cy5oYXMoaWQpKSBkb2N1bWVudHMuc2V0KGlkLCB7IGtpbmQ6IFwiY29uZmlnXCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDogeyBmaWVsZHM6IHt9LCBzb3VyY2VzOiBbe1xuICAgICAgaWQ6IFwic291cmNlLWFcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIkZpeHR1cmUgQVwiLCBiYXNlVXJsOiBcImh0dHBzOi8vY2F0YWxvZy1hLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSxcbiAgICAgIHNlYXJjaFBhdGg6IFwiL2FwaS5waHAvcHJvdmlkZS92b2QvXCIsIGRldGFpbFBhdGg6IFwiL2FwaS5waHAvcHJvdmlkZS92b2QvXCIsXG4gICAgfSwge1xuICAgICAgaWQ6IFwic291cmNlLWJcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIkZpeHR1cmUgQlwiLCBiYXNlVXJsOiBcImh0dHBzOi8vY2F0YWxvZy1iLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSxcbiAgICAgIHNlYXJjaFBhdGg6IFwiL2FwaS5waHAvcHJvdmlkZS92b2QvXCIsIGRldGFpbFBhdGg6IFwiL2FwaS5waHAvcHJvdmlkZS92b2QvXCIsXG4gICAgfV0sIHN1YnNjcmlwdGlvbnM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0pO1xuICAgIHJldHVybiBkb2N1bWVudHMuZ2V0KGlkKSE7XG4gIH07XG4gIGNvbnN0IGxpYnJhcnkgPSB7IGtpbmQ6IFwibGlicmFyeVwiLCB2ZXJzaW9uOiAxLCB1cGRhdGVkQXQ6IDEsIHBheWxvYWQ6IHsgaGlzdG9yeTogW10sIGZhdm9yaXRlczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfTtcbiAgYXdhaXQgY29udGV4dC5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCByZXF1ZXN0ID0gcm91dGUucmVxdWVzdCgpO1xuICAgIGNvbnN0IHBhdGggPSBuZXcgVVJMKHJlcXVlc3QudXJsKCkpLnBhdGhuYW1lO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7XG4gICAgICBhY2NvdW50SWQsIHByb2ZpbGVJZDogYWNjb3VudElkLCB1c2VybmFtZTogYWNjb3VudElkLCBuYW1lOiBhY2NvdW50SWQsIHJvbGUsIGN1c3RvbVBlcm1pc3Npb25zOiBbXSwgbW9kZTogXCJtYW5hZ2VkXCIsXG4gICAgfSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgJiYgcmVxdWVzdC5tZXRob2QoKSA9PT0gXCJHRVRcIikgcmV0dXJuIGpzb24ocm91dGUsIGRvY3VtZW50KGFjY291bnRJZCkpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIiAmJiByZXF1ZXN0Lm1ldGhvZCgpID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyBwYXlsb2FkOiBDb25maWdEb2N1bWVudFtcInBheWxvYWRcIl0gfTtcbiAgICAgIGNvbnN0IGN1cnJlbnQgPSBkb2N1bWVudChhY2NvdW50SWQpO1xuICAgICAgZG9jdW1lbnRzLnNldChhY2NvdW50SWQsIHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogY3VycmVudC52ZXJzaW9uICsgMSwgdXBkYXRlZEF0OiBEYXRlLm5vdygpLCBwYXlsb2FkOiBib2R5LnBheWxvYWQgfSk7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgZG9jdW1lbnRzLmdldChhY2NvdW50SWQpKTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIGxpYnJhcnkpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZGV0YWlsXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IHN1Y2Nlc3M6IHRydWUsIGRhdGE6IHtcbiAgICAgIHZvZF9pZDogbmV3IFVSTChyZXF1ZXN0LnVybCgpKS5zZWFyY2hQYXJhbXMuZ2V0KFwiaWRcIikgfHwgXCJtb3ZpZS0xXCIsIHZvZF9uYW1lOiBcIkZpeHR1cmUgbW92aWVcIixcbiAgICAgIHNvdXJjZTogbmV3IFVSTChyZXF1ZXN0LnVybCgpKS5zZWFyY2hQYXJhbXMuZ2V0KFwic291cmNlXCIpIHx8IFwic291cmNlLWFcIixcbiAgICAgIGVwaXNvZGVzOiBbeyBuYW1lOiBcIkVwaXNvZGUgMVwiLCB1cmw6IFwiaHR0cHM6Ly9tZWRpYS5leGFtcGxlL29uZS5tcDRcIiwgaW5kZXg6IDAgfV0sXG4gICAgfSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2Rhbm1ha3VcIikgeyBkYW5tYWt1UmVxdWVzdHMgKz0gMTsgcmV0dXJuIGpzb24ocm91dGUsIHsgZGF0YTogW10gfSk7IH1cbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3Byb3h5XCIpIHJldHVybiByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzOiAyMDYsIGhlYWRlcnM6IHsgXCJDb250ZW50LVR5cGVcIjogXCJ2aWRlby9tcDRcIiwgXCJDb250ZW50LVJhbmdlXCI6IFwiYnl0ZXMgMC0zLzRcIiB9LCBib2R5OiBcInRlc3RcIiB9KTtcbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG4gIHJldHVybiB7XG4gICAgZG9jdW1lbnQsXG4gICAgc2V0QWNjb3VudDogKG5leHQ6IHN0cmluZykgPT4geyBhY2NvdW50SWQgPSBuZXh0OyB9LFxuICAgIHNldFJvbGU6IChuZXh0OiB0eXBlb2Ygcm9sZSkgPT4geyByb2xlID0gbmV4dDsgfSxcbiAgICBkYW5tYWt1UmVxdWVzdHM6ICgpID0+IGRhbm1ha3VSZXF1ZXN0cyxcbiAgfTtcbn1cblxuZnVuY3Rpb24gbG9jYWxlQ2hvaWNlKHBhZ2U6IGltcG9ydChcIkBwbGF5d3JpZ2h0L3Rlc3RcIikuUGFnZSwgdmFsdWU6IFwiemgtQ05cIiB8IFwiemgtVFdcIiB8IFwiZW5cIikge1xuICBjb25zdCBsYWJlbCA9IHZhbHVlID09PSBcInpoLUNOXCIgPyBcIueugOS9k+S4reaWh1wiIDogdmFsdWUgPT09IFwiemgtVFdcIiA/IFwi57mB6auU5Lit5paHXCIgOiBcIkVuZ2xpc2hcIjtcbiAgcmV0dXJuIHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRpc3BsYXlcIl0nKS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBuZXcgUmVnRXhwKGxhYmVsKSB9KTtcbn1cblxudGVzdC5kZXNjcmliZShcIktWaWRlbyBUMTggcGxheWVyIGFuZCBkYW5tYWt1IHNldHRpbmdzXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBsb2NhbGU6IFwiemgtQ05cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiLCBjb2xvclNjaGVtZTogXCJkYXJrXCIgfSk7XG5cbiAgdGVzdChcInBlcnNpc3RzIHZpc2libGUgc2V0dGluZ3MsIHJlamVjdHMgY3JlZGVudGlhbCBVUkxzLCBhbmQgdXBkYXRlcyB0aGUgbGl2ZSBwbGF5ZXIgc25hcHNob3RcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcbiAgICBhd2FpdCBsb2NhbGVDaG9pY2UocGFnZSwgXCJ6aC1UV1wiKS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuaSreaUvuWZqOioreWumlwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGxvY2FsZUNob2ljZShwYWdlLCBcImVuXCIpLmNsaWNrKCk7XG4gICAgY29uc3QgcGxheWVyID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwicGxheWVyXCJdJyk7XG4gICAgY29uc3QgZGFubWFrdSA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRhbm1ha3UtYXBpc1wiXScpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIuZ2V0QnlMYWJlbChcIkF1dG8tcGxheSBuZXh0IGVwaXNvZGVcIikpLnRvQmVDaGVja2VkKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5nZXRCeUxhYmVsKFwiU2tpcCBpbnRyb1wiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5nZXRCeUxhYmVsKFwiSW50cm8gZHVyYXRpb24gKHNlY29uZHMpXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyLmdldEJ5TGFiZWwoXCJTa2lwIG91dHJvXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyLmdldEJ5TGFiZWwoXCJPdXRybyByZW1haW5pbmcgKHNlY29uZHMpXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyLmdldEJ5TGFiZWwoXCJFbmFibGUgVmlkZW9Ub2dldGhlclwiKSkubm90LnRvQmVDaGVja2VkKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5nZXRCeUxhYmVsKFwiRW5hYmxlIGRhbm1ha3VcIikpLnRvQmVEaXNhYmxlZCgpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIubG9jYXRvcihcIi5wbGF5ZXItZGFubWFrdS1hcGlcIikpLnRvSGF2ZUNvdW50KDApO1xuICAgIGF3YWl0IGV4cGVjdChkYW5tYWt1LmxvY2F0b3IoXCIuZGFubWFrdS1hcGktZW1wdHlcIikpLnRvQ29udGFpblRleHQoXCJObyBkYW5tYWt1IEFQSXNcIik7XG5cbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlMYWJlbChcIkRlZmF1bHQgZnVsbHNjcmVlbiBtb2RlXCIpLnNlbGVjdE9wdGlvbihcIm5hdGl2ZVwiKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCIzMCBzXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlMYWJlbChcIlBsYXliYWNrIHByb3h5IG1vZGVcIikuc2VsZWN0T3B0aW9uKFwiYWx3YXlzXCIpO1xuICAgIGF3YWl0IHBsYXllci5nZXRCeUxhYmVsKFwiQXV0by1wbGF5IG5leHQgZXBpc29kZVwiKS51bmNoZWNrKCk7XG4gICAgYXdhaXQgcGxheWVyLmdldEJ5TGFiZWwoXCJTaG93IHBsYXliYWNrIG1vZGVcIikuY2hlY2soKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlMYWJlbChcIkVuYWJsZSBWaWRlb1RvZ2V0aGVyXCIpLmNoZWNrKCk7XG4gICAgYXdhaXQgcGxheWVyLmdldEJ5TGFiZWwoXCJBZCBmaWx0ZXJpbmdcIikuc2VsZWN0T3B0aW9uKFwiYWdncmVzc2l2ZVwiKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlMYWJlbChcIkFkIGtleXdvcmRcIikuZmlsbChcImN1c3RvbS1hZFwiKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJBZGRcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlMYWJlbCgvRGFubWFrdSBvcGFjaXR5LykuZmlsbChcIjgwXCIpO1xuICAgIGF3YWl0IHBsYXllci5nZXRCeUxhYmVsKFwiRGFubWFrdSBmb250IHNpemVcIikuc2VsZWN0T3B0aW9uKFwiMjRcIik7XG4gICAgYXdhaXQgcGxheWVyLmdldEJ5TGFiZWwoXCJEYW5tYWt1IGRpc3BsYXkgYXJlYVwiKS5zZWxlY3RPcHRpb24oXCIwLjc1XCIpO1xuXG4gICAgYXdhaXQgZGFubWFrdS5nZXRCeUxhYmVsKFwiQVBJIG5hbWVcIikuZmlsbChcIlVuc2FmZVwiKTtcbiAgICBhd2FpdCBkYW5tYWt1LmdldEJ5TGFiZWwoXCJBUEkgVVJMIChodHRwczovL+KApilcIikuZmlsbChcImh0dHBzOi8vZGFubWFrdS5leGFtcGxlL2N1c3RvbT9hY2Nlc3NfdG9rZW49Zml4dHVyZVwiKTtcbiAgICBhd2FpdCBkYW5tYWt1LmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiQWRkXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRhbm1ha3UuZ2V0QnlSb2xlKFwiYWxlcnRcIikpLnRvQ29udGFpblRleHQoXCJtdXN0IG5vdCBjb250YWluIHRva2VuXCIpO1xuICAgIGF3YWl0IGRhbm1ha3UuZ2V0QnlMYWJlbChcIkFQSSBuYW1lXCIpLmZpbGwoXCJQZXJzb25hbCBBUElcIik7XG4gICAgYXdhaXQgZGFubWFrdS5nZXRCeUxhYmVsKFwiQVBJIFVSTCAoaHR0cHM6Ly/igKYpXCIpLmZpbGwoXCJodHRwczovL3BlcnNvbmFsLmV4YW1wbGUvZGFubWFrdVwiKTtcbiAgICBhd2FpdCBkYW5tYWt1LmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiQWRkXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRhbm1ha3UubG9jYXRvcihcIi5kYW5tYWt1LWFwaS1lbXB0eVwiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgY29uc3QgcHJlZmVycmVkID0gZGFubWFrdS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlNldCBhcyBwcmVmZXJyZWQgUGVyc29uYWwgQVBJXCIgfSk7XG4gICAgYXdhaXQgZXhwZWN0KHByZWZlcnJlZCkudG9IYXZlQXR0cmlidXRlKFwiYXJpYS1wcmVzc2VkXCIsIFwiZmFsc2VcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5nZXRCeUxhYmVsKFwiRW5hYmxlIGRhbm1ha3VcIikpLnRvQmVEaXNhYmxlZCgpO1xuICAgIGF3YWl0IHByZWZlcnJlZC5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIuZ2V0QnlMYWJlbChcIkVuYWJsZSBkYW5tYWt1XCIpKS50b0JlRW5hYmxlZCgpO1xuICAgIGF3YWl0IHBsYXllci5nZXRCeUxhYmVsKFwiRW5hYmxlIGRhbm1ha3VcIikuY2hlY2soKTtcblxuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudChcImFjY291bnQtYVwiKS5wYXlsb2FkLmZpZWxkcy5wcm94eU1vZGU/LnZhbHVlKS50b0JlKFwiYWx3YXlzXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudChcImFjY291bnQtYVwiKS5wYXlsb2FkLmZpZWxkcy52aWRlb1RvZ2V0aGVyRW5hYmxlZD8udmFsdWUpLnRvQmUodHJ1ZSk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmRvY3VtZW50KFwiYWNjb3VudC1hXCIpLnBheWxvYWQuZmllbGRzLmFjdGl2ZURhbm1ha3VBcGlJZD8udmFsdWUpLnRvTWF0Y2goL15kYW5tYWt1LS8pO1xuICAgIGV4cGVjdChKU09OLnN0cmluZ2lmeSh3b3JrZXIuZG9jdW1lbnQoXCJhY2NvdW50LWFcIikpKS5ub3QudG9Db250YWluKFwiYWNjZXNzX3Rva2VuXCIpO1xuXG4gICAgZm9yIChjb25zdCB3aWR0aCBvZiBbMzIwLCA3NjgsIDEwMjQsIDE0NDBdKSB7XG4gICAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDEwMDAgfSk7XG4gICAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGggPD0gaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gICAgfVxuICAgIGF3YWl0IHBhZ2UuYWRkU2NyaXB0VGFnKHsgY29udGVudDogYXhlLnNvdXJjZSB9KTtcbiAgICBjb25zdCB2aW9sYXRpb25zID0gYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCAod2luZG93IGFzIHVua25vd24gYXMgeyBheGU6IHR5cGVvZiBpbXBvcnQoXCJheGUtY29yZVwiKSB9KS5heGUucnVuKGRvY3VtZW50LFxuICAgICAgICB7IHJ1bk9ubHk6IHsgdHlwZTogXCJ0YWdcIiwgdmFsdWVzOiBbXCJ3Y2FnMmFcIiwgXCJ3Y2FnMmFhXCIsIFwid2NhZzIxYWFcIl0gfSB9KTtcbiAgICAgIHJldHVybiByZXN1bHQudmlvbGF0aW9ucy5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpO1xuICAgIH0pO1xuICAgIGV4cGVjdCh2aW9sYXRpb25zKS50b0VxdWFsKFtdKTtcblxuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1tb3ZpZS0xJnNvdXJjZT1zb3VyY2UtYVwiKTtcbiAgICBjb25zdCBtZWRpYSA9IHBhZ2UubG9jYXRvcihcIi5tZWRpYS1wbGF5ZXJcIik7XG4gICAgYXdhaXQgZXhwZWN0KG1lZGlhKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXByb3h5LW1vZGVcIiwgXCJhbHdheXNcIik7XG4gICAgYXdhaXQgZXhwZWN0KG1lZGlhKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWZ1bGxzY3JlZW4tdHlwZVwiLCBcIm5hdGl2ZVwiKTtcbiAgICBhd2FpdCBleHBlY3QobWVkaWEpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtc2Vlay1zdGVwXCIsIFwiMzBcIik7XG4gICAgYXdhaXQgZXhwZWN0KG1lZGlhKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWF1dG8tbmV4dC1lcGlzb2RlXCIsIFwiZmFsc2VcIik7XG4gICAgYXdhaXQgZXhwZWN0KG1lZGlhKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWF1dG8tc2tpcC1pbnRyb1wiLCBcImZhbHNlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChtZWRpYSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1hdXRvLXNraXAtb3V0cm9cIiwgXCJmYWxzZVwiKTtcbiAgICBhd2FpdCBleHBlY3QobWVkaWEpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYWQtZmlsdGVyLW1vZGVcIiwgXCJhZ2dyZXNzaXZlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChtZWRpYSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1kYW5tYWt1LWVuYWJsZWRcIiwgXCJ0cnVlXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKHdvcmtlci5kYW5tYWt1UmVxdWVzdHMpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIldhdGNoIHRvZ2V0aGVyXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlMYWJlbChcIuinhumikeaSreaUvuWZqFwiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1tZWRpYS1zb3VyY2VcIiwgL1xcL2FwaVxcL3Byb3h5XFw/LipvbmVcXC5tcDQvKTtcbiAgICBhd2FpdCBwYWdlLnJlbG9hZCgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIubWVkaWEtcGxheWVyXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXByb3h5LW1vZGVcIiwgXCJhbHdheXNcIik7XG4gICAgYXdhaXQgcGFnZS53YWl0Rm9yTG9hZFN0YXRlKFwibmV0d29ya2lkbGVcIik7XG5cbiAgICBjb25zdCByZXF1ZXN0c1dpdGhTZWxlY3Rpb24gPSB3b3JrZXIuZGFubWFrdVJlcXVlc3RzKCk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5ncy9cIik7XG4gICAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiZW5cIikuY2xpY2soKTtcbiAgICBjb25zdCBzZXR0aW5nc1BsYXllciA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInBsYXllclwiXScpO1xuICAgIGNvbnN0IHNldHRpbmdzRGFubWFrdSA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRhbm1ha3UtYXBpc1wiXScpO1xuICAgIGF3YWl0IHNldHRpbmdzRGFubWFrdS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlJlbW92ZSBQZXJzb25hbCBBUElcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChzZXR0aW5nc1BsYXllci5nZXRCeUxhYmVsKFwiRW5hYmxlIGRhbm1ha3VcIikpLnRvQmVEaXNhYmxlZCgpO1xuICAgIGF3YWl0IGV4cGVjdChzZXR0aW5nc1BsYXllci5nZXRCeUxhYmVsKFwiRW5hYmxlIGRhbm1ha3VcIikpLm5vdC50b0JlQ2hlY2tlZCgpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudChcImFjY291bnQtYVwiKS5wYXlsb2FkLmZpZWxkcy5hY3RpdmVEYW5tYWt1QXBpSWQ/LnZhbHVlKS50b0JlTnVsbCgpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudChcImFjY291bnQtYVwiKS5wYXlsb2FkLmZpZWxkcy5kYW5tYWt1RW5hYmxlZD8udmFsdWUpLnRvQmUoZmFsc2UpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1tb3ZpZS0xJnNvdXJjZT1zb3VyY2UtYVwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1kYW5tYWt1LWVuYWJsZWRcIiwgXCJmYWxzZVwiKTtcbiAgICBhd2FpdCBwYWdlLndhaXRGb3JMb2FkU3RhdGUoXCJuZXR3b3JraWRsZVwiKTtcbiAgICBleHBlY3Qod29ya2VyLmRhbm1ha3VSZXF1ZXN0cygpKS50b0JlKHJlcXVlc3RzV2l0aFNlbGVjdGlvbik7XG4gIH0pO1xuXG4gIHRlc3QoXCJtaWdyYXRlcyBhIGxlZ2FjeSBzbmFwc2hvdCBvbmNlIGFuZCBrZWVwcyBkZWZhdWx0cyBpc29sYXRlZCBmb3IgYSByZXN0cmljdGVkIHNlY29uZCBhY2NvdW50XCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IHBhZ2UuYWRkSW5pdFNjcmlwdCgoKSA9PiBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcImt2aWRlby1zZXR0aW5nc1wiLCBKU09OLnN0cmluZ2lmeSh7XG4gICAgICBwcm94eU1vZGU6IFwiYWx3YXlzXCIsIGF1dG9Ta2lwSW50cm86IHRydWUsIHNraXBJbnRyb1NlY29uZHM6IDQ1LCBkYW5tYWt1T3BhY2l0eTogMC44LFxuICAgIH0pKSk7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuZG9jdW1lbnQoXCJhY2NvdW50LWFcIikucGF5bG9hZC5maWVsZHMuc2tpcEludHJvU2Vjb25kcz8udmFsdWUpLnRvQmUoNDUpO1xuICAgIGV4cGVjdCh3b3JrZXIuZG9jdW1lbnQoXCJhY2NvdW50LWFcIikucGF5bG9hZC5maWVsZHMudmlkZW9Ta2lwUnVsZXMpLnRvQmVVbmRlZmluZWQoKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtcGxheWVyLXNldHRpbmdzLWFjY291bnQtbWlncmF0aW9uLXYxXCIpKSkudG9CZShcImFjY291bnQtYVwiKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9bW92aWUtMSZzb3VyY2U9c291cmNlLWFcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5tZWRpYS1wbGF5ZXJcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYXV0by1za2lwLWludHJvXCIsIFwiZmFsc2VcIik7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcblxuICAgIHdvcmtlci5zZXRBY2NvdW50KFwiYWNjb3VudC1iXCIpO1xuICAgIHdvcmtlci5zZXRSb2xlKFwidmlld2VyXCIpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgY29uc3QgcGxheWVyID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwicGxheWVyXCJdJyk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5sb2NhdG9yKFwiLnNldHRpbmdzLXJlc3RyaWN0aW9uXCIpKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIuZ2V0QnlMYWJlbChcIuiHquWKqOS4i+S4gOmbhlwiKSkudG9CZURpc2FibGVkKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5nZXRCeUxhYmVsKFwi6Lez6L+H54mH5aS0XCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyLmdldEJ5TGFiZWwoXCLku6PnkIbmkq3mlL7mqKHlvI9cIikpLnRvSGF2ZVZhbHVlKFwicmV0cnlcIik7XG4gICAgZXhwZWN0KHdvcmtlci5kb2N1bWVudChcImFjY291bnQtYlwiKS5wYXlsb2FkLmZpZWxkcy5wcm94eU1vZGUpLnRvQmVVbmRlZmluZWQoKTtcbiAgfSk7XG5cbiAgdGVzdChcImVkaXRzIGFuIGlzb2xhdGVkIHBlci12aWRlbyBydWxlIHdpdGhvdXQgcmVzZXR0aW5nIHBsYXliYWNrIGFuZCByZXN0b3JlcyBmb2N1c1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzXCIpO1xuICAgIGF3YWl0IGxvY2FsZUNob2ljZShwYWdlLCBcImVuXCIpLmNsaWNrKCk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPW1vdmllLTEmc291cmNlPXNvdXJjZS1hXCIpO1xuICAgIGNvbnN0IG1lZGlhID0gcGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKTtcbiAgICBhd2FpdCBleHBlY3QobWVkaWEpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYXV0by1za2lwLWludHJvXCIsIFwiZmFsc2VcIik7XG4gICAgY29uc3QgdHJpZ2dlciA9IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJTa2lwIHNldHRpbmdzXCIgfSk7XG4gICAgYXdhaXQgdHJpZ2dlci5jbGljaygpO1xuICAgIGNvbnN0IGRpYWxvZyA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJTa2lwIHNldHRpbmdzXCIgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeUxhYmVsKFwiU2tpcCBpbnRyb1wiKSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBkaWFsb2cuZ2V0QnlMYWJlbChcIlNraXAgaW50cm9cIikuY2hlY2soKTtcbiAgICBhd2FpdCBkaWFsb2cuZ2V0QnlMYWJlbChcIkludHJvIGR1cmF0aW9uIChzZWNvbmRzKVwiKS5maWxsKFwiNjAxXCIpO1xuICAgIGF3YWl0IGRpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlNhdmVcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cuZ2V0QnlSb2xlKFwiYWxlcnRcIikpLnRvQ29udGFpblRleHQoXCIwIHRvIDYwMFwiKTtcbiAgICBhd2FpdCBkaWFsb2cuZ2V0QnlMYWJlbChcIkludHJvIGR1cmF0aW9uIChzZWNvbmRzKVwiKS5maWxsKFwiMTJcIik7XG4gICAgYXdhaXQgZGlhbG9nLmdldEJ5TGFiZWwoXCJTa2lwIG91dHJvXCIpLmNoZWNrKCk7XG4gICAgYXdhaXQgZGlhbG9nLmdldEJ5TGFiZWwoXCJPdXRybyByZW1haW5pbmcgKHNlY29uZHMpXCIpLmZpbGwoXCIzNFwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikuZXZhbHVhdGUoKHZpZGVvKSA9PiB7XG4gICAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkodmlkZW8sIFwiY3VycmVudFRpbWVcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHdyaXRhYmxlOiB0cnVlLCB2YWx1ZTogNDIgfSk7XG4gICAgfSk7XG4gICAgYXdhaXQgZGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiU2F2ZVwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9CZUhpZGRlbigpO1xuICAgIGF3YWl0IGV4cGVjdCh0cmlnZ2VyKS50b0JlRm9jdXNlZCgpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLop4bpopHmkq3mlL7lmahcIikuZXZhbHVhdGUoKHZpZGVvKSA9PiAodmlkZW8gYXMgSFRNTFZpZGVvRWxlbWVudCkuY3VycmVudFRpbWUpKS50b0JlKDQyKTtcbiAgICBhd2FpdCBleHBlY3QobWVkaWEpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYXV0by1za2lwLWludHJvXCIsIFwidHJ1ZVwiKTtcbiAgICBhd2FpdCBleHBlY3QobWVkaWEpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYXV0by1za2lwLW91dHJvXCIsIFwidHJ1ZVwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuZG9jdW1lbnQoXCJhY2NvdW50LWFcIikucGF5bG9hZC5maWVsZHMudmlkZW9Ta2lwUnVsZXM/LnZhbHVlKS50b01hdGNoT2JqZWN0KHtcbiAgICAgIFwic3RhbmRhcmQ6c291cmNlLWE6bW92aWUtMVwiOiB7IGludHJvRW5hYmxlZDogdHJ1ZSwgaW50cm9TZWNvbmRzOiAxMiwgb3V0cm9FbmFibGVkOiB0cnVlLCBvdXRyb1NlY29uZHM6IDM0IH0sXG4gICAgfSk7XG5cbiAgICBhd2FpdCB0cmlnZ2VyLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeUxhYmVsKFwiSW50cm8gZHVyYXRpb24gKHNlY29uZHMpXCIpKS50b0hhdmVWYWx1ZShcIjEyXCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9CZUhpZGRlbigpO1xuICAgIGF3YWl0IGV4cGVjdCh0cmlnZ2VyKS50b0JlRm9jdXNlZCgpO1xuXG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wbGF5ZXIvP2lkPW1vdmllLTImc291cmNlPXNvdXJjZS1hXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIubWVkaWEtcGxheWVyXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWF1dG8tc2tpcC1pbnRyb1wiLCBcImZhbHNlXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcGxheWVyLz9pZD1tb3ZpZS0xJnNvdXJjZT1zb3VyY2UtYlwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLm1lZGlhLXBsYXllclwiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1hdXRvLXNraXAtaW50cm9cIiwgXCJmYWxzZVwiKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3BsYXllci8/aWQ9bW92aWUtMSZzb3VyY2U9c291cmNlLWFcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5tZWRpYS1wbGF5ZXJcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtYXV0by1za2lwLWludHJvXCIsIFwidHJ1ZVwiKTtcblxuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDMyMCwgaGVpZ2h0OiA4MDAgfSk7XG4gICAgY29uc3QgcmVzdG9yZWRUcmlnZ2VyID0gcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlNraXAgc2V0dGluZ3NcIiB9KTtcbiAgICBhd2FpdCByZXN0b3JlZFRyaWdnZXIuY2xpY2soKTtcbiAgICBjb25zdCByZXN0b3JlZERpYWxvZyA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJTa2lwIHNldHRpbmdzXCIgfSk7XG4gICAgY29uc3QgdW5kZXJzaXplZCA9IGF3YWl0IHJlc3RvcmVkRGlhbG9nLmxvY2F0b3IoXCJidXR0b24sIGlucHV0W3R5cGU9bnVtYmVyXSwgLnBsYXllci1za2lwLXJ1bGUtdG9nZ2xlXCIpLmV2YWx1YXRlQWxsKChlbGVtZW50cykgPT4gZWxlbWVudHNcbiAgICAgIC5tYXAoKGVsZW1lbnQpID0+ICh7IGxhYmVsOiBlbGVtZW50LmdldEF0dHJpYnV0ZShcImFyaWEtbGFiZWxcIikgfHwgZWxlbWVudC50ZXh0Q29udGVudCwgaGVpZ2h0OiBlbGVtZW50LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpLmhlaWdodCB9KSlcbiAgICAgIC5maWx0ZXIoKHsgaGVpZ2h0IH0pID0+IGhlaWdodCA8IDQ0KSk7XG4gICAgZXhwZWN0KHVuZGVyc2l6ZWQpLnRvRXF1YWwoW10pO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICBhd2FpdCBwYWdlLmFkZFNjcmlwdFRhZyh7IGNvbnRlbnQ6IGF4ZS5zb3VyY2UgfSk7XG4gICAgY29uc3QgdmlvbGF0aW9ucyA9IGF3YWl0IHJlc3RvcmVkRGlhbG9nLmV2YWx1YXRlKGFzeW5jIChlbGVtZW50KSA9PiB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCAod2luZG93IGFzIHVua25vd24gYXMgeyBheGU6IHR5cGVvZiBpbXBvcnQoXCJheGUtY29yZVwiKSB9KS5heGUucnVuKGVsZW1lbnQsXG4gICAgICAgIHsgcnVuT25seTogeyB0eXBlOiBcInRhZ1wiLCB2YWx1ZXM6IFtcIndjYWcyYVwiLCBcIndjYWcyYWFcIiwgXCJ3Y2FnMjFhYVwiXSB9IH0pO1xuICAgICAgcmV0dXJuIHJlc3VsdC52aW9sYXRpb25zLmZpbHRlcigoeyBpbXBhY3QgfSkgPT4gaW1wYWN0ID09PSBcInNlcmlvdXNcIiB8fCBpbXBhY3QgPT09IFwiY3JpdGljYWxcIik7XG4gICAgfSk7XG4gICAgZXhwZWN0KHZpb2xhdGlvbnMpLnRvRXF1YWwoW10pO1xuICAgIGF3YWl0IHJlc3RvcmVkRGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiRGVsZXRlIHJ1bGVcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChyZXN0b3JlZERpYWxvZykudG9CZUhpZGRlbigpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudChcImFjY291bnQtYVwiKS5wYXlsb2FkLmZpZWxkcy52aWRlb1NraXBSdWxlcz8udmFsdWUpLnRvRXF1YWwoe30pO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIubWVkaWEtcGxheWVyXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWF1dG8tc2tpcC1pbnRyb1wiLCBcImZhbHNlXCIpO1xuICB9KTtcbn0pO1xuIl0sIm1hcHBpbmdzIjoiQUFBQSxTQUFTQSxNQUFNLEVBQUVDLElBQUksUUFBeUMsa0JBQWtCO0FBQ2hGLE9BQU9DLEdBQUcsTUFBTSxVQUFVO0FBRTFCLE1BQU1DLE9BQU8sR0FBRztFQUNkQyxPQUFPLEVBQUU7SUFBRUMsTUFBTSxFQUFFLE9BQU87SUFBRUMsS0FBSyxFQUFFLE9BQU87SUFBRUMsV0FBVyxFQUFFO0VBQUUsQ0FBQztFQUM1REMsSUFBSSxFQUFFO0lBQUVDLElBQUksRUFBRSxVQUFVO0lBQUVDLEtBQUssRUFBRSxVQUFVO0lBQUVDLFdBQVcsRUFBRSxlQUFlO0lBQUVDLE9BQU8sRUFBRTtFQUFZLENBQUM7RUFDakdDLFlBQVksRUFBRTtJQUFFQyxPQUFPLEVBQUUsSUFBSTtJQUFFQyxPQUFPLEVBQUU7RUFBSyxDQUFDO0VBQUVDLFVBQVUsRUFBRSxDQUFDLFdBQVcsQ0FBQztFQUN6RUMsaUJBQWlCLEVBQUU7SUFBRUMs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