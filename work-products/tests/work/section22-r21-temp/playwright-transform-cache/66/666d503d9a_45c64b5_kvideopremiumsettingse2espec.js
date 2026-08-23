// c81ba99f78ee21842feed95923bcf103341dfe38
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
    description: "Private",
    iconUrl: "/icon.png"
  },
  capabilities: {
    premium: true,
    danmaku: true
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
const standardSource = {
  id: "standard-one",
  updatedAt: 1,
  name: "Standard source",
  baseUrl: "https://standard.example",
  enabled: true,
  group: "normal",
  priority: 1
};
const premiumSource = {
  id: "premium-one",
  updatedAt: 1,
  name: "Premium source",
  baseUrl: "https://premium.example",
  enabled: true,
  group: "premium",
  priority: 1
};
const settingsDomains = ["account", "sources", "playback", "display", "sync", "data"];
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context, initiallyAuthorized = false) {
  let authorized = initiallyAuthorized;
  const documents = {
    config: {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {
          proxyMode: {
            value: "none",
            updatedAt: 1
          },
          "premium.proxyMode": {
            value: "retry",
            updatedAt: 1
          }
        },
        sources: [standardSource, premiumSource],
        subscriptions: [],
        tombstones: [{
          id: "premium-deleted-source",
          collection: "sources",
          deletedAt: 1
        }],
        history: [],
        favorites: []
      }
    },
    library: {
      kind: "library",
      version: 1,
      updatedAt: 1,
      payload: {
        history: [{
          id: "standard-watch",
          updatedAt: 1,
          mode: "standard",
          title: "Standard"
        }, {
          id: "premium:watch",
          updatedAt: 1,
          mode: "premium",
          title: "Premium"
        }],
        favorites: [{
          id: "standard-fav",
          updatedAt: 1,
          mode: "standard",
          title: "Standard"
        }, {
          id: "premium:fav",
          updatedAt: 1,
          mode: "premium",
          title: "Premium"
        }],
        fields: {},
        sources: [],
        subscriptions: [],
        tombstones: [{
          id: "premium:deleted-favorite",
          collection: "favorites",
          deletedAt: 1
        }]
      }
    }
  };
  const passwords = [];
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/config") return json(route, runtime);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "premium-account",
        profileId: "premium-account",
        username: "admin",
        name: "Admin",
        role: "super_admin",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (path === "/api/auth" && method === "POST") {
      const body = request.postDataJSON();
      passwords.push(body);
      if (body.password !== "premium-password") return json(route, {
        error: {
          code: "INVALID_PREMIUM_CREDENTIALS"
        }
      }, 401);
      authorized = true;
      return json(route, {
        valid: true
      });
    }
    if (path === "/api/premium/types") return authorized ? json(route, {
      tags: [{
        id: "recommend",
        label: "Recommend",
        value: ""
      }],
      capability: {
        profile: "paid",
        limits: {
          sources: 32,
          searchConcurrency: 8,
          maxPages: 3,
          videos: 2000,
          probeVideos: 100,
          probeConcurrency: 4,
          probeVariants: 4
        }
      }
    }) : json(route, {
      error: {
        code: "PREMIUM_REQUIRED",
        message: "Premium access is required."
      }
    }, 403);
    if (path === "/api/app-update") return json(route, {
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      status: "up-to-date"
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
    const kind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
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
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    documents,
    passwords,
    expire: () => {
      authorized = false;
    }
  };
}
async function chooseEnglish(page) {
  await page.locator('[data-settings-section="display"]').getByRole("button", {
    name: /English/
  }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
}
async function openPremiumImporter(page) {
  const sources = page.locator('[data-settings-section="premium-sources"]');
  await sources.locator(".source-heading-actions .primary-button").click();
  await page.locator(".source-modal-import").click();
  return page.locator(".import-modal");
}
async function downloadText(download) {
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
test.describe("KVideo T20 Premium settings", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("fails closed on server authorization and isolates Premium source and player changes", async ({
    page
  }) => {
    const worker = await mockWorker(page.context());
    await page.goto("./premium/settings/");
    await expect(page.getByRole("heading", {
      name: "高级模式设置"
    })).toBeVisible();
    await expect(page.locator('[data-settings-section="premium-sources"]')).toHaveCount(0);
    await expect(page.locator(".settings-anchor-nav")).toHaveCount(0);
    await expect(page.locator(".settings-domain")).toHaveCount(0);
    await page.getByLabel("Premium 密码").fill("bad");
    await page.getByRole("button", {
      name: "验证"
    }).click();
    await expect(page.getByText("Premium 验证失败。")).toBeVisible();
    await page.getByLabel("Premium 密码").fill("premium-password");
    await page.getByRole("button", {
      name: "验证"
    }).click();
    const domains = page.locator(".settings-domain-list > .settings-domain");
    await expect(domains).toHaveCount(settingsDomains.length);
    for (const [index, domain] of settingsDomains.entries()) await expect(domains.nth(index)).toHaveAttribute("data-settings-domain", domain);
    const sources = page.locator('[data-settings-section="premium-sources"]');
    await expect(sources.getByText("Premium source", {
      exact: true
    })).toBeVisible();
    await expect(sources.getByText("Standard source", {
      exact: true
    })).toHaveCount(0);
    await page.locator('[data-settings-section="display"]').getByRole("button", {
      name: /繁體中文/
    }).click();
    await expect(page.getByRole("heading", {
      name: "進階模式設定"
    })).toBeVisible();
    await chooseEnglish(page);
    const player = page.locator('[data-settings-section="player"]');
    const danmaku = page.locator('[data-settings-section="danmaku-apis"]');
    await expect(danmaku.locator(".danmaku-api-empty")).toContainText("No danmaku APIs");
    await expect(player.getByLabel("Enable danmaku")).toBeDisabled();
    await expect(player.locator(".player-danmaku-api")).toHaveCount(0);
    await danmaku.getByLabel("API name").fill("Premium API");
    await danmaku.getByLabel("API URL (https://…)").fill("https://premium-danmaku.example/api");
    await danmaku.getByRole("button", {
      name: "Add",
      exact: true
    }).click();
    await expect(player.getByLabel("Enable danmaku")).toBeDisabled();
    await danmaku.getByRole("button", {
      name: "Set as preferred Premium API"
    }).click();
    await expect(player.getByLabel("Enable danmaku")).toBeEnabled();
    await player.getByLabel("Enable danmaku").check();
    await expect.poll(() => {
      var _worker$documents$con;
      return (_worker$documents$con = worker.documents.config.payload.fields["premium.activeDanmakuApiId"]) === null || _worker$documents$con === void 0 ? void 0 : _worker$documents$con.value;
    }).toMatch(/^danmaku-/);
    await expect.poll(() => {
      var _worker$documents$con2;
      return (_worker$documents$con2 = worker.documents.config.payload.fields["premium.danmakuEnabled"]) === null || _worker$documents$con2 === void 0 ? void 0 : _worker$documents$con2.value;
    }).toBe(true);
    expect(worker.documents.config.payload.fields.activeDanmakuApiId).toBeUndefined();
    expect(worker.documents.config.payload.fields.danmakuEnabled).toBeUndefined();
    await sources.getByRole("button", {
      name: "Add source"
    }).click();
    const add = page.getByRole("dialog", {
      name: "Add Premium video source"
    });
    await add.getByLabel("Source name").fill("Premium extra");
    await add.getByLabel("API URL").fill("https://premium-extra.example/api");
    await add.getByRole("button", {
      name: "Add",
      exact: true
    }).click();
    await expect(sources.getByText("Premium extra", {
      exact: true
    })).toBeVisible();
    const importer = await openPremiumImporter(page);
    await importer.getByLabel("Paste source JSON").fill(JSON.stringify([{
      id: "premium-imported",
      name: "Premium imported",
      baseUrl: "https://premium-imported.example"
    }]));
    await importer.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await importer.getByRole("button", {
      name: "Import valid sources"
    }).click();
    await page.keyboard.press("Escape");
    await expect(sources.getByText("Premium imported", {
      exact: true
    })).toBeVisible();
    await expect.poll(() => {
      var _worker$documents$con3;
      return (_worker$documents$con3 = worker.documents.config.payload.sources.find(({
        id
      }) => id === "premium-imported")) === null || _worker$documents$con3 === void 0 ? void 0 : _worker$documents$con3.group;
    }).toBe("premium");
    await player.getByLabel("Playback proxy mode").selectOption("always");
    await expect.poll(() => {
      var _worker$documents$con4;
      return (_worker$documents$con4 = worker.documents.config.payload.fields["premium.proxyMode"]) === null || _worker$documents$con4 === void 0 ? void 0 : _worker$documents$con4.value;
    }).toBe("always");
    expect(worker.documents.config.payload.fields.proxyMode.value).toBe("none");
    const display = page.locator('[data-settings-section="display"]');
    await display.getByLabel("Search result display").selectOption("grouped");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-search-display:v1:premium-account:premium"))).toBe("grouped");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-search-display:v1:premium-account:standard"))).toBeNull();
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 1000
      });
      if (width >= 1024) await expect(page.locator(".settings-anchor-nav")).toBeVisible();else await expect(page.locator(".settings-anchor-nav")).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.setViewportSize({
      width: 1024,
      height: 1000
    });
    const undersized = await page.locator(".settings-domain-list button:visible, .settings-domain-list input:visible, .settings-domain-list select:visible, .settings-anchor-nav a:visible").evaluateAll(elements => elements.flatMap(element => {
      const rect = element.getBoundingClientRect();
      return rect.width + 0.01 < 44 || rect.height + 0.01 < 44 ? [`${element.tagName}:${rect.width}x${rect.height}`] : [];
    }));
    expect(undersized).toEqual([]);
    await page.setViewportSize({
      width: 640,
      height: 1000
    });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    const scaledOverflow = await page.evaluate(() => [...document.querySelectorAll("body *")].flatMap(element => {
      var _ref, _element$getAttribute, _element$textContent, _element$parentElemen, _element$parentElemen2;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.right > innerWidth + 0.5 ? [`${element.tagName}.${element.className}[${(_ref = (_element$getAttribute = element.getAttribute("aria-label")) !== null && _element$getAttribute !== void 0 ? _element$getAttribute : (_element$textContent = element.textContent) === null || _element$textContent === void 0 ? void 0 : _element$textContent.trim().slice(0, 32)) !== null && _ref !== void 0 ? _ref : ""}]@${(_element$parentElemen = (_element$parentElemen2 = element.parentElement) === null || _element$parentElemen2 === void 0 ? void 0 : _element$parentElemen2.className) !== null && _element$parentElemen !== void 0 ? _element$parentElemen : ""}:${rect.left.toFixed(1)}..${rect.right.toFixed(1)}>${innerWidth}`] : [];
    }));
    expect(scaledOverflow).toEqual([]);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    await page.addScriptTag({
      content: axe.source
    });
    const premiumViolations = await page.evaluate(async () => (await window.axe.run(document)).violations.filter(({
      impact
    }) => impact === "serious" || impact === "critical"));
    expect(premiumViolations).toEqual([]);
    worker.expire();
    await page.getByRole("link", {
      name: "Verify access again"
    }).click();
    await expect(page.getByLabel("Premium password")).toBeVisible();
    await expect(page.locator('[data-settings-section="premium-sources"]')).toHaveCount(0);
    await expect(page.locator('[data-settings-section="danmaku-apis"]')).toHaveCount(0);
    await expect(page.locator(".settings-anchor-nav")).toHaveCount(0);
    await expect(page.locator(".settings-domain")).toHaveCount(0);
    expect(worker.passwords).toEqual([{
      type: "premium",
      password: "bad"
    }, {
      type: "premium",
      password: "premium-password"
    }]);
  });
  test("round-trips both modes and preserves Premium data when importing a v1 standard backup", async ({
    page
  }) => {
    var _worker$documents$con7;
    await page.addInitScript(() => {
      localStorage.setItem("uxuv-search-display:v1:premium-account:standard", "grouped");
      localStorage.setItem("uxuv-search-display:v1:premium-account:premium", "normal");
      localStorage.setItem("uxuv-search-policy:v1:premium-account:standard", JSON.stringify({
        sortBy: "date-desc",
        realtimeLatency: false,
        blockedCategories: []
      }));
      localStorage.setItem("uxuv-search-policy:v1:premium-account:premium", JSON.stringify({
        sortBy: "name-asc",
        realtimeLatency: true,
        blockedCategories: ["premium-blocked"]
      }));
    });
    const worker = await mockWorker(page.context(), true);
    await page.goto("./settings/");
    await chooseEnglish(page);
    const data = page.locator('[data-settings-section="data"]');
    await data.getByRole("button", {
      name: /Export settings/
    }).click();
    const dialog = page.getByRole("dialog", {
      name: "Export all settings data"
    });
    const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", {
      name: "Download JSON"
    }).click()]);
    const full = JSON.parse(await downloadText(download));
    expect(full).toMatchObject({
      schemaVersion: 2,
      mode: "all",
      preferences: {
        standard: {
          searchDisplayMode: "grouped"
        },
        premium: {
          searchDisplayMode: "normal",
          searchPolicy: {
            sortBy: "name-asc"
          }
        }
      }
    });
    expect(full.config.sources.map(({
      id
    }) => id)).toEqual(["standard-one", "premium-one"]);
    await page.keyboard.press("Escape");
    full.config.fields.standardImported = {
      value: true,
      updatedAt: 2
    };
    full.config.fields["premium.imported"] = {
      value: true,
      updatedAt: 2
    };
    full.preferences.standard.searchDisplayMode = "normal";
    full.preferences.premium.searchDisplayMode = "grouped";
    await data.getByRole("button", {
      name: /Import settings/
    }).click();
    let importer = page.getByRole("dialog", {
      name: "Import all settings data"
    });
    await importer.getByLabel("Paste JSON").fill(JSON.stringify(full));
    await importer.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await importer.getByRole("button", {
      name: "Confirm import"
    }).click();
    await expect.poll(() => {
      var _worker$documents$con5;
      return (_worker$documents$con5 = worker.documents.config.payload.fields["premium.imported"]) === null || _worker$documents$con5 === void 0 ? void 0 : _worker$documents$con5.value;
    }).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("uxuv-search-display:v1:premium-account:standard"))).toBe("normal");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-search-display:v1:premium-account:premium"))).toBe("grouped");
    await page.keyboard.press("Escape");
    const standardOnly = {
      schemaVersion: 1,
      product: "UXUVideo",
      mode: "standard",
      exportedAt: new Date().toISOString(),
      included: {
        searchHistory: true,
        watchHistory: true
      },
      config: {
        fields: {
          v1Imported: {
            value: true,
            updatedAt: 3
          }
        },
        sources: [standardSource],
        subscriptions: [],
        tombstones: []
      },
      library: {
        history: [{
          id: "v1-watch",
          updatedAt: 3,
          mode: "standard"
        }],
        favorites: [{
          id: "v1-fav",
          updatedAt: 3,
          mode: "standard"
        }],
        tombstones: []
      },
      preferences: {
        searchDisplayMode: "grouped",
        searchPolicy: {
          sortBy: "default",
          realtimeLatency: false,
          blockedCategories: []
        },
        searchHistory: [],
        homeTags: {
          movie: [],
          tv: []
        }
      }
    };
    await data.getByRole("button", {
      name: /Import settings/
    }).click();
    importer = page.getByRole("dialog", {
      name: "Import all settings data"
    });
    await importer.getByLabel("Paste JSON").fill(JSON.stringify(standardOnly));
    await importer.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await importer.getByRole("button", {
      name: "Confirm import"
    }).click();
    await expect.poll(() => {
      var _worker$documents$con6;
      return (_worker$documents$con6 = worker.documents.config.payload.fields.v1Imported) === null || _worker$documents$con6 === void 0 ? void 0 : _worker$documents$con6.value;
    }).toBe(true);
    expect((_worker$documents$con7 = worker.documents.config.payload.fields["premium.imported"]) === null || _worker$documents$con7 === void 0 ? void 0 : _worker$documents$con7.value).toBe(true);
    expect(worker.documents.config.payload.sources.some(({
      id
    }) => id === "premium-one")).toBe(true);
    expect(worker.documents.library.payload.favorites.some(({
      id
    }) => id === "premium:fav")).toBe(true);
    expect(worker.documents.config.payload.tombstones.some(({
      id
    }) => id === "premium-deleted-source")).toBe(true);
    expect(worker.documents.library.payload.tombstones.some(({
      id
    }) => id === "premium:deleted-favorite")).toBe(true);
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.addScriptTag({
      content: axe.source
    });
    const violations = await page.evaluate(async () => (await window.axe.run(document)).violations.filter(({
      impact
    }) => impact === "serious" || impact === "critical"));
    expect(violations).toEqual([]);
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwicnVudGltZSIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsInN0YW5kYXJkU291cmNlIiwiaWQiLCJ1cGRhdGVkQXQiLCJiYXNlVXJsIiwiZ3JvdXAiLCJwcmlvcml0eSIsInByZW1pdW1Tb3VyY2UiLCJzZXR0aW5nc0RvbWFpbnMiLCJqc29uIiwicm91dGUiLCJib2R5Iiwic3RhdHVzIiwiZnVsZmlsbCIsImNvbnRlbnRUeXBlIiwiSlNPTiIsInN0cmluZ2lmeSIsIm1vY2tXb3JrZXIiLCJjb250ZXh0IiwiaW5pdGlhbGx5QXV0aG9yaXplZCIsImF1dGhvcml6ZWQiLCJkb2N1bWVudHMiLCJjb25maWciLCJraW5kIiwidmVyc2lvbiIsInBheWxvYWQiLCJmaWVsZHMiLCJwcm94eU1vZGUiLCJ2YWx1ZSIsInNvdXJjZXMiLCJzdWJzY3JpcHRpb25zIiwidG9tYnN0b25lcyIsImNvbGxlY3Rpb24iLCJkZWxldGVkQXQiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwibGlicmFyeSIsIm1vZGUiLCJwYXNzd29yZHMiLCJyZXF1ZXN0IiwicGF0aCIsIlVSTCIsInVybCIsInBhdGhuYW1lIiwibWV0aG9kIiwic2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwicm9sZSIsImN1c3RvbVBlcm1pc3Npb25zIiwicG9zdERhdGFKU09OIiwicHVzaCIsInBhc3N3b3JkIiwiZXJyb3IiLCJjb2RlIiwidmFsaWQiLCJ0YWdzIiwibGFiZWwiLCJjYXBhYmlsaXR5IiwicHJvZmlsZSIsImxpbWl0cyIsInNlYXJjaENvbmN1cnJlbmN5IiwibWF4UGFnZXMiLCJ2aWRlb3MiLCJwcm9iZVZpZGVvcyIsInByb2JlQ29uY3VycmVuY3kiLCJwcm9iZVZhcmlhbnRzIiwibWVzc2FnZSIsImN1cnJlbnRWZXJzaW9uIiwibGF0ZXN0VmVyc2lvbiIsImxvZ2luTW9kZSIsIm1hbmFnZWQiLCJhY2NvdW50cyIsInRvdGFsQ291bnQiLCJkYXRhIiwiY29uZmlndXJlZCIsIm1pc3NpbmciLCJEYXRlIiwibm93IiwiZXhwaXJlIiwiY2hvb3NlRW5nbGlzaCIsInBhZ2UiLCJsb2NhdG9yIiwiZ2V0QnlSb2xlIiwiY2xpY2siLCJ0b0hhdmVBdHRyaWJ1dGUiLCJvcGVuUHJlbWl1bUltcG9ydGVyIiwiZG93bmxvYWRUZXh0IiwiZG93bmxvYWQiLCJzdHJlYW0iLCJjcmVhdGVSZWFkU3RyZWFtIiwiY2h1bmtzIiwiY2h1bmsiLCJCdWZmZXIiLCJpc0J1ZmZlciIsImZyb20iLCJjb25jYXQiLCJ0b1N0cmluZyIsImRlc2NyaWJlIiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsImNvbG9yU2NoZW1lIiwiZ290byIsInRvQmVWaXNpYmxlIiwidG9IYXZlQ291bnQiLCJnZXRCeUxhYmVsIiwiZmlsbCIsImdldEJ5VGV4dCIsImRvbWFpbnMiLCJsZW5ndGgiLCJpbmRleCIsImRvbWFpbiIsImVudHJpZXMiLCJudGgiLCJleGFjdCIsInBsYXllciIsInRvQ29udGFpblRleHQiLCJ0b0JlRGlzYWJsZWQiLCJ0b0JlRW5hYmxlZCIsImNoZWNrIiwicG9sbCIsIl93b3JrZXIkZG9jdW1lbnRzJGNvbiIsInRvTWF0Y2giLCJfd29ya2VyJGRvY3VtZW50cyRjb24yIiwidG9CZSIsImFjdGl2ZURhbm1ha3VBcGlJZCIsInRvQmVVbmRlZmluZWQiLCJkYW5tYWt1RW5hYmxlZCIsImFkZCIsImltcG9ydGVyIiwia2V5Ym9hcmQiLCJwcmVzcyIsIl93b3JrZXIkZG9jdW1lbnRzJGNvbjMiLCJmaW5kIiwic2VsZWN0T3B0aW9uIiwiX3dvcmtlciRkb2N1bWVudHMkY29uNCIsImRpc3BsYXkiLCJldmFsdWF0ZSIsImxvY2FsU3RvcmFnZSIsImdldEl0ZW0iLCJ0b0JlTnVsbCIsIndpZHRoIiwic2V0Vmlld3BvcnRTaXplIiwiaGVpZ2h0IiwidG9CZUhpZGRlbiIsImRvY3VtZW50IiwiZG9jdW1lbnRFbGVtZW50Iiwic2Nyb2xsV2lkdGgiLCJpbm5lcldpZHRoIiwidW5kZXJzaXplZCIsImV2YWx1YXRlQWxsIiwiZWxlbWVudHMiLCJmbGF0TWFwIiwiZWxlbWVudCIsInJlY3QiLCJnZXRCb3VuZGluZ0NsaWVudFJlY3QiLCJ0YWdOYW1lIiwidG9FcXVhbCIsInN0eWxlIiwiZm9udFNpemUiLCJzY2FsZWRPdmVyZmxvdyIsInF1ZXJ5U2VsZWN0b3JBbGwiLCJfcmVmIiwiX2VsZW1lbnQkZ2V0QXR0cmlidXRlIiwiX2VsZW1lbnQkdGV4dENvbnRlbnQiLCJfZWxlbWVudCRwYXJlbnRFbGVtZW4iLCJfZWxlbWVudCRwYXJlbnRFbGVtZW4yIiwicmlnaHQiLCJjbGFzc05hbWUiLCJnZXRBdHRyaWJ1dGUiLCJ0ZXh0Q29udGVudCIsInRyaW0iLCJzbGljZSIsInBhcmVudEVsZW1lbnQiLCJsZWZ0IiwidG9GaXhlZCIsImFkZFNjcmlwdFRhZyIsImNvbnRlbnQiLCJzb3VyY2UiLCJwcmVtaXVtVmlvbGF0aW9ucyIsIndpbmRvdyIsInJ1biIsInZpb2xhdGlvbnMiLCJmaWx0ZXIiLCJpbXBhY3QiLCJ0eXBlIiwiX3dvcmtlciRkb2N1bWVudHMkY29uNyIsImFkZEluaXRTY3JpcHQiLCJzZXRJdGVtIiwic29ydEJ5IiwicmVhbHRpbWVMYXRlbmN5IiwiYmxvY2tlZENhdGVnb3JpZXMiLCJkaWFsb2ciLCJQcm9taXNlIiwiYWxsIiwid2FpdEZvckV2ZW50IiwiZnVsbCIsInBhcnNlIiwidG9NYXRjaE9iamVjdCIsInNjaGVtYVZlcnNpb24iLCJwcmVmZXJlbmNlcyIsInN0YW5kYXJkIiwic2VhcmNoRGlzcGxheU1vZGUiLCJzZWFyY2hQb2xpY3kiLCJtYXAiLCJzdGFuZGFyZEltcG9ydGVkIiwiX3dvcmtlciRkb2N1bWVudHMkY29uNSIsInN0YW5kYXJkT25seSIsInByb2R1Y3QiLCJleHBvcnRlZEF0IiwidG9JU09TdHJpbmciLCJpbmNsdWRlZCIsInNlYXJjaEhpc3RvcnkiLCJ3YXRjaEhpc3RvcnkiLCJ2MUltcG9ydGVkIiwiaG9tZVRhZ3MiLCJtb3ZpZSIsInR2IiwiX3dvcmtlciRkb2N1bWVudHMkY29uNiIsInNvbWUiXSwic291cmNlcyI6WyJrdmlkZW8tcHJlbWl1bS1zZXR0aW5ncy5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgQnJvd3NlckNvbnRleHQsIHR5cGUgRG93bmxvYWQsIHR5cGUgUGFnZSwgdHlwZSBSb3V0ZSB9IGZyb20gXCJAcGxheXdyaWdodC90ZXN0XCI7XG5pbXBvcnQgYXhlIGZyb20gXCJheGUtY29yZVwiO1xuXG5jb25zdCBydW50aW1lID0ge1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIxLjAuMFwiLCBwYWdlczogXCIwLjEuMlwiLCBhcGlDb250cmFjdDogMSB9LCBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZVwiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiB0cnVlIH0sIGFkS2V5d29yZHM6IFtdLFxuICB0aGlyZFBhcnR5U2NyaXB0czogeyB2aWRlb1RvZ2V0aGVyOiB7IGVuYWJsZWQ6IGZhbHNlLCBzY3JpcHRVcmw6IG51bGwsIHNldHRpbmdVcmw6IG51bGwgfSB9LCBhdXRoZW50aWNhdGVkOiB0cnVlLFxufTtcbnR5cGUgS2luZCA9IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIjtcbnR5cGUgVGVzdFJlY29yZCA9IHsgaWQ6IHN0cmluZzsgW2tleTogc3RyaW5nXTogdW5rbm93biB9O1xudHlwZSBUZXN0UGF5bG9hZCA9IHsgZmllbGRzOiBSZWNvcmQ8c3RyaW5nLCB7IHZhbHVlOiB1bmtub3duOyB1cGRhdGVkQXQ6IG51bWJlciB9Pjsgc291cmNlczogVGVzdFJlY29yZFtdOyBzdWJzY3JpcHRpb25zOiBUZXN0UmVjb3JkW107XG4gIHRvbWJzdG9uZXM6IFRlc3RSZWNvcmRbXTsgaGlzdG9yeTogVGVzdFJlY29yZFtdOyBmYXZvcml0ZXM6IFRlc3RSZWNvcmRbXSB9O1xudHlwZSBEb2N1bWVudCA9IHsga2luZDogS2luZDsgdmVyc2lvbjogbnVtYmVyOyB1cGRhdGVkQXQ6IG51bWJlcjsgcGF5bG9hZDogVGVzdFBheWxvYWQgfTtcbnR5cGUgRnVsbEV4cG9ydCA9IHsgc2NoZW1hVmVyc2lvbjogbnVtYmVyOyBtb2RlOiBzdHJpbmc7IGNvbmZpZzogeyBmaWVsZHM6IFJlY29yZDxzdHJpbmcsIHsgdmFsdWU6IHVua25vd247IHVwZGF0ZWRBdDogbnVtYmVyIH0+OyBzb3VyY2VzOiBUZXN0UmVjb3JkW10gfTtcbiAgcHJlZmVyZW5jZXM6IHsgc3RhbmRhcmQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+OyBwcmVtaXVtOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB9OyBba2V5OiBzdHJpbmddOiB1bmtub3duIH07XG5jb25zdCBzdGFuZGFyZFNvdXJjZSA9IHsgaWQ6IFwic3RhbmRhcmQtb25lXCIsIHVwZGF0ZWRBdDogMSwgbmFtZTogXCJTdGFuZGFyZCBzb3VyY2VcIiwgYmFzZVVybDogXCJodHRwczovL3N0YW5kYXJkLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSwgZ3JvdXA6IFwibm9ybWFsXCIsIHByaW9yaXR5OiAxIH07XG5jb25zdCBwcmVtaXVtU291cmNlID0geyBpZDogXCJwcmVtaXVtLW9uZVwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiUHJlbWl1bSBzb3VyY2VcIiwgYmFzZVVybDogXCJodHRwczovL3ByZW1pdW0uZXhhbXBsZVwiLCBlbmFibGVkOiB0cnVlLCBncm91cDogXCJwcmVtaXVtXCIsIHByaW9yaXR5OiAxIH07XG5jb25zdCBzZXR0aW5nc0RvbWFpbnMgPSBbXCJhY2NvdW50XCIsIFwic291cmNlc1wiLCBcInBsYXliYWNrXCIsIFwiZGlzcGxheVwiLCBcInN5bmNcIiwgXCJkYXRhXCJdIGFzIGNvbnN0O1xuXG5hc3luYyBmdW5jdGlvbiBqc29uKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7IGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7IH1cbmFzeW5jIGZ1bmN0aW9uIG1vY2tXb3JrZXIoY29udGV4dDogQnJvd3NlckNvbnRleHQsIGluaXRpYWxseUF1dGhvcml6ZWQgPSBmYWxzZSkge1xuICBsZXQgYXV0aG9yaXplZCA9IGluaXRpYWxseUF1dGhvcml6ZWQ7XG4gIGNvbnN0IGRvY3VtZW50czogUmVjb3JkPEtpbmQsIERvY3VtZW50PiA9IHtcbiAgICBjb25maWc6IHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogMSwgdXBkYXRlZEF0OiAxLCBwYXlsb2FkOiB7IGZpZWxkczoge1xuICAgICAgcHJveHlNb2RlOiB7IHZhbHVlOiBcIm5vbmVcIiwgdXBkYXRlZEF0OiAxIH0sIFwicHJlbWl1bS5wcm94eU1vZGVcIjogeyB2YWx1ZTogXCJyZXRyeVwiLCB1cGRhdGVkQXQ6IDEgfSxcbiAgICB9LCBzb3VyY2VzOiBbc3RhbmRhcmRTb3VyY2UsIHByZW1pdW1Tb3VyY2VdLCBzdWJzY3JpcHRpb25zOiBbXSxcbiAgICAgIHRvbWJzdG9uZXM6IFt7IGlkOiBcInByZW1pdW0tZGVsZXRlZC1zb3VyY2VcIiwgY29sbGVjdGlvbjogXCJzb3VyY2VzXCIsIGRlbGV0ZWRBdDogMSB9XSwgaGlzdG9yeTogW10sIGZhdm9yaXRlczogW10gfSB9LFxuICAgIGxpYnJhcnk6IHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDoge1xuICAgICAgaGlzdG9yeTogW3sgaWQ6IFwic3RhbmRhcmQtd2F0Y2hcIiwgdXBkYXRlZEF0OiAxLCBtb2RlOiBcInN0YW5kYXJkXCIsIHRpdGxlOiBcIlN0YW5kYXJkXCIgfSwgeyBpZDogXCJwcmVtaXVtOndhdGNoXCIsIHVwZGF0ZWRBdDogMSwgbW9kZTogXCJwcmVtaXVtXCIsIHRpdGxlOiBcIlByZW1pdW1cIiB9XSxcbiAgICAgIGZhdm9yaXRlczogW3sgaWQ6IFwic3RhbmRhcmQtZmF2XCIsIHVwZGF0ZWRBdDogMSwgbW9kZTogXCJzdGFuZGFyZFwiLCB0aXRsZTogXCJTdGFuZGFyZFwiIH0sIHsgaWQ6IFwicHJlbWl1bTpmYXZcIiwgdXBkYXRlZEF0OiAxLCBtb2RlOiBcInByZW1pdW1cIiwgdGl0bGU6IFwiUHJlbWl1bVwiIH1dLFxuICAgICAgZmllbGRzOiB7fSwgc291cmNlczogW10sIHN1YnNjcmlwdGlvbnM6IFtdLFxuICAgICAgdG9tYnN0b25lczogW3sgaWQ6IFwicHJlbWl1bTpkZWxldGVkLWZhdm9yaXRlXCIsIGNvbGxlY3Rpb246IFwiZmF2b3JpdGVzXCIsIGRlbGV0ZWRBdDogMSB9XSxcbiAgICB9IH0sXG4gIH07XG4gIGNvbnN0IHBhc3N3b3JkczogdW5rbm93bltdID0gW107XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdCA9IHJvdXRlLnJlcXVlc3QoKTsgY29uc3QgcGF0aCA9IG5ldyBVUkwocmVxdWVzdC51cmwoKSkucGF0aG5hbWU7IGNvbnN0IG1ldGhvZCA9IHJlcXVlc3QubWV0aG9kKCk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHJ1bnRpbWUpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb246IHsgYWNjb3VudElkOiBcInByZW1pdW0tYWNjb3VudFwiLCBwcm9maWxlSWQ6IFwicHJlbWl1bS1hY2NvdW50XCIsIHVzZXJuYW1lOiBcImFkbWluXCIsIG5hbWU6IFwiQWRtaW5cIiwgcm9sZTogXCJzdXBlcl9hZG1pblwiLCBjdXN0b21QZXJtaXNzaW9uczogW10sIG1vZGU6IFwibWFuYWdlZFwiIH0gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCk7IHBhc3N3b3Jkcy5wdXNoKGJvZHkpO1xuICAgICAgaWYgKChib2R5IGFzIHsgcGFzc3dvcmQ/OiBzdHJpbmcgfSkucGFzc3dvcmQgIT09IFwicHJlbWl1bS1wYXNzd29yZFwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIklOVkFMSURfUFJFTUlVTV9DUkVERU5USUFMU1wiIH0gfSwgNDAxKTtcbiAgICAgIGF1dGhvcml6ZWQgPSB0cnVlOyByZXR1cm4ganNvbihyb3V0ZSwgeyB2YWxpZDogdHJ1ZSB9KTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9wcmVtaXVtL3R5cGVzXCIpIHJldHVybiBhdXRob3JpemVkXG4gICAgICA/IGpzb24ocm91dGUsIHsgdGFnczogW3sgaWQ6IFwicmVjb21tZW5kXCIsIGxhYmVsOiBcIlJlY29tbWVuZFwiLCB2YWx1ZTogXCJcIiB9XSwgY2FwYWJpbGl0eTogeyBwcm9maWxlOiBcInBhaWRcIiwgbGltaXRzOiB7IHNvdXJjZXM6IDMyLCBzZWFyY2hDb25jdXJyZW5jeTogOCwgbWF4UGFnZXM6IDMsIHZpZGVvczogMjAwMCwgcHJvYmVWaWRlb3M6IDEwMCwgcHJvYmVDb25jdXJyZW5jeTogNCwgcHJvYmVWYXJpYW50czogNCB9IH0gfSlcbiAgICAgIDoganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIlBSRU1JVU1fUkVRVUlSRURcIiwgbWVzc2FnZTogXCJQcmVtaXVtIGFjY2VzcyBpcyByZXF1aXJlZC5cIiB9IH0sIDQwMyk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hcHAtdXBkYXRlXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGN1cnJlbnRWZXJzaW9uOiBcIjEuMC4wXCIsIGxhdGVzdFZlcnNpb246IFwiMS4wLjBcIiwgc3RhdHVzOiBcInVwLXRvLWRhdGVcIiB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvYWNjb3VudHNcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgbG9naW5Nb2RlOiBcIm1hbmFnZWRcIiwgbWFuYWdlZDogdHJ1ZSwgYWNjb3VudHM6IFtdLCB0b3RhbENvdW50OiAwIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYWRtaW4vdXNhZ2VcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgZGF0YTogeyBjb25maWd1cmVkOiBmYWxzZSwgbWlzc2luZzogW10sIG1lc3NhZ2U6IFwiTm90IGNvbmZpZ3VyZWRcIiB9IH0pO1xuICAgIGNvbnN0IGtpbmQ6IEtpbmQgfCBudWxsID0gcGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgPyBcImNvbmZpZ1wiIDogcGF0aCA9PT0gXCIvYXBpL3VzZXIvc3luY1wiID8gXCJsaWJyYXJ5XCIgOiBudWxsO1xuICAgIGlmIChraW5kICYmIG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGpzb24ocm91dGUsIGRvY3VtZW50c1traW5kXSk7XG4gICAgaWYgKGtpbmQgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyBwYXlsb2FkOiBUZXN0UGF5bG9hZCB9O1xuICAgICAgZG9jdW1lbnRzW2tpbmRdID0geyBraW5kLCB2ZXJzaW9uOiBkb2N1bWVudHNba2luZF0udmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSwgcGF5bG9hZDogYm9keS5wYXlsb2FkIH07XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgZG9jdW1lbnRzW2tpbmRdKTtcbiAgICB9XG4gICAgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gIH0pO1xuICByZXR1cm4geyBkb2N1bWVudHMsIHBhc3N3b3JkcywgZXhwaXJlOiAoKSA9PiB7IGF1dGhvcml6ZWQgPSBmYWxzZTsgfSB9O1xufVxuXG5hc3luYyBmdW5jdGlvbiBjaG9vc2VFbmdsaXNoKHBhZ2U6IFBhZ2UpIHtcbiAgYXdhaXQgcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGlzcGxheVwiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IC9FbmdsaXNoLyB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaHRtbFwiKSkudG9IYXZlQXR0cmlidXRlKFwibGFuZ1wiLCBcImVuXCIpO1xufVxuYXN5bmMgZnVuY3Rpb24gb3BlblByZW1pdW1JbXBvcnRlcihwYWdlOiBQYWdlKSB7XG4gIGNvbnN0IHNvdXJjZXMgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJwcmVtaXVtLXNvdXJjZXNcIl0nKTtcbiAgYXdhaXQgc291cmNlcy5sb2NhdG9yKFwiLnNvdXJjZS1oZWFkaW5nLWFjdGlvbnMgLnByaW1hcnktYnV0dG9uXCIpLmNsaWNrKCk7XG4gIGF3YWl0IHBhZ2UubG9jYXRvcihcIi5zb3VyY2UtbW9kYWwtaW1wb3J0XCIpLmNsaWNrKCk7XG4gIHJldHVybiBwYWdlLmxvY2F0b3IoXCIuaW1wb3J0LW1vZGFsXCIpO1xufVxuYXN5bmMgZnVuY3Rpb24gZG93bmxvYWRUZXh0KGRvd25sb2FkOiBEb3dubG9hZCkge1xuICBjb25zdCBzdHJlYW0gPSBhd2FpdCBkb3dubG9hZC5jcmVhdGVSZWFkU3RyZWFtKCk7IGNvbnN0IGNodW5rczogQnVmZmVyW10gPSBbXTtcbiAgZm9yIGF3YWl0IChjb25zdCBjaHVuayBvZiBzdHJlYW0pIGNodW5rcy5wdXNoKEJ1ZmZlci5pc0J1ZmZlcihjaHVuaykgPyBjaHVuayA6IEJ1ZmZlci5mcm9tKGNodW5rKSk7XG4gIHJldHVybiBCdWZmZXIuY29uY2F0KGNodW5rcykudG9TdHJpbmcoXCJ1dGY4XCIpO1xufVxuXG50ZXN0LmRlc2NyaWJlKFwiS1ZpZGVvIFQyMCBQcmVtaXVtIHNldHRpbmdzXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBsb2NhbGU6IFwiemgtQ05cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiLCBjb2xvclNjaGVtZTogXCJkYXJrXCIgfSk7XG5cbiAgdGVzdChcImZhaWxzIGNsb3NlZCBvbiBzZXJ2ZXIgYXV0aG9yaXphdGlvbiBhbmQgaXNvbGF0ZXMgUHJlbWl1bSBzb3VyY2UgYW5kIHBsYXllciBjaGFuZ2VzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vcHJlbWl1bS9zZXR0aW5ncy9cIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6auY57qn5qih5byP6K6+572uXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInByZW1pdW0tc291cmNlc1wiXScpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLnNldHRpbmdzLWFuY2hvci1uYXZcIikpLnRvSGF2ZUNvdW50KDApO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuc2V0dGluZ3MtZG9tYWluXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCJQcmVtaXVtIOWvhueggVwiKS5maWxsKFwiYmFkXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLpqozor4FcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5VGV4dChcIlByZW1pdW0g6aqM6K+B5aSx6LSl44CCXCIpKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIlByZW1pdW0g5a+G56CBXCIpLmZpbGwoXCJwcmVtaXVtLXBhc3N3b3JkXCIpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLpqozor4FcIiB9KS5jbGljaygpO1xuICAgIGNvbnN0IGRvbWFpbnMgPSBwYWdlLmxvY2F0b3IoXCIuc2V0dGluZ3MtZG9tYWluLWxpc3QgPiAuc2V0dGluZ3MtZG9tYWluXCIpO1xuICAgIGF3YWl0IGV4cGVjdChkb21haW5zKS50b0hhdmVDb3VudChzZXR0aW5nc0RvbWFpbnMubGVuZ3RoKTtcbiAgICBmb3IgKGNvbnN0IFtpbmRleCwgZG9tYWluXSBvZiBzZXR0aW5nc0RvbWFpbnMuZW50cmllcygpKSBhd2FpdCBleHBlY3QoZG9tYWlucy5udGgoaW5kZXgpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXNldHRpbmdzLWRvbWFpblwiLCBkb21haW4pO1xuICAgIGNvbnN0IHNvdXJjZXMgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJwcmVtaXVtLXNvdXJjZXNcIl0nKTtcbiAgICBhd2FpdCBleHBlY3Qoc291cmNlcy5nZXRCeVRleHQoXCJQcmVtaXVtIHNvdXJjZVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChzb3VyY2VzLmdldEJ5VGV4dChcIlN0YW5kYXJkIHNvdXJjZVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkaXNwbGF5XCJdJykuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL+e5gemrlOS4reaWhy8gfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLpgLLpmo7mqKHlvI/oqK3lrppcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBjaG9vc2VFbmdsaXNoKHBhZ2UpO1xuICAgIGNvbnN0IHBsYXllciA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInBsYXllclwiXScpO1xuICAgIGNvbnN0IGRhbm1ha3UgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkYW5tYWt1LWFwaXNcIl0nKTtcbiAgICBhd2FpdCBleHBlY3QoZGFubWFrdS5sb2NhdG9yKFwiLmRhbm1ha3UtYXBpLWVtcHR5XCIpKS50b0NvbnRhaW5UZXh0KFwiTm8gZGFubWFrdSBBUElzXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwbGF5ZXIuZ2V0QnlMYWJlbChcIkVuYWJsZSBkYW5tYWt1XCIpKS50b0JlRGlzYWJsZWQoKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyLmxvY2F0b3IoXCIucGxheWVyLWRhbm1ha3UtYXBpXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBkYW5tYWt1LmdldEJ5TGFiZWwoXCJBUEkgbmFtZVwiKS5maWxsKFwiUHJlbWl1bSBBUElcIik7XG4gICAgYXdhaXQgZGFubWFrdS5nZXRCeUxhYmVsKFwiQVBJIFVSTCAoaHR0cHM6Ly/igKYpXCIpLmZpbGwoXCJodHRwczovL3ByZW1pdW0tZGFubWFrdS5leGFtcGxlL2FwaVwiKTtcbiAgICBhd2FpdCBkYW5tYWt1LmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiQWRkXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBsYXllci5nZXRCeUxhYmVsKFwiRW5hYmxlIGRhbm1ha3VcIikpLnRvQmVEaXNhYmxlZCgpO1xuICAgIGF3YWl0IGRhbm1ha3UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJTZXQgYXMgcHJlZmVycmVkIFByZW1pdW0gQVBJXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGxheWVyLmdldEJ5TGFiZWwoXCJFbmFibGUgZGFubWFrdVwiKSkudG9CZUVuYWJsZWQoKTtcbiAgICBhd2FpdCBwbGF5ZXIuZ2V0QnlMYWJlbChcIkVuYWJsZSBkYW5tYWt1XCIpLmNoZWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5maWVsZHNbXCJwcmVtaXVtLmFjdGl2ZURhbm1ha3VBcGlJZFwiXT8udmFsdWUpLnRvTWF0Y2goL15kYW5tYWt1LS8pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQuZmllbGRzW1wicHJlbWl1bS5kYW5tYWt1RW5hYmxlZFwiXT8udmFsdWUpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KHdvcmtlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQuZmllbGRzLmFjdGl2ZURhbm1ha3VBcGlJZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgIGV4cGVjdCh3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLmZpZWxkcy5kYW5tYWt1RW5hYmxlZCkudG9CZVVuZGVmaW5lZCgpO1xuXG4gICAgYXdhaXQgc291cmNlcy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkFkZCBzb3VyY2VcIiB9KS5jbGljaygpO1xuICAgIGNvbnN0IGFkZCA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJBZGQgUHJlbWl1bSB2aWRlbyBzb3VyY2VcIiB9KTtcbiAgICBhd2FpdCBhZGQuZ2V0QnlMYWJlbChcIlNvdXJjZSBuYW1lXCIpLmZpbGwoXCJQcmVtaXVtIGV4dHJhXCIpO1xuICAgIGF3YWl0IGFkZC5nZXRCeUxhYmVsKFwiQVBJIFVSTFwiKS5maWxsKFwiaHR0cHM6Ly9wcmVtaXVtLWV4dHJhLmV4YW1wbGUvYXBpXCIpO1xuICAgIGF3YWl0IGFkZC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkFkZFwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChzb3VyY2VzLmdldEJ5VGV4dChcIlByZW1pdW0gZXh0cmFcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcblxuICAgIGNvbnN0IGltcG9ydGVyID0gYXdhaXQgb3BlblByZW1pdW1JbXBvcnRlcihwYWdlKTtcbiAgICBhd2FpdCBpbXBvcnRlci5nZXRCeUxhYmVsKFwiUGFzdGUgc291cmNlIEpTT05cIikuZmlsbChKU09OLnN0cmluZ2lmeShbeyBpZDogXCJwcmVtaXVtLWltcG9ydGVkXCIsIG5hbWU6IFwiUHJlbWl1bSBpbXBvcnRlZFwiLCBiYXNlVXJsOiBcImh0dHBzOi8vcHJlbWl1bS1pbXBvcnRlZC5leGFtcGxlXCIgfV0pKTtcbiAgICBhd2FpdCBpbXBvcnRlci5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlZhbGlkYXRlIGFuZCBwcmV2aWV3XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBpbXBvcnRlci5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkltcG9ydCB2YWxpZCBzb3VyY2VzXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChzb3VyY2VzLmdldEJ5VGV4dChcIlByZW1pdW0gaW1wb3J0ZWRcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLnNvdXJjZXMuZmluZCgoeyBpZCB9OiB7IGlkOiBzdHJpbmcgfSkgPT4gaWQgPT09IFwicHJlbWl1bS1pbXBvcnRlZFwiKT8uZ3JvdXApLnRvQmUoXCJwcmVtaXVtXCIpO1xuXG4gICAgYXdhaXQgcGxheWVyLmdldEJ5TGFiZWwoXCJQbGF5YmFjayBwcm94eSBtb2RlXCIpLnNlbGVjdE9wdGlvbihcImFsd2F5c1wiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLmZpZWxkc1tcInByZW1pdW0ucHJveHlNb2RlXCJdPy52YWx1ZSkudG9CZShcImFsd2F5c1wiKTtcbiAgICBleHBlY3Qod29ya2VyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5maWVsZHMucHJveHlNb2RlLnZhbHVlKS50b0JlKFwibm9uZVwiKTtcbiAgICBjb25zdCBkaXNwbGF5ID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGlzcGxheVwiXScpO1xuICAgIGF3YWl0IGRpc3BsYXkuZ2V0QnlMYWJlbChcIlNlYXJjaCByZXN1bHQgZGlzcGxheVwiKS5zZWxlY3RPcHRpb24oXCJncm91cGVkXCIpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5nZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTpwcmVtaXVtLWFjY291bnQ6cHJlbWl1bVwiKSkpLnRvQmUoXCJncm91cGVkXCIpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5nZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTpwcmVtaXVtLWFjY291bnQ6c3RhbmRhcmRcIikpKS50b0JlTnVsbCgpO1xuXG4gICAgZm9yIChjb25zdCB3aWR0aCBvZiBbMzIwLCA3NjgsIDEwMjQsIDE0NDBdKSB7XG4gICAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDEwMDAgfSk7XG4gICAgICBpZiAod2lkdGggPj0gMTAyNCkgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5zZXR0aW5ncy1hbmNob3ItbmF2XCIpKS50b0JlVmlzaWJsZSgpO1xuICAgICAgZWxzZSBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLnNldHRpbmdzLWFuY2hvci1uYXZcIikpLnRvQmVIaWRkZW4oKTtcbiAgICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICB9XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMTAyNCwgaGVpZ2h0OiAxMDAwIH0pO1xuICAgIGNvbnN0IHVuZGVyc2l6ZWQgPSBhd2FpdCBwYWdlLmxvY2F0b3IoXCIuc2V0dGluZ3MtZG9tYWluLWxpc3QgYnV0dG9uOnZpc2libGUsIC5zZXR0aW5ncy1kb21haW4tbGlzdCBpbnB1dDp2aXNpYmxlLCAuc2V0dGluZ3MtZG9tYWluLWxpc3Qgc2VsZWN0OnZpc2libGUsIC5zZXR0aW5ncy1hbmNob3ItbmF2IGE6dmlzaWJsZVwiKVxuICAgICAgLmV2YWx1YXRlQWxsKChlbGVtZW50cykgPT4gZWxlbWVudHMuZmxhdE1hcCgoZWxlbWVudCkgPT4ge1xuICAgICAgICBjb25zdCByZWN0ID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgICAgcmV0dXJuIHJlY3Qud2lkdGggKyAwLjAxIDwgNDQgfHwgcmVjdC5oZWlnaHQgKyAwLjAxIDwgNDQgPyBbYCR7ZWxlbWVudC50YWdOYW1lfToke3JlY3Qud2lkdGh9eCR7cmVjdC5oZWlnaHR9YF0gOiBbXTtcbiAgICAgIH0pKTtcbiAgICBleHBlY3QodW5kZXJzaXplZCkudG9FcXVhbChbXSk7XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogNjQwLCBoZWlnaHQ6IDEwMDAgfSk7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zdHlsZS5mb250U2l6ZSA9IFwiMjAwJVwiOyB9KTtcbiAgICBjb25zdCBzY2FsZWRPdmVyZmxvdyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gWy4uLmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KFwiYm9keSAqXCIpXS5mbGF0TWFwKChlbGVtZW50KSA9PiB7XG4gICAgICBjb25zdCByZWN0ID0gZWxlbWVudC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICAgIHJldHVybiByZWN0LndpZHRoID4gMCAmJiByZWN0LnJpZ2h0ID4gaW5uZXJXaWR0aCArIDAuNVxuICAgICAgICA/IFtgJHtlbGVtZW50LnRhZ05hbWV9LiR7ZWxlbWVudC5jbGFzc05hbWV9WyR7ZWxlbWVudC5nZXRBdHRyaWJ1dGUoXCJhcmlhLWxhYmVsXCIpID8/IGVsZW1lbnQudGV4dENvbnRlbnQ/LnRyaW0oKS5zbGljZSgwLCAzMikgPz8gXCJcIn1dQCR7ZWxlbWVudC5wYXJlbnRFbGVtZW50Py5jbGFzc05hbWUgPz8gXCJcIn06JHtyZWN0LmxlZnQudG9GaXhlZCgxKX0uLiR7cmVjdC5yaWdodC50b0ZpeGVkKDEpfT4ke2lubmVyV2lkdGh9YF1cbiAgICAgICAgOiBbXTtcbiAgICB9KSk7XG4gICAgZXhwZWN0KHNjYWxlZE92ZXJmbG93KS50b0VxdWFsKFtdKTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHsgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnN0eWxlLmZvbnRTaXplID0gXCJcIjsgfSk7XG4gICAgYXdhaXQgcGFnZS5hZGRTY3JpcHRUYWcoeyBjb250ZW50OiBheGUuc291cmNlIH0pO1xuICAgIGNvbnN0IHByZW1pdW1WaW9sYXRpb25zID0gYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiAoYXdhaXQgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB0eXBlb2YgaW1wb3J0KFwiYXhlLWNvcmVcIikgfSkuYXhlLnJ1bihkb2N1bWVudCkpLnZpb2xhdGlvbnNcbiAgICAgIC5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpKTtcbiAgICBleHBlY3QocHJlbWl1bVZpb2xhdGlvbnMpLnRvRXF1YWwoW10pO1xuXG4gICAgd29ya2VyLmV4cGlyZSgpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwibGlua1wiLCB7IG5hbWU6IFwiVmVyaWZ5IGFjY2VzcyBhZ2FpblwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlMYWJlbChcIlByZW1pdW0gcGFzc3dvcmRcIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInByZW1pdW0tc291cmNlc1wiXScpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGFubWFrdS1hcGlzXCJdJykpLnRvSGF2ZUNvdW50KDApO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuc2V0dGluZ3MtYW5jaG9yLW5hdlwiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5zZXR0aW5ncy1kb21haW5cIikpLnRvSGF2ZUNvdW50KDApO1xuICAgIGV4cGVjdCh3b3JrZXIucGFzc3dvcmRzKS50b0VxdWFsKFt7IHR5cGU6IFwicHJlbWl1bVwiLCBwYXNzd29yZDogXCJiYWRcIiB9LCB7IHR5cGU6IFwicHJlbWl1bVwiLCBwYXNzd29yZDogXCJwcmVtaXVtLXBhc3N3b3JkXCIgfV0pO1xuICB9KTtcblxuICB0ZXN0KFwicm91bmQtdHJpcHMgYm90aCBtb2RlcyBhbmQgcHJlc2VydmVzIFByZW1pdW0gZGF0YSB3aGVuIGltcG9ydGluZyBhIHYxIHN0YW5kYXJkIGJhY2t1cFwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBwYWdlLmFkZEluaXRTY3JpcHQoKCkgPT4ge1xuICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LXNlYXJjaC1kaXNwbGF5OnYxOnByZW1pdW0tYWNjb3VudDpzdGFuZGFyZFwiLCBcImdyb3VwZWRcIik7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtc2VhcmNoLWRpc3BsYXk6djE6cHJlbWl1bS1hY2NvdW50OnByZW1pdW1cIiwgXCJub3JtYWxcIik7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtc2VhcmNoLXBvbGljeTp2MTpwcmVtaXVtLWFjY291bnQ6c3RhbmRhcmRcIiwgSlNPTi5zdHJpbmdpZnkoeyBzb3J0Qnk6IFwiZGF0ZS1kZXNjXCIsIHJlYWx0aW1lTGF0ZW5jeTogZmFsc2UsIGJsb2NrZWRDYXRlZ29yaWVzOiBbXSB9KSk7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtc2VhcmNoLXBvbGljeTp2MTpwcmVtaXVtLWFjY291bnQ6cHJlbWl1bVwiLCBKU09OLnN0cmluZ2lmeSh7IHNvcnRCeTogXCJuYW1lLWFzY1wiLCByZWFsdGltZUxhdGVuY3k6IHRydWUsIGJsb2NrZWRDYXRlZ29yaWVzOiBbXCJwcmVtaXVtLWJsb2NrZWRcIl0gfSkpO1xuICAgIH0pO1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCksIHRydWUpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpOyBhd2FpdCBjaG9vc2VFbmdsaXNoKHBhZ2UpO1xuICAgIGNvbnN0IGRhdGEgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkYXRhXCJdJyk7XG4gICAgYXdhaXQgZGF0YS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiAvRXhwb3J0IHNldHRpbmdzLyB9KS5jbGljaygpO1xuICAgIGNvbnN0IGRpYWxvZyA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJFeHBvcnQgYWxsIHNldHRpbmdzIGRhdGFcIiB9KTtcbiAgICBjb25zdCBbZG93bmxvYWRdID0gYXdhaXQgUHJvbWlzZS5hbGwoW3BhZ2Uud2FpdEZvckV2ZW50KFwiZG93bmxvYWRcIiksIGRpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkRvd25sb2FkIEpTT05cIiB9KS5jbGljaygpXSk7XG4gICAgY29uc3QgZnVsbCA9IEpTT04ucGFyc2UoYXdhaXQgZG93bmxvYWRUZXh0KGRvd25sb2FkKSkgYXMgRnVsbEV4cG9ydDtcbiAgICBleHBlY3QoZnVsbCkudG9NYXRjaE9iamVjdCh7IHNjaGVtYVZlcnNpb246IDIsIG1vZGU6IFwiYWxsXCIsIHByZWZlcmVuY2VzOiB7XG4gICAgICBzdGFuZGFyZDogeyBzZWFyY2hEaXNwbGF5TW9kZTogXCJncm91cGVkXCIgfSwgcHJlbWl1bTogeyBzZWFyY2hEaXNwbGF5TW9kZTogXCJub3JtYWxcIiwgc2VhcmNoUG9saWN5OiB7IHNvcnRCeTogXCJuYW1lLWFzY1wiIH0gfSxcbiAgICB9IH0pO1xuICAgIGV4cGVjdChmdWxsLmNvbmZpZy5zb3VyY2VzLm1hcCgoeyBpZCB9OiB7IGlkOiBzdHJpbmcgfSkgPT4gaWQpKS50b0VxdWFsKFtcInN0YW5kYXJkLW9uZVwiLCBcInByZW1pdW0tb25lXCJdKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuXG4gICAgZnVsbC5jb25maWcuZmllbGRzLnN0YW5kYXJkSW1wb3J0ZWQgPSB7IHZhbHVlOiB0cnVlLCB1cGRhdGVkQXQ6IDIgfTtcbiAgICBmdWxsLmNvbmZpZy5maWVsZHNbXCJwcmVtaXVtLmltcG9ydGVkXCJdID0geyB2YWx1ZTogdHJ1ZSwgdXBkYXRlZEF0OiAyIH07XG4gICAgZnVsbC5wcmVmZXJlbmNlcy5zdGFuZGFyZC5zZWFyY2hEaXNwbGF5TW9kZSA9IFwibm9ybWFsXCI7XG4gICAgZnVsbC5wcmVmZXJlbmNlcy5wcmVtaXVtLnNlYXJjaERpc3BsYXlNb2RlID0gXCJncm91cGVkXCI7XG4gICAgYXdhaXQgZGF0YS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiAvSW1wb3J0IHNldHRpbmdzLyB9KS5jbGljaygpO1xuICAgIGxldCBpbXBvcnRlciA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJJbXBvcnQgYWxsIHNldHRpbmdzIGRhdGFcIiB9KTtcbiAgICBhd2FpdCBpbXBvcnRlci5nZXRCeUxhYmVsKFwiUGFzdGUgSlNPTlwiKS5maWxsKEpTT04uc3RyaW5naWZ5KGZ1bGwpKTtcbiAgICBhd2FpdCBpbXBvcnRlci5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlZhbGlkYXRlIGFuZCBwcmV2aWV3XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBpbXBvcnRlci5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkNvbmZpcm0gaW1wb3J0XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLmZpZWxkc1tcInByZW1pdW0uaW1wb3J0ZWRcIl0/LnZhbHVlKS50b0JlKHRydWUpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5nZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTpwcmVtaXVtLWFjY291bnQ6c3RhbmRhcmRcIikpKS50b0JlKFwibm9ybWFsXCIpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5nZXRJdGVtKFwidXh1di1zZWFyY2gtZGlzcGxheTp2MTpwcmVtaXVtLWFjY291bnQ6cHJlbWl1bVwiKSkpLnRvQmUoXCJncm91cGVkXCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG5cbiAgICBjb25zdCBzdGFuZGFyZE9ubHkgPSB7IHNjaGVtYVZlcnNpb246IDEsIHByb2R1Y3Q6IFwiVVhVVmlkZW9cIiwgbW9kZTogXCJzdGFuZGFyZFwiLCBleHBvcnRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICBpbmNsdWRlZDogeyBzZWFyY2hIaXN0b3J5OiB0cnVlLCB3YXRjaEhpc3Rvcnk6IHRydWUgfSxcbiAgICAgIGNvbmZpZzogeyBmaWVsZHM6IHsgdjFJbXBvcnRlZDogeyB2YWx1ZTogdHJ1ZSwgdXBkYXRlZEF0OiAzIH0gfSwgc291cmNlczogW3N0YW5kYXJkU291cmNlXSwgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH0sXG4gICAgICBsaWJyYXJ5OiB7IGhpc3Rvcnk6IFt7IGlkOiBcInYxLXdhdGNoXCIsIHVwZGF0ZWRBdDogMywgbW9kZTogXCJzdGFuZGFyZFwiIH1dLCBmYXZvcml0ZXM6IFt7IGlkOiBcInYxLWZhdlwiLCB1cGRhdGVkQXQ6IDMsIG1vZGU6IFwic3RhbmRhcmRcIiB9XSwgdG9tYnN0b25lczogW10gfSxcbiAgICAgIHByZWZlcmVuY2VzOiB7IHNlYXJjaERpc3BsYXlNb2RlOiBcImdyb3VwZWRcIiwgc2VhcmNoUG9saWN5OiB7IHNvcnRCeTogXCJkZWZhdWx0XCIsIHJlYWx0aW1lTGF0ZW5jeTogZmFsc2UsIGJsb2NrZWRDYXRlZ29yaWVzOiBbXSB9LCBzZWFyY2hIaXN0b3J5OiBbXSwgaG9tZVRhZ3M6IHsgbW92aWU6IFtdLCB0djogW10gfSB9IH07XG4gICAgYXdhaXQgZGF0YS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiAvSW1wb3J0IHNldHRpbmdzLyB9KS5jbGljaygpO1xuICAgIGltcG9ydGVyID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIkltcG9ydCBhbGwgc2V0dGluZ3MgZGF0YVwiIH0pO1xuICAgIGF3YWl0IGltcG9ydGVyLmdldEJ5TGFiZWwoXCJQYXN0ZSBKU09OXCIpLmZpbGwoSlNPTi5zdHJpbmdpZnkoc3RhbmRhcmRPbmx5KSk7XG4gICAgYXdhaXQgaW1wb3J0ZXIuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJWYWxpZGF0ZSBhbmQgcHJldmlld1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgaW1wb3J0ZXIuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJDb25maXJtIGltcG9ydFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5maWVsZHMudjFJbXBvcnRlZD8udmFsdWUpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KHdvcmtlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQuZmllbGRzW1wicHJlbWl1bS5pbXBvcnRlZFwiXT8udmFsdWUpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KHdvcmtlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQuc291cmNlcy5zb21lKCh7IGlkIH06IHsgaWQ6IHN0cmluZyB9KSA9PiBpZCA9PT0gXCJwcmVtaXVtLW9uZVwiKSkudG9CZSh0cnVlKTtcbiAgICBleHBlY3Qod29ya2VyLmRvY3VtZW50cy5saWJyYXJ5LnBheWxvYWQuZmF2b3JpdGVzLnNvbWUoKHsgaWQgfTogeyBpZDogc3RyaW5nIH0pID0+IGlkID09PSBcInByZW1pdW06ZmF2XCIpKS50b0JlKHRydWUpO1xuICAgIGV4cGVjdCh3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLnRvbWJzdG9uZXMuc29tZSgoeyBpZCB9OiB7IGlkOiBzdHJpbmcgfSkgPT4gaWQgPT09IFwicHJlbWl1bS1kZWxldGVkLXNvdXJjZVwiKSkudG9CZSh0cnVlKTtcbiAgICBleHBlY3Qod29ya2VyLmRvY3VtZW50cy5saWJyYXJ5LnBheWxvYWQudG9tYnN0b25lcy5zb21lKCh7IGlkIH06IHsgaWQ6IHN0cmluZyB9KSA9PiBpZCA9PT0gXCJwcmVtaXVtOmRlbGV0ZWQtZmF2b3JpdGVcIikpLnRvQmUodHJ1ZSk7XG5cbiAgICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHsgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aCwgaGVpZ2h0OiA5MDAgfSk7IGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTsgfVxuICAgIGF3YWl0IHBhZ2UuYWRkU2NyaXB0VGFnKHsgY29udGVudDogYXhlLnNvdXJjZSB9KTtcbiAgICBjb25zdCB2aW9sYXRpb25zID0gYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiAoYXdhaXQgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB0eXBlb2YgaW1wb3J0KFwiYXhlLWNvcmVcIikgfSkuYXhlLnJ1bihkb2N1bWVudCkpLnZpb2xhdGlvbnNcbiAgICAgIC5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpKTtcbiAgICBleHBlY3QodmlvbGF0aW9ucykudG9FcXVhbChbXSk7XG4gIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUFtRSxrQkFBa0I7QUFDMUcsT0FBT0MsR0FBRyxNQUFNLFVBQVU7QUFFMUIsTUFBTUMsT0FBTyxHQUFHO0VBQ2RDLE9BQU8sRUFBRTtJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxLQUFLLEVBQUUsT0FBTztJQUFFQyxXQUFXLEVBQUU7RUFBRSxDQUFDO0VBQUVDLElBQUksRUFBRTtJQUFFQyxJQUFJLEVBQUUsVUFBVTtJQUFFQyxLQUFLLEVBQUUsVUFBVTtJQUFFQyxXQUFXLEVBQUUsU0FBUztJQUFFQyxPQUFPLEVBQUU7RUFBWSxDQUFDO0VBQ3pKQyxZQUFZLEVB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