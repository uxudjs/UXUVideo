// 8afee812dc355de9d1730e7e95846c1616efbf9a
import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const session = {
  accountId: "admin-1",
  profileId: "admin-1",
  username: "admin",
  name: "Administrator",
  role: "super_admin",
  customPermissions: [],
  mode: "managed"
};
const config = {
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
const routes = ["./", "./favorites/", "./player/", "./premium/", "./premium/favorites/", "./premium/settings/", "./settings/"];
const widths = [320, 768, 1024, 1440];
const candidateRoot = fileURLToPath(new URL(process.env.UXUV_WRITE_VISUAL_CANDIDATE === "1" ? "./fixtures/ui-review/section21-candidate/" : "./work/section21-candidate-draft/", import.meta.url));
test.use({
  launchOptions: {
    args: ["--disable-gpu"]
  }
});
async function fulfill(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(page) {
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/config") return fulfill(route, config);
    if (path === "/api/auth/session") return fulfill(route, {
      authenticated: true,
      session
    });
    if (path === "/api/user/config") return fulfill(route, emptyDocument("config"));
    if (path === "/api/user/sync") return fulfill(route, emptyDocument("library"));
    if (path === "/api/app-update") return fulfill(route, {
      currentVersion: "2.0.0",
      latestVersion: "2.0.0",
      status: "up-to-date",
      checkedRemotely: true
    });
    if (path === "/api/premium/types") return fulfill(route, {
      tags: [],
      capability: {
        profile: "paid",
        limits: {}
      }
    });
    if (path === "/api/douban/tags") return fulfill(route, {
      tags: ["热门"]
    });
    if (path === "/api/douban/recommend") return fulfill(route, {
      subjects: []
    });
    if (path === "/api/auth/accounts") {
      return fulfill(route, {
        loginMode: "managed",
        managed: true,
        accounts: [{
          id: "admin-1",
          ...session
        }],
        totalCount: 1
      });
    }
    if (path === "/api/admin/usage") {
      return fulfill(route, {
        data: {
          configured: false,
          missing: ["CF_ANALYTICS_API_TOKEN"],
          message: "Cloudflare usage analytics is not configured."
        }
      });
    }
    return fulfill(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
}
async function expectHomeFloatingControlClear(page, label) {
  await expect(page.locator(".favorites-sidebar-toggle")).toBeVisible();
  await expect(page.locator(".kvideo-tag-sort-list .kvideo-sortable-tag").first()).toBeVisible();
  const geometry = await page.evaluate(() => {
    const rectangle = selector => {
      var _document$querySelect;
      const bounds = (_document$querySelect = document.querySelector(selector)) === null || _document$querySelect === void 0 ? void 0 : _document$querySelect.getBoundingClientRect();
      return bounds ? {
        left: bounds.left,
        right: bounds.right,
        top: bounds.top,
        bottom: bounds.bottom
      } : null;
    };
    const favorite = rectangle(".favorites-sidebar-toggle");
    const firstTag = rectangle(".kvideo-tag-sort-list .kvideo-sortable-tag");
    const manage = rectangle(".kvideo-tag-controls button");
    const intersects = (first, second) => !!first && !!second && first.left < second.right && first.right > second.left && first.top < second.bottom && first.bottom > second.top;
    return {
      firstTagGap: favorite && firstTag ? firstTag.left - favorite.right : null,
      tagOverlap: intersects(favorite, firstTag),
      manageOverlap: intersects(favorite, manage)
    };
  });
  expect(geometry.tagOverlap, `${label}: floating favorite overlaps first tag`).toBe(false);
  expect(geometry.manageOverlap, `${label}: floating favorite overlaps manage control`).toBe(false);
  expect(geometry.firstTagGap, `${label}: missing floating/tag geometry`).not.toBeNull();
  expect(geometry.firstTagGap).toBeGreaterThanOrEqual(8);
}
test("all seven static entries keep the AA, viewport, console, and same-origin network gates", async ({
  page
}) => {
  await mockWorker(page);
  const consoleErrors = [];
  const failedResponses = [];
  const network = [];
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", error => consoleErrors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on("request", request => network.push({
    url: request.url(),
    method: request.method(),
    headers: request.headers(),
    body: request.postData()
  }));
  for (const width of widths) {
    await page.setViewportSize({
      width,
      height: 900
    });
    for (const path of routes) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await page.addScriptTag({
        content: axe.source
      });
      const violations = await page.evaluate(async () => {
        const axeApi = window.axe;
        const result = await axeApi.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa"]
          }
        });
        return result.violations.filter(({
          impact
        }) => impact === "serious" || impact === "critical");
      });
      expect(violations, `${path} at ${width}px`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} at ${width}px`).toBe(true);
    }
  }
  expect(consoleErrors, failedResponses.join("\n")).toEqual([]);
  expect(failedResponses).toEqual([]);
  for (const request of network) {
    var _request$body;
    const url = new URL(request.url);
    expect(["127.0.0.1", "localhost"]).toContain(url.hostname);
    expect(request.url).not.toMatch(/password|token|cookie|authorization/i);
    expect(JSON.stringify(request.headers)).not.toMatch(/admin-password|analytics-token/i);
    expect((_request$body = request.body) !== null && _request$body !== void 0 ? _request$body : "").not.toMatch(/admin-password|analytics-token/i);
  }
});
test("service worker replaces old static caches and bypasses API and media", async ({
  page
}) => {
  await mockWorker(page);
  await page.goto("./");
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.unregister();
    await caches.open("uxuv-static-0.1.0");
  });
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).includes("uxuv-static-0.1.0"))).toBe(false);
  await page.route("**/media-test.mp4", route => route.fulfill({
    status: 200,
    contentType: "video/mp4",
    body: "fixture"
  }));
  await page.evaluate(async () => {
    await fetch("/api/config", {
      credentials: "same-origin"
    });
    await fetch("/icon.png");
    await fetch("/media-test.mp4");
  });
  const cachedUrls = await page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await Promise.all(names.map(async name => (await caches.open(name)).keys()));
    return requests.flat().map(({
      url
    }) => url);
  });
  expect(cachedUrls.some(url => new URL(url).pathname === "/icon.png")).toBe(true);
  expect(cachedUrls.some(url => new URL(url).pathname.startsWith("/api/"))).toBe(false);
  expect(cachedUrls.some(url => /media-test\.mp4$/.test(new URL(url).pathname))).toBe(false);
});
test("Liquid Glass keeps theme tokens, reduced motion, forced-color focus, and 44px controls", async ({
  page
}) => {
  var _box$width, _box$height;
  await mockWorker(page);
  await page.setViewportSize({
    width: 320,
    height: 720
  });
  await page.emulateMedia({
    colorScheme: "dark",
    reducedMotion: "reduce"
  });
  await page.goto("./");
  const navigation = page.locator(".content-nav-glass");
  await expect(navigation).toBeVisible();
  await expect(page.locator(".theme-switcher button")).toHaveCount(3);
  await expect(page.locator(".theme-switcher")).toHaveAttribute("data-material", "clear");
  expect(await page.locator(".theme-switcher").evaluate(element => getComputedStyle(element).backdropFilter)).toBe("none");
  const visibleMaterials = page.locator('[data-material="regular"]:visible, [data-material="clear"]:visible');
  expect(await visibleMaterials.count()).toBeGreaterThan(0);
  for (let index = 0; index < 3; index += 1) {
    const choice = page.locator(".theme-switcher button").nth(index);
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
  }
  const resolvedThemes = await page.evaluate(() => ["light", "dark"].map(theme => {
    document.documentElement.dataset.theme = theme;
    const style = getComputedStyle(document.body);
    return {
      regular: style.getPropertyValue("--glass-regular-bg").trim(),
      clear: style.getPropertyValue("--glass-clear-bg").trim(),
      border: style.getPropertyValue("--glass-border").trim(),
      hitSize: style.getPropertyValue("--control-hit-size").trim()
    };
  }));
  expect(resolvedThemes[0].regular).not.toBe(resolvedThemes[1].regular);
  for (const theme of resolvedThemes) {
    expect(theme.clear).not.toBe("");
    expect(theme.border).not.toBe("");
    expect(theme.hitSize).toBe("2.75rem");
  }
  const transitionDurations = await navigation.evaluate(element => getComputedStyle(element).transitionDuration.split(","));
  expect(transitionDurations.every(duration => Number.parseFloat(duration) <= 0.01)).toBe(true);
  const selectedTheme = page.locator('.theme-switcher button[aria-pressed="true"]');
  await expect(selectedTheme).toHaveCount(1);
  expect(await selectedTheme.evaluate(element => getComputedStyle(element).transform)).toBe("none");
  const navigationControls = page.locator(".content-nav-actions button, .content-nav-actions a, .content-nav-actions select");
  const controlBoxes = await navigationControls.evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    return {
      width: box.width,
      height: box.height
    };
  }));
  expect(controlBoxes.length).toBeGreaterThan(0);
  expect(controlBoxes.every(({
    width,
    height
  }) => width >= 44 && height >= 44)).toBe(true);
  await page.emulateMedia({
    forcedColors: "active",
    reducedMotion: "reduce"
  });
  await page.reload();
  const forcedNavigation = page.locator(".content-nav-glass");
  await expect(forcedNavigation).toBeVisible();
  expect(await forcedNavigation.evaluate(element => getComputedStyle(element).backdropFilter)).toBe("none");
  expect(await forcedNavigation.evaluate(element => getComputedStyle(element).getPropertyValue("--glass-regular-bg").trim())).toBe("Canvas");
  const settingsLink = page.locator(".nav-user");
  const box = await settingsLink.boundingBox();
  expect((_box$width = box === null || box === void 0 ? void 0 : box.width) !== null && _box$width !== void 0 ? _box$width : 0).toBeGreaterThanOrEqual(44);
  expect((_box$height = box === null || box === void 0 ? void 0 : box.height) !== null && _box$height !== void 0 ? _box$height : 0).toBeGreaterThanOrEqual(44);
  await settingsLink.focus();
  expect(await settingsLink.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
});
test.describe("Section 21 route candidates", () => {
  test.use({
    serviceWorkers: "block"
  });
  test("writes isolated Section 21 route candidates without replacing approved baselines", async ({
    page
  }) => {
    test.setTimeout(120000);
    await mockWorker(page);
    await mkdir(candidateRoot, {
      recursive: true
    });
    const candidateRoutes = [{
      name: "home",
      path: "./"
    }, {
      name: "favorites",
      path: "./favorites/"
    }, {
      name: "premium",
      path: "./premium/"
    }, {
      name: "premium-favorites",
      path: "./premium/favorites/"
    }, {
      name: "premium-settings",
      path: "./premium/settings/"
    }, {
      name: "settings",
      path: "./settings/"
    }, {
      name: "not-found",
      path: "./section21-not-found/"
    }];
    await page.emulateMedia({
      colorScheme: "dark",
      reducedMotion: "reduce"
    });
    await page.goto("./");
    for (const locale of ["zh-CN", "zh-TW", "en"]) {
      await page.evaluate(value => localStorage.setItem("uxuv-locale:admin-1", value), locale);
      for (const width of widths) {
        await page.setViewportSize({
          width,
          height: 900
        });
        for (const route of candidateRoutes) {
          const response = await page.goto(route.path);
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          if (route.name === "not-found") {
            expect(response === null || response === void 0 ? void 0 : response.status()).toBe(404);
            await expect(page.getByRole("heading", {
              name: "404"
            })).toBeVisible();
          } else await expect(page.locator("main")).toBeVisible();
          await expect(page.locator(".app-update-trigger")).toContainText("2.0.0");
          await page.addStyleTag({
            content: ".sync-status{display:none!important}"
          });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          if (route.name === "home") await expectHomeFloatingControlClear(page, `${locale}/${width}`);
          await page.evaluate(async () => {
            var _document$activeEleme;
            await document.fonts.ready;
            await Promise.all([...document.images].map(image => image.decode().catch(() => undefined)));
            window.scrollTo(0, 0);
            (_document$activeEleme = document.activeElement) === null || _document$activeEleme === void 0 || _document$activeEleme.blur();
            await new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())));
          });
          await page.mouse.move(0, 0);
          await page.screenshot({
            path: join(candidateRoot, `routes-${route.name}-${locale}-${width}.png`),
            fullPage: true,
            animations: "disabled"
          });
        }
      }
    }
    for (const width of [1280, 1360]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      await page.goto("./");
      await expectHomeFloatingControlClear(page, `continuous/${width}`);
    }
    await page.setViewportSize({
      width: 320,
      height: 900
    });
    await page.goto("./");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expectHomeFloatingControlClear(page, "zoom-200/320");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwibWtkaXIiLCJqb2luIiwiZmlsZVVSTFRvUGF0aCIsInNlc3Npb24iLCJhY2NvdW50SWQiLCJwcm9maWxlSWQiLCJ1c2VybmFtZSIsIm5hbWUiLCJyb2xlIiwiY3VzdG9tUGVybWlzc2lvbnMiLCJtb2RlIiwiY29uZmlnIiwicmVsZWFzZSIsIndvcmtlciIsInBhZ2VzIiwiYXBpQ29udHJhY3QiLCJzaXRlIiwidGl0bGUiLCJkZXNjcmlwdGlvbiIsImljb25VcmwiLCJjYXBhYmlsaXRpZXMiLCJwcmVtaXVtIiwiZGFubWFrdSIsImFkS2V5d29yZHMiLCJ0aGlyZFBhcnR5U2NyaXB0cyIsInZpZGVvVG9nZXRoZXIiLCJlbmFibGVkIiwic2NyaXB0VXJsIiwic2V0dGluZ1VybCIsImF1dGhlbnRpY2F0ZWQiLCJlbXB0eURvY3VtZW50Iiwia2luZCIsInZlcnNpb24iLCJ1cGRhdGVkQXQiLCJwYXlsb2FkIiwiZmllbGRzIiwic291cmNlcyIsInN1YnNjcmlwdGlvbnMiLCJ0b21ic3RvbmVzIiwiaGlzdG9yeSIsImZhdm9yaXRlcyIsInJvdXRlcyIsIndpZHRocyIsImNhbmRpZGF0ZVJvb3QiLCJVUkwiLCJwcm9jZXNzIiwiZW52IiwiVVhVVl9XUklURV9WSVNVQUxfQ0FORElEQVRFIiwiaW1wb3J0IiwibWV0YSIsInVybCIsInVzZSIsImxhdW5jaE9wdGlvbnMiLCJhcmdzIiwiZnVsZmlsbCIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImNvbnRlbnRUeXBlIiwiSlNPTiIsInN0cmluZ2lmeSIsIm1vY2tXb3JrZXIiLCJwYWdlIiwicGF0aCIsInJlcXVlc3QiLCJwYXRobmFtZSIsImN1cnJlbnRWZXJzaW9uIiwibGF0ZXN0VmVyc2lvbiIsImNoZWNrZWRSZW1vdGVseSIsInRhZ3MiLCJjYXBhYmlsaXR5IiwicHJvZmlsZSIsImxpbWl0cyIsInN1YmplY3RzIiwibG9naW5Nb2RlIiwibWFuYWdlZCIsImFjY291bnRzIiwiaWQiLCJ0b3RhbENvdW50IiwiZGF0YSIsImNvbmZpZ3VyZWQiLCJtaXNzaW5nIiwibWVzc2FnZSIsImVycm9yIiwiY29kZSIsImV4cGVjdEhvbWVGbG9hdGluZ0NvbnRyb2xDbGVhciIsImxhYmVsIiwibG9jYXRvciIsInRvQmVWaXNpYmxlIiwiZmlyc3QiLCJnZW9tZXRyeSIsImV2YWx1YXRlIiwicmVjdGFuZ2xlIiwic2VsZWN0b3IiLCJfZG9jdW1lbnQkcXVlcnlTZWxlY3QiLCJib3VuZHMiLCJkb2N1bWVudCIsInF1ZXJ5U2VsZWN0b3IiLCJnZXRCb3VuZGluZ0NsaWVudFJlY3QiLCJsZWZ0IiwicmlnaHQiLCJ0b3AiLCJib3R0b20iLCJmYXZvcml0ZSIsImZpcnN0VGFnIiwibWFuYWdlIiwiaW50ZXJzZWN0cyIsInNlY29uZCIsImZpcnN0VGFnR2FwIiwidGFnT3ZlcmxhcCIsIm1hbmFnZU92ZXJsYXAiLCJ0b0JlIiwibm90IiwidG9CZU51bGwiLCJ0b0JlR3JlYXRlclRoYW5PckVxdWFsIiwiY29uc29sZUVycm9ycyIsImZhaWxlZFJlc3BvbnNlcyIsIm5ldHdvcmsiLCJvbiIsInR5cGUiLCJwdXNoIiwidGV4dCIsInJlc3BvbnNlIiwibWV0aG9kIiwiaGVhZGVycyIsInBvc3REYXRhIiwid2lkdGgiLCJzZXRWaWV3cG9ydFNpemUiLCJoZWlnaHQiLCJnb3RvIiwiYWRkU2NyaXB0VGFnIiwiY29udGVudCIsInNvdXJjZSIsInZpb2xhdGlvbnMiLCJheGVBcGkiLCJ3aW5kb3ciLCJyZXN1bHQiLCJydW4iLCJydW5Pbmx5IiwidmFsdWVzIiwiZmlsdGVyIiwiaW1wYWN0IiwidG9FcXVhbCIsImRvY3VtZW50RWxlbWVudCIsInNjcm9sbFdpZHRoIiwiaW5uZXJXaWR0aCIsIl9yZXF1ZXN0JGJvZHkiLCJ0b0NvbnRhaW4iLCJob3N0bmFtZSIsInRvTWF0Y2giLCJyZWdpc3RyYXRpb24iLCJuYXZpZ2F0b3IiLCJzZXJ2aWNlV29ya2VyIiwicmVhZHkiLCJ1bnJlZ2lzdGVyIiwiY2FjaGVzIiwib3BlbiIsInJlbG9hZCIsInRoZW4iLCJ1bmRlZmluZWQiLCJwb2xsIiwia2V5cyIsImluY2x1ZGVzIiwiZmV0Y2giLCJjcmVkZW50aWFscyIsImNhY2hlZFVybHMiLCJuYW1lcyIsInJlcXVlc3RzIiwiUHJvbWlzZSIsImFsbCIsIm1hcCIsImZsYXQiLCJzb21lIiwic3RhcnRzV2l0aCIsIl9ib3gkd2lkdGgiLCJfYm94JGhlaWdodCIsImVtdWxhdGVNZWRpYSIsImNvbG9yU2NoZW1lIiwicmVkdWNlZE1vdGlvbiIsIm5hdmlnYXRpb24iLCJ0b0hhdmVDb3VudCIsInRvSGF2ZUF0dHJpYnV0ZSIsImVsZW1lbnQiLCJnZXRDb21wdXRlZFN0eWxlIiwiYmFja2Ryb3BGaWx0ZXIiLCJ2aXNpYmxlTWF0ZXJpYWxzIiwiY291bnQiLCJ0b0JlR3JlYXRlclRoYW4iLCJpbmRleCIsImNob2ljZSIsIm50aCIsImNsaWNrIiwicmVzb2x2ZWRUaGVtZXMiLCJ0aGVtZSIsImRhdGFzZXQiLCJzdHlsZSIsInJlZ3VsYXIiLCJnZXRQcm9wZXJ0eVZhbHVlIiwidHJpbSIsImNsZWFyIiwiYm9yZGVyIiwiaGl0U2l6ZSIsInRyYW5zaXRpb25EdXJhdGlvbnMiLCJ0cmFuc2l0aW9uRHVyYXRpb24iLCJzcGxpdCIsImV2ZXJ5IiwiZHVyYXRpb24iLCJOdW1iZXIiLCJwYXJzZUZsb2F0Iiwic2VsZWN0ZWRUaGVtZSIsInRyYW5zZm9ybSIsIm5hdmlnYXRpb25Db250cm9scyIsImNvbnRyb2xCb3hlcyIsImV2YWx1YXRlQWxsIiwiZWxlbWVudHMiLCJib3giLCJsZW5ndGgiLCJmb3JjZWRDb2xvcnMiLCJmb3JjZWROYXZpZ2F0aW9uIiwic2V0dGluZ3NMaW5rIiwiYm91bmRpbmdCb3giLCJmb2N1cyIsIm91dGxpbmVTdHlsZSIsImRlc2NyaWJlIiwic2VydmljZVdvcmtlcnMiLCJzZXRUaW1lb3V0IiwicmVjdXJzaXZlIiwiY2FuZGlkYXRlUm91dGVzIiwibG9jYWxlIiwidmFsdWUiLCJsb2NhbFN0b3JhZ2UiLCJzZXRJdGVtIiwiZ2V0QnlSb2xlIiwidG9Db250YWluVGV4dCIsImFkZFN0eWxlVGFnIiwiX2RvY3VtZW50JGFjdGl2ZUVsZW1lIiwiZm9udHMiLCJpbWFnZXMiLCJpbWFnZSIsImRlY29kZSIsImNhdGNoIiwic2Nyb2xsVG8iLCJhY3RpdmVFbGVtZW50IiwiYmx1ciIsInJlc29sdmVGcmFtZSIsInJlcXVlc3RBbmltYXRpb25GcmFtZSIsIm1vdXNlIiwibW92ZSIsInNjcmVlbnNob3QiLCJmdWxsUGFnZSIsImFuaW1hdGlvbnMiLCJmb250U2l6ZSJdLCJzb3VyY2VzIjpbImFjY2Vzc2liaWxpdHkuZTJlLnNwZWMudHMiXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgZXhwZWN0LCB0ZXN0LCB0eXBlIFBhZ2UsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcbmltcG9ydCB7IG1rZGlyIH0gZnJvbSBcIm5vZGU6ZnMvcHJvbWlzZXNcIjtcbmltcG9ydCB7IGpvaW4gfSBmcm9tIFwibm9kZTpwYXRoXCI7XG5pbXBvcnQgeyBmaWxlVVJMVG9QYXRoIH0gZnJvbSBcIm5vZGU6dXJsXCI7XG5cbmNvbnN0IHNlc3Npb24gPSB7XG4gIGFjY291bnRJZDogXCJhZG1pbi0xXCIsIHByb2ZpbGVJZDogXCJhZG1pbi0xXCIsIHVzZXJuYW1lOiBcImFkbWluXCIsIG5hbWU6IFwiQWRtaW5pc3RyYXRvclwiLFxuICByb2xlOiBcInN1cGVyX2FkbWluXCIsIGN1c3RvbVBlcm1pc3Npb25zOiBbXSwgbW9kZTogXCJtYW5hZ2VkXCIsXG59O1xuY29uc3QgY29uZmlnID0ge1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIyLjAuMFwiLCBwYWdlczogXCIwLjMuMFwiLCBhcGlDb250cmFjdDogMiB9LFxuICBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZSB2aWRlb1wiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiBmYWxzZSB9LFxuICBhZEtleXdvcmRzOiBbXSxcbiAgdGhpcmRQYXJ0eVNjcmlwdHM6IHsgdmlkZW9Ub2dldGhlcjogeyBlbmFibGVkOiBmYWxzZSwgc2NyaXB0VXJsOiBudWxsLCBzZXR0aW5nVXJsOiBudWxsIH0gfSxcbiAgYXV0aGVudGljYXRlZDogdHJ1ZSxcbn07XG5jb25zdCBlbXB0eURvY3VtZW50ID0gKGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIikgPT4gKHtcbiAga2luZCwgdmVyc2lvbjogMCwgdXBkYXRlZEF0OiBudWxsLFxuICBwYXlsb2FkOiBraW5kID09PSBcImNvbmZpZ1wiXG4gICAgPyB7IGZpZWxkczoge30sIHNvdXJjZXM6IFtdLCBzdWJzY3JpcHRpb25zOiBbXSwgdG9tYnN0b25lczogW10gfVxuICAgIDogeyBoaXN0b3J5OiBbXSwgZmF2b3JpdGVzOiBbXSwgdG9tYnN0b25lczogW10gfSxcbn0pO1xuY29uc3Qgcm91dGVzID0gW1xuICBcIi4vXCIsIFwiLi9mYXZvcml0ZXMvXCIsIFwiLi9wbGF5ZXIvXCIsIFwiLi9wcmVtaXVtL1wiLFxuICBcIi4vcHJlbWl1bS9mYXZvcml0ZXMvXCIsIFwiLi9wcmVtaXVtL3NldHRpbmdzL1wiLCBcIi4vc2V0dGluZ3MvXCIsXG5dO1xuY29uc3Qgd2lkdGhzID0gWzMyMCwgNzY4LCAxMDI0LCAxNDQwXTtcbmNvbnN0IGNhbmRpZGF0ZVJvb3QgPSBmaWxlVVJMVG9QYXRoKG5ldyBVUkwoXG4gIHByb2Nlc3MuZW52LlVYVVZfV1JJVEVfVklTVUFMX0NBTkRJREFURSA9PT0gXCIxXCJcbiAgICA/IFwiLi9maXh0dXJlcy91aS1yZXZpZXcvc2VjdGlvbjIxLWNhbmRpZGF0ZS9cIlxuICAgIDogXCIuL3dvcmsvc2VjdGlvbjIxLWNhbmRpZGF0ZS1kcmFmdC9cIixcbiAgaW1wb3J0Lm1ldGEudXJsLFxuKSk7XG5cbnRlc3QudXNlKHsgbGF1bmNoT3B0aW9uczogeyBhcmdzOiBbXCItLWRpc2FibGUtZ3B1XCJdIH0gfSk7XG5cbmFzeW5jIGZ1bmN0aW9uIGZ1bGZpbGwocm91dGU6IFJvdXRlLCBib2R5OiB1bmtub3duLCBzdGF0dXMgPSAyMDApIHtcbiAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1cywgY29udGVudFR5cGU6IFwiYXBwbGljYXRpb24vanNvblwiLCBib2R5OiBKU09OLnN0cmluZ2lmeShib2R5KSB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja1dvcmtlcihwYWdlOiBQYWdlKSB7XG4gIGF3YWl0IHBhZ2Uucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcGF0aCA9IG5ldyBVUkwocm91dGUucmVxdWVzdCgpLnVybCgpKS5wYXRobmFtZTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2NvbmZpZ1wiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgY29uZmlnKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGVtcHR5RG9jdW1lbnQoXCJjb25maWdcIikpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9zeW5jXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCBlbXB0eURvY3VtZW50KFwibGlicmFyeVwiKSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hcHAtdXBkYXRlXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGN1cnJlbnRWZXJzaW9uOiBcIjIuMC4wXCIsIGxhdGVzdFZlcnNpb246IFwiMi4wLjBcIiwgc3RhdHVzOiBcInVwLXRvLWRhdGVcIiwgY2hlY2tlZFJlbW90ZWx5OiB0cnVlIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvcHJlbWl1bS90eXBlc1wiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyB0YWdzOiBbXSwgY2FwYWJpbGl0eTogeyBwcm9maWxlOiBcInBhaWRcIiwgbGltaXRzOiB7fSB9IH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZG91YmFuL3RhZ3NcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgdGFnczogW1wi54Ot6ZeoXCJdIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZG91YmFuL3JlY29tbWVuZFwiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBzdWJqZWN0czogW10gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoL2FjY291bnRzXCIpIHtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGxvZ2luTW9kZTogXCJtYW5hZ2VkXCIsIG1hbmFnZWQ6IHRydWUsIGFjY291bnRzOiBbeyBpZDogXCJhZG1pbi0xXCIsIC4uLnNlc3Npb24gfV0sIHRvdGFsQ291bnQ6IDEgfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYWRtaW4vdXNhZ2VcIikge1xuICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZGF0YTogeyBjb25maWd1cmVkOiBmYWxzZSwgbWlzc2luZzogW1wiQ0ZfQU5BTFlUSUNTX0FQSV9UT0tFTlwiXSwgbWVzc2FnZTogXCJDbG91ZGZsYXJlIHVzYWdlIGFuYWx5dGljcyBpcyBub3QgY29uZmlndXJlZC5cIiB9IH0pO1xuICAgIH1cbiAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGV4cGVjdEhvbWVGbG9hdGluZ0NvbnRyb2xDbGVhcihwYWdlOiBQYWdlLCBsYWJlbDogc3RyaW5nKSB7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuZmF2b3JpdGVzLXNpZGViYXItdG9nZ2xlXCIpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmt2aWRlby10YWctc29ydC1saXN0IC5rdmlkZW8tc29ydGFibGUtdGFnXCIpLmZpcnN0KCkpLnRvQmVWaXNpYmxlKCk7XG4gIGNvbnN0IGdlb21ldHJ5ID0gYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7XG4gICAgY29uc3QgcmVjdGFuZ2xlID0gKHNlbGVjdG9yOiBzdHJpbmcpID0+IHtcbiAgICAgIGNvbnN0IGJvdW5kcyA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KHNlbGVjdG9yKT8uZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICByZXR1cm4gYm91bmRzID8geyBsZWZ0OiBib3VuZHMubGVmdCwgcmlnaHQ6IGJvdW5kcy5yaWdodCwgdG9wOiBib3VuZHMudG9wLCBib3R0b206IGJvdW5kcy5ib3R0b20gfSA6IG51bGw7XG4gICAgfTtcbiAgICBjb25zdCBmYXZvcml0ZSA9IHJlY3RhbmdsZShcIi5mYXZvcml0ZXMtc2lkZWJhci10b2dnbGVcIik7XG4gICAgY29uc3QgZmlyc3RUYWcgPSByZWN0YW5nbGUoXCIua3ZpZGVvLXRhZy1zb3J0LWxpc3QgLmt2aWRlby1zb3J0YWJsZS10YWdcIik7XG4gICAgY29uc3QgbWFuYWdlID0gcmVjdGFuZ2xlKFwiLmt2aWRlby10YWctY29udHJvbHMgYnV0dG9uXCIpO1xuICAgIGNvbnN0IGludGVyc2VjdHMgPSAoZmlyc3Q6IHR5cGVvZiBmYXZvcml0ZSwgc2Vjb25kOiB0eXBlb2YgZmF2b3JpdGUpID0+ICEhZmlyc3QgJiYgISFzZWNvbmRcbiAgICAgICYmIGZpcnN0LmxlZnQgPCBzZWNvbmQucmlnaHQgJiYgZmlyc3QucmlnaHQgPiBzZWNvbmQubGVmdCAmJiBmaXJzdC50b3AgPCBzZWNvbmQuYm90dG9tICYmIGZpcnN0LmJvdHRvbSA+IHNlY29uZC50b3A7XG4gICAgcmV0dXJuIHtcbiAgICAgIGZpcnN0VGFnR2FwOiBmYXZvcml0ZSAmJiBmaXJzdFRhZyA/IGZpcnN0VGFnLmxlZnQgLSBmYXZvcml0ZS5yaWdodCA6IG51bGwsXG4gICAgICB0YWdPdmVybGFwOiBpbnRlcnNlY3RzKGZhdm9yaXRlLCBmaXJzdFRhZyksXG4gICAgICBtYW5hZ2VPdmVybGFwOiBpbnRlcnNlY3RzKGZhdm9yaXRlLCBtYW5hZ2UpLFxuICAgIH07XG4gIH0pO1xuICBleHBlY3QoZ2VvbWV0cnkudGFnT3ZlcmxhcCwgYCR7bGFiZWx9OiBmbG9hdGluZyBmYXZvcml0ZSBvdmVybGFwcyBmaXJzdCB0YWdgKS50b0JlKGZhbHNlKTtcbiAgZXhwZWN0KGdlb21ldHJ5Lm1hbmFnZU92ZXJsYXAsIGAke2xhYmVsfTogZmxvYXRpbmcgZmF2b3JpdGUgb3ZlcmxhcHMgbWFuYWdlIGNvbnRyb2xgKS50b0JlKGZhbHNlKTtcbiAgZXhwZWN0KGdlb21ldHJ5LmZpcnN0VGFnR2FwLCBgJHtsYWJlbH06IG1pc3NpbmcgZmxvYXRpbmcvdGFnIGdlb21ldHJ5YCkubm90LnRvQmVOdWxsKCk7XG4gIGV4cGVjdChnZW9tZXRyeS5maXJzdFRhZ0dhcCEpLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoOCk7XG59XG5cbnRlc3QoXCJhbGwgc2V2ZW4gc3RhdGljIGVudHJpZXMga2VlcCB0aGUgQUEsIHZpZXdwb3J0LCBjb25zb2xlLCBhbmQgc2FtZS1vcmlnaW4gbmV0d29yayBnYXRlc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgYXdhaXQgbW9ja1dvcmtlcihwYWdlKTtcbiAgY29uc3QgY29uc29sZUVycm9yczogc3RyaW5nW10gPSBbXTtcbiAgY29uc3QgZmFpbGVkUmVzcG9uc2VzOiBzdHJpbmdbXSA9IFtdO1xuICBjb25zdCBuZXR3b3JrOiBBcnJheTx7IHVybDogc3RyaW5nOyBtZXRob2Q6IHN0cmluZzsgaGVhZGVyczogUmVjb3JkPHN0cmluZywgc3RyaW5nPjsgYm9keTogc3RyaW5nIHwgbnVsbCB9PiA9IFtdO1xuICBwYWdlLm9uKFwiY29uc29sZVwiLCAobWVzc2FnZSkgPT4geyBpZiAobWVzc2FnZS50eXBlKCkgPT09IFwiZXJyb3JcIikgY29uc29sZUVycm9ycy5wdXNoKG1lc3NhZ2UudGV4dCgpKTsgfSk7XG4gIHBhZ2Uub24oXCJwYWdlZXJyb3JcIiwgKGVycm9yKSA9PiBjb25zb2xlRXJyb3JzLnB1c2goZXJyb3IubWVzc2FnZSkpO1xuICBwYWdlLm9uKFwicmVzcG9uc2VcIiwgKHJlc3BvbnNlKSA9PiB7IGlmIChyZXNwb25zZS5zdGF0dXMoKSA+PSA0MDApIGZhaWxlZFJlc3BvbnNlcy5wdXNoKGAke3Jlc3BvbnNlLnN0YXR1cygpfSAke3Jlc3BvbnNlLnVybCgpfWApOyB9KTtcbiAgcGFnZS5vbihcInJlcXVlc3RcIiwgKHJlcXVlc3QpID0+IG5ldHdvcmsucHVzaCh7XG4gICAgdXJsOiByZXF1ZXN0LnVybCgpLCBtZXRob2Q6IHJlcXVlc3QubWV0aG9kKCksIGhlYWRlcnM6IHJlcXVlc3QuaGVhZGVycygpLCBib2R5OiByZXF1ZXN0LnBvc3REYXRhKCksXG4gIH0pKTtcblxuICBmb3IgKGNvbnN0IHdpZHRoIG9mIHdpZHRocykge1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgIGZvciAoY29uc3QgcGF0aCBvZiByb3V0ZXMpIHtcbiAgICAgIGF3YWl0IHBhZ2UuZ290byhwYXRoKTtcbiAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCJtYWluXCIpKS50b0JlVmlzaWJsZSgpO1xuICAgICAgYXdhaXQgcGFnZS5hZGRTY3JpcHRUYWcoeyBjb250ZW50OiBheGUuc291cmNlIH0pO1xuICAgICAgY29uc3QgdmlvbGF0aW9ucyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoYXN5bmMgKCkgPT4ge1xuICAgICAgICBjb25zdCBheGVBcGkgPSAod2luZG93IGFzIHVua25vd24gYXMgeyBheGU6IHsgcnVuOiAocm9vdDogRG9jdW1lbnQsIG9wdGlvbnM6IHVua25vd24pID0+IFByb21pc2U8eyB2aW9sYXRpb25zOiBBcnJheTx7IGlkOiBzdHJpbmc7IGltcGFjdDogc3RyaW5nIHwgbnVsbCB9PiB9PiB9IH0pLmF4ZTtcbiAgICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgYXhlQXBpLnJ1bihkb2N1bWVudCwgeyBydW5Pbmx5OiB7IHR5cGU6IFwidGFnXCIsIHZhbHVlczogW1wid2NhZzJhXCIsIFwid2NhZzJhYVwiLCBcIndjYWcyMWFhXCJdIH0gfSk7XG4gICAgICAgIHJldHVybiByZXN1bHQudmlvbGF0aW9ucy5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpO1xuICAgICAgfSk7XG4gICAgICBleHBlY3QodmlvbGF0aW9ucywgYCR7cGF0aH0gYXQgJHt3aWR0aH1weGApLnRvRXF1YWwoW10pO1xuICAgICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IHdpbmRvdy5pbm5lcldpZHRoKSwgYCR7cGF0aH0gYXQgJHt3aWR0aH1weGApLnRvQmUodHJ1ZSk7XG4gICAgfVxuICB9XG5cbiAgZXhwZWN0KGNvbnNvbGVFcnJvcnMsIGZhaWxlZFJlc3BvbnNlcy5qb2luKFwiXFxuXCIpKS50b0VxdWFsKFtdKTtcbiAgZXhwZWN0KGZhaWxlZFJlc3BvbnNlcykudG9FcXVhbChbXSk7XG4gIGZvciAoY29uc3QgcmVxdWVzdCBvZiBuZXR3b3JrKSB7XG4gICAgY29uc3QgdXJsID0gbmV3IFVSTChyZXF1ZXN0LnVybCk7XG4gICAgZXhwZWN0KFtcIjEyNy4wLjAuMVwiLCBcImxvY2FsaG9zdFwiXSkudG9Db250YWluKHVybC5ob3N0bmFtZSk7XG4gICAgZXhwZWN0KHJlcXVlc3QudXJsKS5ub3QudG9NYXRjaCgvcGFzc3dvcmR8dG9rZW58Y29va2llfGF1dGhvcml6YXRpb24vaSk7XG4gICAgZXhwZWN0KEpTT04uc3RyaW5naWZ5KHJlcXVlc3QuaGVhZGVycykpLm5vdC50b01hdGNoKC9hZG1pbi1wYXNzd29yZHxhbmFseXRpY3MtdG9rZW4vaSk7XG4gICAgZXhwZWN0KHJlcXVlc3QuYm9keSA/PyBcIlwiKS5ub3QudG9NYXRjaCgvYWRtaW4tcGFzc3dvcmR8YW5hbHl0aWNzLXRva2VuL2kpO1xuICB9XG59KTtcblxudGVzdChcInNlcnZpY2Ugd29ya2VyIHJlcGxhY2VzIG9sZCBzdGF0aWMgY2FjaGVzIGFuZCBieXBhc3NlcyBBUEkgYW5kIG1lZGlhXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBhd2FpdCBtb2NrV29ya2VyKHBhZ2UpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcbiAgYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiB7XG4gICAgY29uc3QgcmVnaXN0cmF0aW9uID0gYXdhaXQgbmF2aWdhdG9yLnNlcnZpY2VXb3JrZXIucmVhZHk7XG4gICAgYXdhaXQgcmVnaXN0cmF0aW9uLnVucmVnaXN0ZXIoKTtcbiAgICBhd2FpdCBjYWNoZXMub3BlbihcInV4dXYtc3RhdGljLTAuMS4wXCIpO1xuICB9KTtcbiAgYXdhaXQgcGFnZS5yZWxvYWQoKTtcbiAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBuYXZpZ2F0b3Iuc2VydmljZVdvcmtlci5yZWFkeS50aGVuKCgpID0+IHVuZGVmaW5lZCkpO1xuICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IChhd2FpdCBjYWNoZXMua2V5cygpKS5pbmNsdWRlcyhcInV4dXYtc3RhdGljLTAuMS4wXCIpKSkudG9CZShmYWxzZSk7XG5cbiAgYXdhaXQgcGFnZS5yb3V0ZShcIioqL21lZGlhLXRlc3QubXA0XCIsIChyb3V0ZSkgPT4gcm91dGUuZnVsZmlsbCh7IHN0YXR1czogMjAwLCBjb250ZW50VHlwZTogXCJ2aWRlby9tcDRcIiwgYm9keTogXCJmaXh0dXJlXCIgfSkpO1xuICBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICBhd2FpdCBmZXRjaChcIi9hcGkvY29uZmlnXCIsIHsgY3JlZGVudGlhbHM6IFwic2FtZS1vcmlnaW5cIiB9KTtcbiAgICBhd2FpdCBmZXRjaChcIi9pY29uLnBuZ1wiKTtcbiAgICBhd2FpdCBmZXRjaChcIi9tZWRpYS10ZXN0Lm1wNFwiKTtcbiAgfSk7XG5cbiAgY29uc3QgY2FjaGVkVXJscyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoYXN5bmMgKCkgPT4ge1xuICAgIGNvbnN0IG5hbWVzID0gYXdhaXQgY2FjaGVzLmtleXMoKTtcbiAgICBjb25zdCByZXF1ZXN0cyA9IGF3YWl0IFByb21pc2UuYWxsKG5hbWVzLm1hcChhc3luYyAobmFtZSkgPT4gKGF3YWl0IGNhY2hlcy5vcGVuKG5hbWUpKS5rZXlzKCkpKTtcbiAgICByZXR1cm4gcmVxdWVzdHMuZmxhdCgpLm1hcCgoeyB1cmwgfSkgPT4gdXJsKTtcbiAgfSk7XG4gIGV4cGVjdChjYWNoZWRVcmxzLnNvbWUoKHVybCkgPT4gbmV3IFVSTCh1cmwpLnBhdGhuYW1lID09PSBcIi9pY29uLnBuZ1wiKSkudG9CZSh0cnVlKTtcbiAgZXhwZWN0KGNhY2hlZFVybHMuc29tZSgodXJsKSA9PiBuZXcgVVJMKHVybCkucGF0aG5hbWUuc3RhcnRzV2l0aChcIi9hcGkvXCIpKSkudG9CZShmYWxzZSk7XG4gIGV4cGVjdChjYWNoZWRVcmxzLnNvbWUoKHVybCkgPT4gL21lZGlhLXRlc3RcXC5tcDQkLy50ZXN0KG5ldyBVUkwodXJsKS5wYXRobmFtZSkpKS50b0JlKGZhbHNlKTtcbn0pO1xuXG50ZXN0KFwiTGlxdWlkIEdsYXNzIGtlZXBzIHRoZW1lIHRva2VucywgcmVkdWNlZCBtb3Rpb24sIGZvcmNlZC1jb2xvciBmb2N1cywgYW5kIDQ0cHggY29udHJvbHNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGF3YWl0IG1vY2tXb3JrZXIocGFnZSk7XG4gIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDMyMCwgaGVpZ2h0OiA3MjAgfSk7XG4gIGF3YWl0IHBhZ2UuZW11bGF0ZU1lZGlhKHsgY29sb3JTY2hlbWU6IFwiZGFya1wiLCByZWR1Y2VkTW90aW9uOiBcInJlZHVjZVwiIH0pO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcblxuICBjb25zdCBuYXZpZ2F0aW9uID0gcGFnZS5sb2NhdG9yKFwiLmNvbnRlbnQtbmF2LWdsYXNzXCIpO1xuICBhd2FpdCBleHBlY3QobmF2aWdhdGlvbikudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi50aGVtZS1zd2l0Y2hlciBidXR0b25cIikpLnRvSGF2ZUNvdW50KDMpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLnRoZW1lLXN3aXRjaGVyXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLW1hdGVyaWFsXCIsIFwiY2xlYXJcIik7XG4gIGV4cGVjdChhd2FpdCBwYWdlLmxvY2F0b3IoXCIudGhlbWUtc3dpdGNoZXJcIikuZXZhbHVhdGUoKGVsZW1lbnQpID0+IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkuYmFja2Ryb3BGaWx0ZXIpKS50b0JlKFwibm9uZVwiKTtcbiAgY29uc3QgdmlzaWJsZU1hdGVyaWFscyA9IHBhZ2UubG9jYXRvcignW2RhdGEtbWF0ZXJpYWw9XCJyZWd1bGFyXCJdOnZpc2libGUsIFtkYXRhLW1hdGVyaWFsPVwiY2xlYXJcIl06dmlzaWJsZScpO1xuICBleHBlY3QoYXdhaXQgdmlzaWJsZU1hdGVyaWFscy5jb3VudCgpKS50b0JlR3JlYXRlclRoYW4oMCk7XG4gIGZvciAobGV0IGluZGV4ID0gMDsgaW5kZXggPCAzOyBpbmRleCArPSAxKSB7XG4gICAgY29uc3QgY2hvaWNlID0gcGFnZS5sb2NhdG9yKFwiLnRoZW1lLXN3aXRjaGVyIGJ1dHRvblwiKS5udGgoaW5kZXgpO1xuICAgIGF3YWl0IGNob2ljZS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChjaG9pY2UpLnRvSGF2ZUF0dHJpYnV0ZShcImFyaWEtcHJlc3NlZFwiLCBcInRydWVcIik7XG4gIH1cbiAgY29uc3QgcmVzb2x2ZWRUaGVtZXMgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IFtcImxpZ2h0XCIsIFwiZGFya1wiXS5tYXAoKHRoZW1lKSA9PiB7XG4gICAgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmRhdGFzZXQudGhlbWUgPSB0aGVtZTtcbiAgICBjb25zdCBzdHlsZSA9IGdldENvbXB1dGVkU3R5bGUoZG9jdW1lbnQuYm9keSk7XG4gICAgcmV0dXJuIHtcbiAgICAgIHJlZ3VsYXI6IHN0eWxlLmdldFByb3BlcnR5VmFsdWUoXCItLWdsYXNzLXJlZ3VsYXItYmdcIikudHJpbSgpLFxuICAgICAgY2xlYXI6IHN0eWxlLmdldFByb3BlcnR5VmFsdWUoXCItLWdsYXNzLWNsZWFyLWJnXCIpLnRyaW0oKSxcbiAgICAgIGJvcmRlcjogc3R5bGUuZ2V0UHJvcGVydHlWYWx1ZShcIi0tZ2xhc3MtYm9yZGVyXCIpLnRyaW0oKSxcbiAgICAgIGhpdFNpemU6IHN0eWxlLmdldFByb3BlcnR5VmFsdWUoXCItLWNvbnRyb2wtaGl0LXNpemVcIikudHJpbSgpLFxuICAgIH07XG4gIH0pKTtcbiAgZXhwZWN0KHJlc29sdmVkVGhlbWVzWzBdLnJlZ3VsYXIpLm5vdC50b0JlKHJlc29sdmVkVGhlbWVzWzFdLnJlZ3VsYXIpO1xuICBmb3IgKGNvbnN0IHRoZW1lIG9mIHJlc29sdmVkVGhlbWVzKSB7XG4gICAgZXhwZWN0KHRoZW1lLmNsZWFyKS5ub3QudG9CZShcIlwiKTtcbiAgICBleHBlY3QodGhlbWUuYm9yZGVyKS5ub3QudG9CZShcIlwiKTtcbiAgICBleHBlY3QodGhlbWUuaGl0U2l6ZSkudG9CZShcIjIuNzVyZW1cIik7XG4gIH1cbiAgY29uc3QgdHJhbnNpdGlvbkR1cmF0aW9ucyA9IGF3YWl0IG5hdmlnYXRpb24uZXZhbHVhdGUoKGVsZW1lbnQpID0+IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkudHJhbnNpdGlvbkR1cmF0aW9uLnNwbGl0KFwiLFwiKSk7XG4gIGV4cGVjdCh0cmFuc2l0aW9uRHVyYXRpb25zLmV2ZXJ5KChkdXJhdGlvbikgPT4gTnVtYmVyLnBhcnNlRmxvYXQoZHVyYXRpb24pIDw9IDAuMDEpKS50b0JlKHRydWUpO1xuICBjb25zdCBzZWxlY3RlZFRoZW1lID0gcGFnZS5sb2NhdG9yKCcudGhlbWUtc3dpdGNoZXIgYnV0dG9uW2FyaWEtcHJlc3NlZD1cInRydWVcIl0nKTtcbiAgYXdhaXQgZXhwZWN0KHNlbGVjdGVkVGhlbWUpLnRvSGF2ZUNvdW50KDEpO1xuICBleHBlY3QoYXdhaXQgc2VsZWN0ZWRUaGVtZS5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbGVtZW50KS50cmFuc2Zvcm0pKS50b0JlKFwibm9uZVwiKTtcbiAgY29uc3QgbmF2aWdhdGlvbkNvbnRyb2xzID0gcGFnZS5sb2NhdG9yKFwiLmNvbnRlbnQtbmF2LWFjdGlvbnMgYnV0dG9uLCAuY29udGVudC1uYXYtYWN0aW9ucyBhLCAuY29udGVudC1uYXYtYWN0aW9ucyBzZWxlY3RcIik7XG4gIGNvbnN0IGNvbnRyb2xCb3hlcyA9IGF3YWl0IG5hdmlnYXRpb25Db250cm9scy5ldmFsdWF0ZUFsbCgoZWxlbWVudHMpID0+IGVsZW1lbnRzLm1hcCgoZWxlbWVudCkgPT4ge1xuICAgIGNvbnN0IGJveCA9IGVsZW1lbnQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgcmV0dXJuIHsgd2lkdGg6IGJveC53aWR0aCwgaGVpZ2h0OiBib3guaGVpZ2h0IH07XG4gIH0pKTtcbiAgZXhwZWN0KGNvbnRyb2xCb3hlcy5sZW5ndGgpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgZXhwZWN0KGNvbnRyb2xCb3hlcy5ldmVyeSgoeyB3aWR0aCwgaGVpZ2h0IH0pID0+IHdpZHRoID49IDQ0ICYmIGhlaWdodCA+PSA0NCkpLnRvQmUodHJ1ZSk7XG5cbiAgYXdhaXQgcGFnZS5lbXVsYXRlTWVkaWEoeyBmb3JjZWRDb2xvcnM6IFwiYWN0aXZlXCIsIHJlZHVjZWRNb3Rpb246IFwicmVkdWNlXCIgfSk7XG4gIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gIGNvbnN0IGZvcmNlZE5hdmlnYXRpb24gPSBwYWdlLmxvY2F0b3IoXCIuY29udGVudC1uYXYtZ2xhc3NcIik7XG4gIGF3YWl0IGV4cGVjdChmb3JjZWROYXZpZ2F0aW9uKS50b0JlVmlzaWJsZSgpO1xuICBleHBlY3QoYXdhaXQgZm9yY2VkTmF2aWdhdGlvbi5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbGVtZW50KS5iYWNrZHJvcEZpbHRlcikpLnRvQmUoXCJub25lXCIpO1xuICBleHBlY3QoYXdhaXQgZm9yY2VkTmF2aWdhdGlvbi5ldmFsdWF0ZSgoZWxlbWVudCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbGVtZW50KS5nZXRQcm9wZXJ0eVZhbHVlKFwiLS1nbGFzcy1yZWd1bGFyLWJnXCIpLnRyaW0oKSkpLnRvQmUoXCJDYW52YXNcIik7XG4gIGNvbnN0IHNldHRpbmdzTGluayA9IHBhZ2UubG9jYXRvcihcIi5uYXYtdXNlclwiKTtcbiAgY29uc3QgYm94ID0gYXdhaXQgc2V0dGluZ3NMaW5rLmJvdW5kaW5nQm94KCk7XG4gIGV4cGVjdChib3g/LndpZHRoID8/IDApLnRvQmVHcmVhdGVyVGhhbk9yRXF1YWwoNDQpO1xuICBleHBlY3QoYm94Py5oZWlnaHQgPz8gMCkudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCg0NCk7XG4gIGF3YWl0IHNldHRpbmdzTGluay5mb2N1cygpO1xuICBleHBlY3QoYXdhaXQgc2V0dGluZ3NMaW5rLmV2YWx1YXRlKChlbGVtZW50KSA9PiBnZXRDb21wdXRlZFN0eWxlKGVsZW1lbnQpLm91dGxpbmVTdHlsZSkpLm5vdC50b0JlKFwibm9uZVwiKTtcbn0pO1xuXG50ZXN0LmRlc2NyaWJlKFwiU2VjdGlvbiAyMSByb3V0ZSBjYW5kaWRhdGVzXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBzZXJ2aWNlV29ya2VyczogXCJibG9ja1wiIH0pO1xuXG50ZXN0KFwid3JpdGVzIGlzb2xhdGVkIFNlY3Rpb24gMjEgcm91dGUgY2FuZGlkYXRlcyB3aXRob3V0IHJlcGxhY2luZyBhcHByb3ZlZCBiYXNlbGluZXNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIHRlc3Quc2V0VGltZW91dCgxMjBfMDAwKTtcbiAgYXdhaXQgbW9ja1dvcmtlcihwYWdlKTtcbiAgYXdhaXQgbWtkaXIoY2FuZGlkYXRlUm9vdCwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gIGNvbnN0IGNhbmRpZGF0ZVJvdXRlcyA9IFtcbiAgICB7IG5hbWU6IFwiaG9tZVwiLCBwYXRoOiBcIi4vXCIgfSxcbiAgICB7IG5hbWU6IFwiZmF2b3JpdGVzXCIsIHBhdGg6IFwiLi9mYXZvcml0ZXMvXCIgfSxcbiAgICB7IG5hbWU6IFwicHJlbWl1bVwiLCBwYXRoOiBcIi4vcHJlbWl1bS9cIiB9LFxuICAgIHsgbmFtZTogXCJwcmVtaXVtLWZhdm9yaXRlc1wiLCBwYXRoOiBcIi4vcHJlbWl1bS9mYXZvcml0ZXMvXCIgfSxcbiAgICB7IG5hbWU6IFwicHJlbWl1bS1zZXR0aW5nc1wiLCBwYXRoOiBcIi4vcHJlbWl1bS9zZXR0aW5ncy9cIiB9LFxuICAgIHsgbmFtZTogXCJzZXR0aW5nc1wiLCBwYXRoOiBcIi4vc2V0dGluZ3MvXCIgfSxcbiAgICB7IG5hbWU6IFwibm90LWZvdW5kXCIsIHBhdGg6IFwiLi9zZWN0aW9uMjEtbm90LWZvdW5kL1wiIH0sXG4gIF07XG4gIGF3YWl0IHBhZ2UuZW11bGF0ZU1lZGlhKHsgY29sb3JTY2hlbWU6IFwiZGFya1wiLCByZWR1Y2VkTW90aW9uOiBcInJlZHVjZVwiIH0pO1xuXG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICBmb3IgKGNvbnN0IGxvY2FsZSBvZiBbXCJ6aC1DTlwiLCBcInpoLVRXXCIsIFwiZW5cIl0gYXMgY29uc3QpIHtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCh2YWx1ZSkgPT4gbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LWxvY2FsZTphZG1pbi0xXCIsIHZhbHVlKSwgbG9jYWxlKTtcbiAgICBmb3IgKGNvbnN0IHdpZHRoIG9mIHdpZHRocykge1xuICAgICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aCwgaGVpZ2h0OiA5MDAgfSk7XG4gICAgICBmb3IgKGNvbnN0IHJvdXRlIG9mIGNhbmRpZGF0ZVJvdXRlcykge1xuICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHBhZ2UuZ290byhyb3V0ZS5wYXRoKTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImxhbmdcIiwgbG9jYWxlKTtcbiAgICAgICAgaWYgKHJvdXRlLm5hbWUgPT09IFwibm90LWZvdW5kXCIpIHtcbiAgICAgICAgICBleHBlY3QocmVzcG9uc2U/LnN0YXR1cygpKS50b0JlKDQwNCk7XG4gICAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiNDA0XCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgICAgIH0gZWxzZSBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwibWFpblwiKSkudG9CZVZpc2libGUoKTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5hcHAtdXBkYXRlLXRyaWdnZXJcIikpLnRvQ29udGFpblRleHQoXCIyLjAuMFwiKTtcbiAgICAgICAgYXdhaXQgcGFnZS5hZGRTdHlsZVRhZyh7IGNvbnRlbnQ6IFwiLnN5bmMtc3RhdHVze2Rpc3BsYXk6bm9uZSFpbXBvcnRhbnR9XCIgfSk7XG4gICAgICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICAgICAgaWYgKHJvdXRlLm5hbWUgPT09IFwiaG9tZVwiKSBhd2FpdCBleHBlY3RIb21lRmxvYXRpbmdDb250cm9sQ2xlYXIocGFnZSwgYCR7bG9jYWxlfS8ke3dpZHRofWApO1xuICAgICAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICAgICAgICBhd2FpdCBkb2N1bWVudC5mb250cy5yZWFkeTtcbiAgICAgICAgICBhd2FpdCBQcm9taXNlLmFsbChbLi4uZG9jdW1lbnQuaW1hZ2VzXS5tYXAoKGltYWdlKSA9PiBpbWFnZS5kZWNvZGUoKS5jYXRjaCgoKSA9PiB1bmRlZmluZWQpKSk7XG4gICAgICAgICAgd2luZG93LnNjcm9sbFRvKDAsIDApO1xuICAgICAgICAgIChkb2N1bWVudC5hY3RpdmVFbGVtZW50IGFzIEhUTUxFbGVtZW50IHwgbnVsbCk/LmJsdXIoKTtcbiAgICAgICAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZUZyYW1lKSA9PiByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCgpID0+IHJlc29sdmVGcmFtZSgpKSkpO1xuICAgICAgICB9KTtcbiAgICAgICAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKDAsIDApO1xuICAgICAgICBhd2FpdCBwYWdlLnNjcmVlbnNob3Qoe1xuICAgICAgICAgIHBhdGg6IGpvaW4oY2FuZGlkYXRlUm9vdCwgYHJvdXRlcy0ke3JvdXRlLm5hbWV9LSR7bG9jYWxlfS0ke3dpZHRofS5wbmdgKSxcbiAgICAgICAgICBmdWxsUGFnZTogdHJ1ZSxcbiAgICAgICAgICBhbmltYXRpb25zOiBcImRpc2FibGVkXCIsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIGZvciAoY29uc3Qgd2lkdGggb2YgWzEyODAsIDEzNjBdKSB7XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aCwgaGVpZ2h0OiA5MDAgfSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gICAgYXdhaXQgZXhwZWN0SG9tZUZsb2F0aW5nQ29udHJvbENsZWFyKHBhZ2UsIGBjb250aW51b3VzLyR7d2lkdGh9YCk7XG4gIH1cbiAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMzIwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4geyBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuZm9udFNpemUgPSBcIjIwMCVcIjsgfSk7XG4gIGF3YWl0IGV4cGVjdEhvbWVGbG9hdGluZ0NvbnRyb2xDbGVhcihwYWdlLCBcInpvb20tMjAwLzMyMFwiKTtcbiAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IGlubmVyV2lkdGgpKS50b0JlKHRydWUpO1xufSk7XG59KTtcbiJdLCJtYXBwaW5ncyI6IkFBQUEsU0FBU0EsTUFBTSxFQUFFQyxJQUFJLFFBQStCLGtCQUFrQjtBQUN0RSxPQUFPQyxHQUFHLE1BQU0sVUFBVTtBQUMxQixTQUFTQyxLQUFLLFFBQVEsa0JBQWtCO0FBQ3hDLFNBQVNDLElBQUksUUFBUSxXQUFXO0FBQ2hDLFNBQVNDLGFBQWEsUUFBUSxVQUFVO0FBRXhDLE1BQU1DLE9BQU8sR0FBRztFQUNkQyxTQUFTLEVBQUUsU0FBUztFQUFFQyxTQUFTLEVBQUUsU0FBUztFQUFFQyxRQUFRLEVBQUUsT0FBTztFQUFFQyxJQUFJLEVBQUUsZUFBZTtFQUNwRkMsSUFBSSxFQUFFLGFBQWE7RUFBRUMsaUJBQWlCLEVBQUUsRUFBRTtFQUFFQyxJQUFJLEVBQUU7QUFDcEQsQ0FBQztBQUNELE1BQU1DLE1BQU0sR0FBRztFQUNiQyxPQUFPLEVBQUU7SUFBRUMsTUFBTSxFQUFFLE9BQU87SUFBRUMsS0FBSyxFQUFFLE9BQU87SUFBRUMsV0FBVyxFQUFFO0VBQUUsQ0FBQztFQUM1REMsSUFBSSxFQUFFO0lBQUVULElBQUksRUFBRSxVQUFVO0lBQUVVLEtBQUssRUFBRSxVQUFVO0lBQUVDLFdBQVcsRUFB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