// f375c4be8de11390cb10797bcc2dc112b2287839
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
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context) {
  let updateStatus = "update-available";
  const documents = {
    config: {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {
          rememberScrollPosition: {
            value: true,
            updatedAt: 1
          },
          videoSkipRules: {
            value: {
              "standard:source-a:movie-1": {
                introEnabled: true,
                introSeconds: 12,
                outroEnabled: false,
                outroSeconds: 0,
                updatedAt: 10
              },
              "premium:source-p:movie-9": {
                introEnabled: false,
                introSeconds: 0,
                outroEnabled: true,
                outroSeconds: 20,
                updatedAt: 11
              }
            },
            updatedAt: 11
          },
          iptvSources: {
            value: [{
              name: "retired"
            }],
            updatedAt: 1
          }
        },
        sources: [{
          id: "fixture-source",
          updatedAt: 1,
          name: "Fixture",
          baseUrl: "https://catalog.example",
          enabled: true
        }],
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
          id: "watch-1",
          updatedAt: 1,
          title: "Watch fixture",
          mode: "standard"
        }],
        favorites: [{
          id: "favorite-1",
          updatedAt: 1,
          title: "Favorite fixture",
          mode: "standard"
        }],
        tombstones: []
      }
    }
  };
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/config") return json(route, runtime);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId: "data-account",
        profileId: "data-account",
        username: "data",
        name: "Data admin",
        role: "super_admin",
        customPermissions: [],
        mode: "managed"
      }
    });
    if (path === "/api/app-update") {
      if (updateStatus === "check-failed") return json(route, {
        status: updateStatus
      }, 503);
      return json(route, {
        status: updateStatus,
        currentVersion: "0.1.2",
        latestVersion: updateStatus === "update-available" ? "0.2.0" : "0.1.2",
        checkedAt: new Date().toISOString(),
        source: {
          changelogUrl: "https://github.com/example/UXUV-Pages/blob/main/CHANGELOG.md"
        }
      });
    }
    const kind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (kind && request.method() === "GET") return json(route, documents[kind]);
    if (kind && request.method() === "POST") {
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
    setUpdateStatus: status => {
      updateStatus = status;
    }
  };
}
async function english(page) {
  const display = page.locator('[data-settings-section="display"]');
  await display.getByRole("button", {
    name: /English/
  }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
}
async function streamText(download) {
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
test.describe("KVideo T19 data and update settings", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("exports safe bytes and imports only after a complete transactional preview", async ({
    page
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("uxuv-search-display:v1:data-account:standard", "grouped");
      localStorage.setItem("uxuv-search-policy:v1:data-account:standard", JSON.stringify({
        sortBy: "date-desc",
        realtimeLatency: true,
        blockedCategories: ["blocked"]
      }));
      localStorage.setItem("uxuv-search-history:v1:data-account:standard", JSON.stringify([{
        query: "fixture",
        timestamp: 10,
        resultCount: 2
      }]));
      localStorage.setItem("uxuv-home-tags:v1:data-account:standard:movie", JSON.stringify(["热门", "电影"]));
      localStorage.setItem("uxuv-home-tags:v1:data-account:standard:tv", JSON.stringify(["热门", "剧集"]));
    });
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    await english(page);
    const data = page.locator('[data-settings-section="data"]');
    const exportButton = data.getByRole("button", {
      name: /Export settings/
    });
    await exportButton.click();
    const exportDialog = page.getByRole("dialog", {
      name: "Export all settings data"
    });
    await expect(exportDialog.getByText("Passwords, cookies, and secrets are never included.")).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent("download"), exportDialog.getByRole("button", {
      name: "Download JSON"
    }).click()]);
    const exportedText = await streamText(download);
    const exported = JSON.parse(exportedText);
    expect(exportedText).toBe(`${JSON.stringify(exported, null, 2)}\n`);
    expect(exported).toMatchObject({
      schemaVersion: 2,
      product: "UXUVideo",
      mode: "all",
      included: {
        searchHistory: true,
        watchHistory: true
      }
    });
    expect(exported).toMatchObject({
      config: {
        fields: {
          videoSkipRules: {
            value: {
              "standard:source-a:movie-1": {
                introSeconds: 12
              },
              "premium:source-p:movie-9": {
                outroSeconds: 20
              }
            }
          }
        }
      }
    });
    expect(exportedText).not.toMatch(/iptv/i);
    expect(exportedText).not.toMatch(/password|passwd|cookie|authorization|access[_-]?token|private[_-]?key/i);
    await page.keyboard.press("Escape");
    await expect(exportButton).toBeFocused();
    await expect.poll(() => {
      var _locale;
      return (_locale = worker.documents.config.payload.fields.locale) === null || _locale === void 0 ? void 0 : _locale.value;
    }).toBe("en");
    const beforeConfig = JSON.stringify(worker.documents.config.payload);
    const beforeLibrary = JSON.stringify(worker.documents.library.payload);
    const importButton = data.getByRole("button", {
      name: /Import settings/
    });
    await importButton.click();
    let importDialog = page.getByRole("dialog", {
      name: "Import all settings data"
    });
    const unsafe = JSON.stringify({
      ...exported,
      password: "fixture-secret"
    });
    await importDialog.getByLabel("Paste JSON").fill(unsafe);
    await importDialog.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await expect(importDialog.getByRole("alert")).toContainText("entire import was rejected");
    expect(JSON.stringify(worker.documents.config.payload)).toBe(beforeConfig);
    expect(JSON.stringify(worker.documents.library.payload)).toBe(beforeLibrary);
    await importDialog.getByLabel("Paste JSON").fill(JSON.stringify({
      ...exported,
      mode: "premium"
    }));
    await importDialog.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await expect(importDialog.getByRole("alert")).toContainText("Premium-mode data cannot be imported");
    await importDialog.getByLabel("Paste JSON").evaluate(node => {
      const textarea = node;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(textarea, "x".repeat(1024 * 1024 + 1));
      textarea.dispatchEvent(new Event("input", {
        bubbles: true
      }));
    });
    await importDialog.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await expect(importDialog.getByRole("alert")).toContainText("1 MiB");
    const valid = structuredClone(exported);
    valid.config.fields.importedFlag = {
      value: true,
      updatedAt: 20
    };
    valid.config.fields.iptvSources = {
      value: [{
        name: "must stay retired"
      }],
      updatedAt: 20
    };
    valid.config.fields.videoSkipRules = {
      value: {
        "standard:source-a:movie-2": {
          introEnabled: true,
          introSeconds: 18,
          outroEnabled: true,
          outroSeconds: 28,
          updatedAt: 20
        },
        "premium:source-p:movie-8": {
          introEnabled: false,
          introSeconds: 0,
          outroEnabled: true,
          outroSeconds: 25,
          updatedAt: 21
        }
      },
      updatedAt: 21
    };
    valid.library.favorites.push({
      id: "favorite-imported",
      updatedAt: 20,
      title: "Imported",
      mode: "standard"
    });
    valid.preferences.standard.searchDisplayMode = "normal";
    valid.preferences.standard.searchPolicy = {
      sortBy: "name-asc",
      realtimeLatency: false,
      blockedCategories: []
    };
    const validText = JSON.stringify(valid);
    await importDialog.getByLabel("Paste JSON").fill(validText);
    await importDialog.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await expect(importDialog.getByRole("heading", {
      name: "Import preview"
    })).toBeVisible();
    await expect(importDialog.getByText("Skipped retired fields (1): iptvSources")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(importButton).toBeFocused();
    expect(JSON.stringify(worker.documents.config.payload)).toBe(beforeConfig);
    await importButton.click();
    importDialog = page.getByRole("dialog", {
      name: "Import all settings data"
    });
    await importDialog.getByLabel("Paste JSON").fill(validText);
    await importDialog.getByRole("button", {
      name: "Validate and preview"
    }).click();
    await importDialog.getByRole("button", {
      name: "Confirm import"
    }).click();
    await expect(importDialog.getByRole("status")).toContainText("waiting to sync");
    await expect.poll(() => {
      var _importedFlag;
      return (_importedFlag = worker.documents.config.payload.fields.importedFlag) === null || _importedFlag === void 0 ? void 0 : _importedFlag.value;
    }).toBe(true);
    await expect.poll(() => {
      var _videoSkipRules;
      return (_videoSkipRules = worker.documents.config.payload.fields.videoSkipRules) === null || _videoSkipRules === void 0 ? void 0 : _videoSkipRules.value;
    }).toMatchObject({
      "standard:source-a:movie-2": {
        introSeconds: 18
      },
      "premium:source-p:movie-8": {
        outroSeconds: 25
      }
    });
    expect(worker.documents.config.payload.fields.iptvSources).toBeUndefined();
    await expect.poll(() => worker.documents.library.payload.favorites.some(({
      id
    }) => id === "favorite-imported")).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("uxuv-search-display:v1:data-account:standard"))).toBe("normal");
  });
  test("renders three update outcomes and keeps dialogs operable at TV and mobile widths", async ({
    page
  }) => {
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    await english(page);
    const updateEntry = page.getByRole("button", {
      name: "View version and updates"
    });
    await updateEntry.click();
    const version = page.getByRole("dialog", {
      name: "Version and updates"
    });
    await expect(version.getByText("Update available", {
      exact: true
    })).toBeVisible();
    worker.setUpdateStatus("up-to-date");
    await version.getByRole("button", {
      name: "Check again"
    }).click();
    await expect(version.getByText("Up to date", {
      exact: true
    })).toBeVisible();
    worker.setUpdateStatus("ahead-of-remote");
    await version.getByRole("button", {
      name: "Check again"
    }).click();
    await expect(version.getByText("Local version is newer", {
      exact: true
    })).toBeVisible();
    worker.setUpdateStatus("check-failed");
    await version.getByRole("button", {
      name: "Check again"
    }).click();
    await expect(version.getByText("Update check failed", {
      exact: true
    })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(version).toBeHidden();
    await expect(updateEntry).toBeFocused();
    const data = page.locator('[data-settings-section="data"]');
    await data.getByRole("button", {
      name: /Import settings/
    }).click();
    const dialog = page.getByRole("dialog", {
      name: "Import all settings data"
    });
    await expect(dialog.getByLabel("Paste JSON")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByLabel("Or choose a JSON file")).toBeFocused();
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      await expect(dialog).toBeVisible();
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
    await page.keyboard.press("Escape");
    await expect(data.getByRole("button", {
      name: /Import settings/
    })).toBeFocused();
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwicnVudGltZSIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsImpzb24iLCJyb3V0ZSIsImJvZHkiLCJzdGF0dXMiLCJmdWxmaWxsIiwiY29udGVudFR5cGUiLCJKU09OIiwic3RyaW5naWZ5IiwibW9ja1dvcmtlciIsImNvbnRleHQiLCJ1cGRhdGVTdGF0dXMiLCJkb2N1bWVudHMiLCJjb25maWciLCJraW5kIiwidmVyc2lvbiIsInVwZGF0ZWRBdCIsInBheWxvYWQiLCJmaWVsZHMiLCJyZW1lbWJlclNjcm9sbFBvc2l0aW9uIiwidmFsdWUiLCJ2aWRlb1NraXBSdWxlcyIsImludHJvRW5hYmxlZCIsImludHJvU2Vjb25kcyIsIm91dHJvRW5hYmxlZCIsIm91dHJvU2Vjb25kcyIsImlwdHZTb3VyY2VzIiwic291cmNlcyIsImlkIiwiYmFzZVVybCIsInN1YnNjcmlwdGlvbnMiLCJ0b21ic3RvbmVzIiwibGlicmFyeSIsImhpc3RvcnkiLCJtb2RlIiwiZmF2b3JpdGVzIiwicmVxdWVzdCIsInBhdGgiLCJVUkwiLCJ1cmwiLCJwYXRobmFtZSIsInNlc3Npb24iLCJhY2NvdW50SWQiLCJwcm9maWxlSWQiLCJ1c2VybmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsImN1cnJlbnRWZXJzaW9uIiwibGF0ZXN0VmVyc2lvbiIsImNoZWNrZWRBdCIsIkRhdGUiLCJ0b0lTT1N0cmluZyIsInNvdXJjZSIsImNoYW5nZWxvZ1VybCIsIm1ldGhvZCIsInBvc3REYXRhSlNPTiIsIm5vdyIsImVycm9yIiwiY29kZSIsInNldFVwZGF0ZVN0YXR1cyIsImVuZ2xpc2giLCJwYWdlIiwiZGlzcGxheSIsImxvY2F0b3IiLCJnZXRCeVJvbGUiLCJjbGljayIsInRvSGF2ZUF0dHJpYnV0ZSIsInN0cmVhbVRleHQiLCJkb3dubG9hZCIsInN0cmVhbSIsImNyZWF0ZVJlYWRTdHJlYW0iLCJjaHVua3MiLCJjaHVuayIsInB1c2giLCJCdWZmZXIiLCJpc0J1ZmZlciIsImZyb20iLCJjb25jYXQiLCJ0b1N0cmluZyIsImRlc2NyaWJlIiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsImNvbG9yU2NoZW1lIiwiYWRkSW5pdFNjcmlwdCIsImxvY2FsU3RvcmFnZSIsInNldEl0ZW0iLCJzb3J0QnkiLCJyZWFsdGltZUxhdGVuY3kiLCJibG9ja2VkQ2F0ZWdvcmllcyIsInF1ZXJ5IiwidGltZXN0YW1wIiwicmVzdWx0Q291bnQiLCJnb3RvIiwiZGF0YSIsImV4cG9ydEJ1dHRvbiIsImV4cG9ydERpYWxvZyIsImdldEJ5VGV4dCIsInRvQmVWaXNpYmxlIiwiUHJvbWlzZSIsImFsbCIsIndhaXRGb3JFdmVudCIsImV4cG9ydGVkVGV4dCIsImV4cG9ydGVkIiwicGFyc2UiLCJ0b0JlIiwidG9NYXRjaE9iamVjdCIsInNjaGVtYVZlcnNpb24iLCJwcm9kdWN0IiwiaW5jbHVkZWQiLCJzZWFyY2hIaXN0b3J5Iiwid2F0Y2hIaXN0b3J5Iiwibm90IiwidG9NYXRjaCIsImtleWJvYXJkIiwicHJlc3MiLCJ0b0JlRm9jdXNlZCIsInBvbGwiLCJfbG9jYWxlIiwiYmVmb3JlQ29uZmlnIiwiYmVmb3JlTGlicmFyeSIsImltcG9ydEJ1dHRvbiIsImltcG9ydERpYWxvZyIsInVuc2FmZSIsInBhc3N3b3JkIiwiZ2V0QnlMYWJlbCIsImZpbGwiLCJ0b0NvbnRhaW5UZXh0IiwiZXZhbHVhdGUiLCJub2RlIiwidGV4dGFyZWEiLCJzZXR0ZXIiLCJPYmplY3QiLCJnZXRPd25Qcm9wZXJ0eURlc2NyaXB0b3IiLCJIVE1MVGV4dEFyZWFFbGVtZW50IiwicHJvdG90eXBlIiwic2V0IiwiY2FsbCIsInJlcGVhdCIsImRpc3BhdGNoRXZlbnQiLCJFdmVudCIsImJ1YmJsZXMiLCJ2YWxpZCIsInN0cnVjdHVyZWRDbG9uZSIsImltcG9ydGVkRmxhZyIsInByZWZlcmVuY2VzIiwic3RhbmRhcmQiLCJzZWFyY2hEaXNwbGF5TW9kZSIsInNlYXJjaFBvbGljeSIsInZhbGlkVGV4dCIsIl9pbXBvcnRlZEZsYWciLCJfdmlkZW9Ta2lwUnVsZXMiLCJ0b0JlVW5kZWZpbmVkIiwic29tZSIsImdldEl0ZW0iLCJ1cGRhdGVFbnRyeSIsImV4YWN0IiwidG9CZUhpZGRlbiIsImRpYWxvZyIsIndpZHRoIiwic2V0Vmlld3BvcnRTaXplIiwiaGVpZ2h0IiwiZG9jdW1lbnQiLCJkb2N1bWVudEVsZW1lbnQiLCJzY3JvbGxXaWR0aCIsImlubmVyV2lkdGgiLCJhZGRTY3JpcHRUYWciLCJjb250ZW50IiwidmlvbGF0aW9ucyIsInJlc3VsdCIsIndpbmRvdyIsInJ1biIsInJ1bk9ubHkiLCJ0eXBlIiwidmFsdWVzIiwiZmlsdGVyIiwiaW1wYWN0IiwidG9FcXVhbCJdLCJzb3VyY2VzIjpbImt2aWRlby1kYXRhLXNldHRpbmdzLmUyZS5zcGVjLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4cGVjdCwgdGVzdCwgdHlwZSBCcm93c2VyQ29udGV4dCwgdHlwZSBSb3V0ZSB9IGZyb20gXCJAcGxheXdyaWdodC90ZXN0XCI7XG5pbXBvcnQgYXhlIGZyb20gXCJheGUtY29yZVwiO1xuXG5jb25zdCBydW50aW1lID0ge1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIxLjAuMFwiLCBwYWdlczogXCIwLjEuMlwiLCBhcGlDb250cmFjdDogMSB9LFxuICBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZSB2aWRlb1wiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiBmYWxzZSB9LCBhZEtleXdvcmRzOiBbXSxcbiAgdGhpcmRQYXJ0eVNjcmlwdHM6IHsgdmlkZW9Ub2dldGhlcjogeyBlbmFibGVkOiBmYWxzZSwgc2NyaXB0VXJsOiBudWxsLCBzZXR0aW5nVXJsOiBudWxsIH0gfSwgYXV0aGVudGljYXRlZDogdHJ1ZSxcbn07XG5cbnR5cGUgS2luZCA9IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIjtcbnR5cGUgUmVtb3RlRG9jdW1lbnQgPSB7IGtpbmQ6IEtpbmQ7IHZlcnNpb246IG51bWJlcjsgdXBkYXRlZEF0OiBudW1iZXI7IHBheWxvYWQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+IH07XG5hc3luYyBmdW5jdGlvbiBqc29uKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7XG4gIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tXb3JrZXIoY29udGV4dDogQnJvd3NlckNvbnRleHQpIHtcbiAgbGV0IHVwZGF0ZVN0YXR1czogXCJ1cGRhdGUtYXZhaWxhYmxlXCIgfCBcInVwLXRvLWRhdGVcIiB8IFwiYWhlYWQtb2YtcmVtb3RlXCIgfCBcImNoZWNrLWZhaWxlZFwiID0gXCJ1cGRhdGUtYXZhaWxhYmxlXCI7XG4gIGNvbnN0IGRvY3VtZW50czogUmVjb3JkPEtpbmQsIFJlbW90ZURvY3VtZW50PiA9IHtcbiAgICBjb25maWc6IHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogMSwgdXBkYXRlZEF0OiAxLCBwYXlsb2FkOiB7XG4gICAgICBmaWVsZHM6IHtcbiAgICAgICAgcmVtZW1iZXJTY3JvbGxQb3NpdGlvbjogeyB2YWx1ZTogdHJ1ZSwgdXBkYXRlZEF0OiAxIH0sXG4gICAgICAgIHZpZGVvU2tpcFJ1bGVzOiB7IHZhbHVlOiB7XG4gICAgICAgICAgXCJzdGFuZGFyZDpzb3VyY2UtYTptb3ZpZS0xXCI6IHsgaW50cm9FbmFibGVkOiB0cnVlLCBpbnRyb1NlY29uZHM6IDEyLCBvdXRyb0VuYWJsZWQ6IGZhbHNlLCBvdXRyb1NlY29uZHM6IDAsIHVwZGF0ZWRBdDogMTAgfSxcbiAgICAgICAgICBcInByZW1pdW06c291cmNlLXA6bW92aWUtOVwiOiB7IGludHJvRW5hYmxlZDogZmFsc2UsIGludHJvU2Vjb25kczogMCwgb3V0cm9FbmFibGVkOiB0cnVlLCBvdXRyb1NlY29uZHM6IDIwLCB1cGRhdGVkQXQ6IDExIH0sXG4gICAgICAgIH0sIHVwZGF0ZWRBdDogMTEgfSxcbiAgICAgICAgaXB0dlNvdXJjZXM6IHsgdmFsdWU6IFt7IG5hbWU6IFwicmV0aXJlZFwiIH1dLCB1cGRhdGVkQXQ6IDEgfSxcbiAgICAgIH0sXG4gICAgICBzb3VyY2VzOiBbeyBpZDogXCJmaXh0dXJlLXNvdXJjZVwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiRml4dHVyZVwiLCBiYXNlVXJsOiBcImh0dHBzOi8vY2F0YWxvZy5leGFtcGxlXCIsIGVuYWJsZWQ6IHRydWUgfV0sXG4gICAgICBzdWJzY3JpcHRpb25zOiBbXSwgdG9tYnN0b25lczogW10sXG4gICAgfSB9LFxuICAgIGxpYnJhcnk6IHsga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDoge1xuICAgICAgaGlzdG9yeTogW3sgaWQ6IFwid2F0Y2gtMVwiLCB1cGRhdGVkQXQ6IDEsIHRpdGxlOiBcIldhdGNoIGZpeHR1cmVcIiwgbW9kZTogXCJzdGFuZGFyZFwiIH1dLFxuICAgICAgZmF2b3JpdGVzOiBbeyBpZDogXCJmYXZvcml0ZS0xXCIsIHVwZGF0ZWRBdDogMSwgdGl0bGU6IFwiRmF2b3JpdGUgZml4dHVyZVwiLCBtb2RlOiBcInN0YW5kYXJkXCIgfV0sIHRvbWJzdG9uZXM6IFtdLFxuICAgIH0gfSxcbiAgfTtcbiAgYXdhaXQgY29udGV4dC5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCByZXF1ZXN0ID0gcm91dGUucmVxdWVzdCgpO1xuICAgIGNvbnN0IHBhdGggPSBuZXcgVVJMKHJlcXVlc3QudXJsKCkpLnBhdGhuYW1lO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7XG4gICAgICBhY2NvdW50SWQ6IFwiZGF0YS1hY2NvdW50XCIsIHByb2ZpbGVJZDogXCJkYXRhLWFjY291bnRcIiwgdXNlcm5hbWU6IFwiZGF0YVwiLCBuYW1lOiBcIkRhdGEgYWRtaW5cIixcbiAgICAgIHJvbGU6IFwic3VwZXJfYWRtaW5cIiwgY3VzdG9tUGVybWlzc2lvbnM6IFtdLCBtb2RlOiBcIm1hbmFnZWRcIixcbiAgICB9IH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXBwLXVwZGF0ZVwiKSB7XG4gICAgICBpZiAodXBkYXRlU3RhdHVzID09PSBcImNoZWNrLWZhaWxlZFwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBzdGF0dXM6IHVwZGF0ZVN0YXR1cyB9LCA1MDMpO1xuICAgICAgcmV0dXJuIGpzb24ocm91dGUsIHsgc3RhdHVzOiB1cGRhdGVTdGF0dXMsIGN1cnJlbnRWZXJzaW9uOiBcIjAuMS4yXCIsIGxhdGVzdFZlcnNpb246IHVwZGF0ZVN0YXR1cyA9PT0gXCJ1cGRhdGUtYXZhaWxhYmxlXCIgPyBcIjAuMi4wXCIgOiBcIjAuMS4yXCIsXG4gICAgICAgIGNoZWNrZWRBdDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLCBzb3VyY2U6IHsgY2hhbmdlbG9nVXJsOiBcImh0dHBzOi8vZ2l0aHViLmNvbS9leGFtcGxlL1VYVVYtUGFnZXMvYmxvYi9tYWluL0NIQU5HRUxPRy5tZFwiIH0gfSk7XG4gICAgfVxuICAgIGNvbnN0IGtpbmQ6IEtpbmQgfCBudWxsID0gcGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgPyBcImNvbmZpZ1wiIDogcGF0aCA9PT0gXCIvYXBpL3VzZXIvc3luY1wiID8gXCJsaWJyYXJ5XCIgOiBudWxsO1xuICAgIGlmIChraW5kICYmIHJlcXVlc3QubWV0aG9kKCkgPT09IFwiR0VUXCIpIHJldHVybiBqc29uKHJvdXRlLCBkb2N1bWVudHNba2luZF0pO1xuICAgIGlmIChraW5kICYmIHJlcXVlc3QubWV0aG9kKCkgPT09IFwiUE9TVFwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcmVxdWVzdC5wb3N0RGF0YUpTT04oKSBhcyB7IHBheWxvYWQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+IH07XG4gICAgICBkb2N1bWVudHNba2luZF0gPSB7IGtpbmQsIHZlcnNpb246IGRvY3VtZW50c1traW5kXS52ZXJzaW9uICsgMSwgdXBkYXRlZEF0OiBEYXRlLm5vdygpLCBwYXlsb2FkOiBib2R5LnBheWxvYWQgfTtcbiAgICAgIHJldHVybiBqc29uKHJvdXRlLCBkb2N1bWVudHNba2luZF0pO1xuICAgIH1cbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG4gIHJldHVybiB7IGRvY3VtZW50cywgc2V0VXBkYXRlU3RhdHVzOiAoc3RhdHVzOiB0eXBlb2YgdXBkYXRlU3RhdHVzKSA9PiB7IHVwZGF0ZVN0YXR1cyA9IHN0YXR1czsgfSB9O1xufVxuXG5hc3luYyBmdW5jdGlvbiBlbmdsaXNoKHBhZ2U6IGltcG9ydChcIkBwbGF5d3JpZ2h0L3Rlc3RcIikuUGFnZSkge1xuICBjb25zdCBkaXNwbGF5ID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGlzcGxheVwiXScpO1xuICBhd2FpdCBkaXNwbGF5LmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IC9FbmdsaXNoLyB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaHRtbFwiKSkudG9IYXZlQXR0cmlidXRlKFwibGFuZ1wiLCBcImVuXCIpO1xufVxuXG5hc3luYyBmdW5jdGlvbiBzdHJlYW1UZXh0KGRvd25sb2FkOiBpbXBvcnQoXCJAcGxheXdyaWdodC90ZXN0XCIpLkRvd25sb2FkKSB7XG4gIGNvbnN0IHN0cmVhbSA9IGF3YWl0IGRvd25sb2FkLmNyZWF0ZVJlYWRTdHJlYW0oKTtcbiAgY29uc3QgY2h1bmtzOiBCdWZmZXJbXSA9IFtdO1xuICBmb3IgYXdhaXQgKGNvbnN0IGNodW5rIG9mIHN0cmVhbSkgY2h1bmtzLnB1c2goQnVmZmVyLmlzQnVmZmVyKGNodW5rKSA/IGNodW5rIDogQnVmZmVyLmZyb20oY2h1bmspKTtcbiAgcmV0dXJuIEJ1ZmZlci5jb25jYXQoY2h1bmtzKS50b1N0cmluZyhcInV0ZjhcIik7XG59XG5cbnRlc3QuZGVzY3JpYmUoXCJLVmlkZW8gVDE5IGRhdGEgYW5kIHVwZGF0ZSBzZXR0aW5nc1wiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiwgY29sb3JTY2hlbWU6IFwiZGFya1wiIH0pO1xuXG4gIHRlc3QoXCJleHBvcnRzIHNhZmUgYnl0ZXMgYW5kIGltcG9ydHMgb25seSBhZnRlciBhIGNvbXBsZXRlIHRyYW5zYWN0aW9uYWwgcHJldmlld1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBwYWdlLmFkZEluaXRTY3JpcHQoKCkgPT4ge1xuICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LXNlYXJjaC1kaXNwbGF5OnYxOmRhdGEtYWNjb3VudDpzdGFuZGFyZFwiLCBcImdyb3VwZWRcIik7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtc2VhcmNoLXBvbGljeTp2MTpkYXRhLWFjY291bnQ6c3RhbmRhcmRcIiwgSlNPTi5zdHJpbmdpZnkoeyBzb3J0Qnk6IFwiZGF0ZS1kZXNjXCIsIHJlYWx0aW1lTGF0ZW5jeTogdHJ1ZSwgYmxvY2tlZENhdGVnb3JpZXM6IFtcImJsb2NrZWRcIl0gfSkpO1xuICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LXNlYXJjaC1oaXN0b3J5OnYxOmRhdGEtYWNjb3VudDpzdGFuZGFyZFwiLCBKU09OLnN0cmluZ2lmeShbeyBxdWVyeTogXCJmaXh0dXJlXCIsIHRpbWVzdGFtcDogMTAsIHJlc3VsdENvdW50OiAyIH1dKSk7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtaG9tZS10YWdzOnYxOmRhdGEtYWNjb3VudDpzdGFuZGFyZDptb3ZpZVwiLCBKU09OLnN0cmluZ2lmeShbXCLng63pl6hcIiwgXCLnlLXlvbFcIl0pKTtcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di1ob21lLXRhZ3M6djE6ZGF0YS1hY2NvdW50OnN0YW5kYXJkOnR2XCIsIEpTT04uc3RyaW5naWZ5KFtcIueDremXqFwiLCBcIuWJp+mbhlwiXSkpO1xuICAgIH0pO1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZS5jb250ZXh0KCkpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3NcIik7XG4gICAgYXdhaXQgZW5nbGlzaChwYWdlKTtcbiAgICBjb25zdCBkYXRhID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGF0YVwiXScpO1xuICAgIGNvbnN0IGV4cG9ydEJ1dHRvbiA9IGRhdGEuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL0V4cG9ydCBzZXR0aW5ncy8gfSk7XG4gICAgYXdhaXQgZXhwb3J0QnV0dG9uLmNsaWNrKCk7XG4gICAgY29uc3QgZXhwb3J0RGlhbG9nID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIkV4cG9ydCBhbGwgc2V0dGluZ3MgZGF0YVwiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChleHBvcnREaWFsb2cuZ2V0QnlUZXh0KFwiUGFzc3dvcmRzLCBjb29raWVzLCBhbmQgc2VjcmV0cyBhcmUgbmV2ZXIgaW5jbHVkZWQuXCIpKS50b0JlVmlzaWJsZSgpO1xuICAgIGNvbnN0IFtkb3dubG9hZF0gPSBhd2FpdCBQcm9taXNlLmFsbChbcGFnZS53YWl0Rm9yRXZlbnQoXCJkb3dubG9hZFwiKSwgZXhwb3J0RGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiRG93bmxvYWQgSlNPTlwiIH0pLmNsaWNrKCldKTtcbiAgICBjb25zdCBleHBvcnRlZFRleHQgPSBhd2FpdCBzdHJlYW1UZXh0KGRvd25sb2FkKTtcbiAgICBjb25zdCBleHBvcnRlZCA9IEpTT04ucGFyc2UoZXhwb3J0ZWRUZXh0KSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgICBleHBlY3QoZXhwb3J0ZWRUZXh0KS50b0JlKGAke0pTT04uc3RyaW5naWZ5KGV4cG9ydGVkLCBudWxsLCAyKX1cXG5gKTtcbiAgICBleHBlY3QoZXhwb3J0ZWQpLnRvTWF0Y2hPYmplY3QoeyBzY2hlbWFWZXJzaW9uOiAyLCBwcm9kdWN0OiBcIlVYVVZpZGVvXCIsIG1vZGU6IFwiYWxsXCIsXG4gICAgICBpbmNsdWRlZDogeyBzZWFyY2hIaXN0b3J5OiB0cnVlLCB3YXRjaEhpc3Rvcnk6IHRydWUgfSB9KTtcbiAgICBleHBlY3QoZXhwb3J0ZWQpLnRvTWF0Y2hPYmplY3QoeyBjb25maWc6IHsgZmllbGRzOiB7IHZpZGVvU2tpcFJ1bGVzOiB7IHZhbHVlOiB7XG4gICAgICBcInN0YW5kYXJkOnNvdXJjZS1hOm1vdmllLTFcIjogeyBpbnRyb1NlY29uZHM6IDEyIH0sXG4gICAgICBcInByZW1pdW06c291cmNlLXA6bW92aWUtOVwiOiB7IG91dHJvU2Vjb25kczogMjAgfSxcbiAgICB9IH0gfSB9IH0pO1xuICAgIGV4cGVjdChleHBvcnRlZFRleHQpLm5vdC50b01hdGNoKC9pcHR2L2kpO1xuICAgIGV4cGVjdChleHBvcnRlZFRleHQpLm5vdC50b01hdGNoKC9wYXNzd29yZHxwYXNzd2R8Y29va2llfGF1dGhvcml6YXRpb258YWNjZXNzW18tXT90b2tlbnxwcml2YXRlW18tXT9rZXkvaSk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVzY2FwZVwiKTtcbiAgICBhd2FpdCBleHBlY3QoZXhwb3J0QnV0dG9uKS50b0JlRm9jdXNlZCgpO1xuXG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gKCh3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLmZpZWxkcyBhcyBSZWNvcmQ8c3RyaW5nLCB7IHZhbHVlOiB1bmtub3duIH0+KS5sb2NhbGU/LnZhbHVlKSkudG9CZShcImVuXCIpO1xuICAgIGNvbnN0IGJlZm9yZUNvbmZpZyA9IEpTT04uc3RyaW5naWZ5KHdvcmtlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQpO1xuICAgIGNvbnN0IGJlZm9yZUxpYnJhcnkgPSBKU09OLnN0cmluZ2lmeSh3b3JrZXIuZG9jdW1lbnRzLmxpYnJhcnkucGF5bG9hZCk7XG4gICAgY29uc3QgaW1wb3J0QnV0dG9uID0gZGF0YS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiAvSW1wb3J0IHNldHRpbmdzLyB9KTtcbiAgICBhd2FpdCBpbXBvcnRCdXR0b24uY2xpY2soKTtcbiAgICBsZXQgaW1wb3J0RGlhbG9nID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIkltcG9ydCBhbGwgc2V0dGluZ3MgZGF0YVwiIH0pO1xuICAgIGNvbnN0IHVuc2FmZSA9IEpTT04uc3RyaW5naWZ5KHsgLi4uZXhwb3J0ZWQsIHBhc3N3b3JkOiBcImZpeHR1cmUtc2VjcmV0XCIgfSk7XG4gICAgYXdhaXQgaW1wb3J0RGlhbG9nLmdldEJ5TGFiZWwoXCJQYXN0ZSBKU09OXCIpLmZpbGwodW5zYWZlKTtcbiAgICBhd2FpdCBpbXBvcnREaWFsb2cuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJWYWxpZGF0ZSBhbmQgcHJldmlld1wiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KGltcG9ydERpYWxvZy5nZXRCeVJvbGUoXCJhbGVydFwiKSkudG9Db250YWluVGV4dChcImVudGlyZSBpbXBvcnQgd2FzIHJlamVjdGVkXCIpO1xuICAgIGV4cGVjdChKU09OLnN0cmluZ2lmeSh3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkKSkudG9CZShiZWZvcmVDb25maWcpO1xuICAgIGV4cGVjdChKU09OLnN0cmluZ2lmeSh3b3JrZXIuZG9jdW1lbnRzLmxpYnJhcnkucGF5bG9hZCkpLnRvQmUoYmVmb3JlTGlicmFyeSk7XG5cbiAgICBhd2FpdCBpbXBvcnREaWFsb2cuZ2V0QnlMYWJlbChcIlBhc3RlIEpTT05cIikuZmlsbChKU09OLnN0cmluZ2lmeSh7IC4uLmV4cG9ydGVkLCBtb2RlOiBcInByZW1pdW1cIiB9KSk7XG4gICAgYXdhaXQgaW1wb3J0RGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiVmFsaWRhdGUgYW5kIHByZXZpZXdcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChpbXBvcnREaWFsb2cuZ2V0QnlSb2xlKFwiYWxlcnRcIikpLnRvQ29udGFpblRleHQoXCJQcmVtaXVtLW1vZGUgZGF0YSBjYW5ub3QgYmUgaW1wb3J0ZWRcIik7XG4gICAgYXdhaXQgaW1wb3J0RGlhbG9nLmdldEJ5TGFiZWwoXCJQYXN0ZSBKU09OXCIpLmV2YWx1YXRlKChub2RlKSA9PiB7XG4gICAgICBjb25zdCB0ZXh0YXJlYSA9IG5vZGUgYXMgSFRNTFRleHRBcmVhRWxlbWVudDtcbiAgICAgIGNvbnN0IHNldHRlciA9IE9iamVjdC5nZXRPd25Qcm9wZXJ0eURlc2NyaXB0b3IoSFRNTFRleHRBcmVhRWxlbWVudC5wcm90b3R5cGUsIFwidmFsdWVcIikhLnNldCE7XG4gICAgICBzZXR0ZXIuY2FsbCh0ZXh0YXJlYSwgXCJ4XCIucmVwZWF0KDEwMjQgKiAxMDI0ICsgMSkpO1xuICAgICAgdGV4dGFyZWEuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJpbnB1dFwiLCB7IGJ1YmJsZXM6IHRydWUgfSkpO1xuICAgIH0pO1xuICAgIGF3YWl0IGltcG9ydERpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlZhbGlkYXRlIGFuZCBwcmV2aWV3XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoaW1wb3J0RGlhbG9nLmdldEJ5Um9sZShcImFsZXJ0XCIpKS50b0NvbnRhaW5UZXh0KFwiMSBNaUJcIik7XG5cbiAgICBjb25zdCB2YWxpZCA9IHN0cnVjdHVyZWRDbG9uZShleHBvcnRlZCkgYXMge1xuICAgICAgY29uZmlnOiB7IGZpZWxkczogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfTsgbGlicmFyeTogeyBmYXZvcml0ZXM6IEFycmF5PFJlY29yZDxzdHJpbmcsIHVua25vd24+PiB9O1xuICAgICAgcHJlZmVyZW5jZXM6IHsgc3RhbmRhcmQ6IHsgc2VhcmNoRGlzcGxheU1vZGU6IHN0cmluZzsgc2VhcmNoUG9saWN5OiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB9IH07XG4gICAgfTtcbiAgICB2YWxpZC5jb25maWcuZmllbGRzLmltcG9ydGVkRmxhZyA9IHsgdmFsdWU6IHRydWUsIHVwZGF0ZWRBdDogMjAgfTtcbiAgICB2YWxpZC5jb25maWcuZmllbGRzLmlwdHZTb3VyY2VzID0geyB2YWx1ZTogW3sgbmFtZTogXCJtdXN0IHN0YXkgcmV0aXJlZFwiIH1dLCB1cGRhdGVkQXQ6IDIwIH07XG4gICAgdmFsaWQuY29uZmlnLmZpZWxkcy52aWRlb1NraXBSdWxlcyA9IHsgdmFsdWU6IHtcbiAgICAgIFwic3RhbmRhcmQ6c291cmNlLWE6bW92aWUtMlwiOiB7IGludHJvRW5hYmxlZDogdHJ1ZSwgaW50cm9TZWNvbmRzOiAxOCwgb3V0cm9FbmFibGVkOiB0cnVlLCBvdXRyb1NlY29uZHM6IDI4LCB1cGRhdGVkQXQ6IDIwIH0sXG4gICAgICBcInByZW1pdW06c291cmNlLXA6bW92aWUtOFwiOiB7IGludHJvRW5hYmxlZDogZmFsc2UsIGludHJvU2Vjb25kczogMCwgb3V0cm9FbmFibGVkOiB0cnVlLCBvdXRyb1NlY29uZHM6IDI1LCB1cGRhdGVkQXQ6IDIxIH0sXG4gICAgfSwgdXBkYXRlZEF0OiAyMSB9O1xuICAgIHZhbGlkLmxpYnJhcnkuZmF2b3JpdGVzLnB1c2goeyBpZDogXCJmYXZvcml0ZS1pbXBvcnRlZFwiLCB1cGRhdGVkQXQ6IDIwLCB0aXRsZTogXCJJbXBvcnRlZFwiLCBtb2RlOiBcInN0YW5kYXJkXCIgfSk7XG4gICAgdmFsaWQucHJlZmVyZW5jZXMuc3RhbmRhcmQuc2VhcmNoRGlzcGxheU1vZGUgPSBcIm5vcm1hbFwiO1xuICAgIHZhbGlkLnByZWZlcmVuY2VzLnN0YW5kYXJkLnNlYXJjaFBvbGljeSA9IHsgc29ydEJ5OiBcIm5hbWUtYXNjXCIsIHJlYWx0aW1lTGF0ZW5jeTogZmFsc2UsIGJsb2NrZWRDYXRlZ29yaWVzOiBbXSB9O1xuICAgIGNvbnN0IHZhbGlkVGV4dCA9IEpTT04uc3RyaW5naWZ5KHZhbGlkKTtcbiAgICBhd2FpdCBpbXBvcnREaWFsb2cuZ2V0QnlMYWJlbChcIlBhc3RlIEpTT05cIikuZmlsbCh2YWxpZFRleHQpO1xuICAgIGF3YWl0IGltcG9ydERpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlZhbGlkYXRlIGFuZCBwcmV2aWV3XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoaW1wb3J0RGlhbG9nLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIkltcG9ydCBwcmV2aWV3XCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KGltcG9ydERpYWxvZy5nZXRCeVRleHQoXCJTa2lwcGVkIHJldGlyZWQgZmllbGRzICgxKTogaXB0dlNvdXJjZXNcIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVzY2FwZVwiKTtcbiAgICBhd2FpdCBleHBlY3QoaW1wb3J0QnV0dG9uKS50b0JlRm9jdXNlZCgpO1xuICAgIGV4cGVjdChKU09OLnN0cmluZ2lmeSh3b3JrZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkKSkudG9CZShiZWZvcmVDb25maWcpO1xuXG4gICAgYXdhaXQgaW1wb3J0QnV0dG9uLmNsaWNrKCk7XG4gICAgaW1wb3J0RGlhbG9nID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIkltcG9ydCBhbGwgc2V0dGluZ3MgZGF0YVwiIH0pO1xuICAgIGF3YWl0IGltcG9ydERpYWxvZy5nZXRCeUxhYmVsKFwiUGFzdGUgSlNPTlwiKS5maWxsKHZhbGlkVGV4dCk7XG4gICAgYXdhaXQgaW1wb3J0RGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiVmFsaWRhdGUgYW5kIHByZXZpZXdcIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGltcG9ydERpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkNvbmZpcm0gaW1wb3J0XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoaW1wb3J0RGlhbG9nLmdldEJ5Um9sZShcInN0YXR1c1wiKSkudG9Db250YWluVGV4dChcIndhaXRpbmcgdG8gc3luY1wiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiAod29ya2VyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5maWVsZHMgYXMgUmVjb3JkPHN0cmluZywgeyB2YWx1ZTogdW5rbm93biB9PikuaW1wb3J0ZWRGbGFnPy52YWx1ZSkudG9CZSh0cnVlKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiAod29ya2VyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5maWVsZHMgYXMgUmVjb3JkPHN0cmluZywgeyB2YWx1ZTogdW5rbm93biB9PikudmlkZW9Ta2lwUnVsZXM/LnZhbHVlKS50b01hdGNoT2JqZWN0KHtcbiAgICAgIFwic3RhbmRhcmQ6c291cmNlLWE6bW92aWUtMlwiOiB7IGludHJvU2Vjb25kczogMTggfSxcbiAgICAgIFwicHJlbWl1bTpzb3VyY2UtcDptb3ZpZS04XCI6IHsgb3V0cm9TZWNvbmRzOiAyNSB9LFxuICAgIH0pO1xuICAgIGV4cGVjdCgod29ya2VyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5maWVsZHMgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pLmlwdHZTb3VyY2VzKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gKHdvcmtlci5kb2N1bWVudHMubGlicmFyeS5wYXlsb2FkLmZhdm9yaXRlcyBhcyBBcnJheTx7IGlkOiBzdHJpbmcgfT4pLnNvbWUoKHsgaWQgfSkgPT4gaWQgPT09IFwiZmF2b3JpdGUtaW1wb3J0ZWRcIikpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gbG9jYWxTdG9yYWdlLmdldEl0ZW0oXCJ1eHV2LXNlYXJjaC1kaXNwbGF5OnYxOmRhdGEtYWNjb3VudDpzdGFuZGFyZFwiKSkpLnRvQmUoXCJub3JtYWxcIik7XG4gIH0pO1xuXG4gIHRlc3QoXCJyZW5kZXJzIHRocmVlIHVwZGF0ZSBvdXRjb21lcyBhbmQga2VlcHMgZGlhbG9ncyBvcGVyYWJsZSBhdCBUViBhbmQgbW9iaWxlIHdpZHRoc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzXCIpO1xuICAgIGF3YWl0IGVuZ2xpc2gocGFnZSk7XG4gICAgY29uc3QgdXBkYXRlRW50cnkgPSBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiVmlldyB2ZXJzaW9uIGFuZCB1cGRhdGVzXCIgfSk7XG4gICAgYXdhaXQgdXBkYXRlRW50cnkuY2xpY2soKTtcbiAgICBjb25zdCB2ZXJzaW9uID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIlZlcnNpb24gYW5kIHVwZGF0ZXNcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QodmVyc2lvbi5nZXRCeVRleHQoXCJVcGRhdGUgYXZhaWxhYmxlXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgd29ya2VyLnNldFVwZGF0ZVN0YXR1cyhcInVwLXRvLWRhdGVcIik7XG4gICAgYXdhaXQgdmVyc2lvbi5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIkNoZWNrIGFnYWluXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QodmVyc2lvbi5nZXRCeVRleHQoXCJVcCB0byBkYXRlXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgd29ya2VyLnNldFVwZGF0ZVN0YXR1cyhcImFoZWFkLW9mLXJlbW90ZVwiKTtcbiAgICBhd2FpdCB2ZXJzaW9uLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwiQ2hlY2sgYWdhaW5cIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdCh2ZXJzaW9uLmdldEJ5VGV4dChcIkxvY2FsIHZlcnNpb24gaXMgbmV3ZXJcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICB3b3JrZXIuc2V0VXBkYXRlU3RhdHVzKFwiY2hlY2stZmFpbGVkXCIpO1xuICAgIGF3YWl0IHZlcnNpb24uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCJDaGVjayBhZ2FpblwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHZlcnNpb24uZ2V0QnlUZXh0KFwiVXBkYXRlIGNoZWNrIGZhaWxlZFwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gICAgYXdhaXQgZXhwZWN0KHZlcnNpb24pLnRvQmVIaWRkZW4oKTtcbiAgICBhd2FpdCBleHBlY3QodXBkYXRlRW50cnkpLnRvQmVGb2N1c2VkKCk7XG5cbiAgICBjb25zdCBkYXRhID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGF0YVwiXScpO1xuICAgIGF3YWl0IGRhdGEuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL0ltcG9ydCBzZXR0aW5ncy8gfSkuY2xpY2soKTtcbiAgICBjb25zdCBkaWFsb2cgPSBwYWdlLmdldEJ5Um9sZShcImRpYWxvZ1wiLCB7IG5hbWU6IFwiSW1wb3J0IGFsbCBzZXR0aW5ncyBkYXRhXCIgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGRpYWxvZy5nZXRCeUxhYmVsKFwiUGFzdGUgSlNPTlwiKSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiVGFiXCIpO1xuICAgIGF3YWl0IGV4cGVjdChkaWFsb2cuZ2V0QnlMYWJlbChcIk9yIGNob29zZSBhIEpTT04gZmlsZVwiKSkudG9CZUZvY3VzZWQoKTtcbiAgICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHtcbiAgICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgICAgYXdhaXQgZXhwZWN0KGRpYWxvZykudG9CZVZpc2libGUoKTtcbiAgICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICB9XG4gICAgYXdhaXQgcGFnZS5hZGRTY3JpcHRUYWcoeyBjb250ZW50OiBheGUuc291cmNlIH0pO1xuICAgIGNvbnN0IHZpb2xhdGlvbnMgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IGF4ZTogdHlwZW9mIGltcG9ydChcImF4ZS1jb3JlXCIpIH0pLmF4ZS5ydW4oZG9jdW1lbnQsXG4gICAgICAgIHsgcnVuT25seTogeyB0eXBlOiBcInRhZ1wiLCB2YWx1ZXM6IFtcIndjYWcyYVwiLCBcIndjYWcyYWFcIiwgXCJ3Y2FnMjFhYVwiXSB9IH0pO1xuICAgICAgcmV0dXJuIHJlc3VsdC52aW9sYXRpb25zLmZpbHRlcigoeyBpbXBhY3QgfSkgPT4gaW1wYWN0ID09PSBcInNlcmlvdXNcIiB8fCBpbXBhY3QgPT09IFwiY3JpdGljYWxcIik7XG4gICAgfSk7XG4gICAgZXhwZWN0KHZpb2xhdGlvbnMpLnRvRXF1YWwoW10pO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gICAgYXdhaXQgZXhwZWN0KGRhdGEuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL0ltcG9ydCBzZXR0aW5ncy8gfSkpLnRvQmVGb2N1c2VkKCk7XG4gIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUF5QyxrQkFBa0I7QUFDaEYsT0FBT0MsR0FBRyxNQUFNLFVBQVU7QUFFMUIsTUFBTUMsT0FBTyxHQUFHO0VBQ2RDLE9BQU8sRUFBRTtJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxLQUFLLEVBQUUsT0FBTztJQUFFQyxXQUFXLEVBQUU7RUFBRSxDQUFDO0VBQzVEQyxJQUFJLEVBQUU7SUFBRUMsSUFBSSxFQUFFLFVBQVU7SUFBRUMsS0FBSyxFQUFFLFVBQVU7SUFBRUMsV0FBVyxFQUFFLGVBQWU7SUFBRUMsT0FBTyxFQUFFO0VBQVksQ0FBQztFQUNqR0MsWUFBWSxFQUFFO0lBQUVDLE9BQU8sRUFBRSxJQUFJO0lBQUVDLE9BQU8sRUFBRTtFQUFNLENBQUM7RUFBRUMsVUFBVSxFQUFFLEVBQUU7RUFDL0RDLGlCQUFpQixFQUFFO0lBQUVDLGFBQWEsRUFBRTtNQUFFQyxPQUFPLEVBQUUsS0FBSztNQUFFQyxTQUFTLEVBQUUsSUFBSTtNQUFFQyxVQUFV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