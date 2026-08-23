// 553ec8597e6e55c772d46623eae15c7987c78837
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const candidateDir = resolve(dirname(fileURLToPath(import.meta.url)), ...(process.env.UXUV_WRITE_VISUAL_CANDIDATE === "1" ? ["fixtures", "ui-review", "section21-candidate"] : ["work", "section21-candidate-draft"]));
const session = {
  accountId: "visual-admin",
  profileId: "visual-admin",
  username: "visual",
  name: "Visual Review",
  role: "super_admin",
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
    description: "Section 21 visual fixture",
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
const emptyDocument = kind => ({
  kind,
  version: 0,
  updatedAt: null,
  payload: kind === "config" ? {
    fields: {},
    sources: [],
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
async function mockWorker(page) {
  let setupFailure = false;
  let syncFailure = null;
  const documents = {
    config: emptyDocument("config"),
    library: emptyDocument("library")
  };
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/config") return setupFailure ? json(route, {
      error: {
        code: "CONFIG_NOT_FOUND"
      }
    }, 404) : json(route, runtimeConfig);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session
    });
    const kind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (kind && method === "POST" && syncFailure === "offline") return json(route, {
      error: {
        code: "STORAGE_UNAVAILABLE"
      }
    }, 503);
    if (kind && method === "POST" && syncFailure === "quota") return json(route, {
      error: {
        code: "STORAGE_QUOTA_EXCEEDED"
      }
    }, 503);
    if (kind && method === "POST" && syncFailure === "error") return json(route, {
      error: {
        code: "DOCUMENT_TOO_LARGE"
      }
    }, 413);
    if (kind && method === "POST" && syncFailure === "conflict") {
      return json(route, {
        error: {
          code: "SYNC_CONFLICT",
          details: {
            current: documents[kind]
          }
        }
      }, 409);
    }
    if (kind && method === "POST") {
      const body = route.request().postDataJSON();
      documents[kind] = {
        ...documents[kind],
        version: documents[kind].version + 1,
        updatedAt: Date.now(),
        payload: body.payload
      };
      return json(route, documents[kind]);
    }
    if (kind) return json(route, documents[kind]);
    if (path === "/api/app-update") return json(route, {
      currentVersion: "2.0.0",
      latestVersion: "2.0.0",
      status: "up-to-date",
      checkedAt: "2026-08-19T00:00:00.000Z",
      checkedRemotely: true
    });
    if (path === "/api/auth/accounts") return json(route, {
      loginMode: "managed",
      managed: true,
      accounts: [{
        id: "visual-admin",
        ...session
      }],
      totalCount: 1
    });
    if (path === "/api/admin/usage") return json(route, {
      data: {
        configured: false,
        missing: [],
        message: "Section 21 local visual fixture"
      }
    });
    if (path === "/api/douban/tags") return json(route, {
      tags: ["热门", "科幻", "纪录片"]
    });
    if (path === "/api/douban/recommend") return json(route, {
      subjects: [{
        id: "review-1",
        title: "Section 21 Ready Player",
        cover: "/placeholder-poster.svg",
        rate: "9.1",
        url: ""
      }, {
        id: "review-2",
        title: "Section 21 Documentary",
        cover: "/placeholder-poster.svg",
        rate: "8.8",
        url: ""
      }]
    });
    if (path === "/api/premium/types") return json(route, {
      tags: [],
      capability: {
        profile: "paid",
        limits: {}
      }
    });
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    setSetupFailure: value => {
      setupFailure = value;
    },
    setSyncFailure: value => {
      syncFailure = value;
    }
  };
}
async function setPreferences(page, locale, theme) {
  await page.evaluate(({
    localeValue,
    themeValue
  }) => {
    for (const account of ["visual-admin", "anonymous"]) {
      localStorage.setItem(`uxuv-locale:${account}`, localeValue);
      localStorage.setItem(`uxuv-theme:${account}`, themeValue);
    }
    localStorage.setItem("uxuv-locale", localeValue);
    localStorage.setItem("uxuv-theme", themeValue);
  }, {
    localeValue: locale,
    themeValue: theme
  });
}
async function settleCandidate(page, hideSync = true) {
  await page.addStyleTag({
    content: `*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}${hideSync ? ".sync-status{display:none!important}" : ""}`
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
async function capture(page, name, hideSync = true) {
  await settleCandidate(page, hideSync);
  await page.screenshot({
    path: resolve(candidateDir, name),
    fullPage: true,
    animations: "disabled"
  });
}
async function expectSettingsSyncGeometry(page, label) {
  const statusLocator = page.locator(".sync-status:not([hidden])");
  await statusLocator.scrollIntoViewIfNeeded();
  const geometry = await page.evaluate(() => {
    const status = document.querySelector(".sync-status:not([hidden])");
    const statusBox = status.getBoundingClientRect();
    const overlaps = [".settings-back", ".settings-title-row", ".premium-settings-heading", ".app-update-trigger", ".history-sidebar-toggle", ".favorites-floating-button", ".source-sidebar-toggle"].flatMap(selector => [...document.querySelectorAll(selector)]).filter(element => getComputedStyle(element).display !== "none" && getComputedStyle(element).visibility !== "hidden").map(element => ({
      selector: element.className,
      box: element.getBoundingClientRect()
    })).filter(({
      box
    }) => statusBox.left < box.right && statusBox.right > box.left && statusBox.top < box.bottom && statusBox.bottom > box.top).map(({
      selector
    }) => selector);
    return {
      left: statusBox.left,
      top: statusBox.top,
      right: statusBox.right,
      bottom: statusBox.bottom,
      width: statusBox.width,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      overlaps
    };
  });
  expect(geometry.left, `${label}: status leaves the left edge`).toBeGreaterThanOrEqual(0);
  expect(geometry.top, `${label}: status leaves the top edge`).toBeGreaterThanOrEqual(0);
  expect(geometry.right, `${label}: status leaves the right edge`).toBeLessThanOrEqual(geometry.viewportWidth);
  expect(geometry.bottom, `${label}: status leaves the viewport`).toBeLessThanOrEqual(geometry.viewportHeight);
  expect(geometry.width, `${label}: status has no rendered width`).toBeGreaterThan(0);
  expect(geometry.overlaps, `${label}: settings status overlaps navigation, title, or a floating action`).toEqual([]);
}
async function expectHomeHistoryTagLaneClear(page, label) {
  const tags = page.locator(".kvideo-tag-sort-list .kvideo-sortable-tag");
  await expect(tags).toHaveCount(3);
  await expect(page.locator(".kvideo-movie-card")).toHaveCount(2);
  await settleCandidate(page);
  const geometry = await page.evaluate(async () => {
    const list = document.querySelector(".kvideo-tag-sort-list");
    const history = document.querySelector(".history-sidebar-toggle");
    const allTags = list.querySelectorAll(".kvideo-sortable-tag");
    const second = allTags[1];
    const third = allTags[2];
    const listBox = list.getBoundingClientRect();
    const historyBox = history.getBoundingClientRect();
    const secondBox = second.getBoundingClientRect();
    list.scrollLeft = list.scrollWidth;
    await new Promise(resolveFrame => requestAnimationFrame(() => resolveFrame()));
    const scrolledListBox = list.getBoundingClientRect();
    const thirdBox = third.getBoundingClientRect();
    list.scrollLeft = 0;
    return {
      innerWidth,
      clientWidth: document.documentElement.clientWidth,
      clientHeight: document.documentElement.clientHeight,
      scrollHeight: document.documentElement.scrollHeight,
      scrollbarWidth: innerWidth - document.documentElement.clientWidth,
      listLeft: listBox.left,
      listRight: listBox.right,
      expectedListRight: innerWidth - 80,
      historyLeft: historyBox.left,
      secondRight: secondBox.right,
      laneGap: historyBox.left - listBox.right,
      secondRightGap: listBox.right - secondBox.right,
      scrollable: list.scrollWidth > list.clientWidth,
      thirdLeftGap: thirdBox.left - scrolledListBox.left,
      thirdRightGap: scrolledListBox.right - thirdBox.right
    };
  });
  expect(geometry.scrollHeight, `${label}: fixture must expose a vertical scrollbar boundary: ${JSON.stringify(geometry)}`).toBeGreaterThan(geometry.clientHeight);
  expect(Math.abs(geometry.listRight - geometry.expectedListRight), `${label}: tag lane must use viewport coordinates: ${JSON.stringify(geometry)}`).toBeLessThanOrEqual(1);
  expect(geometry.laneGap, `${label}: history toggle overlaps the tag lane: ${JSON.stringify(geometry)}`).toBeGreaterThanOrEqual(8);
  expect(geometry.secondRightGap, `${label}: second tag is clipped: ${JSON.stringify(geometry)}`).toBeGreaterThanOrEqual(0);
  expect(geometry.scrollable, `${label}: third tag must remain horizontally reachable`).toBe(true);
  expect(geometry.thirdLeftGap, `${label}: third tag scrolls past the lane start: ${JSON.stringify(geometry)}`).toBeGreaterThanOrEqual(0);
  expect(geometry.thirdRightGap, `${label}: third tag cannot be fully scrolled into the lane: ${JSON.stringify(geometry)}`).toBeGreaterThanOrEqual(0);
}
test.use({
  serviceWorkers: "block"
});
test("S21-T06 Liquid Glass tokens and accessibility fallbacks are active at all four widths", async ({
  page
}) => {
  await mockWorker(page);
  await page.goto("./");
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({
      width,
      height: 900
    });
    const tokens = await page.evaluate(() => {
      var _glass$backgroundColo, _glass$backgroundColo2;
      const style = getComputedStyle(document.documentElement);
      const glass = getComputedStyle(document.querySelector(".content-nav-glass"));
      const channels = (_glass$backgroundColo = (_glass$backgroundColo2 = glass.backgroundColor.match(/[\d.]+/g)) === null || _glass$backgroundColo2 === void 0 ? void 0 : _glass$backgroundColo2.map(Number)) !== null && _glass$backgroundColo !== void 0 ? _glass$backgroundColo : [];
      return {
        inset: style.getPropertyValue("--shell-edge-inset").trim(),
        regular: style.getPropertyValue("--glass-regular-bg").trim(),
        clear: style.getPropertyValue("--glass-clear-bg").trim(),
        hit: style.getPropertyValue("--control-hit-size").trim(),
        glassAlpha: channels.length === 4 ? channels[3] : 1,
        glassImage: glass.backgroundImage,
        glassShadow: glass.boxShadow,
        glassFilter: glass.backdropFilter,
        overflow: document.documentElement.scrollWidth > innerWidth
      };
    });
    expect(tokens.inset).not.toBe("");
    expect(tokens.regular).not.toBe("");
    expect(tokens.clear).not.toBe("");
    expect(tokens.hit).toBe("2.75rem");
    expect(tokens.glassAlpha).toBeLessThanOrEqual(0.78);
    expect(tokens.glassImage).not.toBe("none");
    expect(tokens.glassShadow).toContain("inset");
    expect(tokens.glassFilter).toContain("blur");
    expect(tokens.overflow).toBe(false);
  }
});
test("S21-T15 captures visible settings sync states without covering navigation or titles", async ({
  page
}) => {
  const worker = await mockWorker(page);
  mkdirSync(candidateDir, {
    recursive: true
  });
  await page.goto("./");
  const prepare = async (locale, width, failure) => {
    await page.evaluate(() => localStorage.removeItem("uxuv-sync-v1:visual-admin:config"));
    await setPreferences(page, locale === "zh-CN" ? "en" : "zh-CN", "dark");
    worker.setSyncFailure(failure);
    await page.setViewportSize({
      width,
      height: 900
    });
    await page.goto("./settings/");
    const label = locale === "zh-CN" ? "简体中文" : locale === "zh-TW" ? "繁體中文" : "English";
    await page.locator('[data-settings-section="display"]').getByRole("button", {
      name: new RegExp(label)
    }).click();
  };
  await prepare("zh-TW", 320, "offline");
  await expect(page.locator('[data-sync-status="offline"]')).toBeVisible();
  await expectSettingsSyncGeometry(page, "offline zh-TW 320");
  await capture(page, "states-sync-offline-settings-zh-TW-320.png", false);
  await prepare("en", 768, "quota");
  await expect(page.locator('[data-sync-status="quota"]')).toBeVisible();
  await expectSettingsSyncGeometry(page, "quota en 768");
  await capture(page, "states-sync-quota-settings-en-768.png", false);
  await prepare("zh-CN", 1024, "conflict");
  await expect(page.locator('[data-sync-status="conflict"]')).toBeVisible();
  await expectSettingsSyncGeometry(page, "conflict zh-CN 1024");
  await capture(page, "states-sync-conflict-settings-zh-CN-1024.png", false);
  await prepare("en", 640, "error");
  await expect(page.locator('[data-sync-status="error"]')).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await expectSettingsSyncGeometry(page, "error en 640 at 200 percent text");
  await capture(page, "states-sync-error-text-200-settings-en-640.png", false);
  await prepare("zh-CN", 1440, "offline");
  await expect(page.locator('[data-sync-status="offline"]')).toBeVisible();
  worker.setSyncFailure(null);
  await page.locator('[data-sync-status="offline"]').getByRole("button", {
    name: "重试同步"
  }).click();
  await expect(page.locator('[data-sync-status="synced"]')).toBeVisible();
  await expectSettingsSyncGeometry(page, "synced zh-CN 1440");
  await capture(page, "states-sync-synced-settings-zh-CN-1440.png", false);
});
test("S21-T15 writes the eight final theme, contrast, zoom, and setup-error candidates", async ({
  page
}) => {
  const worker = await mockWorker(page);
  mkdirSync(candidateDir, {
    recursive: true
  });
  await page.goto("./");
  const cdp = await page.context().newCDPSession(page);
  const emulate = async (extra = [], scheme = "dark") => {
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{
        name: "prefers-color-scheme",
        value: scheme
      }, {
        name: "prefers-reduced-motion",
        value: "reduce"
      }, ...extra]
    });
  };
  await emulate([], "light");
  await setPreferences(page, "zh-CN", "light");
  await page.setViewportSize({
    width: 1440,
    height: 900
  });
  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".application-shell")).toBeVisible();
  await expect(page.locator(".app-update-trigger")).toContainText("2.0.0");
  await capture(page, "states-theme-light-home-zh-CN-1440.png");
  await emulate([{
    name: "prefers-contrast",
    value: "more"
  }]);
  await setPreferences(page, "zh-CN", "dark");
  await page.setViewportSize({
    width: 320,
    height: 900
  });
  await page.goto("./");
  expect(await page.evaluate(() => matchMedia("(prefers-contrast: more)").matches)).toBe(true);
  expect(await page.locator(".content-nav-glass").evaluate(element => getComputedStyle(element).backdropFilter)).toBe("none");
  expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--glass-border").trim())).toBe("currentColor");
  await expectHomeHistoryTagLaneClear(page, "contrast-more 320px");
  await capture(page, "states-contrast-more-home-zh-CN-320.png");
  await emulate([{
    name: "forced-colors",
    value: "active"
  }]);
  await page.goto("./");
  expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
  expect(await page.locator(".content-nav-glass").evaluate(element => getComputedStyle(element).backdropFilter)).toBe("none");
  expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--glass-regular-bg").trim())).toBe("Canvas");
  await expectHomeHistoryTagLaneClear(page, "forced-colors 320px");
  await capture(page, "states-forced-colors-home-zh-CN-320.png");
  await emulate([{
    name: "prefers-reduced-transparency",
    value: "reduce"
  }]);
  await page.goto("./");
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches)).toBe(true);
  expect(await page.locator(".content-nav-glass").evaluate(element => getComputedStyle(element).backdropFilter)).toBe("none");
  expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--glass-regular-filter").trim())).toBe("none");
  await expectHomeHistoryTagLaneClear(page, "reduced-transparency 320px");
  await capture(page, "states-reduced-transparency-home-zh-CN-320.png");
  await emulate();
  await setPreferences(page, "en", "dark");
  await page.setViewportSize({
    width: 640,
    height: 900
  });
  await page.goto("./settings/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".settings-domain-list")).toBeVisible();
  await expect(page.locator(".app-update-trigger")).toContainText("2.0.0");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await capture(page, "states-text-200-settings-en-640.png");
  worker.setSetupFailure(true);
  for (const locale of ["zh-CN", "zh-TW", "en"]) {
    await setPreferences(page, locale, "dark");
    await page.setViewportSize({
      width: 320,
      height: 900
    });
    await page.goto("./");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator('.public-notice[role="alert"]')).toBeVisible();
    await capture(page, `states-setup-error-home-${locale}-320.png`);
  }
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwibWtkaXJTeW5jIiwiZGlybmFtZSIsInJlc29sdmUiLCJmaWxlVVJMVG9QYXRoIiwiY2FuZGlkYXRlRGlyIiwiaW1wb3J0IiwibWV0YSIsInVybCIsInByb2Nlc3MiLCJlbnYiLCJVWFVWX1dSSVRFX1ZJU1VBTF9DQU5ESURBVEUiLCJzZXNzaW9uIiwiYWNjb3VudElkIiwicHJvZmlsZUlkIiwidXNlcm5hbWUiLCJuYW1lIiwicm9sZSIsImN1c3RvbVBlcm1pc3Npb25zIiwibW9kZSIsInJ1bnRpbWVDb25maWciLCJyZWxlYXNlIiwid29ya2VyIiwicGFnZXMiLCJhcGlDb250cmFjdCIsInNpdGUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsImVtcHR5RG9jdW1lbnQiLCJraW5kIiwidmVyc2lvbiIsInVwZGF0ZWRBdCIsInBheWxvYWQiLCJmaWVsZHMiLCJzb3VyY2VzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwianNvbiIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImZ1bGZpbGwiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJtb2NrV29ya2VyIiwicGFnZSIsInNldHVwRmFpbHVyZSIsInN5bmNGYWlsdXJlIiwiZG9jdW1lbnRzIiwiY29uZmlnIiwibGlicmFyeSIsInBhdGgiLCJVUkwiLCJyZXF1ZXN0IiwicGF0aG5hbWUiLCJtZXRob2QiLCJlcnJvciIsImNvZGUiLCJkZXRhaWxzIiwiY3VycmVudCIsInBvc3REYXRhSlNPTiIsIkRhdGUiLCJub3ciLCJjdXJyZW50VmVyc2lvbiIsImxhdGVzdFZlcnNpb24iLCJjaGVja2VkQXQiLCJjaGVja2VkUmVtb3RlbHkiLCJsb2dpbk1vZGUiLCJtYW5hZ2VkIiwiYWNjb3VudHMiLCJpZCIsInRvdGFsQ291bnQiLCJkYXRhIiwiY29uZmlndXJlZCIsIm1pc3NpbmciLCJtZXNzYWdlIiwidGFncyIsInN1YmplY3RzIiwiY292ZXIiLCJyYXRlIiwiY2FwYWJpbGl0eSIsInByb2ZpbGUiLCJsaW1pdHMiLCJzZXRTZXR1cEZhaWx1cmUiLCJ2YWx1ZSIsInNldFN5bmNGYWlsdXJlIiwic2V0UHJlZmVyZW5jZXMiLCJsb2NhbGUiLCJ0aGVtZSIsImV2YWx1YXRlIiwibG9jYWxlVmFsdWUiLCJ0aGVtZVZhbHVlIiwiYWNjb3VudCIsImxvY2FsU3RvcmFnZSIsInNldEl0ZW0iLCJzZXR0bGVDYW5kaWRhdGUiLCJoaWRlU3luYyIsImFkZFN0eWxlVGFnIiwiY29udGVudCIsIl9kb2N1bWVudCRhY3RpdmVFbGVtZSIsImRvY3VtZW50IiwiZm9udHMiLCJyZWFkeSIsIlByb21pc2UiLCJhbGwiLCJpbWFnZXMiLCJtYXAiLCJpbWFnZSIsImRlY29kZSIsImNhdGNoIiwidW5kZWZpbmVkIiwid2luZG93Iiwic2Nyb2xsVG8iLCJhY3RpdmVFbGVtZW50IiwiYmx1ciIsInJlc29sdmVGcmFtZSIsInJlcXVlc3RBbmltYXRpb25GcmFtZSIsIm1vdXNlIiwibW92ZSIsImNhcHR1cmUiLCJzY3JlZW5zaG90IiwiZnVsbFBhZ2UiLCJhbmltYXRpb25zIiwiZXhwZWN0U2V0dGluZ3NTeW5jR2VvbWV0cnkiLCJsYWJlbCIsInN0YXR1c0xvY2F0b3IiLCJsb2NhdG9yIiwic2Nyb2xsSW50b1ZpZXdJZk5lZWRlZCIsImdlb21ldHJ5IiwicXVlcnlTZWxlY3RvciIsInN0YXR1c0JveCIsImdldEJvdW5kaW5nQ2xpZW50UmVjdCIsIm92ZXJsYXBzIiwiZmxhdE1hcCIsInNlbGVjdG9yIiwicXVlcnlTZWxlY3RvckFsbCIsImZpbHRlciIsImVsZW1lbnQiLCJnZXRDb21wdXRlZFN0eWxlIiwiZGlzcGxheSIsInZpc2liaWxpdHkiLCJjbGFzc05hbWUiLCJib3giLCJsZWZ0IiwicmlnaHQiLCJ0b3AiLCJib3R0b20iLCJ3aWR0aCIsInZpZXdwb3J0V2lkdGgiLCJpbm5lcldpZHRoIiwidmlld3BvcnRIZWlnaHQiLCJpbm5lckhlaWdodCIsInRvQmVHcmVhdGVyVGhhbk9yRXF1YWwiLCJ0b0JlTGVzc1RoYW5PckVxdWFsIiwidG9CZUdyZWF0ZXJUaGFuIiwidG9FcXVhbCIsImV4cGVjdEhvbWVIaXN0b3J5VGFnTGFuZUNsZWFyIiwidG9IYXZlQ291bnQiLCJsaXN0IiwiYWxsVGFncyIsInNlY29uZCIsInRoaXJkIiwibGlzdEJveCIsImhpc3RvcnlCb3giLCJzZWNvbmRCb3giLCJzY3JvbGxMZWZ0Iiwic2Nyb2xsV2lkdGgiLCJzY3JvbGxlZExpc3RCb3giLCJ0aGlyZEJveCIsImNsaWVudFdpZHRoIiwiZG9jdW1lbnRFbGVtZW50IiwiY2xpZW50SGVpZ2h0Iiwic2Nyb2xsSGVpZ2h0Iiwic2Nyb2xsYmFyV2lkdGgiLCJsaXN0TGVmdCIsImxpc3RSaWdodCIsImV4cGVjdGVkTGlzdFJpZ2h0IiwiaGlzdG9yeUxlZnQiLCJzZWNvbmRSaWdodCIsImxhbmVHYXAiLCJzZWNvbmRSaWdodEdhcCIsInNjcm9sbGFibGUiLCJ0aGlyZExlZnRHYXAiLCJ0aGlyZFJpZ2h0R2FwIiwiTWF0aCIsImFicyIsInRvQmUiLCJ1c2UiLCJzZXJ2aWNlV29ya2VycyIsImdvdG8iLCJzZXRWaWV3cG9ydFNpemUiLCJoZWlnaHQiLCJ0b2tlbnMiLCJfZ2xhc3MkYmFja2dyb3VuZENvbG8iLCJfZ2xhc3MkYmFja2dyb3VuZENvbG8yIiwic3R5bGUiLCJnbGFzcyIsImNoYW5uZWxzIiwiYmFja2dyb3VuZENvbG9yIiwibWF0Y2giLCJOdW1iZXIiLCJpbnNldCIsImdldFByb3BlcnR5VmFsdWUiLCJ0cmltIiwicmVndWxhciIsImNsZWFyIiwiaGl0IiwiZ2xhc3NBbHBoYSIsImxlbmd0aCIsImdsYXNzSW1hZ2UiLCJiYWNrZ3JvdW5kSW1hZ2UiLCJnbGFzc1NoYWRvdyIsImJveFNoYWRvdyIsImdsYXNzRmlsdGVyIiwiYmFja2Ryb3BGaWx0ZXIiLCJvdmVyZmxvdyIsIm5vdCIsInRvQ29udGFpbiIsInJlY3Vyc2l2ZSIsInByZXBhcmUiLCJmYWlsdXJlIiwicmVtb3ZlSXRlbSIsImdldEJ5Um9sZSIsIlJlZ0V4cCIsImNsaWNrIiwidG9CZVZpc2libGUiLCJmb250U2l6ZSIsImNkcCIsImNvbnRleHQiLCJuZXdDRFBTZXNzaW9uIiwiZW11bGF0ZSIsImV4dHJhIiwic2NoZW1lIiwic2VuZCIsImZlYXR1cmVzIiwidG9IYXZlQXR0cmlidXRlIiwidG9Db250YWluVGV4dCIsIm1hdGNoTWVkaWEiLCJtYXRjaGVzIl0sInNvdXJjZXMiOlsic2VjdGlvbjIxLXZpc3VhbC5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgUGFnZSwgdHlwZSBSb3V0ZSB9IGZyb20gXCJAcGxheXdyaWdodC90ZXN0XCI7XG5pbXBvcnQgeyBta2RpclN5bmMgfSBmcm9tIFwibm9kZTpmc1wiO1xuaW1wb3J0IHsgZGlybmFtZSwgcmVzb2x2ZSB9IGZyb20gXCJub2RlOnBhdGhcIjtcbmltcG9ydCB7IGZpbGVVUkxUb1BhdGggfSBmcm9tIFwibm9kZTp1cmxcIjtcblxuY29uc3QgY2FuZGlkYXRlRGlyID0gcmVzb2x2ZShkaXJuYW1lKGZpbGVVUkxUb1BhdGgoaW1wb3J0Lm1ldGEudXJsKSksIC4uLihcbiAgcHJvY2Vzcy5lbnYuVVhVVl9XUklURV9WSVNVQUxfQ0FORElEQVRFID09PSBcIjFcIlxuICAgID8gW1wiZml4dHVyZXNcIiwgXCJ1aS1yZXZpZXdcIiwgXCJzZWN0aW9uMjEtY2FuZGlkYXRlXCJdXG4gICAgOiBbXCJ3b3JrXCIsIFwic2VjdGlvbjIxLWNhbmRpZGF0ZS1kcmFmdFwiXVxuKSk7XG5jb25zdCBzZXNzaW9uID0ge1xuICBhY2NvdW50SWQ6IFwidmlzdWFsLWFkbWluXCIsIHByb2ZpbGVJZDogXCJ2aXN1YWwtYWRtaW5cIiwgdXNlcm5hbWU6IFwidmlzdWFsXCIsIG5hbWU6IFwiVmlzdWFsIFJldmlld1wiLFxuICByb2xlOiBcInN1cGVyX2FkbWluXCIsIGN1c3RvbVBlcm1pc3Npb25zOiBbXSwgbW9kZTogXCJtYW5hZ2VkXCIsXG59O1xuY29uc3QgcnVudGltZUNvbmZpZyA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMi4wLjBcIiwgcGFnZXM6IFwiMC4zLjBcIiwgYXBpQ29udHJhY3Q6IDIgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlNlY3Rpb24gMjEgdmlzdWFsIGZpeHR1cmVcIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogZmFsc2UgfSxcbiAgYWRLZXl3b3JkczogW10sIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuY29uc3QgZW1wdHlEb2N1bWVudCA9IChraW5kOiBcImNvbmZpZ1wiIHwgXCJsaWJyYXJ5XCIpID0+ICh7XG4gIGtpbmQsIHZlcnNpb246IDAsIHVwZGF0ZWRBdDogbnVsbCxcbiAgcGF5bG9hZDoga2luZCA9PT0gXCJjb25maWdcIlxuICAgID8geyBmaWVsZHM6IHt9LCBzb3VyY2VzOiBbXSwgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH1cbiAgICA6IHsgaGlzdG9yeTogW10sIGZhdm9yaXRlczogW10sIHRvbWJzdG9uZXM6IFtdIH0sXG59KTtcblxuYXN5bmMgZnVuY3Rpb24ganNvbihyb3V0ZTogUm91dGUsIGJvZHk6IHVua25vd24sIHN0YXR1cyA9IDIwMCkge1xuICBhd2FpdCByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzLCBjb250ZW50VHlwZTogXCJhcHBsaWNhdGlvbi9qc29uXCIsIGJvZHk6IEpTT04uc3RyaW5naWZ5KGJvZHkpIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBtb2NrV29ya2VyKHBhZ2U6IFBhZ2UpIHtcbiAgbGV0IHNldHVwRmFpbHVyZSA9IGZhbHNlO1xuICBsZXQgc3luY0ZhaWx1cmU6IFwib2ZmbGluZVwiIHwgXCJxdW90YVwiIHwgXCJjb25mbGljdFwiIHwgXCJlcnJvclwiIHwgbnVsbCA9IG51bGw7XG4gIGNvbnN0IGRvY3VtZW50czogUmVjb3JkPFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIiwge1xuICAgIGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIjtcbiAgICB2ZXJzaW9uOiBudW1iZXI7XG4gICAgdXBkYXRlZEF0OiBudW1iZXIgfCBudWxsO1xuICAgIHBheWxvYWQ6IFJldHVyblR5cGU8dHlwZW9mIGVtcHR5RG9jdW1lbnQ+W1wicGF5bG9hZFwiXTtcbiAgfT4gPSB7XG4gICAgY29uZmlnOiBlbXB0eURvY3VtZW50KFwiY29uZmlnXCIpLCBsaWJyYXJ5OiBlbXB0eURvY3VtZW50KFwibGlicmFyeVwiKSxcbiAgfTtcbiAgYXdhaXQgcGFnZS5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCBwYXRoID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpLnBhdGhuYW1lO1xuICAgIGNvbnN0IG1ldGhvZCA9IHJvdXRlLnJlcXVlc3QoKS5tZXRob2QoKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2NvbmZpZ1wiKSByZXR1cm4gc2V0dXBGYWlsdXJlXG4gICAgICA/IGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJDT05GSUdfTk9UX0ZPVU5EXCIgfSB9LCA0MDQpXG4gICAgICA6IGpzb24ocm91dGUsIHJ1bnRpbWVDb25maWcpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb24gfSk7XG4gICAgY29uc3Qga2luZCA9IHBhdGggPT09IFwiL2FwaS91c2VyL2NvbmZpZ1wiID8gXCJjb25maWdcIiA6IHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIiA/IFwibGlicmFyeVwiIDogbnVsbDtcbiAgICBpZiAoa2luZCAmJiBtZXRob2QgPT09IFwiUE9TVFwiICYmIHN5bmNGYWlsdXJlID09PSBcIm9mZmxpbmVcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJTVE9SQUdFX1VOQVZBSUxBQkxFXCIgfSB9LCA1MDMpO1xuICAgIGlmIChraW5kICYmIG1ldGhvZCA9PT0gXCJQT1NUXCIgJiYgc3luY0ZhaWx1cmUgPT09IFwicXVvdGFcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJTVE9SQUdFX1FVT1RBX0VYQ0VFREVEXCIgfSB9LCA1MDMpO1xuICAgIGlmIChraW5kICYmIG1ldGhvZCA9PT0gXCJQT1NUXCIgJiYgc3luY0ZhaWx1cmUgPT09IFwiZXJyb3JcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJET0NVTUVOVF9UT09fTEFSR0VcIiB9IH0sIDQxMyk7XG4gICAgaWYgKGtpbmQgJiYgbWV0aG9kID09PSBcIlBPU1RcIiAmJiBzeW5jRmFpbHVyZSA9PT0gXCJjb25mbGljdFwiKSB7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIlNZTkNfQ09ORkxJQ1RcIiwgZGV0YWlsczogeyBjdXJyZW50OiBkb2N1bWVudHNba2luZF0gfSB9IH0sIDQwOSk7XG4gICAgfVxuICAgIGlmIChraW5kICYmIG1ldGhvZCA9PT0gXCJQT1NUXCIpIHtcbiAgICAgIGNvbnN0IGJvZHkgPSByb3V0ZS5yZXF1ZXN0KCkucG9zdERhdGFKU09OKCkgYXMgeyBwYXlsb2FkOiAodHlwZW9mIGRvY3VtZW50cylbdHlwZW9mIGtpbmRdW1wicGF5bG9hZFwiXSB9O1xuICAgICAgZG9jdW1lbnRzW2tpbmRdID0geyAuLi5kb2N1bWVudHNba2luZF0sIHZlcnNpb246IGRvY3VtZW50c1traW5kXS52ZXJzaW9uICsgMSwgdXBkYXRlZEF0OiBEYXRlLm5vdygpLCBwYXlsb2FkOiBib2R5LnBheWxvYWQgfTtcbiAgICAgIHJldHVybiBqc29uKHJvdXRlLCBkb2N1bWVudHNba2luZF0pO1xuICAgIH1cbiAgICBpZiAoa2luZCkgcmV0dXJuIGpzb24ocm91dGUsIGRvY3VtZW50c1traW5kXSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hcHAtdXBkYXRlXCIpIHJldHVybiBqc29uKHJvdXRlLCB7XG4gICAgICBjdXJyZW50VmVyc2lvbjogXCIyLjAuMFwiLCBsYXRlc3RWZXJzaW9uOiBcIjIuMC4wXCIsIHN0YXR1czogXCJ1cC10by1kYXRlXCIsXG4gICAgICBjaGVja2VkQXQ6IFwiMjAyNi0wOC0xOVQwMDowMDowMC4wMDBaXCIsIGNoZWNrZWRSZW1vdGVseTogdHJ1ZSxcbiAgICB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvYWNjb3VudHNcIikgcmV0dXJuIGpzb24ocm91dGUsIHtcbiAgICAgIGxvZ2luTW9kZTogXCJtYW5hZ2VkXCIsIG1hbmFnZWQ6IHRydWUsIGFjY291bnRzOiBbeyBpZDogXCJ2aXN1YWwtYWRtaW5cIiwgLi4uc2Vzc2lvbiB9XSwgdG90YWxDb3VudDogMSxcbiAgICB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2FkbWluL3VzYWdlXCIpIHJldHVybiBqc29uKHJvdXRlLCB7XG4gICAgICBkYXRhOiB7IGNvbmZpZ3VyZWQ6IGZhbHNlLCBtaXNzaW5nOiBbXSwgbWVzc2FnZTogXCJTZWN0aW9uIDIxIGxvY2FsIHZpc3VhbCBmaXh0dXJlXCIgfSxcbiAgICB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2RvdWJhbi90YWdzXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IHRhZ3M6IFtcIueDremXqFwiLCBcIuenkeW5u1wiLCBcIue6quW9leeJh1wiXSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2RvdWJhbi9yZWNvbW1lbmRcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgc3ViamVjdHM6IFtcbiAgICAgIHsgaWQ6IFwicmV2aWV3LTFcIiwgdGl0bGU6IFwiU2VjdGlvbiAyMSBSZWFkeSBQbGF5ZXJcIiwgY292ZXI6IFwiL3BsYWNlaG9sZGVyLXBvc3Rlci5zdmdcIiwgcmF0ZTogXCI5LjFcIiwgdXJsOiBcIlwiIH0sXG4gICAgICB7IGlkOiBcInJldmlldy0yXCIsIHRpdGxlOiBcIlNlY3Rpb24gMjEgRG9jdW1lbnRhcnlcIiwgY292ZXI6IFwiL3BsYWNlaG9sZGVyLXBvc3Rlci5zdmdcIiwgcmF0ZTogXCI4LjhcIiwgdXJsOiBcIlwiIH0sXG4gICAgXSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3ByZW1pdW0vdHlwZXNcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgdGFnczogW10sIGNhcGFiaWxpdHk6IHsgcHJvZmlsZTogXCJwYWlkXCIsIGxpbWl0czoge30gfSB9KTtcbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG4gIHJldHVybiB7XG4gICAgc2V0U2V0dXBGYWlsdXJlOiAodmFsdWU6IGJvb2xlYW4pID0+IHsgc2V0dXBGYWlsdXJlID0gdmFsdWU7IH0sXG4gICAgc2V0U3luY0ZhaWx1cmU6ICh2YWx1ZTogdHlwZW9mIHN5bmNGYWlsdXJlKSA9PiB7IHN5bmNGYWlsdXJlID0gdmFsdWU7IH0sXG4gIH07XG59XG5cbmFzeW5jIGZ1bmN0aW9uIHNldFByZWZlcmVuY2VzKHBhZ2U6IFBhZ2UsIGxvY2FsZTogXCJ6aC1DTlwiIHwgXCJ6aC1UV1wiIHwgXCJlblwiLCB0aGVtZTogXCJsaWdodFwiIHwgXCJkYXJrXCIpIHtcbiAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoeyBsb2NhbGVWYWx1ZSwgdGhlbWVWYWx1ZSB9KSA9PiB7XG4gICAgZm9yIChjb25zdCBhY2NvdW50IG9mIFtcInZpc3VhbC1hZG1pblwiLCBcImFub255bW91c1wiXSkge1xuICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oYHV4dXYtbG9jYWxlOiR7YWNjb3VudH1gLCBsb2NhbGVWYWx1ZSk7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShgdXh1di10aGVtZToke2FjY291bnR9YCwgdGhlbWVWYWx1ZSk7XG4gICAgfVxuICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1sb2NhbGVcIiwgbG9jYWxlVmFsdWUpO1xuICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di10aGVtZVwiLCB0aGVtZVZhbHVlKTtcbiAgfSwgeyBsb2NhbGVWYWx1ZTogbG9jYWxlLCB0aGVtZVZhbHVlOiB0aGVtZSB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gc2V0dGxlQ2FuZGlkYXRlKHBhZ2U6IFBhZ2UsIGhpZGVTeW5jID0gdHJ1ZSkge1xuICBhd2FpdCBwYWdlLmFkZFN0eWxlVGFnKHsgY29udGVudDogYCosKjo6YmVmb3JlLCo6OmFmdGVye2FuaW1hdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7dHJhbnNpdGlvbi1kdXJhdGlvbjowcyFpbXBvcnRhbnQ7Y2FyZXQtY29sb3I6dHJhbnNwYXJlbnQhaW1wb3J0YW50fSR7aGlkZVN5bmMgPyBcIi5zeW5jLXN0YXR1c3tkaXNwbGF5Om5vbmUhaW1wb3J0YW50fVwiIDogXCJcIn1gIH0pO1xuICBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICBhd2FpdCBkb2N1bWVudC5mb250cy5yZWFkeTtcbiAgICBhd2FpdCBQcm9taXNlLmFsbChbLi4uZG9jdW1lbnQuaW1hZ2VzXS5tYXAoKGltYWdlKSA9PiBpbWFnZS5kZWNvZGUoKS5jYXRjaCgoKSA9PiB1bmRlZmluZWQpKSk7XG4gICAgd2luZG93LnNjcm9sbFRvKDAsIDApO1xuICAgIChkb2N1bWVudC5hY3RpdmVFbGVtZW50IGFzIEhUTUxFbGVtZW50IHwgbnVsbCk/LmJsdXIoKTtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZUZyYW1lKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCgpID0+IHJlc29sdmVGcmFtZSgpKSkpO1xuICB9KTtcbiAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKDAsIDApO1xufVxuXG5hc3luYyBmdW5jdGlvbiBjYXB0dXJlKHBhZ2U6IFBhZ2UsIG5hbWU6IHN0cmluZywgaGlkZVN5bmMgPSB0cnVlKSB7XG4gIGF3YWl0IHNldHRsZUNhbmRpZGF0ZShwYWdlLCBoaWRlU3luYyk7XG4gIGF3YWl0IHBhZ2Uuc2NyZWVuc2hvdCh7IHBhdGg6IHJlc29sdmUoY2FuZGlkYXRlRGlyLCBuYW1lKSwgZnVsbFBhZ2U6IHRydWUsIGFuaW1hdGlvbnM6IFwiZGlzYWJsZWRcIiB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gZXhwZWN0U2V0dGluZ3NTeW5jR2VvbWV0cnkocGFnZTogUGFnZSwgbGFiZWw6IHN0cmluZykge1xuICBjb25zdCBzdGF0dXNMb2NhdG9yID0gcGFnZS5sb2NhdG9yKFwiLnN5bmMtc3RhdHVzOm5vdChbaGlkZGVuXSlcIik7XG4gIGF3YWl0IHN0YXR1c0xvY2F0b3Iuc2Nyb2xsSW50b1ZpZXdJZk5lZWRlZCgpO1xuICBjb25zdCBnZW9tZXRyeSA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4ge1xuICAgIGNvbnN0IHN0YXR1cyA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KFwiLnN5bmMtc3RhdHVzOm5vdChbaGlkZGVuXSlcIikhO1xuICAgIGNvbnN0IHN0YXR1c0JveCA9IHN0YXR1cy5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCBvdmVybGFwcyA9IFtcIi5zZXR0aW5ncy1iYWNrXCIsIFwiLnNldHRpbmdzLXRpdGxlLXJvd1wiLCBcIi5wcmVtaXVtLXNldHRpbmdzLWhlYWRpbmdcIiwgXCIuYXBwLXVwZGF0ZS10cmlnZ2VyXCIsIFwiLmhpc3Rvcnktc2lkZWJhci10b2dnbGVcIiwgXCIuZmF2b3JpdGVzLWZsb2F0aW5nLWJ1dHRvblwiLCBcIi5zb3VyY2Utc2lkZWJhci10b2dnbGVcIl1cbiAgICAgIC5mbGF0TWFwKChzZWxlY3RvcikgPT4gWy4uLmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KHNlbGVjdG9yKV0pXG4gICAgICAuZmlsdGVyKChlbGVtZW50KSA9PiBnZXRDb21wdXRlZFN0eWxlKGVsZW1lbnQpLmRpc3BsYXkgIT09IFwibm9uZVwiICYmIGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkudmlzaWJpbGl0eSAhPT0gXCJoaWRkZW5cIilcbiAgICAgIC5tYXAoKGVsZW1lbnQpID0+ICh7IHNlbGVjdG9yOiBlbGVtZW50LmNsYXNzTmFtZSwgYm94OiBlbGVtZW50LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpIH0pKVxuICAgICAgLmZpbHRlcigoeyBib3ggfSkgPT4gc3RhdHVzQm94LmxlZnQgPCBib3gucmlnaHQgJiYgc3RhdHVzQm94LnJpZ2h0ID4gYm94LmxlZnQgJiYgc3RhdHVzQm94LnRvcCA8IGJveC5ib3R0b20gJiYgc3RhdHVzQm94LmJvdHRvbSA+IGJveC50b3ApXG4gICAgICAubWFwKCh7IHNlbGVjdG9yIH0pID0+IHNlbGVjdG9yKTtcbiAgICByZXR1cm4ge1xuICAgICAgbGVmdDogc3RhdHVzQm94LmxlZnQsIHRvcDogc3RhdHVzQm94LnRvcCwgcmlnaHQ6IHN0YXR1c0JveC5yaWdodCwgYm90dG9tOiBzdGF0dXNCb3guYm90dG9tLFxuICAgICAgd2lkdGg6IHN0YXR1c0JveC53aWR0aCwgdmlld3BvcnRXaWR0aDogaW5uZXJXaWR0aCwgdmlld3BvcnRIZWlnaHQ6IGlubmVySGVpZ2h0LCBvdmVybGFwcyxcbiAgICB9O1xuICB9KTtcbiAgZXhwZWN0KGdlb21ldHJ5LmxlZnQsIGAke2xhYmVsfTogc3RhdHVzIGxlYXZlcyB0aGUgbGVmdCBlZGdlYCkudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCgwKTtcbiAgZXhwZWN0KGdlb21ldHJ5LnRvcCwgYCR7bGFiZWx9OiBzdGF0dXMgbGVhdmVzIHRoZSB0b3AgZWRnZWApLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoMCk7XG4gIGV4cGVjdChnZW9tZXRyeS5yaWdodCwgYCR7bGFiZWx9OiBzdGF0dXMgbGVhdmVzIHRoZSByaWdodCBlZGdlYCkudG9CZUxlc3NUaGFuT3JFcXVhbChnZW9tZXRyeS52aWV3cG9ydFdpZHRoKTtcbiAgZXhwZWN0KGdlb21ldHJ5LmJvdHRvbSwgYCR7bGFiZWx9OiBzdGF0dXMgbGVhdmVzIHRoZSB2aWV3cG9ydGApLnRvQmVMZXNzVGhhbk9yRXF1YWwoZ2VvbWV0cnkudmlld3BvcnRIZWlnaHQpO1xuICBleHBlY3QoZ2VvbWV0cnkud2lkdGgsIGAke2xhYmVsfTogc3RhdHVzIGhhcyBubyByZW5kZXJlZCB3aWR0aGApLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgZXhwZWN0KGdlb21ldHJ5Lm92ZXJsYXBzLCBgJHtsYWJlbH06IHNldHRpbmdzIHN0YXR1cyBvdmVybGFwcyBuYXZpZ2F0aW9uLCB0aXRsZSwgb3IgYSBmbG9hdGluZyBhY3Rpb25gKS50b0VxdWFsKFtdKTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gZXhwZWN0SG9tZUhpc3RvcnlUYWdMYW5lQ2xlYXIocGFnZTogUGFnZSwgbGFiZWw6IHN0cmluZykge1xuICBjb25zdCB0YWdzID0gcGFnZS5sb2NhdG9yKFwiLmt2aWRlby10YWctc29ydC1saXN0IC5rdmlkZW8tc29ydGFibGUtdGFnXCIpO1xuICBhd2FpdCBleHBlY3QodGFncykudG9IYXZlQ291bnQoMyk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLW1vdmllLWNhcmRcIikpLnRvSGF2ZUNvdW50KDIpO1xuICBhd2FpdCBzZXR0bGVDYW5kaWRhdGUocGFnZSk7XG4gIGNvbnN0IGdlb21ldHJ5ID0gYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiB7XG4gICAgY29uc3QgbGlzdCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KFwiLmt2aWRlby10YWctc29ydC1saXN0XCIpITtcbiAgICBjb25zdCBoaXN0b3J5ID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcjxIVE1MRWxlbWVudD4oXCIuaGlzdG9yeS1zaWRlYmFyLXRvZ2dsZVwiKSE7XG4gICAgY29uc3QgYWxsVGFncyA9IGxpc3QucXVlcnlTZWxlY3RvckFsbDxIVE1MRWxlbWVudD4oXCIua3ZpZGVvLXNvcnRhYmxlLXRhZ1wiKTtcbiAgICBjb25zdCBzZWNvbmQgPSBhbGxUYWdzWzFdO1xuICAgIGNvbnN0IHRoaXJkID0gYWxsVGFnc1syXTtcbiAgICBjb25zdCBsaXN0Qm94ID0gbGlzdC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCBoaXN0b3J5Qm94ID0gaGlzdG9yeS5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCBzZWNvbmRCb3ggPSBzZWNvbmQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgbGlzdC5zY3JvbGxMZWZ0ID0gbGlzdC5zY3JvbGxXaWR0aDtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZUZyYW1lKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVzb2x2ZUZyYW1lKCkpKTtcbiAgICBjb25zdCBzY3JvbGxlZExpc3RCb3ggPSBsaXN0LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IHRoaXJkQm94ID0gdGhpcmQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgbGlzdC5zY3JvbGxMZWZ0ID0gMDtcbiAgICByZXR1cm4ge1xuICAgICAgaW5uZXJXaWR0aCxcbiAgICAgIGNsaWVudFdpZHRoOiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuY2xpZW50V2lkdGgsXG4gICAgICBjbGllbnRIZWlnaHQ6IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5jbGllbnRIZWlnaHQsXG4gICAgICBzY3JvbGxIZWlnaHQ6IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxIZWlnaHQsXG4gICAgICBzY3JvbGxiYXJXaWR0aDogaW5uZXJXaWR0aCAtIGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5jbGllbnRXaWR0aCxcbiAgICAgIGxpc3RMZWZ0OiBsaXN0Qm94LmxlZnQsXG4gICAgICBsaXN0UmlnaHQ6IGxpc3RCb3gucmlnaHQsXG4gICAgICBleHBlY3RlZExpc3RSaWdodDogaW5uZXJXaWR0aCAtIDgwLFxuICAgICAgaGlzdG9yeUxlZnQ6IGhpc3RvcnlCb3gubGVmdCxcbiAgICAgIHNlY29uZFJpZ2h0OiBzZWNvbmRCb3gucmlnaHQsXG4gICAgICBsYW5lR2FwOiBoaXN0b3J5Qm94LmxlZnQgLSBsaXN0Qm94LnJpZ2h0LFxuICAgICAgc2Vjb25kUmlnaHRHYXA6IGxpc3RCb3gucmlnaHQgLSBzZWNvbmRCb3gucmlnaHQsXG4gICAgICBzY3JvbGxhYmxlOiBsaXN0LnNjcm9sbFdpZHRoID4gbGlzdC5jbGllbnRXaWR0aCxcbiAgICAgIHRoaXJkTGVmdEdhcDogdGhpcmRCb3gubGVmdCAtIHNjcm9sbGVkTGlzdEJveC5sZWZ0LFxuICAgICAgdGhpcmRSaWdodEdhcDogc2Nyb2xsZWRMaXN0Qm94LnJpZ2h0IC0gdGhpcmRCb3gucmlnaHQsXG4gICAgfTtcbiAgfSk7XG4gIGV4cGVjdChnZW9tZXRyeS5zY3JvbGxIZWlnaHQsIGAke2xhYmVsfTogZml4dHVyZSBtdXN0IGV4cG9zZSBhIHZlcnRpY2FsIHNjcm9sbGJhciBib3VuZGFyeTogJHtKU09OLnN0cmluZ2lmeShnZW9tZXRyeSl9YClcbiAgICAudG9CZUdyZWF0ZXJUaGFuKGdlb21ldHJ5LmNsaWVudEhlaWdodCk7XG4gIGV4cGVjdChNYXRoLmFicyhnZW9tZXRyeS5saXN0UmlnaHQgLSBnZW9tZXRyeS5leHBlY3RlZExpc3RSaWdodCksIGAke2xhYmVsfTogdGFnIGxhbmUgbXVzdCB1c2Ugdmlld3BvcnQgY29vcmRpbmF0ZXM6ICR7SlNPTi5zdHJpbmdpZnkoZ2VvbWV0cnkpfWApXG4gICAgLnRvQmVMZXNzVGhhbk9yRXF1YWwoMSk7XG4gIGV4cGVjdChnZW9tZXRyeS5sYW5lR2FwLCBgJHtsYWJlbH06IGhpc3RvcnkgdG9nZ2xlIG92ZXJsYXBzIHRoZSB0YWcgbGFuZTogJHtKU09OLnN0cmluZ2lmeShnZW9tZXRyeSl9YClcbiAgICAudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCg4KTtcbiAgZXhwZWN0KGdlb21ldHJ5LnNlY29uZFJpZ2h0R2FwLCBgJHtsYWJlbH06IHNlY29uZCB0YWcgaXMgY2xpcHBlZDogJHtKU09OLnN0cmluZ2lmeShnZW9tZXRyeSl9YClcbiAgICAudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCgwKTtcbiAgZXhwZWN0KGdlb21ldHJ5LnNjcm9sbGFibGUsIGAke2xhYmVsfTogdGhpcmQgdGFnIG11c3QgcmVtYWluIGhvcml6b250YWxseSByZWFjaGFibGVgKS50b0JlKHRydWUpO1xuICBleHBlY3QoZ2VvbWV0cnkudGhpcmRMZWZ0R2FwLCBgJHtsYWJlbH06IHRoaXJkIHRhZyBzY3JvbGxzIHBhc3QgdGhlIGxhbmUgc3RhcnQ6ICR7SlNPTi5zdHJpbmdpZnkoZ2VvbWV0cnkpfWApXG4gICAgLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoMCk7XG4gIGV4cGVjdChnZW9tZXRyeS50aGlyZFJpZ2h0R2FwLCBgJHtsYWJlbH06IHRoaXJkIHRhZyBjYW5ub3QgYmUgZnVsbHkgc2Nyb2xsZWQgaW50byB0aGUgbGFuZTogJHtKU09OLnN0cmluZ2lmeShnZW9tZXRyeSl9YClcbiAgICAudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCgwKTtcbn1cblxudGVzdC51c2UoeyBzZXJ2aWNlV29ya2VyczogXCJibG9ja1wiIH0pO1xuXG50ZXN0KFwiUzIxLVQwNiBMaXF1aWQgR2xhc3MgdG9rZW5zIGFuZCBhY2Nlc3NpYmlsaXR5IGZhbGxiYWNrcyBhcmUgYWN0aXZlIGF0IGFsbCBmb3VyIHdpZHRoc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgYXdhaXQgbW9ja1dvcmtlcihwYWdlKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgIGNvbnN0IHRva2VucyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4ge1xuICAgICAgY29uc3Qgc3R5bGUgPSBnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCk7XG4gICAgICBjb25zdCBnbGFzcyA9IGdldENvbXB1dGVkU3R5bGUoZG9jdW1lbnQucXVlcnlTZWxlY3RvcjxIVE1MRWxlbWVudD4oXCIuY29udGVudC1uYXYtZ2xhc3NcIikhKTtcbiAgICAgIGNvbnN0IGNoYW5uZWxzID0gZ2xhc3MuYmFja2dyb3VuZENvbG9yLm1hdGNoKC9bXFxkLl0rL2cpPy5tYXAoTnVtYmVyKSA/PyBbXTtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGluc2V0OiBzdHlsZS5nZXRQcm9wZXJ0eVZhbHVlKFwiLS1zaGVsbC1lZGdlLWluc2V0XCIpLnRyaW0oKSxcbiAgICAgICAgcmVndWxhcjogc3R5bGUuZ2V0UHJvcGVydHlWYWx1ZShcIi0tZ2xhc3MtcmVndWxhci1iZ1wiKS50cmltKCksXG4gICAgICAgIGNsZWFyOiBzdHlsZS5nZXRQcm9wZXJ0eVZhbHVlKFwiLS1nbGFzcy1jbGVhci1iZ1wiKS50cmltKCksXG4gICAgICAgIGhpdDogc3R5bGUuZ2V0UHJvcGVydHlWYWx1ZShcIi0tY29udHJvbC1oaXQtc2l6ZVwiKS50cmltKCksXG4gICAgICAgIGdsYXNzQWxwaGE6IGNoYW5uZWxzLmxlbmd0aCA9PT0gNCA/IGNoYW5uZWxzWzNdIDogMSxcbiAgICAgICAgZ2xhc3NJbWFnZTogZ2xhc3MuYmFja2dyb3VuZEltYWdlLFxuICAgICAgICBnbGFzc1NoYWRvdzogZ2xhc3MuYm94U2hhZG93LFxuICAgICAgICBnbGFzc0ZpbHRlcjogZ2xhc3MuYmFja2Ryb3BGaWx0ZXIsXG4gICAgICAgIG92ZXJmbG93OiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGggPiBpbm5lcldpZHRoLFxuICAgICAgfTtcbiAgICB9KTtcbiAgICBleHBlY3QodG9rZW5zLmluc2V0KS5ub3QudG9CZShcIlwiKTtcbiAgICBleHBlY3QodG9rZW5zLnJlZ3VsYXIpLm5vdC50b0JlKFwiXCIpO1xuICAgIGV4cGVjdCh0b2tlbnMuY2xlYXIpLm5vdC50b0JlKFwiXCIpO1xuICAgIGV4cGVjdCh0b2tlbnMuaGl0KS50b0JlKFwiMi43NXJlbVwiKTtcbiAgICBleHBlY3QodG9rZW5zLmdsYXNzQWxwaGEpLnRvQmVMZXNzVGhhbk9yRXF1YWwoMC43OCk7XG4gICAgZXhwZWN0KHRva2Vucy5nbGFzc0ltYWdlKS5ub3QudG9CZShcIm5vbmVcIik7XG4gICAgZXhwZWN0KHRva2Vucy5nbGFzc1NoYWRvdykudG9Db250YWluKFwiaW5zZXRcIik7XG4gICAgZXhwZWN0KHRva2Vucy5nbGFzc0ZpbHRlcikudG9Db250YWluKFwiYmx1clwiKTtcbiAgICBleHBlY3QodG9rZW5zLm92ZXJmbG93KS50b0JlKGZhbHNlKTtcbiAgfVxufSk7XG5cbnRlc3QoXCJTMjEtVDE1IGNhcHR1cmVzIHZpc2libGUgc2V0dGluZ3Mgc3luYyBzdGF0ZXMgd2l0aG91dCBjb3ZlcmluZyBuYXZpZ2F0aW9uIG9yIHRpdGxlc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlKTtcbiAgbWtkaXJTeW5jKGNhbmRpZGF0ZURpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICBjb25zdCBwcmVwYXJlID0gYXN5bmMgKGxvY2FsZTogXCJ6aC1DTlwiIHwgXCJ6aC1UV1wiIHwgXCJlblwiLCB3aWR0aDogbnVtYmVyLCBmYWlsdXJlOiBcIm9mZmxpbmVcIiB8IFwicXVvdGFcIiB8IFwiY29uZmxpY3RcIiB8IFwiZXJyb3JcIiB8IG51bGwpID0+IHtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5yZW1vdmVJdGVtKFwidXh1di1zeW5jLXYxOnZpc3VhbC1hZG1pbjpjb25maWdcIikpO1xuICAgIGF3YWl0IHNldFByZWZlcmVuY2VzKHBhZ2UsIGxvY2FsZSA9PT0gXCJ6aC1DTlwiID8gXCJlblwiIDogXCJ6aC1DTlwiLCBcImRhcmtcIik7XG4gICAgd29ya2VyLnNldFN5bmNGYWlsdXJlKGZhaWx1cmUpO1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpO1xuICAgIGNvbnN0IGxhYmVsID0gbG9jYWxlID09PSBcInpoLUNOXCIgPyBcIueugOS9k+S4reaWh1wiIDogbG9jYWxlID09PSBcInpoLVRXXCIgPyBcIue5gemrlOS4reaWh1wiIDogXCJFbmdsaXNoXCI7XG4gICAgYXdhaXQgcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGlzcGxheVwiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IG5ldyBSZWdFeHAobGFiZWwpIH0pLmNsaWNrKCk7XG4gIH07XG5cbiAgYXdhaXQgcHJlcGFyZShcInpoLVRXXCIsIDMyMCwgXCJvZmZsaW5lXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cIm9mZmxpbmVcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0U2V0dGluZ3NTeW5jR2VvbWV0cnkocGFnZSwgXCJvZmZsaW5lIHpoLVRXIDMyMFwiKTtcbiAgYXdhaXQgY2FwdHVyZShwYWdlLCBcInN0YXRlcy1zeW5jLW9mZmxpbmUtc2V0dGluZ3MtemgtVFctMzIwLnBuZ1wiLCBmYWxzZSk7XG5cbiAgYXdhaXQgcHJlcGFyZShcImVuXCIsIDc2OCwgXCJxdW90YVwiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJxdW90YVwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3RTZXR0aW5nc1N5bmNHZW9tZXRyeShwYWdlLCBcInF1b3RhIGVuIDc2OFwiKTtcbiAgYXdhaXQgY2FwdHVyZShwYWdlLCBcInN0YXRlcy1zeW5jLXF1b3RhLXNldHRpbmdzLWVuLTc2OC5wbmdcIiwgZmFsc2UpO1xuXG4gIGF3YWl0IHByZXBhcmUoXCJ6aC1DTlwiLCAxMDI0LCBcImNvbmZsaWN0XCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImNvbmZsaWN0XCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdFNldHRpbmdzU3luY0dlb21ldHJ5KHBhZ2UsIFwiY29uZmxpY3QgemgtQ04gMTAyNFwiKTtcbiAgYXdhaXQgY2FwdHVyZShwYWdlLCBcInN0YXRlcy1zeW5jLWNvbmZsaWN0LXNldHRpbmdzLXpoLUNOLTEwMjQucG5nXCIsIGZhbHNlKTtcblxuICBhd2FpdCBwcmVwYXJlKFwiZW5cIiwgNjQwLCBcImVycm9yXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImVycm9yXCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4geyBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuZm9udFNpemUgPSBcIjIwMCVcIjsgfSk7XG4gIGF3YWl0IGV4cGVjdFNldHRpbmdzU3luY0dlb21ldHJ5KHBhZ2UsIFwiZXJyb3IgZW4gNjQwIGF0IDIwMCBwZXJjZW50IHRleHRcIik7XG4gIGF3YWl0IGNhcHR1cmUocGFnZSwgXCJzdGF0ZXMtc3luYy1lcnJvci10ZXh0LTIwMC1zZXR0aW5ncy1lbi02NDAucG5nXCIsIGZhbHNlKTtcblxuICBhd2FpdCBwcmVwYXJlKFwiemgtQ05cIiwgMTQ0MCwgXCJvZmZsaW5lXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cIm9mZmxpbmVcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgd29ya2VyLnNldFN5bmNGYWlsdXJlKG51bGwpO1xuICBhd2FpdCBwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwib2ZmbGluZVwiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+V5ZCM5q2lXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0U2V0dGluZ3NTeW5jR2VvbWV0cnkocGFnZSwgXCJzeW5jZWQgemgtQ04gMTQ0MFwiKTtcbiAgYXdhaXQgY2FwdHVyZShwYWdlLCBcInN0YXRlcy1zeW5jLXN5bmNlZC1zZXR0aW5ncy16aC1DTi0xNDQwLnBuZ1wiLCBmYWxzZSk7XG59KTtcblxudGVzdChcIlMyMS1UMTUgd3JpdGVzIHRoZSBlaWdodCBmaW5hbCB0aGVtZSwgY29udHJhc3QsIHpvb20sIGFuZCBzZXR1cC1lcnJvciBjYW5kaWRhdGVzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrV29ya2VyKHBhZ2UpO1xuICBta2RpclN5bmMoY2FuZGlkYXRlRGlyLCB7IHJlY3Vyc2l2ZTogdHJ1ZSB9KTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGNvbnN0IGNkcCA9IGF3YWl0IHBhZ2UuY29udGV4dCgpLm5ld0NEUFNlc3Npb24ocGFnZSk7XG4gIGNvbnN0IGVtdWxhdGUgPSBhc3luYyAoZXh0cmE6IEFycmF5PHsgbmFtZTogc3RyaW5nOyB2YWx1ZTogc3RyaW5nIH0+ID0gW10sIHNjaGVtZSA9IFwiZGFya1wiKSA9PiB7XG4gICAgYXdhaXQgY2RwLnNlbmQoXCJFbXVsYXRpb24uc2V0RW11bGF0ZWRNZWRpYVwiLCB7IGZlYXR1cmVzOiBbXG4gICAgICB7IG5hbWU6IFwicHJlZmVycy1jb2xvci1zY2hlbWVcIiwgdmFsdWU6IHNjaGVtZSB9LFxuICAgICAgeyBuYW1lOiBcInByZWZlcnMtcmVkdWNlZC1tb3Rpb25cIiwgdmFsdWU6IFwicmVkdWNlXCIgfSxcbiAgICAgIC4uLmV4dHJhLFxuICAgIF0gfSk7XG4gIH07XG5cbiAgYXdhaXQgZW11bGF0ZShbXSwgXCJsaWdodFwiKTtcbiAgYXdhaXQgc2V0UHJlZmVyZW5jZXMocGFnZSwgXCJ6aC1DTlwiLCBcImxpZ2h0XCIpO1xuICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAxNDQwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCJodG1sXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXRoZW1lXCIsIFwibGlnaHRcIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuYXBwbGljYXRpb24tc2hlbGxcIikpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuYXBwLXVwZGF0ZS10cmlnZ2VyXCIpKS50b0NvbnRhaW5UZXh0KFwiMi4wLjBcIik7XG4gIGF3YWl0IGNhcHR1cmUocGFnZSwgXCJzdGF0ZXMtdGhlbWUtbGlnaHQtaG9tZS16aC1DTi0xNDQwLnBuZ1wiKTtcblxuICBhd2FpdCBlbXVsYXRlKFt7IG5hbWU6IFwicHJlZmVycy1jb250cmFzdFwiLCB2YWx1ZTogXCJtb3JlXCIgfV0pO1xuICBhd2FpdCBzZXRQcmVmZXJlbmNlcyhwYWdlLCBcInpoLUNOXCIsIFwiZGFya1wiKTtcbiAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMzIwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IG1hdGNoTWVkaWEoXCIocHJlZmVycy1jb250cmFzdDogbW9yZSlcIikubWF0Y2hlcykpLnRvQmUodHJ1ZSk7XG4gIGV4cGVjdChhd2FpdCBwYWdlLmxvY2F0b3IoXCIuY29udGVudC1uYXYtZ2xhc3NcIikuZXZhbHVhdGUoKGVsZW1lbnQpID0+IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkuYmFja2Ryb3BGaWx0ZXIpKS50b0JlKFwibm9uZVwiKTtcbiAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShkb2N1bWVudC5ib2R5KS5nZXRQcm9wZXJ0eVZhbHVlKFwiLS1nbGFzcy1ib3JkZXJcIikudHJpbSgpKSkudG9CZShcImN1cnJlbnRDb2xvclwiKTtcbiAgYXdhaXQgZXhwZWN0SG9tZUhpc3RvcnlUYWdMYW5lQ2xlYXIocGFnZSwgXCJjb250cmFzdC1tb3JlIDMyMHB4XCIpO1xuICBhd2FpdCBjYXB0dXJlKHBhZ2UsIFwic3RhdGVzLWNvbnRyYXN0LW1vcmUtaG9tZS16aC1DTi0zMjAucG5nXCIpO1xuXG4gIGF3YWl0IGVtdWxhdGUoW3sgbmFtZTogXCJmb3JjZWQtY29sb3JzXCIsIHZhbHVlOiBcImFjdGl2ZVwiIH1dKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IG1hdGNoTWVkaWEoXCIoZm9yY2VkLWNvbG9yczogYWN0aXZlKVwiKS5tYXRjaGVzKSkudG9CZSh0cnVlKTtcbiAgZXhwZWN0KGF3YWl0IHBhZ2UubG9jYXRvcihcIi5jb250ZW50LW5hdi1nbGFzc1wiKS5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbGVtZW50KS5iYWNrZHJvcEZpbHRlcikpLnRvQmUoXCJub25lXCIpO1xuICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmJvZHkpLmdldFByb3BlcnR5VmFsdWUoXCItLWdsYXNzLXJlZ3VsYXItYmdcIikudHJpbSgpKSkudG9CZShcIkNhbnZhc1wiKTtcbiAgYXdhaXQgZXhwZWN0SG9tZUhpc3RvcnlUYWdMYW5lQ2xlYXIocGFnZSwgXCJmb3JjZWQtY29sb3JzIDMyMHB4XCIpO1xuICBhd2FpdCBjYXB0dXJlKHBhZ2UsIFwic3RhdGVzLWZvcmNlZC1jb2xvcnMtaG9tZS16aC1DTi0zMjAucG5nXCIpO1xuXG4gIGF3YWl0IGVtdWxhdGUoW3sgbmFtZTogXCJwcmVmZXJzLXJlZHVjZWQtdHJhbnNwYXJlbmN5XCIsIHZhbHVlOiBcInJlZHVjZVwiIH1dKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IG1hdGNoTWVkaWEoXCIocHJlZmVycy1yZWR1Y2VkLXRyYW5zcGFyZW5jeTogcmVkdWNlKVwiKS5tYXRjaGVzKSkudG9CZSh0cnVlKTtcbiAgZXhwZWN0KGF3YWl0IHBhZ2UubG9jYXRvcihcIi5jb250ZW50LW5hdi1nbGFzc1wiKS5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbGVtZW50KS5iYWNrZHJvcEZpbHRlcikpLnRvQmUoXCJub25lXCIpO1xuICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmJvZHkpLmdldFByb3BlcnR5VmFsdWUoXCItLWdsYXNzLXJlZ3VsYXItZmlsdGVyXCIpLnRyaW0oKSkpLnRvQmUoXCJub25lXCIpO1xuICBhd2FpdCBleHBlY3RIb21lSGlzdG9yeVRhZ0xhbmVDbGVhcihwYWdlLCBcInJlZHVjZWQtdHJhbnNwYXJlbmN5IDMyMHB4XCIpO1xuICBhd2FpdCBjYXB0dXJlKHBhZ2UsIFwic3RhdGVzLXJlZHVjZWQtdHJhbnNwYXJlbmN5LWhvbWUtemgtQ04tMzIwLnBuZ1wiKTtcblxuICBhd2FpdCBlbXVsYXRlKCk7XG4gIGF3YWl0IHNldFByZWZlcmVuY2VzKHBhZ2UsIFwiZW5cIiwgXCJkYXJrXCIpO1xuICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiA2NDAsIGhlaWdodDogOTAwIH0pO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImxhbmdcIiwgXCJlblwiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5zZXR0aW5ncy1kb21haW4tbGlzdFwiKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5hcHAtdXBkYXRlLXRyaWdnZXJcIikpLnRvQ29udGFpblRleHQoXCIyLjAuMFwiKTtcbiAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zdHlsZS5mb250U2l6ZSA9IFwiMjAwJVwiOyB9KTtcbiAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IGlubmVyV2lkdGgpKS50b0JlKHRydWUpO1xuICBhd2FpdCBjYXB0dXJlKHBhZ2UsIFwic3RhdGVzLXRleHQtMjAwLXNldHRpbmdzLWVuLTY0MC5wbmdcIik7XG5cbiAgd29ya2VyLnNldFNldHVwRmFpbHVyZSh0cnVlKTtcbiAgZm9yIChjb25zdCBsb2NhbGUgb2YgW1wiemgtQ05cIiwgXCJ6aC1UV1wiLCBcImVuXCJdIGFzIGNvbnN0KSB7XG4gICAgYXdhaXQgc2V0UHJlZmVyZW5jZXMocGFnZSwgbG9jYWxlLCBcImRhcmtcIik7XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMzIwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaHRtbFwiKSkudG9IYXZlQXR0cmlidXRlKFwibGFuZ1wiLCBsb2NhbGUpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJy5wdWJsaWMtbm90aWNlW3JvbGU9XCJhbGVydFwiXScpKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGNhcHR1cmUocGFnZSwgYHN0YXRlcy1zZXR1cC1lcnJvci1ob21lLSR7bG9jYWxlfS0zMjAucG5nYCk7XG4gIH1cbn0pO1xuIl0sIm1hcHBpbmdzIjoiQUFBQSxTQUFTQSxNQUFNLEVBQUVDLElBQUksUUFBK0Isa0JBQWtCO0FBQ3RFLFNBQVNDLFNBQVMsUUFBUSxTQUFTO0FBQ25DLFNBQVNDLE9BQU8sRUFBRUMsT0FBTyxRQUFRLFdBQVc7QUFDNUMsU0FBU0MsYUFBYSxRQUFRLFVBQVU7QUFFeEMsTUFBTUMsWUFBWSxHQUFHRixPQUFPLENBQUNELE9BQU8sQ0FBQ0UsYUFBYSxDQUFDRSxNQUFNLENBQUNDLElBQUksQ0FBQ0MsR0FBRyxDQUFDLENBQUMsRUFBRSxJQUNwRUMsT0FBTyxDQUFDQyxHQUFHLENBQUNDLDJCQUEyQixLQUFLLEdBQUcsR0FDM0MsQ0FBQyxVQUFVLEVBQUUsV0FBVyxFQUFFLHFCQUFxQixDQUFDLEdBQ2hELENBQUMsTUFBTSxFQUFFLDJCQUEyQixDQUFDLENBQzFDLENBQUM7QUFDRixNQUFNQyxPQUFPLEdBQUc7RUFDZEMsU0FBUyxFQUFFLGNBQWM7RUFBRUMsU0FBUyxFQUFFLGNBQWM7RUFBRUMsUUFBUSxFQUFFLFFBQVE7RUFBRUMsSUFBSSxFQUFFLGVBQWU7RUFDL0ZDLElBQUksRUFBRSxhQUFhO0VBQUVDLGlCQUFpQixFQUFFLEVBQUU7RUFBRUMsSUFBSSxFQUFFO0FBQ3BELENBQUM7QUFDRCxNQUFNQyxhQUFhLEdBQUc7RUFDcEJDLE9BQU8sRUFBRTtJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxLQUFLLEVBQUUsT0FBTztJQUFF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