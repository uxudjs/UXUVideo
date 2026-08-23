// 66d108c6874f971a9efeb17141ae912bb5b78f23
import { expect, test } from "@playwright/test";
import axe from "axe-core";
const session = {
  accountId: "update-viewer",
  profileId: "update-viewer",
  username: "viewer",
  name: "Viewer",
  role: "viewer",
  customPermissions: [],
  mode: "managed"
};
const source = {
  id: "source-a",
  updatedAt: 1,
  name: "Source A",
  baseUrl: "https://media.example",
  enabled: true
};
const runtime = authenticated => ({
  release: {
    worker: "1.0.0",
    pages: "0.2.0",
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
  authenticated,
  thirdPartyScripts: {
    videoTogether: {
      enabled: false,
      scriptUrl: null,
      settingUrl: null
    }
  }
});
const syncDocument = kind => ({
  kind,
  version: 1,
  updatedAt: 1,
  payload: kind === "config" ? {
    fields: {},
    sources: [source],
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
async function mockWorker(context, authenticated = true, clipboardMode = "primary") {
  let status = "update-available";
  let artifactFails = false;
  let checks = 0;
  await context.addInitScript(mode => {
    if (mode === "fallback") {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw new DOMException("denied", "NotAllowedError");
          }
        }
      });
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        value: command => {
          const active = document.activeElement;
          if (command !== "copy" || !(active instanceof HTMLTextAreaElement)) return false;
          window.__copiedWorker = active.value;
          return true;
        }
      });
      return;
    }
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async value => {
          window.__copiedWorker = value;
        }
      }
    });
  }, clipboardMode);
  await context.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/config") return json(route, runtime(authenticated));
    if (path === "/api/auth/session") return json(route, authenticated ? {
      authenticated: true,
      session
    } : {
      authenticated: false,
      session: null
    });
    if (path === "/api/user/config") return json(route, syncDocument("config"));
    if (path === "/api/user/sync") return json(route, syncDocument("library"));
    if (path === "/api/app-update" && url.searchParams.get("artifact") === "worker") {
      if (artifactFails) return json(route, {
        error: {
          code: "APP_UPDATE_FETCH_FAILED"
        }
      }, 502);
      return route.fulfill({
        status: 200,
        contentType: "text/javascript; charset=utf-8",
        headers: {
          "X-UXUVideo-Worker-Version": "1.1.0",
          "X-UXUVideo-Worker-SHA256": "fixture-sha256"
        },
        body: "const WORKER_VERSION = '1.1.0';\n"
      });
    }
    if (path === "/api/app-update") {
      checks += 1;
      const latestVersion = status === "ahead-of-remote" ? "0.9.0" : status === "check-failed" ? "1.0.0" : "1.1.0";
      return json(route, {
        currentVersion: "1.0.0",
        latestVersion,
        status,
        checkedAt: "2026-08-11T08:00:00.000Z",
        checkedRemotely: status !== "check-failed",
        copy: {
          available: status !== "check-failed",
          href: "/api/app-update?artifact=worker",
          version: latestVersion
        },
        source: {
          changelogUrl: "https://github.com/uxudjs/UXUVideo/blob/main/CHANGELOG.md",
          repositoryUrl: "https://github.com/uxudjs/UXUVideo"
        }
      });
    }
    if (path === "/api/douban/tags") return json(route, {
      tags: ["Movie"]
    });
    if (path === "/api/douban/recommend") return json(route, {
      subjects: []
    });
    if (path === "/api/detail") return json(route, {
      success: true,
      data: {
        vod_id: "movie-1",
        vod_name: "Movie",
        source: "source-a",
        episodes: [{
          name: "Episode 1",
          url: "https://media.example/one.mp4",
          index: 0
        }]
      }
    });
    if (path === "/api/premium/types") return json(route, {
      tags: [],
      capability: {
        profile: "paid",
        limits: {}
      }
    });
    if (path === "/api/premium/category") return json(route, {
      videos: [],
      capability: {
        profile: "paid",
        limits: {}
      }
    });
    if (path === "/api/auth/accounts") return json(route, {
      loginMode: "managed",
      managed: true,
      accounts: [],
      totalCount: 0
    });
    if (path === "/api/admin/usage") return json(route, {
      data: {
        configured: false,
        missing: [],
        message: "Not configured"
      }
    });
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    checks: () => checks,
    setStatus: value => {
      status = value;
    },
    failArtifact: () => {
      artifactFails = true;
    }
  };
}
test.describe("global app update control", () => {
  test.use({
    locale: "en",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("checks once across client navigation and copies only a freshly verified Worker", async ({
    page
  }) => {
    await page.emulateMedia({
      reducedMotion: "reduce"
    });
    const worker = await mockWorker(page.context());
    await page.goto("./");
    const trigger = page.getByRole("button", {
      name: "View version and updates"
    });
    await expect(trigger).toContainText("Update available");
    await expect.poll(worker.checks).toBe(1);
    await page.getByRole("link", {
      name: "Open settings"
    }).click();
    await expect(page.getByRole("heading", {
      name: "Settings",
      exact: true
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "View version and updates"
    })).toHaveCount(1);
    await expect.poll(worker.checks).toBe(1);
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "Version and updates"
    });
    await expect(dialog).toBeVisible();
    await page.addScriptTag({
      content: axe.source
    });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(".app-update-dialog", {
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
    expect(await trigger.evaluate(element => getComputedStyle(element).animationName)).toBe("none");
    await expect(dialog.getByText("1.0.0", {
      exact: true
    })).toBeVisible();
    await expect(dialog.getByText("1.1.0", {
      exact: true
    })).toBeVisible();
    await dialog.getByRole("button", {
      name: "Copy latest _worker.js"
    }).click();
    await expect(dialog.getByText("Latest _worker.js copied")).toBeVisible();
    expect(await page.evaluate(() => window.__copiedWorker)).toBe("const WORKER_VERSION = '1.1.0';\n");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    worker.setStatus("ahead-of-remote");
    await trigger.click();
    await dialog.getByRole("button", {
      name: "Check again"
    }).click();
    await expect(dialog.getByRole("button", {
      name: "Copy latest _worker.js"
    })).toBeDisabled();
    worker.setStatus("update-available");
    await dialog.getByRole("button", {
      name: "Check again"
    }).click();
    worker.failArtifact();
    await dialog.getByRole("button", {
      name: "Copy latest _worker.js"
    }).click();
    await expect(dialog.getByText("Copy failed. Check again before retrying.")).toBeVisible();
    await expect(dialog.getByRole("button", {
      name: "Copy latest _worker.js"
    })).toBeDisabled();
  });
  test("restores focus after the textarea clipboard fallback", async ({
    page
  }) => {
    await mockWorker(page.context(), true, "fallback");
    await page.goto("./");
    const trigger = page.getByRole("button", {
      name: "View version and updates"
    });
    await expect(trigger).toContainText("Update available");
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "Version and updates"
    });
    const copyButton = dialog.getByRole("button", {
      name: "Copy latest _worker.js"
    });
    await copyButton.click();
    await expect(dialog.getByText("Latest _worker.js copied")).toBeVisible();
    await expect(copyButton).toBeFocused();
    await expect(page.locator("body > textarea")).toHaveCount(0);
    expect(await page.evaluate(() => window.__copiedWorker)).toBe("const WORKER_VERSION = '1.1.0';\n");
  });
  test("renders one non-overlapping entry on all seven routes and four breakpoints", async ({
    page
  }) => {
    await mockWorker(page.context());
    const routes = ["./", "./favorites/", "./player/?id=movie-1&source=source-a&title=Movie", "./premium/", "./premium/favorites/", "./premium/settings/", "./settings/"];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator(".app-update-trigger")).toHaveCount(1);
      const overlaps = await page.evaluate(() => {
        var _document$querySelect;
        const trigger = (_document$querySelect = document.querySelector(".app-update-trigger")) === null || _document$querySelect === void 0 ? void 0 : _document$querySelect.getBoundingClientRect();
        if (!trigger) return ["missing-trigger"];
        const selectors = [".content-nav-glass", ".player-navbar", ".settings-page-heading", ".premium-settings-heading", ".usage-alert"];
        return selectors.filter(selector => [...document.querySelectorAll(selector)].some(element => {
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          return trigger.left < rect.right && trigger.right > rect.left && trigger.top < rect.bottom && trigger.bottom > rect.top;
        }));
      });
      expect(overlaps).toEqual([]);
    }
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      await page.goto("./");
      await page.addStyleTag({
        content: "html{font-size:200%}"
      });
      const trigger = page.locator(".app-update-trigger");
      const nav = page.locator(".content-nav-glass");
      const [triggerBox, navBox] = await Promise.all([trigger.boundingBox(), nav.boundingBox()]);
      expect(triggerBox).not.toBeNull();
      expect(navBox).not.toBeNull();
      expect(triggerBox.x).toBeGreaterThanOrEqual(0);
      expect(triggerBox.x + triggerBox.width).toBeLessThanOrEqual(width);
      expect(triggerBox.y + triggerBox.height).toBeLessThanOrEqual(navBox.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
  test("does not mount or check for updates before authentication", async ({
    page
  }) => {
    const worker = await mockWorker(page.context(), false);
    await page.goto("./");
    await expect(page.getByRole("heading", {
      name: "Access restricted"
    })).toBeVisible();
    await expect(page.locator(".app-update-trigger")).toHaveCount(0);
    expect(worker.checks()).toBe(0);
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwic2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwibmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsIm1vZGUiLCJzb3VyY2UiLCJpZCIsInVwZGF0ZWRBdCIsImJhc2VVcmwiLCJlbmFibGVkIiwicnVudGltZSIsImF1dGhlbnRpY2F0ZWQiLCJyZWxlYXNlIiwid29ya2VyIiwicGFnZXMiLCJhcGlDb250cmFjdCIsInNpdGUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsInNjcmlwdFVybCIsInNldHRpbmdVcmwiLCJzeW5jRG9jdW1lbnQiLCJraW5kIiwidmVyc2lvbiIsInBheWxvYWQiLCJmaWVsZHMiLCJzb3VyY2VzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwianNvbiIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImZ1bGZpbGwiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJtb2NrV29ya2VyIiwiY29udGV4dCIsImNsaXBib2FyZE1vZGUiLCJhcnRpZmFjdEZhaWxzIiwiY2hlY2tzIiwiYWRkSW5pdFNjcmlwdCIsIk9iamVjdCIsImRlZmluZVByb3BlcnR5IiwibmF2aWdhdG9yIiwiY29uZmlndXJhYmxlIiwidmFsdWUiLCJ3cml0ZVRleHQiLCJET01FeGNlcHRpb24iLCJkb2N1bWVudCIsImNvbW1hbmQiLCJhY3RpdmUiLCJhY3RpdmVFbGVtZW50IiwiSFRNTFRleHRBcmVhRWxlbWVudCIsIndpbmRvdyIsIl9fY29waWVkV29ya2VyIiwicmVxdWVzdCIsInVybCIsIlVSTCIsInBhdGgiLCJwYXRobmFtZSIsInNlYXJjaFBhcmFtcyIsImdldCIsImVycm9yIiwiY29kZSIsImhlYWRlcnMiLCJsYXRlc3RWZXJzaW9uIiwiY3VycmVudFZlcnNpb24iLCJjaGVja2VkQXQiLCJjaGVja2VkUmVtb3RlbHkiLCJjb3B5IiwiYXZhaWxhYmxlIiwiaHJlZiIsImNoYW5nZWxvZ1VybCIsInJlcG9zaXRvcnlVcmwiLCJ0YWdzIiwic3ViamVjdHMiLCJzdWNjZXNzIiwiZGF0YSIsInZvZF9pZCIsInZvZF9uYW1lIiwiZXBpc29kZXMiLCJpbmRleCIsImNhcGFiaWxpdHkiLCJwcm9maWxlIiwibGltaXRzIiwidmlkZW9zIiwibG9naW5Nb2RlIiwibWFuYWdlZCIsImFjY291bnRzIiwidG90YWxDb3VudCIsImNvbmZpZ3VyZWQiLCJtaXNzaW5nIiwibWVzc2FnZSIsInNldFN0YXR1cyIsImZhaWxBcnRpZmFjdCIsImRlc2NyaWJlIiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsImNvbG9yU2NoZW1lIiwicGFnZSIsImVtdWxhdGVNZWRpYSIsInJlZHVjZWRNb3Rpb24iLCJnb3RvIiwidHJpZ2dlciIsImdldEJ5Um9sZSIsInRvQ29udGFpblRleHQiLCJwb2xsIiwidG9CZSIsImNsaWNrIiwiZXhhY3QiLCJ0b0JlVmlzaWJsZSIsInRvSGF2ZUNvdW50IiwiZGlhbG9nIiwiYWRkU2NyaXB0VGFnIiwiY29udGVudCIsInZpb2xhdGlvbnMiLCJldmFsdWF0ZSIsInJlc3VsdCIsInJ1biIsInJ1bk9ubHkiLCJ0eXBlIiwidmFsdWVzIiwiZmlsdGVyIiwiaW1wYWN0IiwidG9FcXVhbCIsImVsZW1lbnQiLCJnZXRDb21wdXRlZFN0eWxlIiwiYW5pbWF0aW9uTmFtZSIsImdldEJ5VGV4dCIsImtleWJvYXJkIiwicHJlc3MiLCJ0b0JlRm9jdXNlZCIsInRvQmVEaXNhYmxlZCIsImNvcHlCdXR0b24iLCJsb2NhdG9yIiwicm91dGVzIiwib3ZlcmxhcHMiLCJfZG9jdW1lbnQkcXVlcnlTZWxlY3QiLCJxdWVyeVNlbGVjdG9yIiwiZ2V0Qm91bmRpbmdDbGllbnRSZWN0Iiwic2VsZWN0b3JzIiwic2VsZWN0b3IiLCJxdWVyeVNlbGVjdG9yQWxsIiwic29tZSIsInJlY3QiLCJ3aWR0aCIsImhlaWdodCIsImxlZnQiLCJyaWdodCIsInRvcCIsImJvdHRvbSIsInNldFZpZXdwb3J0U2l6ZSIsImFkZFN0eWxlVGFnIiwibmF2IiwidHJpZ2dlckJveCIsIm5hdkJveCIsIlByb21pc2UiLCJhbGwiLCJib3VuZGluZ0JveCIsIm5vdCIsInRvQmVOdWxsIiwieCIsInRvQmVHcmVhdGVyVGhhbk9yRXF1YWwiLCJ0b0JlTGVzc1RoYW5PckVxdWFsIiwieSIsImRvY3VtZW50RWxlbWVudCIsInNjcm9sbFdpZHRoIiwiaW5uZXJXaWR0aCJdLCJzb3VyY2VzIjpbImFwcC11cGRhdGUtY29udHJvbC5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgQnJvd3NlckNvbnRleHQsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcblxuY29uc3Qgc2Vzc2lvbiA9IHtcbiAgYWNjb3VudElkOiBcInVwZGF0ZS12aWV3ZXJcIiwgcHJvZmlsZUlkOiBcInVwZGF0ZS12aWV3ZXJcIiwgdXNlcm5hbWU6IFwidmlld2VyXCIsIG5hbWU6IFwiVmlld2VyXCIsXG4gIHJvbGU6IFwidmlld2VyXCIsIGN1c3RvbVBlcm1pc3Npb25zOiBbXSwgbW9kZTogXCJtYW5hZ2VkXCIsXG59O1xuY29uc3Qgc291cmNlID0geyBpZDogXCJzb3VyY2UtYVwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiU291cmNlIEFcIiwgYmFzZVVybDogXCJodHRwczovL21lZGlhLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSB9O1xuY29uc3QgcnVudGltZSA9IChhdXRoZW50aWNhdGVkOiBib29sZWFuKSA9PiAoe1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIxLjAuMFwiLCBwYWdlczogXCIwLjIuMFwiLCBhcGlDb250cmFjdDogMSB9LFxuICBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZSB2aWRlb1wiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiBmYWxzZSB9LCBhZEtleXdvcmRzOiBbXSwgYXV0aGVudGljYXRlZCxcbiAgdGhpcmRQYXJ0eVNjcmlwdHM6IHsgdmlkZW9Ub2dldGhlcjogeyBlbmFibGVkOiBmYWxzZSwgc2NyaXB0VXJsOiBudWxsLCBzZXR0aW5nVXJsOiBudWxsIH0gfSxcbn0pO1xuY29uc3Qgc3luY0RvY3VtZW50ID0gKGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIikgPT4gKHsga2luZCwgdmVyc2lvbjogMSwgdXBkYXRlZEF0OiAxLCBwYXlsb2FkOiBraW5kID09PSBcImNvbmZpZ1wiXG4gID8geyBmaWVsZHM6IHt9LCBzb3VyY2VzOiBbc291cmNlXSwgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH1cbiAgOiB7IGhpc3Rvcnk6IFtdLCBmYXZvcml0ZXM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0pO1xuXG5hc3luYyBmdW5jdGlvbiBqc29uKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7XG4gIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tXb3JrZXIoY29udGV4dDogQnJvd3NlckNvbnRleHQsIGF1dGhlbnRpY2F0ZWQgPSB0cnVlLCBjbGlwYm9hcmRNb2RlOiBcInByaW1hcnlcIiB8IFwiZmFsbGJhY2tcIiA9IFwicHJpbWFyeVwiKSB7XG4gIGxldCBzdGF0dXM6IFwidXBkYXRlLWF2YWlsYWJsZVwiIHwgXCJ1cC10by1kYXRlXCIgfCBcImFoZWFkLW9mLXJlbW90ZVwiIHwgXCJjaGVjay1mYWlsZWRcIiA9IFwidXBkYXRlLWF2YWlsYWJsZVwiO1xuICBsZXQgYXJ0aWZhY3RGYWlscyA9IGZhbHNlO1xuICBsZXQgY2hlY2tzID0gMDtcbiAgYXdhaXQgY29udGV4dC5hZGRJbml0U2NyaXB0KChtb2RlKSA9PiB7XG4gICAgaWYgKG1vZGUgPT09IFwiZmFsbGJhY2tcIikge1xuICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KG5hdmlnYXRvciwgXCJjbGlwYm9hcmRcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiB7XG4gICAgICAgIHdyaXRlVGV4dDogYXN5bmMgKCkgPT4geyB0aHJvdyBuZXcgRE9NRXhjZXB0aW9uKFwiZGVuaWVkXCIsIFwiTm90QWxsb3dlZEVycm9yXCIpOyB9LFxuICAgICAgfSB9KTtcbiAgICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShkb2N1bWVudCwgXCJleGVjQ29tbWFuZFwiLCB7IGNvbmZpZ3VyYWJsZTogdHJ1ZSwgdmFsdWU6IChjb21tYW5kOiBzdHJpbmcpID0+IHtcbiAgICAgICAgY29uc3QgYWN0aXZlID0gZG9jdW1lbnQuYWN0aXZlRWxlbWVudDtcbiAgICAgICAgaWYgKGNvbW1hbmQgIT09IFwiY29weVwiIHx8ICEoYWN0aXZlIGluc3RhbmNlb2YgSFRNTFRleHRBcmVhRWxlbWVudCkpIHJldHVybiBmYWxzZTtcbiAgICAgICAgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgX19jb3BpZWRXb3JrZXI/OiBzdHJpbmcgfSkuX19jb3BpZWRXb3JrZXIgPSBhY3RpdmUudmFsdWU7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfSB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KG5hdmlnYXRvciwgXCJjbGlwYm9hcmRcIiwgeyBjb25maWd1cmFibGU6IHRydWUsIHZhbHVlOiB7XG4gICAgICB3cml0ZVRleHQ6IGFzeW5jICh2YWx1ZTogc3RyaW5nKSA9PiB7ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fY29waWVkV29ya2VyPzogc3RyaW5nIH0pLl9fY29waWVkV29ya2VyID0gdmFsdWU7IH0sXG4gICAgfSB9KTtcbiAgfSwgY2xpcGJvYXJkTW9kZSk7XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdCA9IHJvdXRlLnJlcXVlc3QoKTtcbiAgICBjb25zdCB1cmwgPSBuZXcgVVJMKHJlcXVlc3QudXJsKCkpO1xuICAgIGNvbnN0IHBhdGggPSB1cmwucGF0aG5hbWU7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHJ1bnRpbWUoYXV0aGVudGljYXRlZCkpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBqc29uKHJvdXRlLCBhdXRoZW50aWNhdGVkID8geyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uIH0gOiB7IGF1dGhlbnRpY2F0ZWQ6IGZhbHNlLCBzZXNzaW9uOiBudWxsIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHN5bmNEb2N1bWVudChcImNvbmZpZ1wiKSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIHN5bmNEb2N1bWVudChcImxpYnJhcnlcIikpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXBwLXVwZGF0ZVwiICYmIHVybC5zZWFyY2hQYXJhbXMuZ2V0KFwiYXJ0aWZhY3RcIikgPT09IFwid29ya2VyXCIpIHtcbiAgICAgIGlmIChhcnRpZmFjdEZhaWxzKSByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIkFQUF9VUERBVEVfRkVUQ0hfRkFJTEVEXCIgfSB9LCA1MDIpO1xuICAgICAgcmV0dXJuIHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IDIwMCwgY29udGVudFR5cGU6IFwidGV4dC9qYXZhc2NyaXB0OyBjaGFyc2V0PXV0Zi04XCIsIGhlYWRlcnM6IHtcbiAgICAgICAgXCJYLVVYVVZpZGVvLVdvcmtlci1WZXJzaW9uXCI6IFwiMS4xLjBcIiwgXCJYLVVYVVZpZGVvLVdvcmtlci1TSEEyNTZcIjogXCJmaXh0dXJlLXNoYTI1NlwiLFxuICAgICAgfSwgYm9keTogXCJjb25zdCBXT1JLRVJfVkVSU0lPTiA9ICcxLjEuMCc7XFxuXCIgfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXBwLXVwZGF0ZVwiKSB7XG4gICAgICBjaGVja3MgKz0gMTtcbiAgICAgIGNvbnN0IGxhdGVzdFZlcnNpb24gPSBzdGF0dXMgPT09IFwiYWhlYWQtb2YtcmVtb3RlXCIgPyBcIjAuOS4wXCIgOiBzdGF0dXMgPT09IFwiY2hlY2stZmFpbGVkXCIgPyBcIjEuMC4wXCIgOiBcIjEuMS4wXCI7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwge1xuICAgICAgICBjdXJyZW50VmVyc2lvbjogXCIxLjAuMFwiLCBsYXRlc3RWZXJzaW9uLCBzdGF0dXMsIGNoZWNrZWRBdDogXCIyMDI2LTA4LTExVDA4OjAwOjAwLjAwMFpcIixcbiAgICAgICAgY2hlY2tlZFJlbW90ZWx5OiBzdGF0dXMgIT09IFwiY2hlY2stZmFpbGVkXCIsIGNvcHk6IHsgYXZhaWxhYmxlOiBzdGF0dXMgIT09IFwiY2hlY2stZmFpbGVkXCIsIGhyZWY6IFwiL2FwaS9hcHAtdXBkYXRlP2FydGlmYWN0PXdvcmtlclwiLCB2ZXJzaW9uOiBsYXRlc3RWZXJzaW9uIH0sXG4gICAgICAgIHNvdXJjZTogeyBjaGFuZ2Vsb2dVcmw6IFwiaHR0cHM6Ly9naXRodWIuY29tL3V4dWRqcy9VWFVWaWRlby9ibG9iL21haW4vQ0hBTkdFTE9HLm1kXCIsIHJlcG9zaXRvcnlVcmw6IFwiaHR0cHM6Ly9naXRodWIuY29tL3V4dWRqcy9VWFVWaWRlb1wiIH0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9kb3ViYW4vdGFnc1wiKSByZXR1cm4ganNvbihyb3V0ZSwgeyB0YWdzOiBbXCJNb3ZpZVwiXSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2RvdWJhbi9yZWNvbW1lbmRcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgc3ViamVjdHM6IFtdIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZGV0YWlsXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IHN1Y2Nlc3M6IHRydWUsIGRhdGE6IHtcbiAgICAgIHZvZF9pZDogXCJtb3ZpZS0xXCIsIHZvZF9uYW1lOiBcIk1vdmllXCIsIHNvdXJjZTogXCJzb3VyY2UtYVwiLCBlcGlzb2RlczogW3sgbmFtZTogXCJFcGlzb2RlIDFcIiwgdXJsOiBcImh0dHBzOi8vbWVkaWEuZXhhbXBsZS9vbmUubXA0XCIsIGluZGV4OiAwIH1dLFxuICAgIH0gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9wcmVtaXVtL3R5cGVzXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IHRhZ3M6IFtdLCBjYXBhYmlsaXR5OiB7IHByb2ZpbGU6IFwicGFpZFwiLCBsaW1pdHM6IHt9IH0gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9wcmVtaXVtL2NhdGVnb3J5XCIpIHJldHVybiBqc29uKHJvdXRlLCB7IHZpZGVvczogW10sIGNhcGFiaWxpdHk6IHsgcHJvZmlsZTogXCJwYWlkXCIsIGxpbWl0czoge30gfSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvYWNjb3VudHNcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgbG9naW5Nb2RlOiBcIm1hbmFnZWRcIiwgbWFuYWdlZDogdHJ1ZSwgYWNjb3VudHM6IFtdLCB0b3RhbENvdW50OiAwIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYWRtaW4vdXNhZ2VcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZGF0YTogeyBjb25maWd1cmVkOiBmYWxzZSwgbWlzc2luZzogW10sIG1lc3NhZ2U6IFwiTm90IGNvbmZpZ3VyZWRcIiB9IH0pO1xuICAgIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICB9KTtcbiAgcmV0dXJuIHtcbiAgICBjaGVja3M6ICgpID0+IGNoZWNrcyxcbiAgICBzZXRTdGF0dXM6ICh2YWx1ZTogdHlwZW9mIHN0YXR1cykgPT4geyBzdGF0dXMgPSB2YWx1ZTsgfSxcbiAgICBmYWlsQXJ0aWZhY3Q6ICgpID0+IHsgYXJ0aWZhY3RGYWlscyA9IHRydWU7IH0sXG4gIH07XG59XG5cbnRlc3QuZGVzY3JpYmUoXCJnbG9iYWwgYXBwIHVwZGF0ZSBjb250cm9sXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBsb2NhbGU6IFwiZW5cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiLCBjb2xvclNjaGVtZTogXCJkYXJrXCIgfSk7XG5cbiAgdGVzdChcImNoZWNrcyBvbmNlIGFjcm9zcyBjbGllbnQgbmF2aWdhdGlvbiBhbmQgY29waWVzIG9ubHkgYSBmcmVzaGx5IHZlcmlmaWVkIFdvcmtlclwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBwYWdlLmVtdWxhdGVNZWRpYSh7IHJlZHVjZWRNb3Rpb246IFwicmVkdWNlXCIgfSk7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gICAgY29uc3QgdHJpZ2dlciA9IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJWaWV3IHZlcnNpb24gYW5kIHVwZGF0ZXNcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QodHJpZ2dlcikudG9Db250YWluVGV4dChcIlVwZGF0ZSBhdmFpbGFibGVcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwod29ya2VyLmNoZWNrcykudG9CZSgxKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwibGlua1wiLCB7IG5hbWU6IFwiT3BlbiBzZXR0aW5nc1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiU2V0dGluZ3NcIiwgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJWaWV3IHZlcnNpb24gYW5kIHVwZGF0ZXNcIiB9KSkudG9IYXZlQ291bnQoMSk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwod29ya2VyLmNoZWNrcykudG9CZSgxKTtcblxuICAgIGF3YWl0IHRyaWdnZXIuY2xpY2soKTtcbiAgICBjb25zdCBkaWFsb2cgPSBwYWdlLmdldEJ5Um9sZShcImRpYWxvZ1wiLCB7IG5hbWU6IFwiVmVyc2lvbiBhbmQgdXBkYXRlc1wiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgcGFnZS5hZGRTY3JpcHRUYWcoeyBjb250ZW50OiBheGUuc291cmNlIH0pO1xuICAgIGNvbnN0IHZpb2xhdGlvbnMgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IGF4ZTogdHlwZW9mIGltcG9ydChcImF4ZS1jb3JlXCIpIH0pLmF4ZS5ydW4oXCIuYXBwLXVwZGF0ZS1kaWFsb2dcIixcbiAgICAgICAgeyBydW5Pbmx5OiB7IHR5cGU6IFwidGFnXCIsIHZhbHVlczogW1wid2NhZzJhXCIsIFwid2NhZzJhYVwiLCBcIndjYWcyMWFhXCJdIH0gfSk7XG4gICAgICByZXR1cm4gcmVzdWx0LnZpb2xhdGlvbnMuZmlsdGVyKCh7IGltcGFjdCB9KSA9PiBpbXBhY3QgPT09IFwic2VyaW91c1wiIHx8IGltcGFjdCA9PT0gXCJjcml0aWNhbFwiKTtcbiAgICB9KTtcbiAgICBleHBlY3QodmlvbGF0aW9ucykudG9FcXVhbChbXSk7XG4gICAgZXhwZWN0KGF3YWl0IHRyaWdnZXIuZXZhbHVhdGUoKGVsZW1lbnQpID0+IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCkuYW5pbWF0aW9uTmFtZSkpLnRvQmUoXCJub25lXCIpO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cuZ2V0QnlUZXh0KFwiMS4wLjBcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoZGlhbG9nLmdldEJ5VGV4dChcIjEuMS4wXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiQ29weSBsYXRlc3QgX3dvcmtlci5qc1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeVRleHQoXCJMYXRlc3QgX3dvcmtlci5qcyBjb3BpZWRcIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgX19jb3BpZWRXb3JrZXI/OiBzdHJpbmcgfSkuX19jb3BpZWRXb3JrZXIpKS50b0JlKFwiY29uc3QgV09SS0VSX1ZFUlNJT04gPSAnMS4xLjAnO1xcblwiKTtcblxuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHRyaWdnZXIpLnRvQmVGb2N1c2VkKCk7XG5cbiAgICB3b3JrZXIuc2V0U3RhdHVzKFwiYWhlYWQtb2YtcmVtb3RlXCIpO1xuICAgIGF3YWl0IHRyaWdnZXIuY2xpY2soKTtcbiAgICBhd2FpdCBkaWFsb2cuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJDaGVjayBhZ2FpblwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkNvcHkgbGF0ZXN0IF93b3JrZXIuanNcIiB9KSkudG9CZURpc2FibGVkKCk7XG5cbiAgICB3b3JrZXIuc2V0U3RhdHVzKFwidXBkYXRlLWF2YWlsYWJsZVwiKTtcbiAgICBhd2FpdCBkaWFsb2cuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJDaGVjayBhZ2FpblwiIH0pLmNsaWNrKCk7XG4gICAgd29ya2VyLmZhaWxBcnRpZmFjdCgpO1xuICAgIGF3YWl0IGRpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkNvcHkgbGF0ZXN0IF93b3JrZXIuanNcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cuZ2V0QnlUZXh0KFwiQ29weSBmYWlsZWQuIENoZWNrIGFnYWluIGJlZm9yZSByZXRyeWluZy5cIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkNvcHkgbGF0ZXN0IF93b3JrZXIuanNcIiB9KSkudG9CZURpc2FibGVkKCk7XG4gIH0pO1xuXG4gIHRlc3QoXCJyZXN0b3JlcyBmb2N1cyBhZnRlciB0aGUgdGV4dGFyZWEgY2xpcGJvYXJkIGZhbGxiYWNrXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCksIHRydWUsIFwiZmFsbGJhY2tcIik7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gICAgY29uc3QgdHJpZ2dlciA9IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJWaWV3IHZlcnNpb24gYW5kIHVwZGF0ZXNcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QodHJpZ2dlcikudG9Db250YWluVGV4dChcIlVwZGF0ZSBhdmFpbGFibGVcIik7XG4gICAgYXdhaXQgdHJpZ2dlci5jbGljaygpO1xuXG4gICAgY29uc3QgZGlhbG9nID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIlZlcnNpb24gYW5kIHVwZGF0ZXNcIiB9KTtcbiAgICBjb25zdCBjb3B5QnV0dG9uID0gZGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiQ29weSBsYXRlc3QgX3dvcmtlci5qc1wiIH0pO1xuICAgIGF3YWl0IGNvcHlCdXR0b24uY2xpY2soKTtcblxuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cuZ2V0QnlUZXh0KFwiTGF0ZXN0IF93b3JrZXIuanMgY29waWVkXCIpKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChjb3B5QnV0dG9uKS50b0JlRm9jdXNlZCgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCJib2R5ID4gdGV4dGFyZWFcIikpLnRvSGF2ZUNvdW50KDApO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IF9fY29waWVkV29ya2VyPzogc3RyaW5nIH0pLl9fY29waWVkV29ya2VyKSlcbiAgICAgIC50b0JlKFwiY29uc3QgV09SS0VSX1ZFUlNJT04gPSAnMS4xLjAnO1xcblwiKTtcbiAgfSk7XG5cbiAgdGVzdChcInJlbmRlcnMgb25lIG5vbi1vdmVybGFwcGluZyBlbnRyeSBvbiBhbGwgc2V2ZW4gcm91dGVzIGFuZCBmb3VyIGJyZWFrcG9pbnRzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGNvbnN0IHJvdXRlcyA9IFtcIi4vXCIsIFwiLi9mYXZvcml0ZXMvXCIsIFwiLi9wbGF5ZXIvP2lkPW1vdmllLTEmc291cmNlPXNvdXJjZS1hJnRpdGxlPU1vdmllXCIsXG4gICAgICBcIi4vcHJlbWl1bS9cIiwgXCIuL3ByZW1pdW0vZmF2b3JpdGVzL1wiLCBcIi4vcHJlbWl1bS9zZXR0aW5ncy9cIiwgXCIuL3NldHRpbmdzL1wiXTtcbiAgICBmb3IgKGNvbnN0IHJvdXRlIG9mIHJvdXRlcykge1xuICAgICAgYXdhaXQgcGFnZS5nb3RvKHJvdXRlKTtcbiAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuYXBwLXVwZGF0ZS10cmlnZ2VyXCIpKS50b0hhdmVDb3VudCgxKTtcbiAgICAgIGNvbnN0IG92ZXJsYXBzID0gYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7XG4gICAgICAgIGNvbnN0IHRyaWdnZXIgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5hcHAtdXBkYXRlLXRyaWdnZXJcIik/LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgICAgICBpZiAoIXRyaWdnZXIpIHJldHVybiBbXCJtaXNzaW5nLXRyaWdnZXJcIl07XG4gICAgICAgIGNvbnN0IHNlbGVjdG9ycyA9IFtcIi5jb250ZW50LW5hdi1nbGFzc1wiLCBcIi5wbGF5ZXItbmF2YmFyXCIsIFwiLnNldHRpbmdzLXBhZ2UtaGVhZGluZ1wiLCBcIi5wcmVtaXVtLXNldHRpbmdzLWhlYWRpbmdcIiwgXCIudXNhZ2UtYWxlcnRcIl07XG4gICAgICAgIHJldHVybiBzZWxlY3RvcnMuZmlsdGVyKChzZWxlY3RvcikgPT4gWy4uLmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KHNlbGVjdG9yKV0uc29tZSgoZWxlbWVudCkgPT4ge1xuICAgICAgICAgIGNvbnN0IHJlY3QgPSBlbGVtZW50LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgICAgICAgIGlmIChyZWN0LndpZHRoID09PSAwIHx8IHJlY3QuaGVpZ2h0ID09PSAwKSByZXR1cm4gZmFsc2U7XG4gICAgICAgICAgcmV0dXJuIHRyaWdnZXIubGVmdCA8IHJlY3QucmlnaHQgJiYgdHJpZ2dlci5yaWdodCA+IHJlY3QubGVmdCAmJiB0cmlnZ2VyLnRvcCA8IHJlY3QuYm90dG9tICYmIHRyaWdnZXIuYm90dG9tID4gcmVjdC50b3A7XG4gICAgICAgIH0pKTtcbiAgICAgIH0pO1xuICAgICAgZXhwZWN0KG92ZXJsYXBzKS50b0VxdWFsKFtdKTtcbiAgICB9XG4gICAgZm9yIChjb25zdCB3aWR0aCBvZiBbMzIwLCA3NjgsIDEwMjQsIDE0NDBdKSB7XG4gICAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICAgICAgYXdhaXQgcGFnZS5hZGRTdHlsZVRhZyh7IGNvbnRlbnQ6IFwiaHRtbHtmb250LXNpemU6MjAwJX1cIiB9KTtcbiAgICAgIGNvbnN0IHRyaWdnZXIgPSBwYWdlLmxvY2F0b3IoXCIuYXBwLXVwZGF0ZS10cmlnZ2VyXCIpO1xuICAgICAgY29uc3QgbmF2ID0gcGFnZS5sb2NhdG9yKFwiLmNvbnRlbnQtbmF2LWdsYXNzXCIpO1xuICAgICAgY29uc3QgW3RyaWdnZXJCb3gsIG5hdkJveF0gPSBhd2FpdCBQcm9taXNlLmFsbChbdHJpZ2dlci5ib3VuZGluZ0JveCgpLCBuYXYuYm91bmRpbmdCb3goKV0pO1xuICAgICAgZXhwZWN0KHRyaWdnZXJCb3gpLm5vdC50b0JlTnVsbCgpO1xuICAgICAgZXhwZWN0KG5hdkJveCkubm90LnRvQmVOdWxsKCk7XG4gICAgICBleHBlY3QodHJpZ2dlckJveCEueCkudG9CZUdyZWF0ZXJUaGFuT3JFcXVhbCgwKTtcbiAgICAgIGV4cGVjdCh0cmlnZ2VyQm94IS54ICsgdHJpZ2dlckJveCEud2lkdGgpLnRvQmVMZXNzVGhhbk9yRXF1YWwod2lkdGgpO1xuICAgICAgZXhwZWN0KHRyaWdnZXJCb3ghLnkgKyB0cmlnZ2VyQm94IS5oZWlnaHQpLnRvQmVMZXNzVGhhbk9yRXF1YWwobmF2Qm94IS55KTtcbiAgICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICB9XG4gIH0pO1xuXG4gIHRlc3QoXCJkb2VzIG5vdCBtb3VudCBvciBjaGVjayBmb3IgdXBkYXRlcyBiZWZvcmUgYXV0aGVudGljYXRpb25cIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSwgZmFsc2UpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIkFjY2VzcyByZXN0cmljdGVkXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5hcHAtdXBkYXRlLXRyaWdnZXJcIikpLnRvSGF2ZUNvdW50KDApO1xuICAgIGV4cGVjdCh3b3JrZXIuY2hlY2tzKCkpLnRvQmUoMCk7XG4gIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUF5QyxrQkFBa0I7QUFDaEYsT0FBT0MsR0FBRyxNQUFNLFVBQVU7QUFFMUIsTUFBTUMsT0FBTyxHQUFHO0VBQ2RDLFNBQVMsRUFBRSxlQUFlO0VBQUVDLFNBQVMsRUFBRSxlQUFlO0VBQUVDLFFBQVEsRUFBRSxRQUFRO0VBQUVDLElBQUksRUFBRSxRQUFRO0VBQzFGQyxJQUFJLEVBQUUsUUFBUTtFQUFFQyxpQkFBaUIsRUFBRSxFQUFFO0VBQUVDLElBQUksRUFBRTtBQUMvQyxDQUFDO0FBQ0QsTUFBTUMsTUFBTSxHQUFHO0VBQUVDLEVBQUUsRUFBRSxVQUFVO0VBQUVDLFNBQVMsRUFBRSxDQUFDO0VBQUVOLElBQUksRUFBRSxVQUFVO0VBQUVPLE9BQU8sRUFBRSx1QkFBdUI7RUFBRUMsT0FBTyxFQUFFO0FBQUssQ0FBQztBQUNsSCxNQUFNQyxPQUFPLEdBQUlDLGFBQXNCLEtBQU07RUFDM0NDLE9BQU8sRUFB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Q0FBQyxDQUFDdEQsT0FBTyxDQUFDdUQsV0FBVyxDQUFDLENBQUMsRUFBRUwsR0FBRyxDQUFDSyxXQUFXLENBQUMsQ0FBQyxDQUFDLENBQUM7TUFDMUZoTCxNQUFNLENBQUM0SyxVQUFVLENBQUMsQ0FBQ0ssR0FBRyxDQUFDQyxRQUFRLENBQUMsQ0FBQztNQUNqQ2xMLE1BQU0sQ0FBQzZLLE1BQU0sQ0FBQyxDQUFDSSxHQUFHLENBQUNDLFFBQVEsQ0FBQyxDQUFDO01BQzdCbEwsTUFBTSxDQUFDNEssVUFBVSxDQUFFTyxDQUFDLENBQUMsQ0FBQ0Msc0JBQXNCLENBQUMsQ0FBQyxDQUFDO01BQy9DcEwsTUFBTSxDQUFDNEssVUFBVSxDQUFFTyxDQUFDLEdBQUdQLFVBQVUsQ0FBRVQsS0FBSyxDQUFDLENBQUNrQixtQkFBbUIsQ0FBQ2xCLEtBQUssQ0FBQztNQUNwRW5LLE1BQU0sQ0FBQzRLLFVBQVUsQ0FBRVUsQ0FBQyxHQUFHVixVQUFVLENBQUVSLE1BQU0sQ0FBQyxDQUFDaUIsbUJBQW1CLENBQUNSLE1BQU0sQ0FBRVMsQ0FBQyxDQUFDO01BQ3pFdEwsTUFBTSxDQUFDLE1BQU1xSCxJQUFJLENBQUNpQixRQUFRLENBQUMsTUFBTXJFLFFBQVEsQ0FBQ3NILGVBQWUsQ0FBQ0MsV0FBVyxJQUFJQyxVQUFVLENBQUMsQ0FBQyxDQUFDNUQsSUFBSSxDQUFDLElBQUksQ0FBQztJQUNsRztFQUNGLENBQUMsQ0FBQztFQUVGNUgsSUFBSSxDQUFDLDJEQUEyRCxFQUFFLE9BQU87SUFBRW9IO0VBQUssQ0FBQyxLQUFLO0lBQ3BGLE1BQU1sRyxNQUFNLEdBQUcsTUFBTWlDLFVBQVUsQ0FBQ2lFLElBQUksQ0FBQ2hFLE9BQU8sQ0FBQyxDQUFDLEVBQUUsS0FBSyxDQUFDO0lBQ3RELE1BQU1nRSxJQUFJLENBQUNHLElBQUksQ0FBQyxJQUFJLENBQUM7SUFDckIsTUFBTXhILE1BQU0sQ0FBQ3FILElBQUksQ0FBQ0ssU0FBUyxDQUFDLFNBQVMsRUFBRTtNQUFFbkgsSUFBSSxFQUFFO0lBQW9CLENBQUMsQ0FBQyxDQUFDLENBQUN5SCxXQUFXLENBQUMsQ0FBQztJQUNwRixNQUFNaEksTUFBTSxDQUFDcUgsSUFBSSxDQUFDbUMsT0FBTyxDQUFDLHFCQUFxQixDQUFDLENBQUMsQ0FBQ3ZCLFdBQVcsQ0FBQyxDQUFDLENBQUM7SUFDaEVqSSxNQUFNLENBQUNtQixNQUFNLENBQUNxQyxNQUFNLENBQUMsQ0FBQyxDQUFDLENBQUNxRSxJQUFJLENBQUMsQ0FBQyxDQUFDO0VBQ2pDLENBQUMsQ0FBQztBQUNKLENBQUMsQ0FBQyIsImlnbm9yZUxpc3QiOltdfQ==