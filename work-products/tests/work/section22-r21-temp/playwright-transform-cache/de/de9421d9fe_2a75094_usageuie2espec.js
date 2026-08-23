// 420c50a73e474f639c0b2fa4278e8ca4688f168f
import { expect, test } from "@playwright/test";
import axe from "axe-core";
test.use({
  locale: "zh-CN",
  timezoneId: "Asia/Taipei"
});
const TOKEN = "analytics-token-must-never-reach-browser";
const retiredUsageNames = [["CF", "WORKER", "SCRIPT", "NAME"].join("_"), ["CF", "D1", "DATABASE", "ID"].join("_")];
const adminSession = {
  accountId: "admin-1",
  profileId: "admin-1",
  username: "admin",
  name: "Administrator",
  role: "super_admin",
  customPermissions: [],
  mode: "managed"
};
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
const usageData = {
  configured: true,
  period: {
    start: "2026-08-07T00:00:00.000Z",
    end: "2026-08-07T12:34:56.000Z",
    resetsAt: "2026-08-08T00:00:00.000Z"
  },
  workers: {
    accountRequests: 85000,
    accountErrors: 17,
    accountLimit: 100000
  },
  d1: {
    accountRowsRead: 4250000,
    accountRowsWritten: 60000,
    accountStorageBytes: 4250000000,
    accountRowsReadLimit: 5000000,
    accountRowsWrittenLimit: 100000,
    accountStorageBytesLimit: 5000000000
  },
  level: "critical",
  warnings: ["WORKERS_ACCOUNT_WARNING", "D1_ACCOUNT_STORAGE_CRITICAL"],
  observedAt: "2026-08-07T12:34:56.000Z",
  stale: false,
  source: "cloudflare-graphql"
};
async function fulfill(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
const thresholdCases = {
  notice: {
    requests: 70000,
    warning: "WORKERS_ACCOUNT_NOTICE"
  },
  warning: {
    requests: 85000,
    warning: "WORKERS_ACCOUNT_WARNING"
  },
  critical: {
    requests: 95000,
    warning: "WORKERS_ACCOUNT_CRITICAL"
  },
  exhausted: {
    requests: 100000,
    warning: "WORKERS_ACCOUNT_EXHAUSTED"
  }
};
function localeChoice(page, value) {
  const label = value === "zh-CN" ? /简体中文/ : value === "zh-TW" ? /繁體中文/ : /English/;
  return page.locator('[data-settings-section="display"]').getByRole("button", {
    name: label
  });
}
async function mockWorker(page, role = "super_admin") {
  let usageMode = "ready";
  let threshold = null;
  let usageRequests = 0;
  const documents = {
    config: emptyDocument("config"),
    library: emptyDocument("library")
  };
  const requests = [];
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push({
      url: request.url(),
      method: request.method(),
      body: request.postData(),
      headers: request.headers()
    });
    if (path === "/api/config") return fulfill(route, runtimeConfig);
    if (path === "/api/auth/session") {
      return fulfill(route, {
        authenticated: true,
        session: {
          ...adminSession,
          role,
          name: role === "viewer" ? "Viewer" : "Administrator"
        }
      });
    }
    const syncKind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (syncKind && request.method() === "GET") return fulfill(route, documents[syncKind]);
    if (syncKind && request.method() === "POST") {
      const input = request.postDataJSON();
      const current = documents[syncKind];
      documents[syncKind] = {
        kind: syncKind,
        version: current.version + 1,
        updatedAt: Date.now(),
        payload: input.payload
      };
      return fulfill(route, documents[syncKind]);
    }
    if (path === "/api/auth/accounts") {
      return fulfill(route, {
        loginMode: "managed",
        managed: true,
        accounts: [{
          id: "admin-1",
          ...adminSession
        }],
        totalCount: 1
      });
    }
    if (path === "/api/admin/usage") {
      var _boundary$requests;
      usageRequests += 1;
      if (usageMode === "auth-error") {
        return fulfill(route, {
          error: {
            code: "SESSION_INVALID",
            message: "Session expired."
          }
        }, 401);
      }
      if (usageMode === "error") {
        return fulfill(route, {
          error: {
            code: "USAGE_UPSTREAM_ERROR",
            message: "Cloudflare analytics is temporarily unavailable."
          }
        }, 502);
      }
      if (usageMode === "unconfigured") {
        return fulfill(route, {
          data: {
            configured: false,
            missing: ["CF_ANALYTICS_API_TOKEN", "CF_ACCOUNT_ID"],
            message: "Cloudflare usage analytics is not configured."
          }
        });
      }
      if (usageMode === "legacy") {
        return fulfill(route, {
          data: {
            ...usageData,
            workers: {
              ...usageData.workers,
              scriptRequests: 1250
            }
          }
        });
      }
      if (usageMode === "missing") {
        return fulfill(route, {
          data: {
            ...usageData,
            d1: Object.fromEntries(Object.entries(usageData.d1).filter(([name]) => name !== "accountStorageBytesLimit"))
          }
        });
      }
      if (usageMode === "nonfinite") {
        const body = JSON.stringify({
          data: usageData
        }).replace('"accountRequests":85000', '"accountRequests":1e400');
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body
        });
      }
      const boundary = threshold ? thresholdCases[threshold] : null;
      return fulfill(route, {
        data: {
          ...usageData,
          level: threshold !== null && threshold !== void 0 ? threshold : usageData.level,
          workers: {
            ...usageData.workers,
            accountRequests: (_boundary$requests = boundary === null || boundary === void 0 ? void 0 : boundary.requests) !== null && _boundary$requests !== void 0 ? _boundary$requests : usageData.workers.accountRequests
          },
          stale: usageMode === "stale",
          warnings: boundary ? [boundary.warning] : usageMode === "stale" ? [...usageData.warnings, "USAGE_DATA_STALE"] : usageData.warnings
        }
      });
    }
    return fulfill(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    requests,
    usageRequests: () => usageRequests,
    setUsageMode: mode => {
      usageMode = mode;
    },
    setThreshold: level => {
      threshold = level;
    }
  };
}
test("super_admin sees the ordered four-metric usage card and non-dismissible global warning", async ({
  page
}) => {
  await page.clock.setFixedTime(new Date("2026-08-07T12:34:56.000Z"));
  const worker = await mockWorker(page);
  await page.goto("./settings/");
  const card = page.locator('[data-settings-section="usage"]');
  await expect(card.getByRole("heading", {
    name: "Cloudflare 用量"
  })).toBeVisible();
  await expect(card.getByRole("progressbar")).toHaveCount(4);
  await expect(card.getByText("Workers 账户请求", {
    exact: true
  })).toBeVisible();
  await expect(card.getByText("D1 账户读取", {
    exact: true
  })).toBeVisible();
  await expect(card.getByText("D1 账户写入", {
    exact: true
  })).toBeVisible();
  await expect(card.getByText("D1 账户存储", {
    exact: true
  })).toBeVisible();
  await expect(card.getByText("85,000 / 100,000")).toBeVisible();
  await expect(card.getByText("账户错误 17 次")).toBeVisible();
  await expect(card.getByText("UTC 重置倒计时", {
    exact: false
  })).toBeVisible();
  await expect(card.getByText("2026-08-07 12:34:56 UTC", {
    exact: false
  })).toBeVisible();
  expect(await card.innerText()).not.toMatch(/本项目|本脚本|本数据库|项目警戒线/);
  const approvedDomainOrder = await page.evaluate(() => {
    var _document$querySelect;
    const account = (_document$querySelect = document.querySelector("#accounts-title")) === null || _document$querySelect === void 0 ? void 0 : _document$querySelect.closest("section");
    const usage = document.querySelector('[data-settings-section="usage"]');
    const player = document.querySelector('[data-settings-section="player"]');
    return !!account && !!usage && !!player && !!(account.compareDocumentPosition(player) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(player.compareDocumentPosition(usage) & Node.DOCUMENT_POSITION_FOLLOWING) && usage.closest('[data-settings-domain="sync"]') !== null;
  });
  expect(approvedDomainOrder).toBe(true);
  const banner = page.locator("[data-usage-alert='critical']");
  await expect(banner).toContainText("Cloudflare 用量已达到严重级别");
  await expect(banner.getByRole("button")).toHaveCount(0);
  expect(worker.usageRequests()).toBe(1);
  const cardStyles = await page.locator('[data-settings-section="accounts"], [data-settings-section="usage"], [data-settings-section="player"]').evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element);
    return {
      background: style.background,
      border: style.border,
      borderRadius: style.borderRadius,
      padding: style.padding
    };
  }));
  expect(cardStyles[1]).toEqual(cardStyles[0]);
  expect(cardStyles[1]).toEqual(cardStyles[2]);
  await page.setViewportSize({
    width: 1024,
    height: 900
  });
  await expect(card).toBeVisible();
  await localeChoice(page, "zh-TW").click();
  await expect(card.getByRole("heading", {
    name: "Cloudflare 用量"
  })).toBeVisible();
  await expect(card.getByText("D1 帳戶儲存", {
    exact: true
  })).toBeVisible();
  expect(await card.innerText()).not.toMatch(/本專案|本腳本|本資料庫|專案警戒線/);
  await expect(page.locator("[data-usage-alert='critical']")).toContainText("Cloudflare 用量已達嚴重級別");
  await localeChoice(page, "en").click();
  await expect(card.getByRole("heading", {
    name: "Cloudflare usage"
  })).toBeVisible();
  await expect(card.getByText("D1 account storage", {
    exact: true
  })).toBeVisible();
  expect(await card.innerText()).not.toMatch(/\b(?:project|script|database)\b/i);
  await expect(page.locator("[data-usage-alert='critical']")).toContainText("Cloudflare usage reached the critical level");
  await localeChoice(page, "zh-CN").click();
  await expect(card.getByRole("heading", {
    name: "Cloudflare 用量"
  })).toBeVisible();
  await page.addScriptTag({
    content: axe.source
  });
  const violations = await card.evaluate(async element => {
    const axeApi = window.axe;
    const result = await axeApi.run(element);
    return result.violations.filter(({
      impact
    }) => impact === "serious" || impact === "critical");
  });
  expect(violations).toEqual([]);
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({
      width,
      height: 900
    });
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await card.getByRole("button", {
    name: "刷新用量"
  }).click();
  await expect.poll(worker.usageRequests).toBe(2);
  const browserState = JSON.stringify({
    html: await page.content(),
    storage: await page.context().storageState(),
    requests: worker.requests
  });
  expect(browserState).not.toContain(TOKEN);
});
test("usage card exposes stale, unconfigured, and failure states without exposing credentials", async ({
  page
}) => {
  const worker = await mockWorker(page);
  worker.setUsageMode("stale");
  await page.goto("./settings/");
  const card = page.locator('[data-settings-section="usage"]');
  await expect(card.getByText("数据可能已陈旧")).toBeVisible();
  worker.setUsageMode("unconfigured");
  await card.getByRole("button", {
    name: "刷新用量"
  }).click();
  await expect(card.getByText("尚未配置 Cloudflare 用量分析")).toBeVisible();
  await expect(card.getByText("CF_ANALYTICS_API_TOKEN")).toBeVisible();
  await expect(card.getByText("CF_ACCOUNT_ID")).toBeVisible();
  for (const retiredName of retiredUsageNames) expect(await card.innerText()).not.toContain(retiredName);
  worker.setUsageMode("error");
  await card.getByRole("button", {
    name: "刷新用量"
  }).click();
  await expect(card.getByRole("alert")).toContainText("无法读取 Cloudflare 用量");
  expect(JSON.stringify(worker.requests)).not.toContain(TOKEN);
});
test("usage parser rejects legacy project fields, missing fields, and non-finite numbers", async ({
  page
}) => {
  const worker = await mockWorker(page);
  worker.setUsageMode("legacy");
  await page.goto("./settings/");
  const card = page.locator('[data-settings-section="usage"]');
  await expect(card.getByRole("alert")).toContainText("无法读取 Cloudflare 用量");
  for (const mode of ["missing", "nonfinite"]) {
    worker.setUsageMode(mode);
    await card.getByRole("button", {
      name: "刷新用量"
    }).click();
    await expect(card.getByRole("alert")).toContainText("无法读取 Cloudflare 用量");
  }
});
test("usage authentication failure expires the session without reflecting upstream details", async ({
  page
}) => {
  const worker = await mockWorker(page);
  worker.setUsageMode("auth-error");
  await page.goto("./settings/");
  await expect(page.getByRole("heading", {
    name: "访问受限"
  })).toBeVisible();
  await expect(page.getByText("会话已失效，请重新登录。")).toBeVisible();
  expect(worker.usageRequests()).toBe(1);
  expect(await page.locator("body").innerText()).not.toContain("Session expired");
});
test("usage warning levels preserve the 70, 85, 95, and 100 percent boundaries", async ({
  page
}) => {
  const worker = await mockWorker(page);
  await page.goto("./settings/");
  const card = page.locator('[data-settings-section="usage"]');
  for (const level of ["notice", "warning", "critical", "exhausted"]) {
    worker.setThreshold(level);
    await card.getByRole("button", {
      name: "刷新用量"
    }).click();
    await expect(card.locator(`.usage-summary[data-level="${level}"]`)).toBeVisible();
    await expect(card.locator(`.usage-metric[data-level="${level}"]`)).toContainText(thresholdCases[level].requests.toLocaleString("en-US"));
  }
});
test("ordinary users never request or render precise usage", async ({
  page
}) => {
  const worker = await mockWorker(page, "viewer");
  await page.goto("./settings/");
  await expect(page.locator('[data-settings-section="usage"]')).toHaveCount(0);
  await expect(page.locator("[data-usage-alert]")).toHaveCount(0);
  expect(worker.usageRequests()).toBe(0);
  expect(await page.locator("body").innerText()).not.toContain("85,000");
});
test("direct Pages entry never requests the usage API", async ({
  page,
  request
}) => {
  let usageRequests = 0;
  await page.route("https://uxudjs.github.io:4173/**", async route => {
    const requested = new URL(route.request().url());
    if (requested.pathname === "/api/admin/usage") usageRequests += 1;
    const response = await request.get(`http://127.0.0.1:4173${requested.pathname}${requested.search}`);
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: await response.body()
    });
  });
  await page.goto("https://uxudjs.github.io:4173/UXUV-Pages/settings/");
  await expect(page.getByRole("heading", {
    name: "UXUVideo 部署说明"
  })).toBeVisible();
  expect(usageRequests).toBe(0);
  await page.unrouteAll({
    behavior: "wait"
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsIlRPS0VOIiwicmV0aXJlZFVzYWdlTmFtZXMiLCJqb2luIiwiYWRtaW5TZXNzaW9uIiwiYWNjb3VudElkIiwicHJvZmlsZUlkIiwidXNlcm5hbWUiLCJuYW1lIiwicm9sZSIsImN1c3RvbVBlcm1pc3Npb25zIiwibW9kZSIsInJ1bnRpbWVDb25maWciLCJyZWxlYXNlIiwid29ya2VyIiwicGFnZXMiLCJhcGlDb250cmFjdCIsInNpdGUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsImVtcHR5RG9jdW1lbnQiLCJraW5kIiwidmVyc2lvbiIsInVwZGF0ZWRBdCIsInBheWxvYWQiLCJmaWVsZHMiLCJzb3VyY2VzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJoaXN0b3J5IiwiZmF2b3JpdGVzIiwidXNhZ2VEYXRhIiwiY29uZmlndXJlZCIsInBlcmlvZCIsInN0YXJ0IiwiZW5kIiwicmVzZXRzQXQiLCJ3b3JrZXJzIiwiYWNjb3VudFJlcXVlc3RzIiwiYWNjb3VudEVycm9ycyIsImFjY291bnRMaW1pdCIsImQxIiwiYWNjb3VudFJvd3NSZWFkIiwiYWNjb3VudFJvd3NXcml0dGVuIiwiYWNjb3VudFN0b3JhZ2VCeXRlcyIsImFjY291bnRSb3dzUmVhZExpbWl0IiwiYWNjb3VudFJvd3NXcml0dGVuTGltaXQiLCJhY2NvdW50U3RvcmFnZUJ5dGVzTGltaXQiLCJsZXZlbCIsIndhcm5pbmdzIiwib2JzZXJ2ZWRBdCIsInN0YWxlIiwic291cmNlIiwiZnVsZmlsbCIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImNvbnRlbnRUeXBlIiwiSlNPTiIsInN0cmluZ2lmeSIsInRocmVzaG9sZENhc2VzIiwibm90aWNlIiwicmVxdWVzdHMiLCJ3YXJuaW5nIiwiY3JpdGljYWwiLCJleGhhdXN0ZWQiLCJsb2NhbGVDaG9pY2UiLCJwYWdlIiwidmFsdWUiLCJsYWJlbCIsImxvY2F0b3IiLCJnZXRCeVJvbGUiLCJtb2NrV29ya2VyIiwidXNhZ2VNb2RlIiwidGhyZXNob2xkIiwidXNhZ2VSZXF1ZXN0cyIsImRvY3VtZW50cyIsImNvbmZpZyIsImxpYnJhcnkiLCJyZXF1ZXN0IiwicGF0aCIsIlVSTCIsInVybCIsInBhdGhuYW1lIiwicHVzaCIsIm1ldGhvZCIsInBvc3REYXRhIiwiaGVhZGVycyIsInNlc3Npb24iLCJzeW5jS2luZCIsImlucHV0IiwicG9zdERhdGFKU09OIiwiY3VycmVudCIsIkRhdGUiLCJub3ciLCJsb2dpbk1vZGUiLCJtYW5hZ2VkIiwiYWNjb3VudHMiLCJpZCIsInRvdGFsQ291bnQiLCJfYm91bmRhcnkkcmVxdWVzdHMiLCJlcnJvciIsImNvZGUiLCJtZXNzYWdlIiwiZGF0YSIsIm1pc3NpbmciLCJzY3JpcHRSZXF1ZXN0cyIsIk9iamVjdCIsImZyb21FbnRyaWVzIiwiZW50cmllcyIsImZpbHRlciIsInJlcGxhY2UiLCJib3VuZGFyeSIsInNldFVzYWdlTW9kZSIsInNldFRocmVzaG9sZCIsImNsb2NrIiwic2V0Rml4ZWRUaW1lIiwiZ290byIsImNhcmQiLCJ0b0JlVmlzaWJsZSIsInRvSGF2ZUNvdW50IiwiZ2V0QnlUZXh0IiwiZXhhY3QiLCJpbm5lclRleHQiLCJub3QiLCJ0b01hdGNoIiwiYXBwcm92ZWREb21haW5PcmRlciIsImV2YWx1YXRlIiwiX2RvY3VtZW50JHF1ZXJ5U2VsZWN0IiwiYWNjb3VudCIsImRvY3VtZW50IiwicXVlcnlTZWxlY3RvciIsImNsb3Nlc3QiLCJ1c2FnZSIsInBsYXllciIsImNvbXBhcmVEb2N1bWVudFBvc2l0aW9uIiwiTm9kZSIsIkRPQ1VNRU5UX1BPU0lUSU9OX0ZPTExPV0lORyIsInRvQmUiLCJiYW5uZXIiLCJ0b0NvbnRhaW5UZXh0IiwiY2FyZFN0eWxlcyIsImV2YWx1YXRlQWxsIiwiZWxlbWVudHMiLCJtYXAiLCJlbGVtZW50Iiwic3R5bGUiLCJnZXRDb21wdXRlZFN0eWxlIiwiYmFja2dyb3VuZCIsImJvcmRlciIsImJvcmRlclJhZGl1cyIsInBhZGRpbmciLCJ0b0VxdWFsIiwic2V0Vmlld3BvcnRTaXplIiwid2lkdGgiLCJoZWlnaHQiLCJjbGljayIsImFkZFNjcmlwdFRhZyIsImNvbnRlbnQiLCJ2aW9sYXRpb25zIiwiYXhlQXBpIiwid2luZG93IiwicmVzdWx0IiwicnVuIiwiaW1wYWN0IiwiZG9jdW1lbnRFbGVtZW50Iiwic2Nyb2xsV2lkdGgiLCJpbm5lcldpZHRoIiwicG9sbCIsImJyb3dzZXJTdGF0ZSIsImh0bWwiLCJzdG9yYWdlIiwiY29udGV4dCIsInN0b3JhZ2VTdGF0ZSIsInRvQ29udGFpbiIsInJldGlyZWROYW1lIiwidG9Mb2NhbGVTdHJpbmciLCJyZXF1ZXN0ZWQiLCJyZXNwb25zZSIsImdldCIsInNlYXJjaCIsInVucm91dGVBbGwiLCJiZWhhdmlvciJdLCJzb3VyY2VzIjpbInVzYWdlLXVpLmUyZS5zcGVjLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4cGVjdCwgdGVzdCwgdHlwZSBQYWdlLCB0eXBlIFJvdXRlIH0gZnJvbSBcIkBwbGF5d3JpZ2h0L3Rlc3RcIjtcbmltcG9ydCBheGUgZnJvbSBcImF4ZS1jb3JlXCI7XG5cbnRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiB9KTtcblxuY29uc3QgVE9LRU4gPSBcImFuYWx5dGljcy10b2tlbi1tdXN0LW5ldmVyLXJlYWNoLWJyb3dzZXJcIjtcbmNvbnN0IHJldGlyZWRVc2FnZU5hbWVzID0gW1xuICBbXCJDRlwiLCBcIldPUktFUlwiLCBcIlNDUklQVFwiLCBcIk5BTUVcIl0uam9pbihcIl9cIiksXG4gIFtcIkNGXCIsIFwiRDFcIiwgXCJEQVRBQkFTRVwiLCBcIklEXCJdLmpvaW4oXCJfXCIpLFxuXTtcbmNvbnN0IGFkbWluU2Vzc2lvbiA9IHtcbiAgYWNjb3VudElkOiBcImFkbWluLTFcIiwgcHJvZmlsZUlkOiBcImFkbWluLTFcIiwgdXNlcm5hbWU6IFwiYWRtaW5cIiwgbmFtZTogXCJBZG1pbmlzdHJhdG9yXCIsXG4gIHJvbGU6IFwic3VwZXJfYWRtaW5cIiwgY3VzdG9tUGVybWlzc2lvbnM6IFtdLCBtb2RlOiBcIm1hbmFnZWRcIixcbn07XG5jb25zdCBydW50aW1lQ29uZmlnID0ge1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIxLjAuMFwiLCBwYWdlczogXCIwLjEuMlwiLCBhcGlDb250cmFjdDogMSB9LFxuICBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZSB2aWRlb1wiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiBmYWxzZSB9LFxuICBhZEtleXdvcmRzOiBbXSxcbiAgdGhpcmRQYXJ0eVNjcmlwdHM6IHsgdmlkZW9Ub2dldGhlcjogeyBlbmFibGVkOiBmYWxzZSwgc2NyaXB0VXJsOiBudWxsLCBzZXR0aW5nVXJsOiBudWxsIH0gfSxcbiAgYXV0aGVudGljYXRlZDogdHJ1ZSxcbn07XG5jb25zdCBlbXB0eURvY3VtZW50ID0gKGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIikgPT4gKHtcbiAga2luZCwgdmVyc2lvbjogMCwgdXBkYXRlZEF0OiBudWxsLFxuICBwYXlsb2FkOiBraW5kID09PSBcImNvbmZpZ1wiXG4gICAgPyB7IGZpZWxkczoge30sIHNvdXJjZXM6IFtdLCBzdWJzY3JpcHRpb25zOiBbXSwgdG9tYnN0b25lczogW10gfVxuICAgIDogeyBoaXN0b3J5OiBbXSwgZmF2b3JpdGVzOiBbXSwgdG9tYnN0b25lczogW10gfSxcbn0pO1xudHlwZSBTeW5jRG9jdW1lbnQgPSB7IGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIjsgdmVyc2lvbjogbnVtYmVyOyB1cGRhdGVkQXQ6IG51bWJlciB8IG51bGw7IHBheWxvYWQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+IH07XG5jb25zdCB1c2FnZURhdGEgPSB7XG4gIGNvbmZpZ3VyZWQ6IHRydWUsXG4gIHBlcmlvZDoge1xuICAgIHN0YXJ0OiBcIjIwMjYtMDgtMDdUMDA6MDA6MDAuMDAwWlwiLFxuICAgIGVuZDogXCIyMDI2LTA4LTA3VDEyOjM0OjU2LjAwMFpcIixcbiAgICByZXNldHNBdDogXCIyMDI2LTA4LTA4VDAwOjAwOjAwLjAwMFpcIixcbiAgfSxcbiAgd29ya2Vyczoge1xuICAgIGFjY291bnRSZXF1ZXN0czogODVfMDAwLCBhY2NvdW50RXJyb3JzOiAxNywgYWNjb3VudExpbWl0OiAxMDBfMDAwLFxuICB9LFxuICBkMToge1xuICAgIGFjY291bnRSb3dzUmVhZDogNF8yNTBfMDAwLCBhY2NvdW50Um93c1dyaXR0ZW46IDYwXzAwMCwgYWNjb3VudFN0b3JhZ2VCeXRlczogNF8yNTBfMDAwXzAwMCxcbiAgICBhY2NvdW50Um93c1JlYWRMaW1pdDogNV8wMDBfMDAwLCBhY2NvdW50Um93c1dyaXR0ZW5MaW1pdDogMTAwXzAwMCxcbiAgICBhY2NvdW50U3RvcmFnZUJ5dGVzTGltaXQ6IDVfMDAwXzAwMF8wMDAsXG4gIH0sXG4gIGxldmVsOiBcImNyaXRpY2FsXCIsXG4gIHdhcm5pbmdzOiBbXCJXT1JLRVJTX0FDQ09VTlRfV0FSTklOR1wiLCBcIkQxX0FDQ09VTlRfU1RPUkFHRV9DUklUSUNBTFwiXSxcbiAgb2JzZXJ2ZWRBdDogXCIyMDI2LTA4LTA3VDEyOjM0OjU2LjAwMFpcIixcbiAgc3RhbGU6IGZhbHNlLFxuICBzb3VyY2U6IFwiY2xvdWRmbGFyZS1ncmFwaHFsXCIsXG59O1xuXG5hc3luYyBmdW5jdGlvbiBmdWxmaWxsKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7XG4gIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7XG59XG5cbnR5cGUgVXNhZ2VNb2RlID0gXCJyZWFkeVwiIHwgXCJzdGFsZVwiIHwgXCJ1bmNvbmZpZ3VyZWRcIiB8IFwiZXJyb3JcIiB8IFwiYXV0aC1lcnJvclwiIHwgXCJsZWdhY3lcIiB8IFwibWlzc2luZ1wiIHwgXCJub25maW5pdGVcIjtcbnR5cGUgVGhyZXNob2xkTGV2ZWwgPSBcIm5vdGljZVwiIHwgXCJ3YXJuaW5nXCIgfCBcImNyaXRpY2FsXCIgfCBcImV4aGF1c3RlZFwiO1xuXG5jb25zdCB0aHJlc2hvbGRDYXNlczogUmVjb3JkPFRocmVzaG9sZExldmVsLCB7IHJlcXVlc3RzOiBudW1iZXI7IHdhcm5pbmc6IHN0cmluZyB9PiA9IHtcbiAgbm90aWNlOiB7IHJlcXVlc3RzOiA3MF8wMDAsIHdhcm5pbmc6IFwiV09SS0VSU19BQ0NPVU5UX05PVElDRVwiIH0sXG4gIHdhcm5pbmc6IHsgcmVxdWVzdHM6IDg1XzAwMCwgd2FybmluZzogXCJXT1JLRVJTX0FDQ09VTlRfV0FSTklOR1wiIH0sXG4gIGNyaXRpY2FsOiB7IHJlcXVlc3RzOiA5NV8wMDAsIHdhcm5pbmc6IFwiV09SS0VSU19BQ0NPVU5UX0NSSVRJQ0FMXCIgfSxcbiAgZXhoYXVzdGVkOiB7IHJlcXVlc3RzOiAxMDBfMDAwLCB3YXJuaW5nOiBcIldPUktFUlNfQUNDT1VOVF9FWEhBVVNURURcIiB9LFxufTtcblxuZnVuY3Rpb24gbG9jYWxlQ2hvaWNlKHBhZ2U6IFBhZ2UsIHZhbHVlOiBcInpoLUNOXCIgfCBcInpoLVRXXCIgfCBcImVuXCIpIHtcbiAgY29uc3QgbGFiZWwgPSB2YWx1ZSA9PT0gXCJ6aC1DTlwiID8gL+eugOS9k+S4reaWhy8gOiB2YWx1ZSA9PT0gXCJ6aC1UV1wiID8gL+e5gemrlOS4reaWhy8gOiAvRW5nbGlzaC87XG4gIHJldHVybiBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkaXNwbGF5XCJdJykuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogbGFiZWwgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tXb3JrZXIocGFnZTogUGFnZSwgcm9sZTogXCJzdXBlcl9hZG1pblwiIHwgXCJ2aWV3ZXJcIiA9IFwic3VwZXJfYWRtaW5cIikge1xuICBsZXQgdXNhZ2VNb2RlOiBVc2FnZU1vZGUgPSBcInJlYWR5XCI7XG4gIGxldCB0aHJlc2hvbGQ6IFRocmVzaG9sZExldmVsIHwgbnVsbCA9IG51bGw7XG4gIGxldCB1c2FnZVJlcXVlc3RzID0gMDtcbiAgY29uc3QgZG9jdW1lbnRzOiBSZWNvcmQ8XCJjb25maWdcIiB8IFwibGlicmFyeVwiLCBTeW5jRG9jdW1lbnQ+ID0ge1xuICAgIGNvbmZpZzogZW1wdHlEb2N1bWVudChcImNvbmZpZ1wiKSwgbGlicmFyeTogZW1wdHlEb2N1bWVudChcImxpYnJhcnlcIiksXG4gIH07XG4gIGNvbnN0IHJlcXVlc3RzOiBBcnJheTx7IHVybDogc3RyaW5nOyBtZXRob2Q6IHN0cmluZzsgYm9keTogc3RyaW5nIHwgbnVsbDsgaGVhZGVyczogUmVjb3JkPHN0cmluZywgc3RyaW5nPiB9PiA9IFtdO1xuICBhd2FpdCBwYWdlLnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHJlcXVlc3QgPSByb3V0ZS5yZXF1ZXN0KCk7XG4gICAgY29uc3QgcGF0aCA9IG5ldyBVUkwocmVxdWVzdC51cmwoKSkucGF0aG5hbWU7XG4gICAgcmVxdWVzdHMucHVzaCh7IHVybDogcmVxdWVzdC51cmwoKSwgbWV0aG9kOiByZXF1ZXN0Lm1ldGhvZCgpLCBib2R5OiByZXF1ZXN0LnBvc3REYXRhKCksIGhlYWRlcnM6IHJlcXVlc3QuaGVhZGVycygpIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCBydW50aW1lQ29uZmlnKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSB7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7IC4uLmFkbWluU2Vzc2lvbiwgcm9sZSwgbmFtZTogcm9sZSA9PT0gXCJ2aWV3ZXJcIiA/IFwiVmlld2VyXCIgOiBcIkFkbWluaXN0cmF0b3JcIiB9IH0pO1xuICAgIH1cbiAgICBjb25zdCBzeW5jS2luZCA9IHBhdGggPT09IFwiL2FwaS91c2VyL2NvbmZpZ1wiID8gXCJjb25maWdcIiA6IHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIiA/IFwibGlicmFyeVwiIDogbnVsbDtcbiAgICBpZiAoc3luY0tpbmQgJiYgcmVxdWVzdC5tZXRob2QoKSA9PT0gXCJHRVRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGRvY3VtZW50c1tzeW5jS2luZF0pO1xuICAgIGlmIChzeW5jS2luZCAmJiByZXF1ZXN0Lm1ldGhvZCgpID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgaW5wdXQgPSByZXF1ZXN0LnBvc3REYXRhSlNPTigpIGFzIHsgcGF5bG9hZDogKHR5cGVvZiBkb2N1bWVudHMpW3R5cGVvZiBzeW5jS2luZF1bXCJwYXlsb2FkXCJdIH07XG4gICAgICBjb25zdCBjdXJyZW50ID0gZG9jdW1lbnRzW3N5bmNLaW5kXTtcbiAgICAgIGRvY3VtZW50c1tzeW5jS2luZF0gPSB7IGtpbmQ6IHN5bmNLaW5kLCB2ZXJzaW9uOiBjdXJyZW50LnZlcnNpb24gKyAxLCB1cGRhdGVkQXQ6IERhdGUubm93KCksIHBheWxvYWQ6IGlucHV0LnBheWxvYWQgfTtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCBkb2N1bWVudHNbc3luY0tpbmRdKTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoL2FjY291bnRzXCIpIHtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGxvZ2luTW9kZTogXCJtYW5hZ2VkXCIsIG1hbmFnZWQ6IHRydWUsIGFjY291bnRzOiBbeyBpZDogXCJhZG1pbi0xXCIsIC4uLmFkbWluU2Vzc2lvbiB9XSwgdG90YWxDb3VudDogMSB9KTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hZG1pbi91c2FnZVwiKSB7XG4gICAgICB1c2FnZVJlcXVlc3RzICs9IDE7XG4gICAgICBpZiAodXNhZ2VNb2RlID09PSBcImF1dGgtZXJyb3JcIikge1xuICAgICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIlNFU1NJT05fSU5WQUxJRFwiLCBtZXNzYWdlOiBcIlNlc3Npb24gZXhwaXJlZC5cIiB9IH0sIDQwMSk7XG4gICAgICB9XG4gICAgICBpZiAodXNhZ2VNb2RlID09PSBcImVycm9yXCIpIHtcbiAgICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJVU0FHRV9VUFNUUkVBTV9FUlJPUlwiLCBtZXNzYWdlOiBcIkNsb3VkZmxhcmUgYW5hbHl0aWNzIGlzIHRlbXBvcmFyaWx5IHVuYXZhaWxhYmxlLlwiIH0gfSwgNTAyKTtcbiAgICAgIH1cbiAgICAgIGlmICh1c2FnZU1vZGUgPT09IFwidW5jb25maWd1cmVkXCIpIHtcbiAgICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZGF0YToge1xuICAgICAgICAgIGNvbmZpZ3VyZWQ6IGZhbHNlLFxuICAgICAgICAgIG1pc3Npbmc6IFtcIkNGX0FOQUxZVElDU19BUElfVE9LRU5cIiwgXCJDRl9BQ0NPVU5UX0lEXCJdLFxuICAgICAgICAgIG1lc3NhZ2U6IFwiQ2xvdWRmbGFyZSB1c2FnZSBhbmFseXRpY3MgaXMgbm90IGNvbmZpZ3VyZWQuXCIsXG4gICAgICAgIH0gfSk7XG4gICAgICB9XG4gICAgICBpZiAodXNhZ2VNb2RlID09PSBcImxlZ2FjeVwiKSB7XG4gICAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGRhdGE6IHtcbiAgICAgICAgICAuLi51c2FnZURhdGEsXG4gICAgICAgICAgd29ya2VyczogeyAuLi51c2FnZURhdGEud29ya2Vycywgc2NyaXB0UmVxdWVzdHM6IDFfMjUwIH0sXG4gICAgICAgIH0gfSk7XG4gICAgICB9XG4gICAgICBpZiAodXNhZ2VNb2RlID09PSBcIm1pc3NpbmdcIikge1xuICAgICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBkYXRhOiB7XG4gICAgICAgICAgLi4udXNhZ2VEYXRhLFxuICAgICAgICAgIGQxOiBPYmplY3QuZnJvbUVudHJpZXMoT2JqZWN0LmVudHJpZXModXNhZ2VEYXRhLmQxKS5maWx0ZXIoKFtuYW1lXSkgPT4gbmFtZSAhPT0gXCJhY2NvdW50U3RvcmFnZUJ5dGVzTGltaXRcIikpLFxuICAgICAgICB9IH0pO1xuICAgICAgfVxuICAgICAgaWYgKHVzYWdlTW9kZSA9PT0gXCJub25maW5pdGVcIikge1xuICAgICAgICBjb25zdCBib2R5ID0gSlNPTi5zdHJpbmdpZnkoeyBkYXRhOiB1c2FnZURhdGEgfSkucmVwbGFjZSgnXCJhY2NvdW50UmVxdWVzdHNcIjo4NTAwMCcsICdcImFjY291bnRSZXF1ZXN0c1wiOjFlNDAwJyk7XG4gICAgICAgIHJldHVybiByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzOiAyMDAsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keSB9KTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGJvdW5kYXJ5ID0gdGhyZXNob2xkID8gdGhyZXNob2xkQ2FzZXNbdGhyZXNob2xkXSA6IG51bGw7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBkYXRhOiB7XG4gICAgICAgIC4uLnVzYWdlRGF0YSxcbiAgICAgICAgbGV2ZWw6IHRocmVzaG9sZCA/PyB1c2FnZURhdGEubGV2ZWwsXG4gICAgICAgIHdvcmtlcnM6IHsgLi4udXNhZ2VEYXRhLndvcmtlcnMsIGFjY291bnRSZXF1ZXN0czogYm91bmRhcnk/LnJlcXVlc3RzID8/IHVzYWdlRGF0YS53b3JrZXJzLmFjY291bnRSZXF1ZXN0cyB9LFxuICAgICAgICBzdGFsZTogdXNhZ2VNb2RlID09PSBcInN0YWxlXCIsXG4gICAgICAgIHdhcm5pbmdzOiBib3VuZGFyeSA/IFtib3VuZGFyeS53YXJuaW5nXSA6IHVzYWdlTW9kZSA9PT0gXCJzdGFsZVwiID8gWy4uLnVzYWdlRGF0YS53YXJuaW5ncywgXCJVU0FHRV9EQVRBX1NUQUxFXCJdIDogdXNhZ2VEYXRhLndhcm5pbmdzLFxuICAgICAgfSB9KTtcbiAgICB9XG4gICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gIH0pO1xuICByZXR1cm4ge1xuICAgIHJlcXVlc3RzLFxuICAgIHVzYWdlUmVxdWVzdHM6ICgpID0+IHVzYWdlUmVxdWVzdHMsXG4gICAgc2V0VXNhZ2VNb2RlOiAobW9kZTogVXNhZ2VNb2RlKSA9PiB7IHVzYWdlTW9kZSA9IG1vZGU7IH0sXG4gICAgc2V0VGhyZXNob2xkOiAobGV2ZWw6IFRocmVzaG9sZExldmVsKSA9PiB7IHRocmVzaG9sZCA9IGxldmVsOyB9LFxuICB9O1xufVxuXG50ZXN0KFwic3VwZXJfYWRtaW4gc2VlcyB0aGUgb3JkZXJlZCBmb3VyLW1ldHJpYyB1c2FnZSBjYXJkIGFuZCBub24tZGlzbWlzc2libGUgZ2xvYmFsIHdhcm5pbmdcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGF3YWl0IHBhZ2UuY2xvY2suc2V0Rml4ZWRUaW1lKG5ldyBEYXRlKFwiMjAyNi0wOC0wN1QxMjozNDo1Ni4wMDBaXCIpKTtcbiAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5ncy9cIik7XG5cbiAgY29uc3QgY2FyZCA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInVzYWdlXCJdJyk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIkNsb3VkZmxhcmUg55So6YePXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5Um9sZShcInByb2dyZXNzYmFyXCIpKS50b0hhdmVDb3VudCg0KTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwiV29ya2VycyDotKbmiLfor7fmsYJcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwiRDEg6LSm5oi36K+75Y+WXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5VGV4dChcIkQxIOi0puaIt+WGmeWFpVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QoY2FyZC5nZXRCeVRleHQoXCJEMSDotKbmiLflrZjlgqhcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwiODUsMDAwIC8gMTAwLDAwMFwiKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwi6LSm5oi36ZSZ6K+vIDE3IOasoVwiKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwiVVRDIOmHjee9ruWAkuiuoeaXtlwiLCB7IGV4YWN0OiBmYWxzZSB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwiMjAyNi0wOC0wNyAxMjozNDo1NiBVVENcIiwgeyBleGFjdDogZmFsc2UgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGV4cGVjdChhd2FpdCBjYXJkLmlubmVyVGV4dCgpKS5ub3QudG9NYXRjaCgv5pys6aG555uufOacrOiEmuacrHzmnKzmlbDmja7lupN86aG555uu6K2m5oiS57q/Lyk7XG5cbiAgY29uc3QgYXBwcm92ZWREb21haW5PcmRlciA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4ge1xuICAgIGNvbnN0IGFjY291bnQgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKFwiI2FjY291bnRzLXRpdGxlXCIpPy5jbG9zZXN0KFwic2VjdGlvblwiKTtcbiAgICBjb25zdCB1c2FnZSA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJ1c2FnZVwiXScpO1xuICAgIGNvbnN0IHBsYXllciA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJwbGF5ZXJcIl0nKTtcbiAgICByZXR1cm4gISFhY2NvdW50ICYmICEhdXNhZ2UgJiYgISFwbGF5ZXJcbiAgICAgICYmICEhKGFjY291bnQuY29tcGFyZURvY3VtZW50UG9zaXRpb24ocGxheWVyKSAmIE5vZGUuRE9DVU1FTlRfUE9TSVRJT05fRk9MTE9XSU5HKVxuICAgICAgJiYgISEocGxheWVyLmNvbXBhcmVEb2N1bWVudFBvc2l0aW9uKHVzYWdlKSAmIE5vZGUuRE9DVU1FTlRfUE9TSVRJT05fRk9MTE9XSU5HKVxuICAgICAgJiYgdXNhZ2UuY2xvc2VzdCgnW2RhdGEtc2V0dGluZ3MtZG9tYWluPVwic3luY1wiXScpICE9PSBudWxsO1xuICB9KTtcbiAgZXhwZWN0KGFwcHJvdmVkRG9tYWluT3JkZXIpLnRvQmUodHJ1ZSk7XG5cbiAgY29uc3QgYmFubmVyID0gcGFnZS5sb2NhdG9yKFwiW2RhdGEtdXNhZ2UtYWxlcnQ9J2NyaXRpY2FsJ11cIik7XG4gIGF3YWl0IGV4cGVjdChiYW5uZXIpLnRvQ29udGFpblRleHQoXCJDbG91ZGZsYXJlIOeUqOmHj+W3sui+vuWIsOS4pemHjee6p+WIq1wiKTtcbiAgYXdhaXQgZXhwZWN0KGJhbm5lci5nZXRCeVJvbGUoXCJidXR0b25cIikpLnRvSGF2ZUNvdW50KDApO1xuICBleHBlY3Qod29ya2VyLnVzYWdlUmVxdWVzdHMoKSkudG9CZSgxKTtcblxuICBjb25zdCBjYXJkU3R5bGVzID0gYXdhaXQgcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiYWNjb3VudHNcIl0sIFtkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJ1c2FnZVwiXSwgW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInBsYXllclwiXScpXG4gICAgLmV2YWx1YXRlQWxsKChlbGVtZW50cykgPT4gZWxlbWVudHMubWFwKChlbGVtZW50KSA9PiB7XG4gICAgICBjb25zdCBzdHlsZSA9IGdldENvbXB1dGVkU3R5bGUoZWxlbWVudCk7XG4gICAgICByZXR1cm4geyBiYWNrZ3JvdW5kOiBzdHlsZS5iYWNrZ3JvdW5kLCBib3JkZXI6IHN0eWxlLmJvcmRlciwgYm9yZGVyUmFkaXVzOiBzdHlsZS5ib3JkZXJSYWRpdXMsIHBhZGRpbmc6IHN0eWxlLnBhZGRpbmcgfTtcbiAgICB9KSk7XG4gIGV4cGVjdChjYXJkU3R5bGVzWzFdKS50b0VxdWFsKGNhcmRTdHlsZXNbMF0pO1xuICBleHBlY3QoY2FyZFN0eWxlc1sxXSkudG9FcXVhbChjYXJkU3R5bGVzWzJdKTtcblxuICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAxMDI0LCBoZWlnaHQ6IDkwMCB9KTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQpLnRvQmVWaXNpYmxlKCk7XG5cbiAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiemgtVFdcIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiQ2xvdWRmbGFyZSDnlKjph49cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwiRDEg5biz5oi25YSy5a2YXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGV4cGVjdChhd2FpdCBjYXJkLmlubmVyVGV4dCgpKS5ub3QudG9NYXRjaCgv5pys5bCI5qGIfOacrOiFs+acrHzmnKzos4fmlpnluqt85bCI5qGI6K2m5oiS57eaLyk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCJbZGF0YS11c2FnZS1hbGVydD0nY3JpdGljYWwnXVwiKSkudG9Db250YWluVGV4dChcIkNsb3VkZmxhcmUg55So6YeP5bey6YGU5Zq06YeN57Sa5YilXCIpO1xuICBhd2FpdCBsb2NhbGVDaG9pY2UocGFnZSwgXCJlblwiKS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QoY2FyZC5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJDbG91ZGZsYXJlIHVzYWdlXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5VGV4dChcIkQxIGFjY291bnQgc3RvcmFnZVwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICBleHBlY3QoYXdhaXQgY2FyZC5pbm5lclRleHQoKSkubm90LnRvTWF0Y2goL1xcYig/OnByb2plY3R8c2NyaXB0fGRhdGFiYXNlKVxcYi9pKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIltkYXRhLXVzYWdlLWFsZXJ0PSdjcml0aWNhbCddXCIpKS50b0NvbnRhaW5UZXh0KFwiQ2xvdWRmbGFyZSB1c2FnZSByZWFjaGVkIHRoZSBjcml0aWNhbCBsZXZlbFwiKTtcbiAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiemgtQ05cIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiQ2xvdWRmbGFyZSDnlKjph49cIiB9KSkudG9CZVZpc2libGUoKTtcblxuICBhd2FpdCBwYWdlLmFkZFNjcmlwdFRhZyh7IGNvbnRlbnQ6IGF4ZS5zb3VyY2UgfSk7XG4gIGNvbnN0IHZpb2xhdGlvbnMgPSBhd2FpdCBjYXJkLmV2YWx1YXRlKGFzeW5jIChlbGVtZW50KSA9PiB7XG4gICAgY29uc3QgYXhlQXBpID0gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB7IHJ1bjogKHJvb3Q6IEVsZW1lbnQpID0+IFByb21pc2U8eyB2aW9sYXRpb25zOiBBcnJheTx7IGlkOiBzdHJpbmc7IGltcGFjdDogc3RyaW5nIHwgbnVsbCB9PiB9PiB9IH0pLmF4ZTtcbiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBheGVBcGkucnVuKGVsZW1lbnQpO1xuICAgIHJldHVybiByZXN1bHQudmlvbGF0aW9ucy5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpO1xuICB9KTtcbiAgZXhwZWN0KHZpb2xhdGlvbnMpLnRvRXF1YWwoW10pO1xuXG4gIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IGV4cGVjdChjYXJkKS50b0JlVmlzaWJsZSgpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSB3aW5kb3cuaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gIH1cblxuICBhd2FpdCBjYXJkLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Yi35paw55So6YePXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwod29ya2VyLnVzYWdlUmVxdWVzdHMpLnRvQmUoMik7XG4gIGNvbnN0IGJyb3dzZXJTdGF0ZSA9IEpTT04uc3RyaW5naWZ5KHsgaHRtbDogYXdhaXQgcGFnZS5jb250ZW50KCksIHN0b3JhZ2U6IGF3YWl0IHBhZ2UuY29udGV4dCgpLnN0b3JhZ2VTdGF0ZSgpLCByZXF1ZXN0czogd29ya2VyLnJlcXVlc3RzIH0pO1xuICBleHBlY3QoYnJvd3NlclN0YXRlKS5ub3QudG9Db250YWluKFRPS0VOKTtcbn0pO1xuXG50ZXN0KFwidXNhZ2UgY2FyZCBleHBvc2VzIHN0YWxlLCB1bmNvbmZpZ3VyZWQsIGFuZCBmYWlsdXJlIHN0YXRlcyB3aXRob3V0IGV4cG9zaW5nIGNyZWRlbnRpYWxzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrV29ya2VyKHBhZ2UpO1xuICB3b3JrZXIuc2V0VXNhZ2VNb2RlKFwic3RhbGVcIik7XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpO1xuICBjb25zdCBjYXJkID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwidXNhZ2VcIl0nKTtcbiAgYXdhaXQgZXhwZWN0KGNhcmQuZ2V0QnlUZXh0KFwi5pWw5o2u5Y+v6IO95bey6ZmI5penXCIpKS50b0JlVmlzaWJsZSgpO1xuXG4gIHdvcmtlci5zZXRVc2FnZU1vZGUoXCJ1bmNvbmZpZ3VyZWRcIik7XG4gIGF3YWl0IGNhcmQuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliLfmlrDnlKjph49cIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QoY2FyZC5nZXRCeVRleHQoXCLlsJrmnKrphY3nva4gQ2xvdWRmbGFyZSDnlKjph4/liIbmnpBcIikpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5VGV4dChcIkNGX0FOQUxZVElDU19BUElfVE9LRU5cIikpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5VGV4dChcIkNGX0FDQ09VTlRfSURcIikpLnRvQmVWaXNpYmxlKCk7XG4gIGZvciAoY29uc3QgcmV0aXJlZE5hbWUgb2YgcmV0aXJlZFVzYWdlTmFtZXMpIGV4cGVjdChhd2FpdCBjYXJkLmlubmVyVGV4dCgpKS5ub3QudG9Db250YWluKHJldGlyZWROYW1lKTtcblxuICB3b3JrZXIuc2V0VXNhZ2VNb2RlKFwiZXJyb3JcIik7XG4gIGF3YWl0IGNhcmQuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliLfmlrDnlKjph49cIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QoY2FyZC5nZXRCeVJvbGUoXCJhbGVydFwiKSkudG9Db250YWluVGV4dChcIuaXoOazleivu+WPliBDbG91ZGZsYXJlIOeUqOmHj1wiKTtcbiAgZXhwZWN0KEpTT04uc3RyaW5naWZ5KHdvcmtlci5yZXF1ZXN0cykpLm5vdC50b0NvbnRhaW4oVE9LRU4pO1xufSk7XG5cbnRlc3QoXCJ1c2FnZSBwYXJzZXIgcmVqZWN0cyBsZWdhY3kgcHJvamVjdCBmaWVsZHMsIG1pc3NpbmcgZmllbGRzLCBhbmQgbm9uLWZpbml0ZSBudW1iZXJzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrV29ya2VyKHBhZ2UpO1xuICB3b3JrZXIuc2V0VXNhZ2VNb2RlKFwibGVnYWN5XCIpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgY29uc3QgY2FyZCA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInVzYWdlXCJdJyk7XG4gIGF3YWl0IGV4cGVjdChjYXJkLmdldEJ5Um9sZShcImFsZXJ0XCIpKS50b0NvbnRhaW5UZXh0KFwi5peg5rOV6K+75Y+WIENsb3VkZmxhcmUg55So6YePXCIpO1xuXG4gIGZvciAoY29uc3QgbW9kZSBvZiBbXCJtaXNzaW5nXCIsIFwibm9uZmluaXRlXCJdIGFzIGNvbnN0KSB7XG4gICAgd29ya2VyLnNldFVzYWdlTW9kZShtb2RlKTtcbiAgICBhd2FpdCBjYXJkLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Yi35paw55So6YePXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoY2FyZC5nZXRCeVJvbGUoXCJhbGVydFwiKSkudG9Db250YWluVGV4dChcIuaXoOazleivu+WPliBDbG91ZGZsYXJlIOeUqOmHj1wiKTtcbiAgfVxufSk7XG5cbnRlc3QoXCJ1c2FnZSBhdXRoZW50aWNhdGlvbiBmYWlsdXJlIGV4cGlyZXMgdGhlIHNlc3Npb24gd2l0aG91dCByZWZsZWN0aW5nIHVwc3RyZWFtIGRldGFpbHNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZSk7XG4gIHdvcmtlci5zZXRVc2FnZU1vZGUoXCJhdXRoLWVycm9yXCIpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6K6/6Zeu5Y+X6ZmQXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5VGV4dChcIuS8muivneW3suWkseaViO+8jOivt+mHjeaWsOeZu+W9leOAglwiKSkudG9CZVZpc2libGUoKTtcbiAgZXhwZWN0KHdvcmtlci51c2FnZVJlcXVlc3RzKCkpLnRvQmUoMSk7XG4gIGV4cGVjdChhd2FpdCBwYWdlLmxvY2F0b3IoXCJib2R5XCIpLmlubmVyVGV4dCgpKS5ub3QudG9Db250YWluKFwiU2Vzc2lvbiBleHBpcmVkXCIpO1xufSk7XG5cbnRlc3QoXCJ1c2FnZSB3YXJuaW5nIGxldmVscyBwcmVzZXJ2ZSB0aGUgNzAsIDg1LCA5NSwgYW5kIDEwMCBwZXJjZW50IGJvdW5kYXJpZXNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZSk7XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpO1xuICBjb25zdCBjYXJkID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwidXNhZ2VcIl0nKTtcblxuICBmb3IgKGNvbnN0IGxldmVsIG9mIFtcIm5vdGljZVwiLCBcIndhcm5pbmdcIiwgXCJjcml0aWNhbFwiLCBcImV4aGF1c3RlZFwiXSBhcyBjb25zdCkge1xuICAgIHdvcmtlci5zZXRUaHJlc2hvbGQobGV2ZWwpO1xuICAgIGF3YWl0IGNhcmQuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliLfmlrDnlKjph49cIiB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChjYXJkLmxvY2F0b3IoYC51c2FnZS1zdW1tYXJ5W2RhdGEtbGV2ZWw9XCIke2xldmVsfVwiXWApKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChjYXJkLmxvY2F0b3IoYC51c2FnZS1tZXRyaWNbZGF0YS1sZXZlbD1cIiR7bGV2ZWx9XCJdYCkpLnRvQ29udGFpblRleHQodGhyZXNob2xkQ2FzZXNbbGV2ZWxdLnJlcXVlc3RzLnRvTG9jYWxlU3RyaW5nKFwiZW4tVVNcIikpO1xuICB9XG59KTtcblxudGVzdChcIm9yZGluYXJ5IHVzZXJzIG5ldmVyIHJlcXVlc3Qgb3IgcmVuZGVyIHByZWNpc2UgdXNhZ2VcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tXb3JrZXIocGFnZSwgXCJ2aWV3ZXJcIik7XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwidXNhZ2VcIl0nKSkudG9IYXZlQ291bnQoMCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCJbZGF0YS11c2FnZS1hbGVydF1cIikpLnRvSGF2ZUNvdW50KDApO1xuICBleHBlY3Qod29ya2VyLnVzYWdlUmVxdWVzdHMoKSkudG9CZSgwKTtcbiAgZXhwZWN0KGF3YWl0IHBhZ2UubG9jYXRvcihcImJvZHlcIikuaW5uZXJUZXh0KCkpLm5vdC50b0NvbnRhaW4oXCI4NSwwMDBcIik7XG59KTtcblxudGVzdChcImRpcmVjdCBQYWdlcyBlbnRyeSBuZXZlciByZXF1ZXN0cyB0aGUgdXNhZ2UgQVBJXCIsIGFzeW5jICh7IHBhZ2UsIHJlcXVlc3QgfSkgPT4ge1xuICBsZXQgdXNhZ2VSZXF1ZXN0cyA9IDA7XG4gIGF3YWl0IHBhZ2Uucm91dGUoXCJodHRwczovL3V4dWRqcy5naXRodWIuaW86NDE3My8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCByZXF1ZXN0ZWQgPSBuZXcgVVJMKHJvdXRlLnJlcXVlc3QoKS51cmwoKSk7XG4gICAgaWYgKHJlcXVlc3RlZC5wYXRobmFtZSA9PT0gXCIvYXBpL2FkbWluL3VzYWdlXCIpIHVzYWdlUmVxdWVzdHMgKz0gMTtcbiAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHJlcXVlc3QuZ2V0KGBodHRwOi8vMTI3LjAuMC4xOjQxNzMke3JlcXVlc3RlZC5wYXRobmFtZX0ke3JlcXVlc3RlZC5zZWFyY2h9YCk7XG4gICAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1czogcmVzcG9uc2Uuc3RhdHVzKCksIGhlYWRlcnM6IHJlc3BvbnNlLmhlYWRlcnMoKSwgYm9keTogYXdhaXQgcmVzcG9uc2UuYm9keSgpIH0pO1xuICB9KTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiaHR0cHM6Ly91eHVkanMuZ2l0aHViLmlvOjQxNzMvVVhVVi1QYWdlcy9zZXR0aW5ncy9cIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIlVYVVZpZGVvIOmDqOe9suivtOaYjlwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBleHBlY3QodXNhZ2VSZXF1ZXN0cykudG9CZSgwKTtcbiAgYXdhaXQgcGFnZS51bnJvdXRlQWxsKHsgYmVoYXZpb3I6IFwid2FpdFwiIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUErQixrQkFBa0I7QUFDdEUsT0FBT0MsR0FBRyxNQUFNLFVBQVU7QUFFMUJELElBQUksQ0FBQ0UsR0FBRyxDQUFDO0VBQUVDLE1BQU0sRUFBRSxPQUFPO0VBQUVDLFVBQVUsRUFBRTtBQUFjLENBQUMsQ0FBQztBQUV4RCxNQUFNQyxLQUFLLEdBQUcsMENBQTBDO0FBQ3hELE1BQU1DLGlCQUFpQixHQUFHLENBQ3hCLENBQUMsSUFBSSxFQUFFLFFBQVEsRUFBRSxRQUFRLEVBQUUsTUFBTSxDQUFDLENBQUNDLElBQUksQ0FBQyxHQUFHLENBQUMsRUFDNUMsQ0FBQyxJQUFJLEVBQUUsSUFBSSxFQUFFLFVBQVUsRUFBRSxJQUFJLENBQUMsQ0FBQ0EsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUN6QztBQUNELE1BQU1DLFlBQVksR0FBRztFQUNuQkMsU0FBUyxFQUFFLFNBQVM7RUFBRUMsU0FBUyxFQUFFLFNBQVM7RUFBRUMsUUFBUSxFQUFFLE9BQU87RUFBRUMsSUFBSSxFQUFFLGVBQWU7RUFDcEZDLElBQUksRUFBRSxhQUFhO0VBQUVDLGlCQUFpQixFQUFFLEVBQUU7RUFBRUMsSUFBSSxFQUFFO0FBQ3BELENBQUM7QUFDRCxNQUFNQyxhQUFhLEdBQUc7RUFDcEJDLE9BQU8sRUFBRTtJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxLQUFLLEVBQUUsT0FBTztJQUFFQyxXQUFXLEVBQUU7RUFBRSxDQUFDO0VBQzVEQyxJQUFJLEVBQUU7SUFBRVQsSUFBSSxFQUFFLFVBQVU7SUFBRVUsS0FBSyxFQUFFLFVBQVU7SUFBRUMsV0FBVyxFQUFFLGVBQWU7SUFBRUMsT0FBTyxFQUFFO0VBQVksQ0FBQztFQUNqR0MsWUFBWSxFQUFFO0lBQUVDLE9BQU8sRUFBRSxJQUFJO0lBQUVDLE9BQU8sRUFBRTtFQUFNLENBQUM7RUFDL0NDLFVBQVUsRUFBRSxFQUFFO0VBQ2RDLGlCQUFpQixFQUFFO0lBQUVDLGFBQWEsRUFBRTtNQUFFQyxPQUFPLEVBQUUsS0FBSztNQUFFQyxTQUFTLEVBQUUsSUFBSTtNQUFFQyxVQUFVLEVBQUU7SUFBSztFQUFFLENBQUM7RUFDM0ZDLGFBQWEsRUFBRTtBQUNqQixDQUFDO0FBQ0QsTUFBTUMsYUFBYSxHQUFJQyxJQUEwQixLQUFNO0VBQ3JEQSxJQUFJO0VBQUVDLE9BQU8sRUFBRSxDQUFDO0VBQUVDLFNBQVMsRUFBRSxJQUFJO0VBQ2pDQyxPQUFPLEVBQUVILElBQUksS0FBSyxRQUFRLEdBQ3RCO0lBQUVJLE1BQU0sRUFBRSxDQUFDLENBQUM7SUFBRUMsT0FBTyxFQUFFLEVBQUU7SUFBRUMsYUFBYSxFQUFFLEVBQUU7SUFBRUMsVUFBVSxFQUFFO0VBQUcsQ0FBQyxHQUM5RDtJQUFFQyxPQUFPLEVBQUUsRUFBRTtJQUFFQyxTQUFTLEVBQUUsRUFBRTtJQUFFRixVQUFVLEVBQUU7RUFBRztBQUNuRCxDQUFDLENBQUM7QUFFRixNQUFNRyxTQUFTLEdBQUc7RUFDaEJDLFVBQVUsRUFBRSxJQUFJO0VBQ2hCQyxNQUFNLEVBQUU7SUFDTkMsS0FBSyxFQUFFLDBCQUEwQjtJQUNqQ0MsR0FBRyxFQUFFLDBCQUEwQjtJQUMvQkMsUUFBUSxFQUFFO0VBQ1osQ0FBQztFQUNEQyxPQUFPLEVBQUU7SUFDUEMsZUFBZSxFQUFFLEtBQU07SUFBRUMsYUFBYSxFQUFFLEVBQUU7SUFBRUMsWUFBWSxFQUFFO0VBQzVELENBQUM7RUFDREMsRUFBRSxFQUFFO0lBQ0ZDLGVBQWUsRUFBRSxPQUFTO0lBQUVDLGtCQUFrQixFQUFFLEtBQU07SUFBRUMsbUJBQW1CLEVBQUUsVUFBYTtJQUMxRkMsb0JBQW9CLEVBQUUsT0FBUztJQUFFQyx1QkFBdUIsRUFBRSxNQUFPO0lBQ2pFQyx3QkFBd0IsRUFBRTtFQUM1QixDQUFDO0VBQ0RDLEtBQUssRUFBRSxVQUFVO0VBQ2pCQyxRQUFRLEVBQUUsQ0FBQyx5QkFBeUIsRUFBRSw2QkFBNkIsQ0FBQztFQUNwRUMsVUFBVSxFQUFFLDBCQUEwQjtFQUN0Q0MsS0FBSyxFQUFFLEtBQUs7RUFDWkMsTUFBTSxFQUFFO0FBQ1YsQ0FBQztBQUVELGVBQWVDLE9BQU9BLENBQUNDLEtBQVksRUFBRUMsSUFBYSxFQUFFQyxNQUFNLEdBQUcsR0FBRyxFQUFFO0VBQ2hFLE1BQU1GLEtBQUssQ0FBQ0QsT0FBTyxDQUFDO0lBQUVHLE1BQU07SUFBRUMsV0FBVyxFQUFFLGtCQUFrQjtJQUFFRixJQUFJLEVBQUVHLElBQUksQ0FBQ0MsU0FBUyxDQUFDSixJQUFJO0VBQUUsQ0FBQyxDQUFDO0FBQzlGO0FBS0EsTUFBTUssY0FBNkUsR0FBRztFQUNwRkMsTUFBTSxFQUFFO0lBQUVDLFFBQVEsRUFBRSxLQUFNO0lBQUVDLE9BQU8sRUFBRTtFQUF5QixDQUFDO0VBQy9EQSxPQUFPLEVBQUU7SUFBRUQsUUFBUSxFQUFFLEtBQU07SUFBRUMsT0FBTyxFQUFFO0VBQTBCLENBQUM7RUFDakVDLFFBQVEsRUFBRTtJQUFFRixRQUFRLEVBQUUsS0FBTTtJQUFFQyxPQUFPLEVBQUU7RUFBMkIsQ0FBQztFQUNuRUUsU0FBUyxFQUFFO0lBQUVILFFBQVEsRUFBRSxNQUFPO0lBQUVDLE9BQU8sRUFBRTtFQUE0QjtBQUN2RSxDQUFDO0FBRUQsU0FBU0csWUFBWUEsQ0FBQ0MsSUFBVSxFQUFFQyxLQUErQixFQUFFO0VBQ2pFLE1BQU1DLEtBQUssR0FBR0QsS0FBSyxLQUFLLE9BQU8sR0FBRyxNQUFNLEdBQUdBLEtBQUssS0FBSyxPQUFPLEdBQUcsTUFBTSxHQUFHLFNBQVM7RUFDakYsT0FBT0QsSUFBSSxDQUFDRyxPQUFPLENBQUMsbUNBQW1DLENBQUMsQ0FBQ0MsU0FBUyxDQUFDLFFBQVEsRUFBRTtJQUFFMUUsSUFBSSxFQUFFd0U7RUFBTSxDQUFDLENBQUM7QUFDL0Y7QUFFQSxlQUFlRyxVQUFVQSxDQUFDTCxJQUFVLEVBQUVyRSxJQUE4QixHQUFHLGFBQWEsRUFBRTtFQUNwRixJQUFJMkUsU0FBb0IsR0FBRyxPQUFPO0VBQ2xDLElBQUlDLFNBQWdDLEdBQUcsSUFBSTtFQUMzQyxJQUFJQyxhQUFhLEdBQUcsQ0FBQztFQUNyQixNQUFNQyxTQUFxRCxHQUFHO0lBQzVEQyxNQUFNLEVBQUV6RCxhQUFhLENBQUMsUUFBUSxDQUFDO0lBQUUwRCxPQUFPLEVBQUUxRCxhQUFhLENBQUMsU0FBUztFQUNuRSxDQUFDO0VBQ0QsTUFBTTBDLFFBQXNHLEdBQUcsRUFBRTtFQUNqSCxNQUFNSyxJQUFJLENBQUNiLEtBQUssQ0FBQyxXQUFXLEVBQUUsTUFBT0EsS0FBSyxJQUFLO0lBQzdDLE1BQU15QixPQUFPLEdBQUd6QixLQUFLLENBQUN5QixPQUFPLENBQUMsQ0FBQztJQUMvQixNQUFNQyxJQUFJLEdBQUcsSUFBSUMsR0FBRyxDQUFDRixPQUFPLENBQUNHLEdBQUcsQ0FBQyxDQUFDLENBQUMsQ0FBQ0MsUUFBUTtJQUM1Q3JCLFFBQVEsQ0FBQ3NCLElBQUksQ0FBQztNQUFFRixHQUFHLEVBQUVILE9BQU8sQ0FBQ0csR0FBRyxDQUFDLENBQUM7TUFBRUcsTUFBTSxFQUFFTixPQUFPLENBQUNNLE1BQU0sQ0FBQyxDQUFDO01BQUU5QixJQUFJLEVBQUV3QixPQUFPLENBQUNPLFFBQVEsQ0FBQyxDQUFDO01BQUVDLE9BQU8sRUFBRVIsT0FBTyxDQUFDUSxPQUFPLENBQUM7SUFBRSxDQUFDLENBQUM7SUFDckgsSUFBSVAsSUFBSSxLQUFLLGFBQWEsRUFBRSxPQUFPM0IsT0FBTyxDQUFDQyxLQUFLLEVBQUVyRCxhQUFhLENBQUM7SUFDaEUsSUFBSStFLElBQUksS0FBSyxtQkFBbUIsRUFBRTtNQUNoQyxPQUFPM0IsT0FBTyxDQUFDQyxLQUFLLEVBQUU7UUFBRW5DLGFBQWEsRUFBRSxJQUFJO1FBQUVxRSxPQUFPLEVBQUU7VUFBRSxHQUFHL0YsWUFBWTtVQUFFSyxJQUFJO1VBQUVELElBQUksRUFBRUMsSUFBSSxLQUFLLFFBQVEsR0FBRyxRQUFRLEdBQUc7UUFBZ0I7TUFBRSxDQUFDLENBQUM7SUFDMUk7SUFDQSxNQUFNMkYsUUFBUSxHQUFHVCxJQUFJLEtBQUssa0JBQWtCLEdBQUcsUUFBUSxHQUFHQSxJQUFJLEtBQUssZ0JBQWdCLEdBQUcsU0FBUyxHQUFHLElBQUk7SUFDdEcsSUFBSVMsUUFBUSxJQUFJVixPQUFPLENBQUNNLE1BQU0sQ0FBQyxDQUFDLEtBQUssS0FBSyxFQUFFLE9BQU9oQyxPQUFPLENBQUNDLEtBQUssRUFBRXNCLFNBQVMsQ0FBQ2EsUUFBUSxDQUFDLENBQUM7SUFDdEYsSUFBSUEsUUFBUSxJQUFJVixPQUFPLENBQUNNLE1BQU0sQ0FBQyxDQUFDLEtBQUssTUFBTSxFQUFFO01BQzNDLE1BQU1LLEtBQUssR0FBR1gsT0FBTyxDQUFDWSxZQUFZLENBQUMsQ0FBZ0U7TUFDbkcsTUFBTUMsT0FBTyxHQUFHaEIsU0FBUyxDQUFDYSxRQUFRLENBQUM7TUFDbkNiLFNBQVMsQ0FBQ2EsUUFBUSxDQUFDLEdBQUc7UUFBRXBFLElBQUksRUFBRW9FLFFBQVE7UUFBRW5FLE9BQU8sRUFBRXNFLE9BQU8sQ0FBQ3RFLE9BQU8sR0FBRyxDQUFDO1FBQUVDLFNBQVMsRUFBRXNFLElBQUksQ0FBQ0MsR0FBRyxDQUFDLENBQUM7UUFBRXRFLE9BQU8sRUFBRWtFLEtBQUssQ0FBQ2xFO01BQVEsQ0FBQztNQUNySCxPQUFPNkIsT0FBTyxDQUFDQyxLQUFLLEVBQUVzQixTQUFTLENBQUNhLFFBQVEsQ0FBQyxDQUFDO0lBQzVDO0lBQ0EsSUFBSVQsSUFBSSxLQUFLLG9CQUFvQixFQUFFO01BQ2pDLE9BQU8zQixPQUFPLENBQUNDLEtBQUssRUFBRTtRQUFFeUMsU0FBUyxFQUFFLFNBQVM7UUFBRUMsT0FBTyxFQUFFLElBQUk7UUFBRUMsUUFBUSxFQUFFLENBQUM7VUFBRUMsRUFBRSxFQUFFLFNBQVM7VUFBRSxHQUFHekc7UUFBYSxDQUFDLENBQUM7UUFBRTBHLFVBQVUsRUFBRTtNQUFFLENBQUMsQ0FBQztJQUMvSDtJQUNBLElBQUluQixJQUFJLEtBQUssa0JBQWtCLEVBQUU7TUFBQSxJQUFBb0Isa0JBQUE7TUFDL0J6QixhQUFhLElBQUksQ0FBQztNQUNsQixJQUFJRixTQUFTLEtBQUssWUFBWSxFQUFFO1FBQzlCLE9BQU9wQixPQUFPLENBQUNDLEtBQUssRUFBRTtVQUFFK0MsS0FBSyxFQUFFO1lBQUVDLElBQUksRUFBRSxpQkFBaUI7WUFBRUMsT0FBTyxFQUFFO1VBQW1CO1FBQUUsQ0FBQyxFQUFFLEdBQUcsQ0FBQztNQUNqRztNQUNBLElBQUk5QixTQUFTLEtBQUssT0FBTyxFQUFFO1FBQ3pCLE9BQU9wQixPQUFPLENBQUNDLEtBQUssRUFBRTtVQUFFK0MsS0FBSyxFQUFFO1lBQUVDLElBQUksRUFBRSxzQkFBc0I7WUFBRUMsT0FBTyxFQUFFO1VBQW1EO1FBQUUsQ0FBQyxFQUFFLEdBQUcsQ0FBQztNQUN0STtNQUNBLElBQUk5QixTQUFTLEtBQUssY0FBYyxFQUFFO1FBQ2hDLE9BQU9wQixPQUFPLENBQUNDLEtBQUssRUFBRTtVQUFFa0QsSUFBSSxFQUFFO1lBQzVCeEUsVUFBVSxFQUFFLEtBQUs7WUFDakJ5RSxPQUFPLEVBQUUsQ0FBQyx3QkFBd0IsRUFBRSxlQUFlLENBQUM7WUFDcERGLE9BQU8sRUFBRTtVQUNYO1FBQUUsQ0FBQyxDQUFDO01BQ047TUFDQSxJQUFJOUIsU0FBUyxLQUFLLFFBQVEsRUFBRTtRQUMxQixPQUFPcEIsT0FBTyxDQUFDQyxLQUFLLEVBQUU7VUFBRWtELElBQUksRUFBRTtZQUM1QixHQUFHekUsU0FBUztZQUNaTSxPQUFPLEVBQUU7Y0FBRSxHQUFHTixTQUFTLENBQUNNLE9BQU87Y0FBRXFFLGNBQWMsRUFBRTtZQUFNO1VBQ3pEO1FBQUUsQ0FBQyxDQUFDO01BQ047TUFDQSxJQUFJakMsU0FBUyxLQUFLLFNBQVMsRUFBRTtRQUMzQixPQUFPcEIsT0FBTyxDQUFDQyxLQUFLLEVBQUU7VUFBRWtELElBQUksRUFBRTtZQUM1QixHQUFHekUsU0FBUztZQUNaVSxFQUFFLEVBQUVrRSxNQUFNLENBQUNDLFdBQVcsQ0FBQ0QsTUFBTSxDQUFDRSxPQUFPLENBQUM5RSxTQUFTLENBQUNVLEVBQUUsQ0FBQyxDQUFDcUUsTUFBTSxDQUFDLENBQUMsQ0FBQ2pILElBQUksQ0FBQyxLQUFLQSxJQUFJLEtBQUssMEJBQTBCLENBQUM7VUFDN0c7UUFBRSxDQUFDLENBQUM7TUFDTjtNQUNBLElBQUk0RSxTQUFTLEtBQUssV0FBVyxFQUFFO1FBQzdCLE1BQU1sQixJQUFJLEdBQUdHLElBQUksQ0FBQ0MsU0FBUyxDQUFDO1VBQUU2QyxJQUFJLEVBQUV6RTtRQUFVLENBQUMsQ0FBQyxDQUFDZ0YsT0FBTyxDQUFDLHlCQUF5QixFQUFFLHlCQUF5QixDQUFDO1FBQzlHLE9BQU96RCxLQUFLLENBQUNELE9BQU8sQ0FBQztVQUFFRyxNQUFNLEVBQUUsR0FBRztVQUFFQyxXQUFXLEVBQUUsa0JBQWtCO1VBQUVGO1FBQUssQ0FBQyxDQUFDO01BQzlFO01BQ0EsTUFBTXlELFFBQVEsR0FBR3RDLFNBQVMsR0FBR2QsY0FBYyxDQUFDYyxTQUFTLENBQUMsR0FBRyxJQUFJO01BQzdELE9BQU9yQixPQUFPLENBQUNDLEtBQUssRUFBRTtRQUFFa0QsSUFBSSxFQUFFO1VBQzVCLEdBQUd6RSxTQUFTO1VBQ1ppQixLQUFLLEVBQUUwQixTQUFTLGFBQVRBLFNBQVMsY0FBVEEsU0FBUyxHQUFJM0MsU0FBUyxDQUFDaUIsS0FBSztVQUNuQ1gsT0FBTyxFQUFFO1lBQUUsR0FBR04sU0FBUyxDQUFDTSxPQUFPO1lBQUVDLGVBQWUsR0FBQThELGtCQUFBLEdBQUVZLFFBQVEsYUFBUkEsUUFBUSx1QkFBUkEsUUFBUSxDQUFFbEQsUUFBUSxjQUFBc0Msa0JBQUEsY0FBQUEsa0JBQUEsR0FBSXJFLFNBQVMsQ0FBQ00sT0FBTyxDQUFDQztVQUFnQixDQUFDO1VBQzNHYSxLQUFLLEVBQUVzQixTQUFTLEtBQUssT0FBTztVQUM1QnhCLFFBQVEsRUFBRStELFFBQVEsR0FBRyxDQUFDQSxRQUFRLENBQUNqRCxPQUFPLENBQUMsR0FBR1UsU0FBUyxLQUFLLE9BQU8sR0FBRyxDQUFDLEdBQUcxQyxTQUFTLENBQUNrQixRQUFRLEVBQUUsa0JBQWtCLENBQUMsR0FBR2xCLFNBQVMsQ0FBQ2tCO1FBQzVIO01BQUUsQ0FBQyxDQUFDO0lBQ047SUFDQSxPQUFPSSxPQUFPLENBQUNDLEtBQUssRUFBRTtNQUFFK0MsS0FBSyxFQUFFO1FBQUVDLElBQUksRUFBRTtNQUFZO0lBQUUsQ0FBQyxFQUFFLEdBQUcsQ0FBQztFQUM5RCxDQUFDLENBQUM7RUFDRixPQUFPO0lBQ0x4QyxRQUFRO0lBQ1JhLGFBQWEsRUFBRUEsQ0FBQSxLQUFNQSxhQUFhO0lBQ2xDc0MsWUFBWSxFQUFHakgsSUFBZSxJQUFLO01BQUV5RSxTQUFTLEdBQUd6RSxJQUFJO0lBQUUsQ0FBQztJQUN4RGtILFlBQVksRUFBR2xFLEtBQXFCLElBQUs7TUFBRTBCLFNBQVMsR0FBRzFCLEtBQUs7SUFBRTtFQUNoRSxDQUFDO0FBQ0g7QUFFQS9ELElBQUksQ0FBQyx3RkFBd0YsRUFBRSxPQUFPO0VBQUVrRjtBQUFLLENBQUMsS0FBSztFQUNqSCxNQUFNQSxJQUFJLENBQUNnRCxLQUFLLENBQUNDLFlBQVksQ0FBQyxJQUFJdkIsSUFBSSxDQUFDLDBCQUEwQixDQUFDLENBQUM7RUFDbkUsTUFBTTFGLE1BQU0sR0FBRyxNQUFNcUUsVUFBVSxDQUFDTCxJQUFJLENBQUM7RUFDckMsTUFBTUEsSUFBSSxDQUFDa0QsSUFBSSxDQUFDLGFBQWEsQ0FBQztFQUU5QixNQUFNQyxJQUFJLEdBQUduRCxJQUFJLENBQUNHLE9BQU8sQ0FBQyxpQ0FBaUMsQ0FBQztFQUM1RCxNQUFNdEYsTUFBTSxDQUFDc0ksSUFBSSxDQUFDL0MsU0FBUyxDQUFDLFNBQVMsRUFBRTtJQUFFMUUsSUFBSSxFQUFFO0VBQWdCLENBQUMsQ0FBQyxDQUFDLENBQUMwSCxXQUFXLENBQUMsQ0FBQztFQUNoRixNQUFNdkksTUFBTSxDQUFDc0ksSUFBSSxDQUFDL0MsU0FBUyxDQUFDLGFBQWEsQ0FBQyxDQUFDLENBQUNpRCxXQUFXLENBQUMsQ0FBQyxDQUFDO0VBQzFELE1BQU14SSxNQUFNLENBQUNzSSxJQUFJLENBQUNHLFNBQVMsQ0FBQyxjQUFjLEVBQUU7SUFBRUMsS0FBSyxFQUFFO0VBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQ0gsV0FBVyxDQUFDLENBQUM7RUFDM0UsTUFBTXZJLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLFNBQVMsRUFBRTtJQUFFQyxLQUFLLEVBQUU7RUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDSCxXQUFXLENBQUMsQ0FBQztFQUN0RSxNQUFNdkksTUFBTSxDQUFDc0ksSUFBSSxDQUFDRyxTQUFTLENBQUMsU0FBUyxFQUFFO0lBQUVDLEtBQUssRUFBRTtFQUFLLENBQUMsQ0FBQyxDQUFDLENBQUNILFdBQVcsQ0FBQyxDQUFDO0VBQ3RFLE1BQU12SSxNQUFNLENBQUNzSSxJQUFJLENBQUNHLFNBQVMsQ0FBQyxTQUFTLEVBQUU7SUFBRUMsS0FBSyxFQUFFO0VBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQ0gsV0FBVyxDQUFDLENBQUM7RUFDdEUsTUFBTXZJLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLGtCQUFrQixDQUFDLENBQUMsQ0FBQ0YsV0FBVyxDQUFDLENBQUM7RUFDOUQsTUFBTXZJLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLFdBQVcsQ0FBQyxDQUFDLENBQUNGLFdBQVcsQ0FBQyxDQUFDO0VBQ3ZELE1BQU12SSxNQUFNLENBQUNzSSxJQUFJLENBQUNHLFNBQVMsQ0FBQyxXQUFXLEVBQUU7SUFBRUMsS0FBSyxFQUFFO0VBQU0sQ0FBQyxDQUFDLENBQUMsQ0FBQ0gsV0FBVyxDQUFDLENBQUM7RUFDekUsTUFBTXZJLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLHlCQUF5QixFQUFFO0lBQUVDLEtBQUssRUFBRTtFQUFNLENBQUMsQ0FBQyxDQUFDLENBQUNILFdBQVcsQ0FBQyxDQUFDO0VBQ3ZGdkksTUFBTSxDQUFDLE1BQU1zSSxJQUFJLENBQUNLLFNBQVMsQ0FBQyxDQUFDLENBQUMsQ0FBQ0MsR0FBRyxDQUFDQyxPQUFPLENBQUMsb0JBQW9CLENBQUM7RUFFaEUsTUFBTUMsbUJBQW1CLEdBQUcsTUFBTTNELElBQUksQ0FBQzRELFFBQVEsQ0FBQyxNQUFNO0lBQUEsSUFBQUMscUJBQUE7SUFDcEQsTUFBTUMsT0FBTyxJQUFBRCxxQkFBQSxHQUFHRSxRQUFRLENBQUNDLGFBQWEsQ0FBQyxpQkFBaUIsQ0FBQyxjQUFBSCxxQkFBQSx1QkFBekNBLHFCQUFBLENBQTJDSSxPQUFPLENBQUMsU0FBUyxDQUFDO0lBQzdFLE1BQU1DLEtBQUssR0FBR0gsUUFBUSxDQUFDQyxhQUFhLENBQUMsaUNBQWlDLENBQUM7SUFDdkUsTUFBTUcsTUFBTSxHQUFHSixRQUFRLENBQUNDLGFBQWEsQ0FBQyxrQ0FBa0MsQ0FBQztJQUN6RSxPQUFPLENBQUMsQ0FBQ0YsT0FBTyxJQUFJLENBQUMsQ0FBQ0ksS0FBSyxJQUFJLENBQUMsQ0FBQ0MsTUFBTSxJQUNsQyxDQUFDLEVBQUVMLE9BQU8sQ0FBQ00sdUJBQXVCLENBQUNELE1BQU0sQ0FBQyxHQUFHRSxJQUFJLENBQUNDLDJCQUEyQixDQUFDLElBQzlFLENBQUMsRUFBRUgsTUFBTSxDQUFDQyx1QkFBdUIsQ0FBQ0YsS0FBSyxDQUFDLEdBQUdHLElBQUksQ0FBQ0MsMkJBQTJCLENBQUMsSUFDNUVKLEtBQUssQ0FBQ0QsT0FBTyxDQUFDLCtCQUErQixDQUFDLEtBQUssSUFBSTtFQUM5RCxDQUFDLENBQUM7RUFDRnBKLE1BQU0sQ0FBQzhJLG1CQUFtQixDQUFDLENBQUNZLElBQUksQ0FBQyxJQUFJLENBQUM7RUFFdEMsTUFBTUMsTUFBTSxHQUFHeEUsSUFBSSxDQUFDRyxPQUFPLENBQUMsK0JBQStCLENBQUM7RUFDNUQsTUFBTXRGLE1BQU0sQ0FBQzJKLE1BQU0sQ0FBQyxDQUFDQyxhQUFhLENBQUMsc0JBQXNCLENBQUM7RUFDMUQsTUFBTTVKLE1BQU0sQ0FBQzJKLE1BQU0sQ0FBQ3BFLFNBQVMsQ0FBQyxRQUFRLENBQUMsQ0FBQyxDQUFDaUQsV0FBVyxDQUFDLENBQUMsQ0FBQztFQUN2RHhJLE1BQU0sQ0FBQ21CLE1BQU0sQ0FBQ3dFLGFBQWEsQ0FBQyxDQUFDLENBQUMsQ0FBQytELElBQUksQ0FBQyxDQUFDLENBQUM7RUFFdEMsTUFBTUcsVUFBVSxHQUFHLE1BQU0xRSxJQUFJLENBQUNHLE9BQU8sQ0FBQyx1R0FBdUcsQ0FBQyxDQUMzSXdFLFdBQVcsQ0FBRUMsUUFBUSxJQUFLQSxRQUFRLENBQUNDLEdBQUcsQ0FBRUMsT0FBTyxJQUFLO0lBQ25ELE1BQU1DLEtBQUssR0FBR0MsZ0JBQWdCLENBQUNGLE9BQU8sQ0FBQztJQUN2QyxPQUFPO01BQUVHLFVBQVUsRUFBRUYsS0FBSyxDQUFDRSxVQUFVO01BQUVDLE1BQU0sRUFBRUgsS0FBSyxDQUFDRyxNQUFNO01BQUVDLFlBQVksRUFBRUosS0FBSyxDQUFDSSxZQUFZO01BQUVDLE9BQU8sRUFBRUwsS0FBSyxDQUFDSztJQUFRLENBQUM7RUFDekgsQ0FBQyxDQUFDLENBQUM7RUFDTHZLLE1BQU0sQ0FBQzZKLFVBQVUsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDVyxPQUFPLENBQUNYLFVBQVUsQ0FBQyxDQUFDLENBQUMsQ0FBQztFQUM1QzdKLE1BQU0sQ0FBQzZKLFVBQVUsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDVyxPQUFPLENBQUNYLFVBQVUsQ0FBQyxDQUFDLENBQUMsQ0FBQztFQUU1QyxNQUFNMUUsSUFBSSxDQUFDc0YsZUFBZSxDQUFDO0lBQUVDLEtBQUssRUFBRSxJQUFJO0lBQUVDLE1BQU0sRUFBRTtFQUFJLENBQUMsQ0FBQztFQUN4RCxNQUFNM0ssTUFBTSxDQUFDc0ksSUFBSSxDQUFDLENBQUNDLFdBQVcsQ0FBQyxDQUFDO0VBRWhDLE1BQU1yRCxZQUFZLENBQUNDLElBQUksRUFBRSxPQUFPLENBQUMsQ0FBQ3lGLEtBQUssQ0FBQyxDQUFDO0VBQ3pDLE1BQU01SyxNQUFNLENBQUNzSSxJQUFJLENBQUMvQyxTQUFTLENBQUMsU0FBUyxFQUFFO0lBQUUxRSxJQUFJLEVBQUU7RUFBZ0IsQ0FBQyxDQUFDLENBQUMsQ0FBQzBILFdBQVcsQ0FBQyxDQUFDO0VBQ2hGLE1BQU12SSxNQUFNLENBQUNzSSxJQUFJLENBQUNHLFNBQVMsQ0FBQyxTQUFTLEVBQUU7SUFBRUMsS0FBSyxFQUFFO0VBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQ0gsV0FBVyxDQUFDLENBQUM7RUFDdEV2SSxNQUFNLENBQUMsTUFBTXNJLElBQUksQ0FBQ0ssU0FBUyxDQUFDLENBQUMsQ0FBQyxDQUFDQyxHQUFHLENBQUNDLE9BQU8sQ0FBQyxvQkFBb0IsQ0FBQztFQUNoRSxNQUFNN0ksTUFBTSxDQUFDbUYsSUFBSSxDQUFDRyxPQUFPLENBQUMsK0JBQStCLENBQUMsQ0FBQyxDQUFDc0UsYUFBYSxDQUFDLHFCQUFxQixDQUFDO0VBQ2hHLE1BQU0xRSxZQUFZLENBQUNDLElBQUksRUFBRSxJQUFJLENBQUMsQ0FBQ3lGLEtBQUssQ0FBQyxDQUFDO0VBQ3RDLE1BQU01SyxNQUFNLENBQUNzSSxJQUFJLENBQUMvQyxTQUFTLENBQUMsU0FBUyxFQUFFO0lBQUUxRSxJQUFJLEVBQUU7RUFBbUIsQ0FBQyxDQUFDLENBQUMsQ0FBQzBILFdBQVcsQ0FBQyxDQUFDO0VBQ25GLE1BQU12SSxNQUFNLENBQUNzSSxJQUFJLENBQUNHLFNBQVMsQ0FBQyxvQkFBb0IsRUFBRTtJQUFFQyxLQUFLLEVBQUU7RUFBSyxDQUFDLENBQUMsQ0FBQyxDQUFDSCxXQUFXLENBQUMsQ0FBQztFQUNqRnZJLE1BQU0sQ0FBQyxNQUFNc0ksSUFBSSxDQUFDSyxTQUFTLENBQUMsQ0FBQyxDQUFDLENBQUNDLEdBQUcsQ0FBQ0MsT0FBTyxDQUFDLGtDQUFrQyxDQUFDO0VBQzlFLE1BQU03SSxNQUFNLENBQUNtRixJQUFJLENBQUNHLE9BQU8sQ0FBQywrQkFBK0IsQ0FBQyxDQUFDLENBQUNzRSxhQUFhLENBQUMsNkNBQTZDLENBQUM7RUFDeEgsTUFBTTFFLFlBQVksQ0FBQ0MsSUFBSSxFQUFFLE9BQU8sQ0FBQyxDQUFDeUYsS0FBSyxDQUFDLENBQUM7RUFDekMsTUFBTTVLLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQy9DLFNBQVMsQ0FBQyxTQUFTLEVBQUU7SUFBRTFFLElBQUksRUFBRTtFQUFnQixDQUFDLENBQUMsQ0FBQyxDQUFDMEgsV0FBVyxDQUFDLENBQUM7RUFFaEYsTUFBTXBELElBQUksQ0FBQzBGLFlBQVksQ0FBQztJQUFFQyxPQUFPLEVBQUU1SyxHQUFHLENBQUNrRTtFQUFPLENBQUMsQ0FBQztFQUNoRCxNQUFNMkcsVUFBVSxHQUFHLE1BQU16QyxJQUFJLENBQUNTLFFBQVEsQ0FBQyxNQUFPa0IsT0FBTyxJQUFLO0lBQ3hELE1BQU1lLE1BQU0sR0FBSUMsTUFBTSxDQUEySC9LLEdBQUc7SUFDcEosTUFBTWdMLE1BQU0sR0FBRyxNQUFNRixNQUFNLENBQUNHLEdBQUcsQ0FBQ2xCLE9BQU8sQ0FBQztJQUN4QyxPQUFPaUIsTUFBTSxDQUFDSCxVQUFVLENBQUNqRCxNQUFNLENBQUMsQ0FBQztNQUFFc0Q7SUFBTyxDQUFDLEtBQUtBLE1BQU0sS0FBSyxTQUFTLElBQUlBLE1BQU0sS0FBSyxVQUFVLENBQUM7RUFDaEcsQ0FBQyxDQUFDO0VBQ0ZwTCxNQUFNLENBQUMrSyxVQUFVLENBQUMsQ0FBQ1AsT0FBTyxDQUFDLEVBQUUsQ0FBQztFQUU5QixLQUFLLE1BQU1FLEtBQUssSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLEVBQUUsSUFBSSxFQUFFLElBQUksQ0FBQyxFQUFFO0lBQzFDLE1BQU12RixJQUFJLENBQUNzRixlQUFlLENBQUM7TUFBRUMsS0FBSztNQUFFQyxNQUFNLEVBQUU7SUFBSSxDQUFDLENBQUM7SUFDbEQsTUFBTTNLLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQyxDQUFDQyxXQUFXLENBQUMsQ0FBQztJQUNoQ3ZJLE1BQU0sQ0FBQyxNQUFNbUYsSUFBSSxDQUFDNEQsUUFBUSxDQUFDLE1BQU1HLFFBQVEsQ0FBQ21DLGVBQWUsQ0FBQ0MsV0FBVyxJQUFJTCxNQUFNLENBQUNNLFVBQVUsQ0FBQyxDQUFDLENBQUM3QixJQUFJLENBQUMsSUFBSSxDQUFDO0VBQ3pHO0VBRUEsTUFBTXBCLElBQUksQ0FBQy9DLFNBQVMsQ0FBQyxRQUFRLEVBQUU7SUFBRTFFLElBQUksRUFBRTtFQUFPLENBQUMsQ0FBQyxDQUFDK0osS0FBSyxDQUFDLENBQUM7RUFDeEQsTUFBTTVLLE1BQU0sQ0FBQ3dMLElBQUksQ0FBQ3JLLE1BQU0sQ0FBQ3dFLGFBQWEsQ0FBQyxDQUFDK0QsSUFBSSxDQUFDLENBQUMsQ0FBQztFQUMvQyxNQUFNK0IsWUFBWSxHQUFHL0csSUFBSSxDQUFDQyxTQUFTLENBQUM7SUFBRStHLElBQUksRUFBRSxNQUFNdkcsSUFBSSxDQUFDMkYsT0FBTyxDQUFDLENBQUM7SUFBRWEsT0FBTyxFQUFFLE1BQU14RyxJQUFJLENBQUN5RyxPQUFPLENBQUMsQ0FBQyxDQUFDQyxZQUFZLENBQUMsQ0FBQztJQUFFL0csUUFBUSxFQUFFM0QsTUFBTSxDQUFDMkQ7RUFBUyxDQUFDLENBQUM7RUFDNUk5RSxNQUFNLENBQUN5TCxZQUFZLENBQUMsQ0FBQzdDLEdBQUcsQ0FBQ2tELFNBQVMsQ0FBQ3hMLEtBQUssQ0FBQztBQUMzQyxDQUFDLENBQUM7QUFFRkwsSUFBSSxDQUFDLHlGQUF5RixFQUFFLE9BQU87RUFBRWtGO0FBQUssQ0FBQyxLQUFLO0VBQ2xILE1BQU1oRSxNQUFNLEdBQUcsTUFBTXFFLFVBQVUsQ0FBQ0wsSUFBSSxDQUFDO0VBQ3JDaEUsTUFBTSxDQUFDOEcsWUFBWSxDQUFDLE9BQU8sQ0FBQztFQUM1QixNQUFNOUMsSUFBSSxDQUFDa0QsSUFBSSxDQUFDLGFBQWEsQ0FBQztFQUM5QixNQUFNQyxJQUFJLEdBQUduRCxJQUFJLENBQUNHLE9BQU8sQ0FBQyxpQ0FBaUMsQ0FBQztFQUM1RCxNQUFNdEYsTUFBTSxDQUFDc0ksSUFBSSxDQUFDRyxTQUFTLENBQUMsU0FBUyxDQUFDLENBQUMsQ0FBQ0YsV0FBVyxDQUFDLENBQUM7RUFFckRwSCxNQUFNLENBQUM4RyxZQUFZLENBQUMsY0FBYyxDQUFDO0VBQ25DLE1BQU1LLElBQUksQ0FBQy9DLFNBQVMsQ0FBQyxRQUFRLEVBQUU7SUFBRTFFLElBQUksRUFBRTtFQUFPLENBQUMsQ0FBQyxDQUFDK0osS0FBSyxDQUFDLENBQUM7RUFDeEQsTUFBTTVLLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLHNCQUFzQixDQUFDLENBQUMsQ0FBQ0YsV0FBVyxDQUFDLENBQUM7RUFDbEUsTUFBTXZJLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLHdCQUF3QixDQUFDLENBQUMsQ0FBQ0YsV0FBVyxDQUFDLENBQUM7RUFDcEUsTUFBTXZJLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQ0csU0FBUyxDQUFDLGVBQWUsQ0FBQyxDQUFDLENBQUNGLFdBQVcsQ0FBQyxDQUFDO0VBQzNELEtBQUssTUFBTXdELFdBQVcsSUFBSXhMLGlCQUFpQixFQUFFUCxNQUFNLENBQUMsTUFBTXNJLElBQUksQ0FBQ0ssU0FBUyxDQUFDLENBQUMsQ0FBQyxDQUFDQyxHQUFHLENBQUNrRCxTQUFTLENBQUNDLFdBQVcsQ0FBQztFQUV0RzVLLE1BQU0sQ0FBQzhHLFlBQVksQ0FBQyxPQUFPLENBQUM7RUFDNUIsTUFBTUssSUFBSSxDQUFDL0MsU0FBUyxDQUFDLFFBQVEsRUFBRTtJQUFFMUUsSUFBSSxFQUFFO0VBQU8sQ0FBQyxDQUFDLENBQUMrSixLQUFLLENBQUMsQ0FBQztFQUN4RCxNQUFNNUssTUFBTSxDQUFDc0ksSUFBSSxDQUFDL0MsU0FBUyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUNxRSxhQUFhLENBQUMsb0JBQW9CLENBQUM7RUFDekU1SixNQUFNLENBQUMwRSxJQUFJLENBQUNDLFNBQVMsQ0FBQ3hELE1BQU0sQ0FBQzJELFFBQVEsQ0FBQyxDQUFDLENBQUM4RCxHQUFHLENBQUNrRCxTQUFTLENBQUN4TCxLQUFLLENBQUM7QUFDOUQsQ0FBQyxDQUFDO0FBRUZMLElBQUksQ0FBQyxvRkFBb0YsRUFBRSxPQUFPO0VBQUVrRjtBQUFLLENBQUMsS0FBSztFQUM3RyxNQUFNaEUsTUFBTSxHQUFHLE1BQU1xRSxVQUFVLENBQUNMLElBQUksQ0FBQztFQUNyQ2hFLE1BQU0sQ0FBQzhHLFlBQVksQ0FBQyxRQUFRLENBQUM7RUFDN0IsTUFBTTlDLElBQUksQ0FBQ2tELElBQUksQ0FBQyxhQUFhLENBQUM7RUFDOUIsTUFBTUMsSUFBSSxHQUFHbkQsSUFBSSxDQUFDRyxPQUFPLENBQUMsaUNBQWlDLENBQUM7RUFDNUQsTUFBTXRGLE1BQU0sQ0FBQ3NJLElBQUksQ0FBQy9DLFNBQVMsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDcUUsYUFBYSxDQUFDLG9CQUFvQixDQUFDO0VBRXpFLEtBQUssTUFBTTVJLElBQUksSUFBSSxDQUFDLFNBQVMsRUFBRSxXQUFXLENBQUMsRUFBVztJQUNwREcsTUFBTSxDQUFDOEcsWUFBWSxDQUFDakgsSUFBSSxDQUFDO0lBQ3pCLE1BQU1zSCxJQUFJLENBQUMvQyxTQUFTLENBQUMsUUFBUSxFQUFFO01BQUUxRSxJQUFJLEVBQUU7SUFBTyxDQUFDLENBQUMsQ0FBQytKLEtBQUssQ0FBQyxDQUFDO0lBQ3hELE1BQU01SyxNQUFNLENBQUNzSSxJQUFJLENBQUMvQyxTQUFTLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQ3FFLGFBQWEsQ0FBQyxvQkFBb0IsQ0FBQztFQUMzRTtBQUNGLENBQUMsQ0FBQztBQUVGM0osSUFBSSxDQUFDLHNGQUFzRixFQUFFLE9BQU87RUFBRWtGO0FBQUssQ0FBQyxLQUFLO0VBQy9HLE1BQU1oRSxNQUFNLEdBQUcsTUFBTXFFLFVBQVUsQ0FBQ0wsSUFBSSxDQUFDO0VBQ3JDaEUsTUFBTSxDQUFDOEcsWUFBWSxDQUFDLFlBQVksQ0FBQztFQUNqQyxNQUFNOUMsSUFBSSxDQUFDa0QsSUFBSSxDQUFDLGFBQWEsQ0FBQztFQUM5QixNQUFNckksTUFBTSxDQUFDbUYsSUFBSSxDQUFDSSxTQUFTLENBQUMsU0FBUyxFQUFFO0lBQUUxRSxJQUFJLEVBQUU7RUFBTyxDQUFDLENBQUMsQ0FBQyxDQUFDMEgsV0FBVyxDQUFDLENBQUM7RUFDdkUsTUFBTXZJLE1BQU0sQ0FBQ21GLElBQUksQ0FBQ3NELFNBQVMsQ0FBQyxjQUFjLENBQUMsQ0FBQyxDQUFDRixXQUFXLENBQUMsQ0FBQztFQUMxRHZJLE1BQU0sQ0FBQ21CLE1BQU0sQ0FBQ3dFLGFBQWEsQ0FBQyxDQUFDLENBQUMsQ0FBQytELElBQUksQ0FBQyxDQUFDLENBQUM7RUFDdEMxSixNQUFNLENBQUMsTUFBTW1GLElBQUksQ0FBQ0csT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDcUQsU0FBUyxDQUFDLENBQUMsQ0FBQyxDQUFDQyxHQUFHLENBQUNrRCxTQUFTLENBQUMsaUJBQWlCLENBQUM7QUFDakYsQ0FBQyxDQUFDO0FBRUY3TCxJQUFJLENBQUMsMEVBQTBFLEVBQUUsT0FBTztFQUFFa0Y7QUFBSyxDQUFDLEtBQUs7RUFDbkcsTUFBTWhFLE1BQU0sR0FBRyxNQUFNcUUsVUFBVSxDQUFDTCxJQUFJLENBQUM7RUFDckMsTUFBTUEsSUFBSSxDQUFDa0QsSUFBSSxDQUFDLGFBQWEsQ0FBQztFQUM5QixNQUFNQyxJQUFJLEdBQUduRCxJQUFJLENBQUNHLE9BQU8sQ0FBQyxpQ0FBaUMsQ0FBQztFQUU1RCxLQUFLLE1BQU10QixLQUFLLElBQUksQ0FBQyxRQUFRLEVBQUUsU0FBUyxFQUFFLFVBQVUsRUFBRSxXQUFXLENBQUMsRUFBVztJQUMzRTdDLE1BQU0sQ0FBQytHLFlBQVksQ0FBQ2xFLEtBQUssQ0FBQztJQUMxQixNQUFNc0UsSUFBSSxDQUFDL0MsU0FBUyxDQUFDLFFBQVEsRUFBRTtNQUFFMUUsSUFBSSxFQUFFO0lBQU8sQ0FBQyxDQUFDLENBQUMrSixLQUFLLENBQUMsQ0FBQztJQUN4RCxNQUFNNUssTUFBTSxDQUFDc0ksSUFBSSxDQUFDaEQsT0FBTyxDQUFDLDhCQUE4QnRCLEtBQUssSUFBSSxDQUFDLENBQUMsQ0FBQ3VFLFdBQVcsQ0FBQyxDQUFDO0lBQ2pGLE1BQU12SSxNQUFNLENBQUNzSSxJQUFJLENBQUNoRCxPQUFPLENBQUMsNkJBQTZCdEIsS0FBSyxJQUFJLENBQUMsQ0FBQyxDQUFDNEYsYUFBYSxDQUFDaEYsY0FBYyxDQUFDWixLQUFLLENBQUMsQ0FBQ2MsUUFBUSxDQUFDa0gsY0FBYyxDQUFDLE9BQU8sQ0FBQyxDQUFDO0VBQzFJO0FBQ0YsQ0FBQyxDQUFDO0FBRUYvTCxJQUFJLENBQUMsc0RBQXNELEVBQUUsT0FBTztFQUFFa0Y7QUFBSyxDQUFDLEtBQUs7RUFDL0UsTUFBTWhFLE1BQU0sR0FBRyxNQUFNcUUsVUFBVSxDQUFDTCxJQUFJLEVBQUUsUUFBUSxDQUFDO0VBQy9DLE1BQU1BLElBQUksQ0FBQ2tELElBQUksQ0FBQyxhQUFhLENBQUM7RUFDOUIsTUFBTXJJLE1BQU0sQ0FBQ21GLElBQUksQ0FBQ0csT0FBTyxDQUFDLGlDQUFpQyxDQUFDLENBQUMsQ0FBQ2tELFdBQVcsQ0FBQyxDQUFDLENBQUM7RUFDNUUsTUFBTXhJLE1BQU0sQ0FBQ21GLElBQUksQ0FBQ0csT0FBTyxDQUFDLG9CQUFvQixDQUFDLENBQUMsQ0FBQ2tELFdBQVcsQ0FBQyxDQUFDLENBQUM7RUFDL0R4SSxNQUFNLENBQUNtQixNQUFNLENBQUN3RSxhQUFhLENBQUMsQ0FBQyxDQUFDLENBQUMrRCxJQUFJLENBQUMsQ0FBQyxDQUFDO0VBQ3RDMUosTUFBTSxDQUFDLE1BQU1tRixJQUFJLENBQUNHLE9BQU8sQ0FBQyxNQUFNLENBQUMsQ0FBQ3FELFNBQVMsQ0FBQyxDQUFDLENBQUMsQ0FBQ0MsR0FBRyxDQUFDa0QsU0FBUyxDQUFDLFFBQVEsQ0FBQztBQUN4RSxDQUFDLENBQUM7QUFFRjdMLElBQUksQ0FBQyxpREFBaUQsRUFBRSxPQUFPO0VBQUVrRixJQUFJO0VBQUVZO0FBQVEsQ0FBQyxLQUFLO0VBQ25GLElBQUlKLGFBQWEsR0FBRyxDQUFDO0VBQ3JCLE1BQU1SLElBQUksQ0FBQ2IsS0FBSyxDQUFDLGtDQUFrQyxFQUFFLE1BQU9BLEtBQUssSUFBSztJQUNwRSxNQUFNMkgsU0FBUyxHQUFHLElBQUloRyxHQUFHLENBQUMzQixLQUFLLENBQUN5QixPQUFPLENBQUMsQ0FBQyxDQUFDRyxHQUFHLENBQUMsQ0FBQyxDQUFDO0lBQ2hELElBQUkrRixTQUFTLENBQUM5RixRQUFRLEtBQUssa0JBQWtCLEVBQUVSLGFBQWEsSUFBSSxDQUFDO0lBQ2pFLE1BQU11RyxRQUFRLEdBQUcsTUFBTW5HLE9BQU8sQ0FBQ29HLEdBQUcsQ0FBQyx3QkFBd0JGLFNBQVMsQ0FBQzlGLFFBQVEsR0FBRzhGLFNBQVMsQ0FBQ0csTUFBTSxFQUFFLENBQUM7SUFDbkcsTUFBTTlILEtBQUssQ0FBQ0QsT0FBTyxDQUFDO01BQUVHLE1BQU0sRUFBRTBILFFBQVEsQ0FBQzFILE1BQU0sQ0FBQyxDQUFDO01BQUUrQixPQUFPLEVBQUUyRixRQUFRLENBQUMzRixPQUFPLENBQUMsQ0FBQztNQUFFaEMsSUFBSSxFQUFFLE1BQU0ySCxRQUFRLENBQUMzSCxJQUFJLENBQUM7SUFBRSxDQUFDLENBQUM7RUFDOUcsQ0FBQyxDQUFDO0VBQ0YsTUFBTVksSUFBSSxDQUFDa0QsSUFBSSxDQUFDLG9EQUFvRCxDQUFDO0VBQ3JFLE1BQU1ySSxNQUFNLENBQUNtRixJQUFJLENBQUNJLFNBQVMsQ0FBQyxTQUFTLEVBQUU7SUFBRTFFLElBQUksRUFBRTtFQUFnQixDQUFDLENBQUMsQ0FBQyxDQUFDMEgsV0FBVyxDQUFDLENBQUM7RUFDaEZ2SSxNQUFNLENBQUMyRixhQUFhLENBQUMsQ0FBQytELElBQUksQ0FBQyxDQUFDLENBQUM7RUFDN0IsTUFBTXZFLElBQUksQ0FBQ2tILFVBQVUsQ0FBQztJQUFFQyxRQUFRLEVBQUU7RUFBTyxDQUFDLENBQUM7QUFDN0MsQ0FBQyxDQUFDIiwiaWdub3JlTGlzdCI6W119