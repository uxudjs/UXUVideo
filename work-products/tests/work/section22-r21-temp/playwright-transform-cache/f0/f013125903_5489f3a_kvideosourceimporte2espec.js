// bf574f4f822ed5e98d64856b2e66066338a14afd
import { expect, test } from "@playwright/test";
import axe from "axe-core";
const runtimeConfig = {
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
const existingSource = {
  id: "existing",
  updatedAt: 1,
  name: "Existing source",
  baseUrl: "https://existing.example/api",
  searchPath: "/api.php/provide/vod/",
  detailPath: "/api.php/provide/vod/",
  enabled: true,
  group: "normal",
  kind: "subscription",
  priority: 1
};
const premiumSource = {
  id: "premium-sub-source",
  updatedAt: 1,
  name: "Premium subscription source",
  baseUrl: "https://premium-subscription.example/api",
  searchPath: "/api.php/provide/vod/",
  detailPath: "/api.php/provide/vod/",
  enabled: true,
  group: "premium",
  kind: "subscription",
  priority: 1
};
const premiumSubscription = {
  id: "premium-subscription",
  updatedAt: 1,
  lastUpdated: 1,
  name: "Premium subscription",
  url: "https://safe.example/premium-subscription.json",
  sourceIds: ["premium-sub-source"],
  mode: "premium"
};
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context) {
  let subscriptionReads = 0;
  let config = {
    kind: "config",
    version: 1,
    updatedAt: 1,
    payload: {
      fields: {},
      sources: [existingSource, premiumSource],
      subscriptions: [premiumSubscription],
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
  const importedUrls = [];
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/config") return json(route, runtimeConfig);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "import-user",
        profileId: "import-user",
        username: "import-user",
        name: "Import user",
        role: "viewer",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (path === "/api/user/config" && method === "GET") return json(route, config);
    if (path === "/api/user/config" && method === "POST") {
      const body = request.postDataJSON();
      config = {
        kind: "config",
        version: config.version + 1,
        updatedAt: Date.now(),
        payload: body.payload
      };
      return json(route, config);
    }
    if (path === "/api/user/sync") return json(route, library);
    if (path === "/api/source-import") {
      expect(method).toBe("POST");
      expect(request.headers()["content-type"]).toContain("application/json");
      const body = request.postDataJSON();
      importedUrls.push(body.url);
      if (body.url.includes("127.0.0.1")) return json(route, {
        error: {
          code: "UPSTREAM_URL_BLOCKED"
        }
      }, 400);
      if (body.url.includes("subscription")) {
        subscriptionReads += 1;
        if (subscriptionReads === 2) return json(route, {
          error: {
            code: "UPSTREAM_UNAVAILABLE"
          }
        }, 502);
        return json(route, {
          text: JSON.stringify([{
            id: subscriptionReads === 1 ? "sub-source" : "sub-source-next",
            name: subscriptionReads === 1 ? "Subscription source" : "Subscription source replaced",
            baseUrl: "https://subscription-media.example/api"
          }])
        });
      }
      return json(route, {
        text: JSON.stringify([{
          id: "link-source",
          name: "Link source",
          baseUrl: "https://link-media.example/api"
        }])
      });
    }
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    importedUrls,
    config: () => config
  };
}
async function openImporter(page) {
  const section = page.locator('[data-settings-section="sources"]');
  await section.locator(".source-import-button").click();
  return page.locator(".import-modal");
}
test.describe("KVideo T16 source import and subscriptions", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("previews four import paths, rejects unsafe input, manages subscriptions, and restores TV focus", async ({
    page
  }) => {
    var _worker$config$payloa3;
    const worker = await mockWorker(page.context());
    const externalFetches = [];
    page.on("request", request => {
      const target = new URL(request.url());
      if (["fetch", "xhr"].includes(request.resourceType()) && target.origin !== "http://127.0.0.1:4173") externalFetches.push(request.url());
    });
    await page.goto("./settings");
    const section = page.locator('[data-settings-section="sources"]');
    const importButton = section.locator(".source-import-button");
    let modal = await openImporter(page);
    await expect(modal.getByRole("tab", {
      name: "JSON 粘贴"
    })).toBeFocused();
    const jsonInput = modal.getByLabel("粘贴来源 JSON");
    await jsonInput.fill(JSON.stringify([{
      id: "secret-source",
      name: "Secret",
      baseUrl: "https://secret.example/api",
      token: "do-not-import"
    }]));
    await modal.getByRole("button", {
      name: "校验并预览"
    }).click();
    await expect(modal.getByRole("alert")).toContainText("已拒绝整个导入");
    await expect(section.getByText("Secret", {
      exact: true
    })).toHaveCount(0);
    await jsonInput.fill(JSON.stringify([{
      id: "existing",
      name: "Duplicate",
      baseUrl: "https://duplicate.example/api"
    }, {
      id: "json-source",
      name: "JSON source",
      baseUrl: "https://json.example/api"
    }, {
      id: "broken",
      name: "Broken",
      baseUrl: "file:///private"
    }]));
    await modal.getByRole("button", {
      name: "校验并预览"
    }).click();
    const preview = modal.locator(".import-preview");
    await expect(preview).toContainText("总计: 3");
    await expect(preview).toContainText("有效: 1");
    await expect(preview).toContainText("重复: 1");
    await expect(preview).toContainText("无效: 1");
    await preview.getByRole("button", {
      name: "导入有效来源"
    }).click();
    await expect(section.getByText("JSON source", {
      exact: true
    })).toBeVisible();
    await expect(section.getByText("Existing source", {
      exact: true
    })).toBeVisible();
    await modal.getByRole("tab", {
      name: "文件",
      exact: true
    }).click();
    await modal.getByLabel("选择 JSON 文件").setInputFiles({
      name: "sources.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify([{
        id: "file-source",
        name: "File source",
        baseUrl: "https://file.example/api"
      }]))
    });
    await expect(modal.locator(".import-preview")).toContainText("File source");
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    await expect(importButton).toBeFocused();
    await expect(section.getByText("File source", {
      exact: true
    })).toHaveCount(0);
    modal = await openImporter(page);
    await modal.getByRole("tab", {
      name: "链接",
      exact: true
    }).click();
    const linkInput = modal.getByLabel("来源链接");
    await linkInput.fill("http://127.0.0.1/private.json");
    await modal.getByRole("button", {
      name: "校验并预览"
    }).click();
    await expect(modal.getByRole("alert")).toContainText("无法安全读取");
    await linkInput.fill("https://safe.example/sources.json");
    await modal.getByRole("button", {
      name: "校验并预览"
    }).click();
    await modal.locator(".import-preview").getByRole("button", {
      name: "导入有效来源"
    }).click();
    await expect(section.getByText("Link source", {
      exact: true
    })).toBeVisible();
    await modal.getByRole("tab", {
      name: "订阅",
      exact: true
    }).click();
    await modal.getByLabel("订阅名称").fill("My subscription");
    await modal.getByLabel("订阅链接").fill("https://safe.example/subscription.json");
    await modal.getByRole("button", {
      name: "预览并添加订阅"
    }).click();
    await expect(modal.locator(".import-preview")).toContainText("Subscription source");
    await modal.locator(".import-preview").getByRole("button", {
      name: "导入有效来源"
    }).click();
    await expect(modal.getByText("My subscription", {
      exact: true
    })).toBeVisible();
    await expect(modal.getByText("Premium subscription", {
      exact: true
    })).toHaveCount(0);
    await expect(section.locator(".source-subscription-summary").getByText("My subscription", {
      exact: true
    })).toBeVisible();
    await expect(section.locator(".source-subscription-summary")).toContainText("https://safe.example/subscription.json");
    await expect(section.getByText("Subscription source", {
      exact: true
    })).toBeVisible();
    await expect(section.locator(".source-manager-row").filter({
      hasText: "Subscription source"
    }).locator(".source-kind-subscription")).toHaveCount(1);
    await expect.poll(() => {
      var _worker$config$payloa;
      return (_worker$config$payloa = worker.config().payload.subscriptions.find(({
        id
      }) => id !== "premium-subscription")) === null || _worker$config$payloa === void 0 ? void 0 : _worker$config$payloa.sourceIds;
    }).toEqual(["sub-source"]);
    const firstSubscription = worker.config().payload.subscriptions.find(({
      id
    }) => id !== "premium-subscription");
    await modal.getByRole("button", {
      name: "更新",
      exact: true
    }).click();
    await expect(modal.getByRole("alert")).toContainText("无法安全读取");
    await expect.poll(() => {
      var _worker$config$payloa2;
      return (_worker$config$payloa2 = worker.config().payload.subscriptions.find(({
        id
      }) => id === firstSubscription.id)) === null || _worker$config$payloa2 === void 0 ? void 0 : _worker$config$payloa2.lastError;
    }).toBe("request");
    expect(worker.config().payload.sources.some(({
      id
    }) => id === "sub-source")).toBe(true);
    expect((_worker$config$payloa3 = worker.config().payload.subscriptions.find(({
      id
    }) => id === firstSubscription.id)) === null || _worker$config$payloa3 === void 0 ? void 0 : _worker$config$payloa3.lastUpdated).toBe(firstSubscription.lastUpdated);
    await modal.getByRole("button", {
      name: "更新",
      exact: true
    }).click();
    await expect(modal.locator(".import-preview")).toContainText("Subscription source replaced");
    expect(worker.config().payload.sources.some(({
      id
    }) => id === "sub-source")).toBe(true);
    expect(worker.config().payload.tombstones.some(entry => entry.id === "sub-source")).toBe(false);
    await modal.locator(".import-preview").getByRole("button", {
      name: "导入有效来源"
    }).click();
    await expect(section.getByText("Subscription source replaced", {
      exact: true
    })).toBeVisible();
    await expect.poll(() => {
      var _worker$config$payloa4;
      return (_worker$config$payloa4 = worker.config().payload.subscriptions.find(({
        id
      }) => id === firstSubscription.id)) === null || _worker$config$payloa4 === void 0 ? void 0 : _worker$config$payloa4.sourceIds;
    }).toEqual(["sub-source-next"]);
    const refreshed = worker.config().payload.subscriptions.find(({
      id
    }) => id === firstSubscription.id);
    expect(refreshed.lastUpdated).toBeGreaterThan(firstSubscription.lastUpdated);
    expect(refreshed.lastError).toBeUndefined();
    expect(worker.config().payload.sources.some(({
      id
    }) => id === "sub-source")).toBe(false);
    expect(worker.config().payload.tombstones.some(entry => entry.id === "sub-source")).toBe(true);
    expect(worker.config().payload.sources.find(({
      id
    }) => id === "sub-source-next")).toMatchObject({
      kind: "subscription",
      group: "normal"
    });
    expect(worker.config().payload.sources.find(({
      id
    }) => id === "premium-sub-source")).toEqual(premiumSource);
    expect(worker.config().payload.subscriptions.find(({
      id
    }) => id === "premium-subscription")).toEqual(premiumSubscription);
    await modal.getByRole("button", {
      name: "删除 My subscription"
    }).click();
    const confirmation = modal.getByRole("alertdialog", {
      name: "删除此订阅？"
    });
    await confirmation.getByRole("button", {
      name: "删除",
      exact: true
    }).click();
    await expect(modal.getByText("尚无订阅。")).toBeVisible();
    await expect(section.getByText("Subscription source replaced", {
      exact: true
    })).toBeVisible();
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      await expect(modal).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await modal.getByRole("button", {
      name: "关闭导入窗口"
    }).focus();
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => {
      var _document$activeEleme;
      return !!((_document$activeEleme = document.activeElement) !== null && _document$activeEleme !== void 0 && _document$activeEleme.closest('[role="dialog"]'));
    })).toBe(true);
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
    await page.keyboard.press("Escape");
    const display = page.locator('[data-settings-section="display"]');
    await display.getByRole("button", {
      name: /繁體中文/
    }).click();
    modal = await openImporter(page);
    await expect(page.getByRole("dialog", {
      name: "匯入影片來源"
    })).toBeVisible();
    await page.keyboard.press("Escape");
    await display.getByRole("button", {
      name: /English/
    }).click();
    modal = await openImporter(page);
    await expect(page.getByRole("dialog", {
      name: "Import video sources"
    })).toBeVisible();
    expect(worker.importedUrls).toEqual(["http://127.0.0.1/private.json", "https://safe.example/sources.json", "https://safe.example/subscription.json", "https://safe.example/subscription.json", "https://safe.example/subscription.json"]);
    expect(externalFetches).toEqual([]);
    const saved = worker.config().payload;
    expect(saved.sources.some(({
      id
    }) => id === "existing")).toBe(true);
    expect(saved.sources.some(({
      id
    }) => id === "file-source")).toBe(false);
    expect(saved.sources.find(({
      id
    }) => id === "sub-source-next")).toMatchObject({
      kind: "subscription",
      group: "normal"
    });
    expect(saved.subscriptions).toEqual([premiumSubscription]);
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwicnVudGltZUNvbmZpZyIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsImV4aXN0aW5nU291cmNlIiwiaWQiLCJ1cGRhdGVkQXQiLCJiYXNlVXJsIiwic2VhcmNoUGF0aCIsImRldGFpbFBhdGgiLCJncm91cCIsImtpbmQiLCJwcmlvcml0eSIsInByZW1pdW1Tb3VyY2UiLCJwcmVtaXVtU3Vic2NyaXB0aW9uIiwibGFzdFVwZGF0ZWQiLCJ1cmwiLCJzb3VyY2VJZHMiLCJtb2RlIiwianNvbiIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImZ1bGZpbGwiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJtb2NrV29ya2VyIiwiY29udGV4dCIsInN1YnNjcmlwdGlvblJlYWRzIiwiY29uZmlnIiwidmVyc2lvbiIsInBheWxvYWQiLCJmaWVsZHMiLCJzb3VyY2VzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJsaWJyYXJ5IiwiaGlzdG9yeSIsImZhdm9yaXRlcyIsImltcG9ydGVkVXJscyIsInJlcXVlc3QiLCJwYXRoIiwiVVJMIiwicGF0aG5hbWUiLCJtZXRob2QiLCJzZXNzaW9uIiwiYWNjb3VudElkIiwicHJvZmlsZUlkIiwidXNlcm5hbWUiLCJyb2xlIiwiY3VzdG9tUGVybWlzc2lvbnMiLCJwb3N0RGF0YUpTT04iLCJEYXRlIiwibm93IiwidG9CZSIsImhlYWRlcnMiLCJ0b0NvbnRhaW4iLCJwdXNoIiwiaW5jbHVkZXMiLCJlcnJvciIsImNvZGUiLCJ0ZXh0Iiwib3BlbkltcG9ydGVyIiwicGFnZSIsInNlY3Rpb24iLCJsb2NhdG9yIiwiY2xpY2siLCJkZXNjcmliZSIsInVzZSIsImxvY2FsZSIsInRpbWV6b25lSWQiLCJjb2xvclNjaGVtZSIsIl93b3JrZXIkY29uZmlnJHBheWxvYTMiLCJleHRlcm5hbEZldGNoZXMiLCJvbiIsInRhcmdldCIsInJlc291cmNlVHlwZSIsIm9yaWdpbiIsImdvdG8iLCJpbXBvcnRCdXR0b24iLCJtb2RhbCIsImdldEJ5Um9sZSIsInRvQmVGb2N1c2VkIiwianNvbklucHV0IiwiZ2V0QnlMYWJlbCIsImZpbGwiLCJ0b2tlbiIsInRvQ29udGFpblRleHQiLCJnZXRCeVRleHQiLCJleGFjdCIsInRvSGF2ZUNvdW50IiwicHJldmlldyIsInRvQmVWaXNpYmxlIiwic2V0SW5wdXRGaWxlcyIsIm1pbWVUeXBlIiwiYnVmZmVyIiwiQnVmZmVyIiwiZnJvbSIsImtleWJvYXJkIiwicHJlc3MiLCJsaW5rSW5wdXQiLCJmaWx0ZXIiLCJoYXNUZXh0IiwicG9sbCIsIl93b3JrZXIkY29uZmlnJHBheWxvYSIsImZpbmQiLCJ0b0VxdWFsIiwiZmlyc3RTdWJzY3JpcHRpb24iLCJfd29ya2VyJGNvbmZpZyRwYXlsb2EyIiwibGFzdEVycm9yIiwic29tZSIsImVudHJ5IiwiX3dvcmtlciRjb25maWckcGF5bG9hNCIsInJlZnJlc2hlZCIsInRvQmVHcmVhdGVyVGhhbiIsInRvQmVVbmRlZmluZWQiLCJ0b01hdGNoT2JqZWN0IiwiY29uZmlybWF0aW9uIiwid2lkdGgiLCJzZXRWaWV3cG9ydFNpemUiLCJoZWlnaHQiLCJldmFsdWF0ZSIsImRvY3VtZW50IiwiZG9jdW1lbnRFbGVtZW50Iiwic2Nyb2xsV2lkdGgiLCJ3aW5kb3ciLCJpbm5lcldpZHRoIiwiZm9jdXMiLCJfZG9jdW1lbnQkYWN0aXZlRWxlbWUiLCJhY3RpdmVFbGVtZW50IiwiY2xvc2VzdCIsImFkZFNjcmlwdFRhZyIsImNvbnRlbnQiLCJzb3VyY2UiLCJ2aW9sYXRpb25zIiwicmVzdWx0IiwicnVuIiwicnVuT25seSIsInR5cGUiLCJ2YWx1ZXMiLCJpbXBhY3QiLCJkaXNwbGF5Iiwic2F2ZWQiXSwic291cmNlcyI6WyJrdmlkZW8tc291cmNlLWltcG9ydC5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgQnJvd3NlckNvbnRleHQsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcblxuY29uc3QgcnVudGltZUNvbmZpZyA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMS4wLjBcIiwgcGFnZXM6IFwiMC4xLjJcIiwgYXBpQ29udHJhY3Q6IDEgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlByaXZhdGUgdmlkZW9cIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogZmFsc2UgfSwgYWRLZXl3b3JkczogW10sXG4gIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuXG5jb25zdCBleGlzdGluZ1NvdXJjZSA9IHtcbiAgaWQ6IFwiZXhpc3RpbmdcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIkV4aXN0aW5nIHNvdXJjZVwiLCBiYXNlVXJsOiBcImh0dHBzOi8vZXhpc3RpbmcuZXhhbXBsZS9hcGlcIixcbiAgc2VhcmNoUGF0aDogXCIvYXBpLnBocC9wcm92aWRlL3ZvZC9cIiwgZGV0YWlsUGF0aDogXCIvYXBpLnBocC9wcm92aWRlL3ZvZC9cIiwgZW5hYmxlZDogdHJ1ZSxcbiAgZ3JvdXA6IFwibm9ybWFsXCIsIGtpbmQ6IFwic3Vic2NyaXB0aW9uXCIsIHByaW9yaXR5OiAxLFxufTtcbmNvbnN0IHByZW1pdW1Tb3VyY2UgPSB7XG4gIGlkOiBcInByZW1pdW0tc3ViLXNvdXJjZVwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiUHJlbWl1bSBzdWJzY3JpcHRpb24gc291cmNlXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9wcmVtaXVtLXN1YnNjcmlwdGlvbi5leGFtcGxlL2FwaVwiLFxuICBzZWFyY2hQYXRoOiBcIi9hcGkucGhwL3Byb3ZpZGUvdm9kL1wiLCBkZXRhaWxQYXRoOiBcIi9hcGkucGhwL3Byb3ZpZGUvdm9kL1wiLCBlbmFibGVkOiB0cnVlLFxuICBncm91cDogXCJwcmVtaXVtXCIsIGtpbmQ6IFwic3Vic2NyaXB0aW9uXCIsIHByaW9yaXR5OiAxLFxufTtcbmNvbnN0IHByZW1pdW1TdWJzY3JpcHRpb24gPSB7XG4gIGlkOiBcInByZW1pdW0tc3Vic2NyaXB0aW9uXCIsIHVwZGF0ZWRBdDogMSwgbGFzdFVwZGF0ZWQ6IDEsIG5hbWU6IFwiUHJlbWl1bSBzdWJzY3JpcHRpb25cIixcbiAgdXJsOiBcImh0dHBzOi8vc2FmZS5leGFtcGxlL3ByZW1pdW0tc3Vic2NyaXB0aW9uLmpzb25cIiwgc291cmNlSWRzOiBbXCJwcmVtaXVtLXN1Yi1zb3VyY2VcIl0sIG1vZGU6IFwicHJlbWl1bVwiLFxufTtcblxuYXN5bmMgZnVuY3Rpb24ganNvbihyb3V0ZTogUm91dGUsIGJvZHk6IHVua25vd24sIHN0YXR1cyA9IDIwMCkge1xuICBhd2FpdCByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzLCBjb250ZW50VHlwZTogXCJhcHBsaWNhdGlvbi9qc29uXCIsIGJvZHk6IEpTT04uc3RyaW5naWZ5KGJvZHkpIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBtb2NrV29ya2VyKGNvbnRleHQ6IEJyb3dzZXJDb250ZXh0KSB7XG4gIGxldCBzdWJzY3JpcHRpb25SZWFkcyA9IDA7XG4gIGxldCBjb25maWcgPSB7IGtpbmQ6IFwiY29uZmlnXCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICBwYXlsb2FkOiB7IGZpZWxkczoge30sIHNvdXJjZXM6IFtleGlzdGluZ1NvdXJjZSwgcHJlbWl1bVNvdXJjZV0sIHN1YnNjcmlwdGlvbnM6IFtwcmVtaXVtU3Vic2NyaXB0aW9uXSwgdG9tYnN0b25lczogW10gYXMgdW5rbm93bltdIH0gfTtcbiAgY29uc3QgbGlicmFyeSA9IHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICBwYXlsb2FkOiB7IGhpc3Rvcnk6IFtdLCBmYXZvcml0ZXM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH07XG4gIGNvbnN0IGltcG9ydGVkVXJsczogc3RyaW5nW10gPSBbXTtcbiAgYXdhaXQgY29udGV4dC5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCByZXF1ZXN0ID0gcm91dGUucmVxdWVzdCgpO1xuICAgIGNvbnN0IHBhdGggPSBuZXcgVVJMKHJlcXVlc3QudXJsKCkpLnBhdGhuYW1lO1xuICAgIGNvbnN0IG1ldGhvZCA9IHJlcXVlc3QubWV0aG9kKCk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9jb25maWdcIikgcmV0dXJuIGpzb24ocm91dGUsIHJ1bnRpbWVDb25maWcpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb246IHtcbiAgICAgIGFjY291bnRJZDogXCJpbXBvcnQtdXNlclwiLCBwcm9maWxlSWQ6IFwiaW1wb3J0LXVzZXJcIiwgdXNlcm5hbWU6IFwiaW1wb3J0LXVzZXJcIiwgbmFtZTogXCJJbXBvcnQgdXNlclwiLFxuICAgICAgcm9sZTogXCJ2aWV3ZXJcIiwgY3VzdG9tUGVybWlzc2lvbnM6IFtdLCBtb2RlOiBcIm1hbmFnZWRcIixcbiAgICB9IH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIiAmJiBtZXRob2QgPT09IFwiR0VUXCIpIHJldHVybiBqc29uKHJvdXRlLCBjb25maWcpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIiAmJiBtZXRob2QgPT09IFwiUE9TVFwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcmVxdWVzdC5wb3N0RGF0YUpTT04oKSBhcyB7IHBheWxvYWQ6IHR5cGVvZiBjb25maWcucGF5bG9hZCB9O1xuICAgICAgY29uZmlnID0geyBraW5kOiBcImNvbmZpZ1wiLCB2ZXJzaW9uOiBjb25maWcudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSwgcGF5bG9hZDogYm9keS5wYXlsb2FkIH07XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgY29uZmlnKTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIGxpYnJhcnkpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvc291cmNlLWltcG9ydFwiKSB7XG4gICAgICBleHBlY3QobWV0aG9kKS50b0JlKFwiUE9TVFwiKTtcbiAgICAgIGV4cGVjdChyZXF1ZXN0LmhlYWRlcnMoKVtcImNvbnRlbnQtdHlwZVwiXSkudG9Db250YWluKFwiYXBwbGljYXRpb24vanNvblwiKTtcbiAgICAgIGNvbnN0IGJvZHkgPSByZXF1ZXN0LnBvc3REYXRhSlNPTigpIGFzIHsgdXJsOiBzdHJpbmcgfTtcbiAgICAgIGltcG9ydGVkVXJscy5wdXNoKGJvZHkudXJsKTtcbiAgICAgIGlmIChib2R5LnVybC5pbmNsdWRlcyhcIjEyNy4wLjAuMVwiKSkgcmV0dXJuIGpzb24ocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJVUFNUUkVBTV9VUkxfQkxPQ0tFRFwiIH0gfSwgNDAwKTtcbiAgICAgIGlmIChib2R5LnVybC5pbmNsdWRlcyhcInN1YnNjcmlwdGlvblwiKSkge1xuICAgICAgICBzdWJzY3JpcHRpb25SZWFkcyArPSAxO1xuICAgICAgICBpZiAoc3Vic2NyaXB0aW9uUmVhZHMgPT09IDIpIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiVVBTVFJFQU1fVU5BVkFJTEFCTEVcIiB9IH0sIDUwMik7XG4gICAgICAgIHJldHVybiBqc29uKHJvdXRlLCB7IHRleHQ6IEpTT04uc3RyaW5naWZ5KFt7XG4gICAgICAgICAgaWQ6IHN1YnNjcmlwdGlvblJlYWRzID09PSAxID8gXCJzdWItc291cmNlXCIgOiBcInN1Yi1zb3VyY2UtbmV4dFwiLFxuICAgICAgICAgIG5hbWU6IHN1YnNjcmlwdGlvblJlYWRzID09PSAxID8gXCJTdWJzY3JpcHRpb24gc291cmNlXCIgOiBcIlN1YnNjcmlwdGlvbiBzb3VyY2UgcmVwbGFjZWRcIixcbiAgICAgICAgICBiYXNlVXJsOiBcImh0dHBzOi8vc3Vic2NyaXB0aW9uLW1lZGlhLmV4YW1wbGUvYXBpXCIsXG4gICAgICAgIH1dKSB9KTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBqc29uKHJvdXRlLCB7IHRleHQ6IEpTT04uc3RyaW5naWZ5KFt7IGlkOiBcImxpbmstc291cmNlXCIsIG5hbWU6IFwiTGluayBzb3VyY2VcIiwgYmFzZVVybDogXCJodHRwczovL2xpbmstbWVkaWEuZXhhbXBsZS9hcGlcIiB9XSkgfSk7XG4gICAgfVxuICAgIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICB9KTtcbiAgcmV0dXJuIHsgaW1wb3J0ZWRVcmxzLCBjb25maWc6ICgpID0+IGNvbmZpZyB9O1xufVxuXG5hc3luYyBmdW5jdGlvbiBvcGVuSW1wb3J0ZXIocGFnZTogaW1wb3J0KFwiQHBsYXl3cmlnaHQvdGVzdFwiKS5QYWdlKSB7XG4gIGNvbnN0IHNlY3Rpb24gPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJzb3VyY2VzXCJdJyk7XG4gIGF3YWl0IHNlY3Rpb24ubG9jYXRvcihcIi5zb3VyY2UtaW1wb3J0LWJ1dHRvblwiKS5jbGljaygpO1xuICByZXR1cm4gcGFnZS5sb2NhdG9yKFwiLmltcG9ydC1tb2RhbFwiKTtcbn1cblxudGVzdC5kZXNjcmliZShcIktWaWRlbyBUMTYgc291cmNlIGltcG9ydCBhbmQgc3Vic2NyaXB0aW9uc1wiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiwgY29sb3JTY2hlbWU6IFwiZGFya1wiIH0pO1xuXG4gIHRlc3QoXCJwcmV2aWV3cyBmb3VyIGltcG9ydCBwYXRocywgcmVqZWN0cyB1bnNhZmUgaW5wdXQsIG1hbmFnZXMgc3Vic2NyaXB0aW9ucywgYW5kIHJlc3RvcmVzIFRWIGZvY3VzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGNvbnN0IGV4dGVybmFsRmV0Y2hlczogc3RyaW5nW10gPSBbXTtcbiAgICBwYWdlLm9uKFwicmVxdWVzdFwiLCAocmVxdWVzdCkgPT4ge1xuICAgICAgY29uc3QgdGFyZ2V0ID0gbmV3IFVSTChyZXF1ZXN0LnVybCgpKTtcbiAgICAgIGlmIChbXCJmZXRjaFwiLCBcInhoclwiXS5pbmNsdWRlcyhyZXF1ZXN0LnJlc291cmNlVHlwZSgpKSAmJiB0YXJnZXQub3JpZ2luICE9PSBcImh0dHA6Ly8xMjcuMC4wLjE6NDE3M1wiKSBleHRlcm5hbEZldGNoZXMucHVzaChyZXF1ZXN0LnVybCgpKTtcbiAgICB9KTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzXCIpO1xuICAgIGNvbnN0IHNlY3Rpb24gPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJzb3VyY2VzXCJdJyk7XG4gICAgY29uc3QgaW1wb3J0QnV0dG9uID0gc2VjdGlvbi5sb2NhdG9yKFwiLnNvdXJjZS1pbXBvcnQtYnV0dG9uXCIpO1xuICAgIGxldCBtb2RhbCA9IGF3YWl0IG9wZW5JbXBvcnRlcihwYWdlKTtcbiAgICBhd2FpdCBleHBlY3QobW9kYWwuZ2V0QnlSb2xlKFwidGFiXCIsIHsgbmFtZTogXCJKU09OIOeymOi0tFwiIH0pKS50b0JlRm9jdXNlZCgpO1xuXG4gICAgY29uc3QganNvbklucHV0ID0gbW9kYWwuZ2V0QnlMYWJlbChcIueymOi0tOadpea6kCBKU09OXCIpO1xuICAgIGF3YWl0IGpzb25JbnB1dC5maWxsKEpTT04uc3RyaW5naWZ5KFt7IGlkOiBcInNlY3JldC1zb3VyY2VcIiwgbmFtZTogXCJTZWNyZXRcIiwgYmFzZVVybDogXCJodHRwczovL3NlY3JldC5leGFtcGxlL2FwaVwiLCB0b2tlbjogXCJkby1ub3QtaW1wb3J0XCIgfV0pKTtcbiAgICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuagoemqjOW5tumihOiniFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KG1vZGFsLmdldEJ5Um9sZShcImFsZXJ0XCIpKS50b0NvbnRhaW5UZXh0KFwi5bey5ouS57ud5pW05Liq5a+85YWlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChzZWN0aW9uLmdldEJ5VGV4dChcIlNlY3JldFwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0hhdmVDb3VudCgwKTtcblxuICAgIGF3YWl0IGpzb25JbnB1dC5maWxsKEpTT04uc3RyaW5naWZ5KFtcbiAgICAgIHsgaWQ6IFwiZXhpc3RpbmdcIiwgbmFtZTogXCJEdXBsaWNhdGVcIiwgYmFzZVVybDogXCJodHRwczovL2R1cGxpY2F0ZS5leGFtcGxlL2FwaVwiIH0sXG4gICAgICB7IGlkOiBcImpzb24tc291cmNlXCIsIG5hbWU6IFwiSlNPTiBzb3VyY2VcIiwgYmFzZVVybDogXCJodHRwczovL2pzb24uZXhhbXBsZS9hcGlcIiB9LFxuICAgICAgeyBpZDogXCJicm9rZW5cIiwgbmFtZTogXCJCcm9rZW5cIiwgYmFzZVVybDogXCJmaWxlOi8vL3ByaXZhdGVcIiB9LFxuICAgIF0pKTtcbiAgICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuagoemqjOW5tumihOiniFwiIH0pLmNsaWNrKCk7XG4gICAgY29uc3QgcHJldmlldyA9IG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIik7XG4gICAgYXdhaXQgZXhwZWN0KHByZXZpZXcpLnRvQ29udGFpblRleHQoXCLmgLvorqE6IDNcIik7XG4gICAgYXdhaXQgZXhwZWN0KHByZXZpZXcpLnRvQ29udGFpblRleHQoXCLmnInmlYg6IDFcIik7XG4gICAgYXdhaXQgZXhwZWN0KHByZXZpZXcpLnRvQ29udGFpblRleHQoXCLph43lpI06IDFcIik7XG4gICAgYXdhaXQgZXhwZWN0KHByZXZpZXcpLnRvQ29udGFpblRleHQoXCLml6DmlYg6IDFcIik7XG4gICAgYXdhaXQgcHJldmlldy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWvvOWFpeacieaViOadpea6kFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHNlY3Rpb24uZ2V0QnlUZXh0KFwiSlNPTiBzb3VyY2VcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3Qoc2VjdGlvbi5nZXRCeVRleHQoXCJFeGlzdGluZyBzb3VyY2VcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcblxuICAgIGF3YWl0IG1vZGFsLmdldEJ5Um9sZShcInRhYlwiLCB7IG5hbWU6IFwi5paH5Lu2XCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgbW9kYWwuZ2V0QnlMYWJlbChcIumAieaLqSBKU09OIOaWh+S7tlwiKS5zZXRJbnB1dEZpbGVzKHtcbiAgICAgIG5hbWU6IFwic291cmNlcy5qc29uXCIsIG1pbWVUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIixcbiAgICAgIGJ1ZmZlcjogQnVmZmVyLmZyb20oSlNPTi5zdHJpbmdpZnkoW3sgaWQ6IFwiZmlsZS1zb3VyY2VcIiwgbmFtZTogXCJGaWxlIHNvdXJjZVwiLCBiYXNlVXJsOiBcImh0dHBzOi8vZmlsZS5leGFtcGxlL2FwaVwiIH1dKSksXG4gICAgfSk7XG4gICAgYXdhaXQgZXhwZWN0KG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIikpLnRvQ29udGFpblRleHQoXCJGaWxlIHNvdXJjZVwiKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChtb2RhbCkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KGltcG9ydEJ1dHRvbikudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBleHBlY3Qoc2VjdGlvbi5nZXRCeVRleHQoXCJGaWxlIHNvdXJjZVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0hhdmVDb3VudCgwKTtcblxuICAgIG1vZGFsID0gYXdhaXQgb3BlbkltcG9ydGVyKHBhZ2UpO1xuICAgIGF3YWl0IG1vZGFsLmdldEJ5Um9sZShcInRhYlwiLCB7IG5hbWU6IFwi6ZO+5o6lXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgY29uc3QgbGlua0lucHV0ID0gbW9kYWwuZ2V0QnlMYWJlbChcIuadpea6kOmTvuaOpVwiKTtcbiAgICBhd2FpdCBsaW5rSW5wdXQuZmlsbChcImh0dHA6Ly8xMjcuMC4wLjEvcHJpdmF0ZS5qc29uXCIpO1xuICAgIGF3YWl0IG1vZGFsLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5qCh6aqM5bm26aKE6KeIXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QobW9kYWwuZ2V0QnlSb2xlKFwiYWxlcnRcIikpLnRvQ29udGFpblRleHQoXCLml6Dms5Xlronlhajor7vlj5ZcIik7XG4gICAgYXdhaXQgbGlua0lucHV0LmZpbGwoXCJodHRwczovL3NhZmUuZXhhbXBsZS9zb3VyY2VzLmpzb25cIik7XG4gICAgYXdhaXQgbW9kYWwuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmoKHpqozlubbpooTop4hcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIikuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlr7zlhaXmnInmlYjmnaXmupBcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChzZWN0aW9uLmdldEJ5VGV4dChcIkxpbmsgc291cmNlXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG5cbiAgICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJ0YWJcIiwgeyBuYW1lOiBcIuiuoumYhVwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICAgIGF3YWl0IG1vZGFsLmdldEJ5TGFiZWwoXCLorqLpmIXlkI3np7BcIikuZmlsbChcIk15IHN1YnNjcmlwdGlvblwiKTtcbiAgICBhd2FpdCBtb2RhbC5nZXRCeUxhYmVsKFwi6K6i6ZiF6ZO+5o6lXCIpLmZpbGwoXCJodHRwczovL3NhZmUuZXhhbXBsZS9zdWJzY3JpcHRpb24uanNvblwiKTtcbiAgICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumihOiniOW5tua3u+WKoOiuoumYhVwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIikpLnRvQ29udGFpblRleHQoXCJTdWJzY3JpcHRpb24gc291cmNlXCIpO1xuICAgIGF3YWl0IG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIikuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlr7zlhaXmnInmlYjmnaXmupBcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChtb2RhbC5nZXRCeVRleHQoXCJNeSBzdWJzY3JpcHRpb25cIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QobW9kYWwuZ2V0QnlUZXh0KFwiUHJlbWl1bSBzdWJzY3JpcHRpb25cIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHNlY3Rpb24ubG9jYXRvcihcIi5zb3VyY2Utc3Vic2NyaXB0aW9uLXN1bW1hcnlcIikuZ2V0QnlUZXh0KFwiTXkgc3Vic2NyaXB0aW9uXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHNlY3Rpb24ubG9jYXRvcihcIi5zb3VyY2Utc3Vic2NyaXB0aW9uLXN1bW1hcnlcIikpLnRvQ29udGFpblRleHQoXCJodHRwczovL3NhZmUuZXhhbXBsZS9zdWJzY3JpcHRpb24uanNvblwiKTtcbiAgICBhd2FpdCBleHBlY3Qoc2VjdGlvbi5nZXRCeVRleHQoXCJTdWJzY3JpcHRpb24gc291cmNlXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHNlY3Rpb24ubG9jYXRvcihcIi5zb3VyY2UtbWFuYWdlci1yb3dcIikuZmlsdGVyKHsgaGFzVGV4dDogXCJTdWJzY3JpcHRpb24gc291cmNlXCIgfSlcbiAgICAgIC5sb2NhdG9yKFwiLnNvdXJjZS1raW5kLXN1YnNjcmlwdGlvblwiKSkudG9IYXZlQ291bnQoMSk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmNvbmZpZygpLnBheWxvYWQuc3Vic2NyaXB0aW9ucy5maW5kKCh7IGlkIH0pID0+IGlkICE9PSBcInByZW1pdW0tc3Vic2NyaXB0aW9uXCIpPy5zb3VyY2VJZHMpLnRvRXF1YWwoW1wic3ViLXNvdXJjZVwiXSk7XG4gICAgdHlwZSBTdWJzY3JpcHRpb25SZWNvcmQgPSB0eXBlb2YgcHJlbWl1bVN1YnNjcmlwdGlvbiAmIHsgbGFzdEVycm9yPzogc3RyaW5nIH07XG4gICAgY29uc3QgZmlyc3RTdWJzY3JpcHRpb24gPSB3b3JrZXIuY29uZmlnKCkucGF5bG9hZC5zdWJzY3JpcHRpb25zLmZpbmQoKHsgaWQgfSkgPT4gaWQgIT09IFwicHJlbWl1bS1zdWJzY3JpcHRpb25cIikgYXMgU3Vic2NyaXB0aW9uUmVjb3JkO1xuICAgIGF3YWl0IG1vZGFsLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pu05pawXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KG1vZGFsLmdldEJ5Um9sZShcImFsZXJ0XCIpKS50b0NvbnRhaW5UZXh0KFwi5peg5rOV5a6J5YWo6K+75Y+WXCIpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+ICh3b3JrZXIuY29uZmlnKCkucGF5bG9hZC5zdWJzY3JpcHRpb25zLmZpbmQoKHsgaWQgfSkgPT4gaWQgPT09IGZpcnN0U3Vic2NyaXB0aW9uLmlkKSBhcyBTdWJzY3JpcHRpb25SZWNvcmQgfCB1bmRlZmluZWQpPy5sYXN0RXJyb3IpLnRvQmUoXCJyZXF1ZXN0XCIpO1xuICAgIGV4cGVjdCh3b3JrZXIuY29uZmlnKCkucGF5bG9hZC5zb3VyY2VzLnNvbWUoKHsgaWQgfSkgPT4gaWQgPT09IFwic3ViLXNvdXJjZVwiKSkudG9CZSh0cnVlKTtcbiAgICBleHBlY3Qod29ya2VyLmNvbmZpZygpLnBheWxvYWQuc3Vic2NyaXB0aW9ucy5maW5kKCh7IGlkIH0pID0+IGlkID09PSBmaXJzdFN1YnNjcmlwdGlvbi5pZCk/Lmxhc3RVcGRhdGVkKS50b0JlKGZpcnN0U3Vic2NyaXB0aW9uLmxhc3RVcGRhdGVkKTtcblxuICAgIGF3YWl0IG1vZGFsLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pu05pawXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIikpLnRvQ29udGFpblRleHQoXCJTdWJzY3JpcHRpb24gc291cmNlIHJlcGxhY2VkXCIpO1xuICAgIGV4cGVjdCh3b3JrZXIuY29uZmlnKCkucGF5bG9hZC5zb3VyY2VzLnNvbWUoKHsgaWQgfSkgPT4gaWQgPT09IFwic3ViLXNvdXJjZVwiKSkudG9CZSh0cnVlKTtcbiAgICBleHBlY3Qod29ya2VyLmNvbmZpZygpLnBheWxvYWQudG9tYnN0b25lcy5zb21lKChlbnRyeSkgPT4gKGVudHJ5IGFzIHsgaWQ/OiBzdHJpbmcgfSkuaWQgPT09IFwic3ViLXNvdXJjZVwiKSkudG9CZShmYWxzZSk7XG4gICAgYXdhaXQgbW9kYWwubG9jYXRvcihcIi5pbXBvcnQtcHJldmlld1wiKS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWvvOWFpeacieaViOadpea6kFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHNlY3Rpb24uZ2V0QnlUZXh0KFwiU3Vic2NyaXB0aW9uIHNvdXJjZSByZXBsYWNlZFwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5jb25maWcoKS5wYXlsb2FkLnN1YnNjcmlwdGlvbnMuZmluZCgoeyBpZCB9KSA9PiBpZCA9PT0gZmlyc3RTdWJzY3JpcHRpb24uaWQpPy5zb3VyY2VJZHMpLnRvRXF1YWwoW1wic3ViLXNvdXJjZS1uZXh0XCJdKTtcbiAgICBjb25zdCByZWZyZXNoZWQgPSB3b3JrZXIuY29uZmlnKCkucGF5bG9hZC5zdWJzY3JpcHRpb25zLmZpbmQoKHsgaWQgfSkgPT4gaWQgPT09IGZpcnN0U3Vic2NyaXB0aW9uLmlkKSBhcyBTdWJzY3JpcHRpb25SZWNvcmQ7XG4gICAgZXhwZWN0KHJlZnJlc2hlZC5sYXN0VXBkYXRlZCkudG9CZUdyZWF0ZXJUaGFuKGZpcnN0U3Vic2NyaXB0aW9uLmxhc3RVcGRhdGVkKTtcbiAgICBleHBlY3QocmVmcmVzaGVkLmxhc3RFcnJvcikudG9CZVVuZGVmaW5lZCgpO1xuICAgIGV4cGVjdCh3b3JrZXIuY29uZmlnKCkucGF5bG9hZC5zb3VyY2VzLnNvbWUoKHsgaWQgfSkgPT4gaWQgPT09IFwic3ViLXNvdXJjZVwiKSkudG9CZShmYWxzZSk7XG4gICAgZXhwZWN0KHdvcmtlci5jb25maWcoKS5wYXlsb2FkLnRvbWJzdG9uZXMuc29tZSgoZW50cnkpID0+IChlbnRyeSBhcyB7IGlkPzogc3RyaW5nIH0pLmlkID09PSBcInN1Yi1zb3VyY2VcIikpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KHdvcmtlci5jb25maWcoKS5wYXlsb2FkLnNvdXJjZXMuZmluZCgoeyBpZCB9KSA9PiBpZCA9PT0gXCJzdWItc291cmNlLW5leHRcIikpLnRvTWF0Y2hPYmplY3QoeyBraW5kOiBcInN1YnNjcmlwdGlvblwiLCBncm91cDogXCJub3JtYWxcIiB9KTtcbiAgICBleHBlY3Qod29ya2VyLmNvbmZpZygpLnBheWxvYWQuc291cmNlcy5maW5kKCh7IGlkIH0pID0+IGlkID09PSBcInByZW1pdW0tc3ViLXNvdXJjZVwiKSkudG9FcXVhbChwcmVtaXVtU291cmNlKTtcbiAgICBleHBlY3Qod29ya2VyLmNvbmZpZygpLnBheWxvYWQuc3Vic2NyaXB0aW9ucy5maW5kKCh7IGlkIH0pID0+IGlkID09PSBcInByZW1pdW0tc3Vic2NyaXB0aW9uXCIpKS50b0VxdWFsKHByZW1pdW1TdWJzY3JpcHRpb24pO1xuXG4gICAgYXdhaXQgbW9kYWwuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliKDpmaQgTXkgc3Vic2NyaXB0aW9uXCIgfSkuY2xpY2soKTtcbiAgICBjb25zdCBjb25maXJtYXRpb24gPSBtb2RhbC5nZXRCeVJvbGUoXCJhbGVydGRpYWxvZ1wiLCB7IG5hbWU6IFwi5Yig6Zmk5q2k6K6i6ZiF77yfXCIgfSk7XG4gICAgYXdhaXQgY29uZmlybWF0aW9uLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Yig6ZmkXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KG1vZGFsLmdldEJ5VGV4dChcIuWwmuaXoOiuoumYheOAglwiKSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3Qoc2VjdGlvbi5nZXRCeVRleHQoXCJTdWJzY3JpcHRpb24gc291cmNlIHJlcGxhY2VkXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG5cbiAgICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHtcbiAgICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgICAgYXdhaXQgZXhwZWN0KG1vZGFsKS50b0JlVmlzaWJsZSgpO1xuICAgICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IHdpbmRvdy5pbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICB9XG4gICAgYXdhaXQgbW9kYWwuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlhbPpl63lr7zlhaXnqpflj6NcIiB9KS5mb2N1cygpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJTaGlmdCtUYWJcIik7XG4gICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gISFkb2N1bWVudC5hY3RpdmVFbGVtZW50Py5jbG9zZXN0KCdbcm9sZT1cImRpYWxvZ1wiXScpKSkudG9CZSh0cnVlKTtcblxuICAgIGF3YWl0IHBhZ2UuYWRkU2NyaXB0VGFnKHsgY29udGVudDogYXhlLnNvdXJjZSB9KTtcbiAgICBjb25zdCB2aW9sYXRpb25zID0gYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCAod2luZG93IGFzIHVua25vd24gYXMgeyBheGU6IHR5cGVvZiBpbXBvcnQoXCJheGUtY29yZVwiKSB9KS5heGUucnVuKGRvY3VtZW50LFxuICAgICAgICB7IHJ1bk9ubHk6IHsgdHlwZTogXCJ0YWdcIiwgdmFsdWVzOiBbXCJ3Y2FnMmFcIiwgXCJ3Y2FnMmFhXCIsIFwid2NhZzIxYWFcIl0gfSB9KTtcbiAgICAgIHJldHVybiByZXN1bHQudmlvbGF0aW9ucy5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpO1xuICAgIH0pO1xuICAgIGV4cGVjdCh2aW9sYXRpb25zKS50b0VxdWFsKFtdKTtcblxuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gICAgY29uc3QgZGlzcGxheSA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRpc3BsYXlcIl0nKTtcbiAgICBhd2FpdCBkaXNwbGF5LmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IC/nuYHpq5TkuK3mlocvIH0pLmNsaWNrKCk7XG4gICAgbW9kYWwgPSBhd2FpdCBvcGVuSW1wb3J0ZXIocGFnZSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCLljK/lhaXlvbHniYfkvobmupBcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuICAgIGF3YWl0IGRpc3BsYXkuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL0VuZ2xpc2gvIH0pLmNsaWNrKCk7XG4gICAgbW9kYWwgPSBhd2FpdCBvcGVuSW1wb3J0ZXIocGFnZSk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCJJbXBvcnQgdmlkZW8gc291cmNlc1wiIH0pKS50b0JlVmlzaWJsZSgpO1xuXG4gICAgZXhwZWN0KHdvcmtlci5pbXBvcnRlZFVybHMpLnRvRXF1YWwoW1xuICAgICAgXCJodHRwOi8vMTI3LjAuMC4xL3ByaXZhdGUuanNvblwiLCBcImh0dHBzOi8vc2FmZS5leGFtcGxlL3NvdXJjZXMuanNvblwiLFxuICAgICAgXCJodHRwczovL3NhZmUuZXhhbXBsZS9zdWJzY3JpcHRpb24uanNvblwiLCBcImh0dHBzOi8vc2FmZS5leGFtcGxlL3N1YnNjcmlwdGlvbi5qc29uXCIsIFwiaHR0cHM6Ly9zYWZlLmV4YW1wbGUvc3Vic2NyaXB0aW9uLmpzb25cIixcbiAgICBdKTtcbiAgICBleHBlY3QoZXh0ZXJuYWxGZXRjaGVzKS50b0VxdWFsKFtdKTtcbiAgICBjb25zdCBzYXZlZCA9IHdvcmtlci5jb25maWcoKS5wYXlsb2FkO1xuICAgIGV4cGVjdChzYXZlZC5zb3VyY2VzLnNvbWUoKHsgaWQgfSkgPT4gaWQgPT09IFwiZXhpc3RpbmdcIikpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KHNhdmVkLnNvdXJjZXMuc29tZSgoeyBpZCB9KSA9PiBpZCA9PT0gXCJmaWxlLXNvdXJjZVwiKSkudG9CZShmYWxzZSk7XG4gICAgZXhwZWN0KHNhdmVkLnNvdXJjZXMuZmluZCgoeyBpZCB9KSA9PiBpZCA9PT0gXCJzdWItc291cmNlLW5leHRcIikpLnRvTWF0Y2hPYmplY3QoeyBraW5kOiBcInN1YnNjcmlwdGlvblwiLCBncm91cDogXCJub3JtYWxcIiB9KTtcbiAgICBleHBlY3Qoc2F2ZWQuc3Vic2NyaXB0aW9ucykudG9FcXVhbChbcHJlbWl1bVN1YnNjcmlwdGlvbl0pO1xuICB9KTtcbn0pO1xuIl0sIm1hcHBpbmdzIjoiQUFBQSxTQUFTQSxNQUFNLEVBQUVDLElBQUksUUFBeUMsa0JBQWtCO0FBQ2hGLE9BQU9DLEdBQUcsTUFBTSxVQUFVO0FBRTFCLE1BQU1DLGFBQWEsR0FBRztFQUNwQkMsT0FBTyxFQUFFO0lBQUVDLE1BQU0sRUFBRSxPQUFPO0lBQUVDLEtBQUssRUFBRSxPQUFPO0lBQUVDLFdBQVcsRUFBRTtFQUFFLENBQUM7RUFDNURDLElBQUksRUFBRTtJQUFFQyxJQUFJLEVBQUUsVUFBVTtJQUFFQyxLQUFLLEVBQUUsVUFBVTtJQUFFQyxXQUFXLEVBQUUsZUFBZTtJQUFFQyxPQUFPLEVBQUU7RUFBWSxDQUFDO0VBQ2pHQyxZQUFZLEVBQUU7SUFBRUMsT0FBTyxFQUFFLElBQUk7SUFBRUMsT0FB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LENBQUMsUUFBUSxDQUFDO0lBQ25DLE1BQU0wQyxPQUFPLENBQUM1RCxTQUFTLENBQUMsUUFBUSxFQUFFO01BQUU1RixJQUFJLEVBQUU7SUFBVSxDQUFDLENBQUMsQ0FBQzZFLEtBQUssQ0FBQyxDQUFDO0lBQzlEYyxLQUFLLEdBQUcsTUFBTWxCLFlBQVksQ0FBQ0MsSUFBSSxDQUFDO0lBQ2hDLE1BQU1uRixNQUFNLENBQUNtRixJQUFJLENBQUNrQixTQUFTLENBQUMsUUFBUSxFQUFFO01BQUU1RixJQUFJLEVBQUU7SUFBdUIsQ0FBQyxDQUFDLENBQUMsQ0FBQ3VHLFdBQVcsQ0FBQyxDQUFDO0lBRXRGaEgsTUFBTSxDQUFDSyxNQUFNLENBQUNzRCxZQUFZLENBQUMsQ0FBQ21FLE9BQU8sQ0FBQyxDQUNsQywrQkFBK0IsRUFBRSxtQ0FBbUMsRUFDcEUsd0NBQXdDLEVBQUUsd0NBQXdDLEVBQUUsd0NBQXdDLENBQzdILENBQUM7SUFDRjlILE1BQU0sQ0FBQzZGLGVBQWUsQ0FBQyxDQUFDaUMsT0FBTyxDQUFDLEVBQUUsQ0FBQztJQUNuQyxNQUFNb0MsS0FBSyxHQUFHN0osTUFBTSxDQUFDNEMsTUFBTSxDQUFDLENBQUMsQ0FBQ0UsT0FBTztJQUNyQ25ELE1BQU0sQ0FBQ2tLLEtBQUssQ0FBQzdHLE9BQU8sQ0FBQzZFLElBQUksQ0FBQyxDQUFDO01BQUUxRztJQUFHLENBQUMsS0FBS0EsRUFBRSxLQUFLLFVBQVUsQ0FBQyxDQUFDLENBQUNrRCxJQUFJLENBQUMsSUFBSSxDQUFDO0lBQ3BFMUUsTUFBTSxDQUFDa0ssS0FBSyxDQUFDN0csT0FBTyxDQUFDNkUsSUFBSSxDQUFDLENBQUM7TUFBRTFHO0lBQUcsQ0FBQyxLQUFLQSxFQUFFLEtBQUssYUFBYSxDQUFDLENBQUMsQ0FBQ2tELElBQUksQ0FBQyxLQUFLLENBQUM7SUFDeEUxRSxNQUFNLENBQUNrSyxLQUFLLENBQUM3RyxPQUFPLENBQUN3RSxJQUFJLENBQUMsQ0FBQztNQUFFckc7SUFBRyxDQUFDLEtBQUtBLEVBQUUsS0FBSyxpQkFBaUIsQ0FBQyxDQUFDLENBQUNnSCxhQUFhLENBQUM7TUFBRTFHLElBQUksRUFBRSxjQUFjO01BQUVELEtBQUssRUFBRTtJQUFTLENBQUMsQ0FBQztJQUN6SDdCLE1BQU0sQ0FBQ2tLLEtBQUssQ0FBQzVHLGFBQWEsQ0FBQyxDQUFDd0UsT0FBTyxDQUFDLENBQUM3RixtQkFBbUIsQ0FBQyxDQUFDO0VBQzVELENBQUMsQ0FBQztBQUNKLENBQUMsQ0FBQyIsImlnbm9yZUxpc3QiOltdfQ==