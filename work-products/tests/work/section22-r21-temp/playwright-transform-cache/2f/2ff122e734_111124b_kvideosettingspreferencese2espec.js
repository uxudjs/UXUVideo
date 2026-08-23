// ecce741c55bec607193f0fea9039a39649f518b9
import { expect, test } from "@playwright/test";
import axe from "axe-core";
const domainNames = ["account", "sources", "playback", "display", "sync", "data"];
const runtimeConfig = {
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
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context) {
  let accountId = "account-a";
  const documents = new Map();
  const document = id => {
    if (!documents.has(id)) documents.set(id, {
      kind: "config",
      version: 1,
      updatedAt: 1,
      payload: {
        fields: {},
        sources: [],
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
    if (path === "/api/config") return json(route, runtimeConfig);
    if (path === "/api/auth/session") return json(route, {
      authenticated: true,
      session: {
        accountId,
        profileId: accountId,
        username: accountId,
        name: accountId,
        role: "viewer",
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
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    setAccount: next => {
      accountId = next;
    },
    document
  };
}
test.describe("KVideo T17 account preferences", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("applies reviewed defaults, persists live settings, and isolates another account", async ({
    page
  }) => {
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    const domains = page.locator(".settings-domain-list > .settings-domain");
    await expect(domains).toHaveCount(domainNames.length);
    for (const [index, domain] of domainNames.entries()) await expect(domains.nth(index)).toHaveAttribute("data-settings-domain", domain);
    let display = page.locator('[data-settings-section="display"]');
    let sort = page.locator('[data-settings-section="sort"]');
    const sources = page.locator('[data-settings-section="sources"]');
    await expect(display.getByRole("heading", {
      name: "显示设置"
    })).toBeVisible();
    await expect(display.getByLabel("搜索结果显示方式")).toHaveValue("grouped");
    await expect(display.getByLabel("记住滚动位置")).toBeChecked();
    await expect(display.getByLabel("实时延迟显示")).not.toBeChecked();
    await expect(sort.getByLabel("搜索结果排序")).toHaveValue("default");
    expect(await sources.evaluate(node => node.compareDocumentPosition(document.querySelector('[data-settings-section="display"]')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
    expect(await display.evaluate(node => node.compareDocumentPosition(document.querySelector('[data-settings-section="sort"]')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
    await display.getByLabel("搜索结果显示方式").selectOption("grouped");
    await display.getByLabel("实时延迟显示").check();
    await display.getByLabel("记住滚动位置").uncheck();
    await display.getByPlaceholder("输入类目关键词...").fill("伦理");
    await display.getByRole("button", {
      name: "添加",
      exact: true
    }).click();
    await sort.getByLabel("搜索结果排序").selectOption("date-asc");
    await page.goto("./");
    await page.getByRole("button", {
      name: "设为浅色主题"
    }).click();
    await page.goto("./settings");
    display = page.locator('[data-settings-section="display"]');
    await display.getByRole("button", {
      name: /English/
    }).click();
    await expect(page.getByRole("heading", {
      name: "Settings",
      exact: true
    })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect.poll(() => {
      var _worker$document$payl;
      return (_worker$document$payl = worker.document("account-a").payload.fields.locale) === null || _worker$document$payl === void 0 ? void 0 : _worker$document$payl.value;
    }).toBe("en");
    await expect.poll(() => {
      var _worker$document$payl2;
      return (_worker$document$payl2 = worker.document("account-a").payload.fields.theme) === null || _worker$document$payl2 === void 0 ? void 0 : _worker$document$payl2.value;
    }).toBe("light");
    await expect.poll(() => {
      var _worker$document$payl3;
      return (_worker$document$payl3 = worker.document("account-a").payload.fields.rememberScrollPosition) === null || _worker$document$payl3 === void 0 ? void 0 : _worker$document$payl3.value;
    }).toBe(false);
    const accountA = await page.evaluate(() => {
      var _localStorage$getItem;
      return {
        locale: localStorage.getItem("uxuv-locale:account-a"),
        theme: localStorage.getItem("uxuv-theme:account-a"),
        display: localStorage.getItem("uxuv-search-display:v1:account-a:standard"),
        search: JSON.parse((_localStorage$getItem = localStorage.getItem("uxuv-search-policy:v1:account-a:standard")) !== null && _localStorage$getItem !== void 0 ? _localStorage$getItem : "{}")
      };
    });
    expect(accountA).toMatchObject({
      locale: "en",
      theme: "light",
      display: "grouped",
      search: {
        sortBy: "date-asc",
        realtimeLatency: true,
        blockedCategories: ["伦理"]
      }
    });
    await page.reload();
    display = page.locator('[data-settings-section="display"]');
    await expect(page.getByRole("heading", {
      name: "Settings",
      exact: true
    })).toBeVisible();
    await expect(display.getByLabel("Search result display")).toHaveValue("grouped");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    worker.setAccount("account-b");
    await page.reload();
    display = page.locator('[data-settings-section="display"]');
    sort = page.locator('[data-settings-section="sort"]');
    await expect(page.getByRole("heading", {
      name: "设置",
      exact: true
    })).toBeVisible();
    await expect(display.getByLabel("搜索结果显示方式")).toHaveValue("grouped");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(sort.getByLabel("搜索结果排序")).toHaveValue("default");
    await expect(display.getByText("伦理", {
      exact: true
    })).toHaveCount(0);
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      await expect(display).toBeVisible();
      if (width >= 1024) await expect(page.locator(".settings-anchor-nav")).toBeVisible();else await expect(page.locator(".settings-anchor-nav")).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.setViewportSize({
      width: 1024,
      height: 900
    });
    await page.locator('.settings-anchor-nav a[href="#settings-domain-sources"]').click();
    await expect(page).toHaveURL(/#settings-domain-sources$/);
    const undersized = await page.locator(".settings-domain-list button:visible, .settings-domain-list input:visible, .settings-domain-list select:visible, .settings-anchor-nav a:visible").evaluateAll(elements => elements.flatMap(element => {
      const rect = element.getBoundingClientRect();
      return rect.width + 0.01 < 44 || rect.height + 0.01 < 44 ? [`${element.tagName}:${rect.width}x${rect.height}`] : [];
    }));
    expect(undersized).toEqual([]);
    await page.setViewportSize({
      width: 640,
      height: 900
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
  });
  test("migrates legacy global theme and locale once without leaking them to a second account", async ({
    page
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("uxuv-theme", "dark");
      localStorage.setItem("uxuv-locale", "zh-TW");
    });
    const worker = await mockWorker(page.context());
    await page.goto("./settings");
    await expect(page.getByRole("heading", {
      name: "設定",
      exact: true
    })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-theme:account-a"))).toBe("dark");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-locale:account-a"))).toBe("zh-TW");
    worker.setAccount("account-b");
    await page.reload();
    await expect(page.getByRole("heading", {
      name: "设置",
      exact: true
    })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-theme:account-b"))).toBe("system");
    expect(await page.evaluate(() => localStorage.getItem("uxuv-locale:account-b"))).toBe("zh-CN");
  });
  test("keeps the S21-T10 settings structure stable in three languages and four viewports", async ({
    page
  }) => {
    await mockWorker(page.context());
    await page.emulateMedia({
      reducedMotion: "reduce"
    });
    await page.goto("./settings");
    const choices = {
      "zh-CN": "简体中文",
      "zh-TW": "繁體中文",
      en: "English"
    };
    for (const [locale, label] of Object.entries(choices)) {
      await page.locator('[data-settings-section="display"]').getByRole("button", {
        name: new RegExp(label)
      }).click();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const width of [320, 768, 1024, 1440]) {
        await page.setViewportSize({
          width,
          height: 900
        });
        await expect(page.locator(".settings-domain-list")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    }
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwiZG9tYWluTmFtZXMiLCJydW50aW1lQ29uZmlnIiwicmVsZWFzZSIsIndvcmtlciIsInBhZ2VzIiwiYXBpQ29udHJhY3QiLCJzaXRlIiwibmFtZSIsInRpdGxlIiwiZGVzY3JpcHRpb24iLCJpY29uVXJsIiwiY2FwYWJpbGl0aWVzIiwicHJlbWl1bSIsImRhbm1ha3UiLCJhZEtleXdvcmRzIiwidGhpcmRQYXJ0eVNjcmlwdHMiLCJ2aWRlb1RvZ2V0aGVyIiwiZW5hYmxlZCIsInNjcmlwdFVybCIsInNldHRpbmdVcmwiLCJhdXRoZW50aWNhdGVkIiwianNvbiIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImZ1bGZpbGwiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJtb2NrV29ya2VyIiwiY29udGV4dCIsImFjY291bnRJZCIsImRvY3VtZW50cyIsIk1hcCIsImRvY3VtZW50IiwiaWQiLCJoYXMiLCJzZXQiLCJraW5kIiwidmVyc2lvbiIsInVwZGF0ZWRBdCIsInBheWxvYWQiLCJmaWVsZHMiLCJzb3VyY2VzIiwic3Vic2NyaXB0aW9ucyIsInRvbWJzdG9uZXMiLCJnZXQiLCJsaWJyYXJ5IiwiaGlzdG9yeSIsImZhdm9yaXRlcyIsInJlcXVlc3QiLCJwYXRoIiwiVVJMIiwidXJsIiwicGF0aG5hbWUiLCJzZXNzaW9uIiwicHJvZmlsZUlkIiwidXNlcm5hbWUiLCJyb2xlIiwiY3VzdG9tUGVybWlzc2lvbnMiLCJtb2RlIiwibWV0aG9kIiwicG9zdERhdGFKU09OIiwiY3VycmVudCIsIkRhdGUiLCJub3ciLCJlcnJvciIsImNvZGUiLCJzZXRBY2NvdW50IiwibmV4dCIsImRlc2NyaWJlIiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsImNvbG9yU2NoZW1lIiwicGFnZSIsImdvdG8iLCJkb21haW5zIiwibG9jYXRvciIsInRvSGF2ZUNvdW50IiwibGVuZ3RoIiwiaW5kZXgiLCJkb21haW4iLCJlbnRyaWVzIiwibnRoIiwidG9IYXZlQXR0cmlidXRlIiwiZGlzcGxheSIsInNvcnQiLCJnZXRCeVJvbGUiLCJ0b0JlVmlzaWJsZSIsImdldEJ5TGFiZWwiLCJ0b0hhdmVWYWx1ZSIsInRvQmVDaGVja2VkIiwibm90IiwiZXZhbHVhdGUiLCJub2RlIiwiY29tcGFyZURvY3VtZW50UG9zaXRpb24iLCJxdWVyeVNlbGVjdG9yIiwiTm9kZSIsIkRPQ1VNRU5UX1BPU0lUSU9OX0ZPTExPV0lORyIsInRvQmVUcnV0aHkiLCJzZWxlY3RPcHRpb24iLCJjaGVjayIsInVuY2hlY2siLCJnZXRCeVBsYWNlaG9sZGVyIiwiZmlsbCIsImV4YWN0IiwiY2xpY2siLCJwb2xsIiwiX3dvcmtlciRkb2N1bWVudCRwYXlsIiwidmFsdWUiLCJ0b0JlIiwiX3dvcmtlciRkb2N1bWVudCRwYXlsMiIsInRoZW1lIiwiX3dvcmtlciRkb2N1bWVudCRwYXlsMyIsInJlbWVtYmVyU2Nyb2xsUG9zaXRpb24iLCJhY2NvdW50QSIsIl9sb2NhbFN0b3JhZ2UkZ2V0SXRlbSIsImxvY2FsU3RvcmFnZSIsImdldEl0ZW0iLCJzZWFyY2giLCJwYXJzZSIsInRvTWF0Y2hPYmplY3QiLCJzb3J0QnkiLCJyZWFsdGltZUxhdGVuY3kiLCJibG9ja2VkQ2F0ZWdvcmllcyIsInJlbG9hZCIsImdldEJ5VGV4dCIsIndpZHRoIiwic2V0Vmlld3BvcnRTaXplIiwiaGVpZ2h0IiwidG9CZUhpZGRlbiIsImRvY3VtZW50RWxlbWVudCIsInNjcm9sbFdpZHRoIiwid2luZG93IiwiaW5uZXJXaWR0aCIsInRvSGF2ZVVSTCIsInVuZGVyc2l6ZWQiLCJldmFsdWF0ZUFsbCIsImVsZW1lbnRzIiwiZmxhdE1hcCIsImVsZW1lbnQiLCJyZWN0IiwiZ2V0Qm91bmRpbmdDbGllbnRSZWN0IiwidGFnTmFtZSIsInRvRXF1YWwiLCJzdHlsZSIsImZvbnRTaXplIiwic2NhbGVkT3ZlcmZsb3ciLCJxdWVyeVNlbGVjdG9yQWxsIiwiX3JlZiIsIl9lbGVtZW50JGdldEF0dHJpYnV0ZSIsIl9lbGVtZW50JHRleHRDb250ZW50IiwiX2VsZW1lbnQkcGFyZW50RWxlbWVuIiwiX2VsZW1lbnQkcGFyZW50RWxlbWVuMiIsInJpZ2h0IiwiY2xhc3NOYW1lIiwiZ2V0QXR0cmlidXRlIiwidGV4dENvbnRlbnQiLCJ0cmltIiwic2xpY2UiLCJwYXJlbnRFbGVtZW50IiwibGVmdCIsInRvRml4ZWQiLCJhZGRTY3JpcHRUYWciLCJjb250ZW50Iiwic291cmNlIiwidmlvbGF0aW9ucyIsInJlc3VsdCIsInJ1biIsInJ1bk9ubHkiLCJ0eXBlIiwidmFsdWVzIiwiZmlsdGVyIiwiaW1wYWN0IiwiYWRkSW5pdFNjcmlwdCIsInNldEl0ZW0iLCJlbXVsYXRlTWVkaWEiLCJyZWR1Y2VkTW90aW9uIiwiY2hvaWNlcyIsImVuIiwibGFiZWwiLCJPYmplY3QiLCJSZWdFeHAiLCJzY3JvbGxUbyJdLCJzb3VyY2VzIjpbImt2aWRlby1zZXR0aW5ncy1wcmVmZXJlbmNlcy5lMmUuc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBleHBlY3QsIHRlc3QsIHR5cGUgQnJvd3NlckNvbnRleHQsIHR5cGUgUm91dGUgfSBmcm9tIFwiQHBsYXl3cmlnaHQvdGVzdFwiO1xuaW1wb3J0IGF4ZSBmcm9tIFwiYXhlLWNvcmVcIjtcblxuY29uc3QgZG9tYWluTmFtZXMgPSBbXCJhY2NvdW50XCIsIFwic291cmNlc1wiLCBcInBsYXliYWNrXCIsIFwiZGlzcGxheVwiLCBcInN5bmNcIiwgXCJkYXRhXCJdIGFzIGNvbnN0O1xuXG5jb25zdCBydW50aW1lQ29uZmlnID0ge1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIyLjAuMFwiLCBwYWdlczogXCIwLjMuMFwiLCBhcGlDb250cmFjdDogMiB9LFxuICBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZSB2aWRlb1wiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiBmYWxzZSB9LCBhZEtleXdvcmRzOiBbXSxcbiAgdGhpcmRQYXJ0eVNjcmlwdHM6IHsgdmlkZW9Ub2dldGhlcjogeyBlbmFibGVkOiBmYWxzZSwgc2NyaXB0VXJsOiBudWxsLCBzZXR0aW5nVXJsOiBudWxsIH0gfSwgYXV0aGVudGljYXRlZDogdHJ1ZSxcbn07XG5cbnR5cGUgQ29uZmlnRG9jdW1lbnQgPSB7IGtpbmQ6IFwiY29uZmlnXCI7IHZlcnNpb246IG51bWJlcjsgdXBkYXRlZEF0OiBudW1iZXI7IHBheWxvYWQ6IHtcbiAgZmllbGRzOiBSZWNvcmQ8c3RyaW5nLCB7IHZhbHVlOiB1bmtub3duOyB1cGRhdGVkQXQ6IG51bWJlciB9Pjsgc291cmNlczogdW5rbm93bltdOyBzdWJzY3JpcHRpb25zOiB1bmtub3duW107IHRvbWJzdG9uZXM6IHVua25vd25bXTtcbn0gfTtcblxuYXN5bmMgZnVuY3Rpb24ganNvbihyb3V0ZTogUm91dGUsIGJvZHk6IHVua25vd24sIHN0YXR1cyA9IDIwMCkge1xuICBhd2FpdCByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzLCBjb250ZW50VHlwZTogXCJhcHBsaWNhdGlvbi9qc29uXCIsIGJvZHk6IEpTT04uc3RyaW5naWZ5KGJvZHkpIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBtb2NrV29ya2VyKGNvbnRleHQ6IEJyb3dzZXJDb250ZXh0KSB7XG4gIGxldCBhY2NvdW50SWQgPSBcImFjY291bnQtYVwiO1xuICBjb25zdCBkb2N1bWVudHMgPSBuZXcgTWFwPHN0cmluZywgQ29uZmlnRG9jdW1lbnQ+KCk7XG4gIGNvbnN0IGRvY3VtZW50ID0gKGlkOiBzdHJpbmcpID0+IHtcbiAgICBpZiAoIWRvY3VtZW50cy5oYXMoaWQpKSBkb2N1bWVudHMuc2V0KGlkLCB7IGtpbmQ6IFwiY29uZmlnXCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSxcbiAgICAgIHBheWxvYWQ6IHsgZmllbGRzOiB7fSwgc291cmNlczogW10sIHN1YnNjcmlwdGlvbnM6IFtdLCB0b21ic3RvbmVzOiBbXSB9IH0pO1xuICAgIHJldHVybiBkb2N1bWVudHMuZ2V0KGlkKSE7XG4gIH07XG4gIGNvbnN0IGxpYnJhcnkgPSB7IGtpbmQ6IFwibGlicmFyeVwiLCB2ZXJzaW9uOiAxLCB1cGRhdGVkQXQ6IDEsIHBheWxvYWQ6IHsgaGlzdG9yeTogW10sIGZhdm9yaXRlczogW10sIHRvbWJzdG9uZXM6IFtdIH0gfTtcbiAgYXdhaXQgY29udGV4dC5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCByZXF1ZXN0ID0gcm91dGUucmVxdWVzdCgpO1xuICAgIGNvbnN0IHBhdGggPSBuZXcgVVJMKHJlcXVlc3QudXJsKCkpLnBhdGhuYW1lO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lQ29uZmlnKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiKSByZXR1cm4ganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiB0cnVlLCBzZXNzaW9uOiB7XG4gICAgICBhY2NvdW50SWQsIHByb2ZpbGVJZDogYWNjb3VudElkLCB1c2VybmFtZTogYWNjb3VudElkLCBuYW1lOiBhY2NvdW50SWQsIHJvbGU6IFwidmlld2VyXCIsIGN1c3RvbVBlcm1pc3Npb25zOiBbXSwgbW9kZTogXCJtYW5hZ2VkXCIsXG4gICAgfSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgJiYgcmVxdWVzdC5tZXRob2QoKSA9PT0gXCJHRVRcIikgcmV0dXJuIGpzb24ocm91dGUsIGRvY3VtZW50KGFjY291bnRJZCkpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIiAmJiByZXF1ZXN0Lm1ldGhvZCgpID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyBwYXlsb2FkOiBDb25maWdEb2N1bWVudFtcInBheWxvYWRcIl0gfTtcbiAgICAgIGNvbnN0IGN1cnJlbnQgPSBkb2N1bWVudChhY2NvdW50SWQpO1xuICAgICAgZG9jdW1lbnRzLnNldChhY2NvdW50SWQsIHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogY3VycmVudC52ZXJzaW9uICsgMSwgdXBkYXRlZEF0OiBEYXRlLm5vdygpLCBwYXlsb2FkOiBib2R5LnBheWxvYWQgfSk7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgZG9jdW1lbnRzLmdldChhY2NvdW50SWQpKTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIGxpYnJhcnkpO1xuICAgIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICB9KTtcbiAgcmV0dXJuIHsgc2V0QWNjb3VudDogKG5leHQ6IHN0cmluZykgPT4geyBhY2NvdW50SWQgPSBuZXh0OyB9LCBkb2N1bWVudCB9O1xufVxuXG50ZXN0LmRlc2NyaWJlKFwiS1ZpZGVvIFQxNyBhY2NvdW50IHByZWZlcmVuY2VzXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyBsb2NhbGU6IFwiemgtQ05cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiLCBjb2xvclNjaGVtZTogXCJkYXJrXCIgfSk7XG5cbiAgdGVzdChcImFwcGxpZXMgcmV2aWV3ZWQgZGVmYXVsdHMsIHBlcnNpc3RzIGxpdmUgc2V0dGluZ3MsIGFuZCBpc29sYXRlcyBhbm90aGVyIGFjY291bnRcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcbiAgICBjb25zdCBkb21haW5zID0gcGFnZS5sb2NhdG9yKFwiLnNldHRpbmdzLWRvbWFpbi1saXN0ID4gLnNldHRpbmdzLWRvbWFpblwiKTtcbiAgICBhd2FpdCBleHBlY3QoZG9tYWlucykudG9IYXZlQ291bnQoZG9tYWluTmFtZXMubGVuZ3RoKTtcbiAgICBmb3IgKGNvbnN0IFtpbmRleCwgZG9tYWluXSBvZiBkb21haW5OYW1lcy5lbnRyaWVzKCkpIGF3YWl0IGV4cGVjdChkb21haW5zLm50aChpbmRleCkpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtc2V0dGluZ3MtZG9tYWluXCIsIGRvbWFpbik7XG4gICAgbGV0IGRpc3BsYXkgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkaXNwbGF5XCJdJyk7XG4gICAgbGV0IHNvcnQgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJzb3J0XCJdJyk7XG4gICAgY29uc3Qgc291cmNlcyA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInNvdXJjZXNcIl0nKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLmmL7npLrorr7nva5cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheS5nZXRCeUxhYmVsKFwi5pCc57Si57uT5p6c5pi+56S65pa55byPXCIpKS50b0hhdmVWYWx1ZShcImdyb3VwZWRcIik7XG4gICAgYXdhaXQgZXhwZWN0KGRpc3BsYXkuZ2V0QnlMYWJlbChcIuiusOS9j+a7muWKqOS9jee9rlwiKSkudG9CZUNoZWNrZWQoKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheS5nZXRCeUxhYmVsKFwi5a6e5pe25bu26L+f5pi+56S6XCIpKS5ub3QudG9CZUNoZWNrZWQoKTtcbiAgICBhd2FpdCBleHBlY3Qoc29ydC5nZXRCeUxhYmVsKFwi5pCc57Si57uT5p6c5o6S5bqPXCIpKS50b0hhdmVWYWx1ZShcImRlZmF1bHRcIik7XG4gICAgZXhwZWN0KGF3YWl0IHNvdXJjZXMuZXZhbHVhdGUoKG5vZGUpID0+IG5vZGUuY29tcGFyZURvY3VtZW50UG9zaXRpb24oZG9jdW1lbnQucXVlcnlTZWxlY3RvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRpc3BsYXlcIl0nKSEpICYgTm9kZS5ET0NVTUVOVF9QT1NJVElPTl9GT0xMT1dJTkcpKS50b0JlVHJ1dGh5KCk7XG4gICAgZXhwZWN0KGF3YWl0IGRpc3BsYXkuZXZhbHVhdGUoKG5vZGUpID0+IG5vZGUuY29tcGFyZURvY3VtZW50UG9zaXRpb24oZG9jdW1lbnQucXVlcnlTZWxlY3RvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInNvcnRcIl0nKSEpICYgTm9kZS5ET0NVTUVOVF9QT1NJVElPTl9GT0xMT1dJTkcpKS50b0JlVHJ1dGh5KCk7XG5cbiAgICBhd2FpdCBkaXNwbGF5LmdldEJ5TGFiZWwoXCLmkJzntKLnu5PmnpzmmL7npLrmlrnlvI9cIikuc2VsZWN0T3B0aW9uKFwiZ3JvdXBlZFwiKTtcbiAgICBhd2FpdCBkaXNwbGF5LmdldEJ5TGFiZWwoXCLlrp7ml7blu7bov5/mmL7npLpcIikuY2hlY2soKTtcbiAgICBhd2FpdCBkaXNwbGF5LmdldEJ5TGFiZWwoXCLorrDkvY/mu5rliqjkvY3nva5cIikudW5jaGVjaygpO1xuICAgIGF3YWl0IGRpc3BsYXkuZ2V0QnlQbGFjZWhvbGRlcihcIui+k+WFpeexu+ebruWFs+mUruivjS4uLlwiKS5maWxsKFwi5Lym55CGXCIpO1xuICAgIGF3YWl0IGRpc3BsYXkuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmt7vliqBcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBzb3J0LmdldEJ5TGFiZWwoXCLmkJzntKLnu5PmnpzmjpLluo9cIikuc2VsZWN0T3B0aW9uKFwiZGF0ZS1hc2NcIik7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuiuvuS4uua1heiJsuS4u+mimFwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcbiAgICBkaXNwbGF5ID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGlzcGxheVwiXScpO1xuICAgIGF3YWl0IGRpc3BsYXkuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogL0VuZ2xpc2gvIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiU2V0dGluZ3NcIiwgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImxhbmdcIiwgXCJlblwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaHRtbFwiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS10aGVtZVwiLCBcImxpZ2h0XCIpO1xuXG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmRvY3VtZW50KFwiYWNjb3VudC1hXCIpLnBheWxvYWQuZmllbGRzLmxvY2FsZT8udmFsdWUpLnRvQmUoXCJlblwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIuZG9jdW1lbnQoXCJhY2NvdW50LWFcIikucGF5bG9hZC5maWVsZHMudGhlbWU/LnZhbHVlKS50b0JlKFwibGlnaHRcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmRvY3VtZW50KFwiYWNjb3VudC1hXCIpLnBheWxvYWQuZmllbGRzLnJlbWVtYmVyU2Nyb2xsUG9zaXRpb24/LnZhbHVlKS50b0JlKGZhbHNlKTtcbiAgICBjb25zdCBhY2NvdW50QSA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gKHtcbiAgICAgIGxvY2FsZTogbG9jYWxTdG9yYWdlLmdldEl0ZW0oXCJ1eHV2LWxvY2FsZTphY2NvdW50LWFcIiksIHRoZW1lOiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtdGhlbWU6YWNjb3VudC1hXCIpLFxuICAgICAgZGlzcGxheTogbG9jYWxTdG9yYWdlLmdldEl0ZW0oXCJ1eHV2LXNlYXJjaC1kaXNwbGF5OnYxOmFjY291bnQtYTpzdGFuZGFyZFwiKSxcbiAgICAgIHNlYXJjaDogSlNPTi5wYXJzZShsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtc2VhcmNoLXBvbGljeTp2MTphY2NvdW50LWE6c3RhbmRhcmRcIikgPz8gXCJ7fVwiKSxcbiAgICB9KSk7XG4gICAgZXhwZWN0KGFjY291bnRBKS50b01hdGNoT2JqZWN0KHsgbG9jYWxlOiBcImVuXCIsIHRoZW1lOiBcImxpZ2h0XCIsIGRpc3BsYXk6IFwiZ3JvdXBlZFwiLFxuICAgICAgc2VhcmNoOiB7IHNvcnRCeTogXCJkYXRlLWFzY1wiLCByZWFsdGltZUxhdGVuY3k6IHRydWUsIGJsb2NrZWRDYXRlZ29yaWVzOiBbXCLkvKbnkIZcIl0gfSB9KTtcblxuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgZGlzcGxheSA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRpc3BsYXlcIl0nKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJTZXR0aW5nc1wiLCBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheS5nZXRCeUxhYmVsKFwiU2VhcmNoIHJlc3VsdCBkaXNwbGF5XCIpKS50b0hhdmVWYWx1ZShcImdyb3VwZWRcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtdGhlbWVcIiwgXCJsaWdodFwiKTtcblxuICAgIHdvcmtlci5zZXRBY2NvdW50KFwiYWNjb3VudC1iXCIpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgZGlzcGxheSA9IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRpc3BsYXlcIl0nKTtcbiAgICBzb3J0ID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwic29ydFwiXScpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuiuvue9rlwiLCBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheS5nZXRCeUxhYmVsKFwi5pCc57Si57uT5p6c5pi+56S65pa55byPXCIpKS50b0hhdmVWYWx1ZShcImdyb3VwZWRcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtdGhlbWVcIiwgXCJkYXJrXCIpO1xuICAgIGF3YWl0IGV4cGVjdChzb3J0LmdldEJ5TGFiZWwoXCLmkJzntKLnu5PmnpzmjpLluo9cIikpLnRvSGF2ZVZhbHVlKFwiZGVmYXVsdFwiKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheS5nZXRCeVRleHQoXCLkvKbnkIZcIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9IYXZlQ291bnQoMCk7XG5cbiAgICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHtcbiAgICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgICAgYXdhaXQgZXhwZWN0KGRpc3BsYXkpLnRvQmVWaXNpYmxlKCk7XG4gICAgICBpZiAod2lkdGggPj0gMTAyNCkgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5zZXR0aW5ncy1hbmNob3ItbmF2XCIpKS50b0JlVmlzaWJsZSgpO1xuICAgICAgZWxzZSBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLnNldHRpbmdzLWFuY2hvci1uYXZcIikpLnRvQmVIaWRkZW4oKTtcbiAgICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSB3aW5kb3cuaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gICAgfVxuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGg6IDEwMjQsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IHBhZ2UubG9jYXRvcignLnNldHRpbmdzLWFuY2hvci1uYXYgYVtocmVmPVwiI3NldHRpbmdzLWRvbWFpbi1zb3VyY2VzXCJdJykuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZSkudG9IYXZlVVJMKC8jc2V0dGluZ3MtZG9tYWluLXNvdXJjZXMkLyk7XG4gICAgY29uc3QgdW5kZXJzaXplZCA9IGF3YWl0IHBhZ2UubG9jYXRvcihcIi5zZXR0aW5ncy1kb21haW4tbGlzdCBidXR0b246dmlzaWJsZSwgLnNldHRpbmdzLWRvbWFpbi1saXN0IGlucHV0OnZpc2libGUsIC5zZXR0aW5ncy1kb21haW4tbGlzdCBzZWxlY3Q6dmlzaWJsZSwgLnNldHRpbmdzLWFuY2hvci1uYXYgYTp2aXNpYmxlXCIpXG4gICAgICAuZXZhbHVhdGVBbGwoKGVsZW1lbnRzKSA9PiBlbGVtZW50cy5mbGF0TWFwKChlbGVtZW50KSA9PiB7XG4gICAgICAgIGNvbnN0IHJlY3QgPSBlbGVtZW50LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgICAgICByZXR1cm4gcmVjdC53aWR0aCArIDAuMDEgPCA0NCB8fCByZWN0LmhlaWdodCArIDAuMDEgPCA0NCA/IFtgJHtlbGVtZW50LnRhZ05hbWV9OiR7cmVjdC53aWR0aH14JHtyZWN0LmhlaWdodH1gXSA6IFtdO1xuICAgICAgfSkpO1xuICAgIGV4cGVjdCh1bmRlcnNpemVkKS50b0VxdWFsKFtdKTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiA2NDAsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4geyBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGUuZm9udFNpemUgPSBcIjIwMCVcIjsgfSk7XG4gICAgY29uc3Qgc2NhbGVkT3ZlcmZsb3cgPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IFsuLi5kb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsPEhUTUxFbGVtZW50PihcImJvZHkgKlwiKV0uZmxhdE1hcCgoZWxlbWVudCkgPT4ge1xuICAgICAgY29uc3QgcmVjdCA9IGVsZW1lbnQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgICByZXR1cm4gcmVjdC53aWR0aCA+IDAgJiYgcmVjdC5yaWdodCA+IGlubmVyV2lkdGggKyAwLjVcbiAgICAgICAgPyBbYCR7ZWxlbWVudC50YWdOYW1lfS4ke2VsZW1lbnQuY2xhc3NOYW1lfVske2VsZW1lbnQuZ2V0QXR0cmlidXRlKFwiYXJpYS1sYWJlbFwiKSA/PyBlbGVtZW50LnRleHRDb250ZW50Py50cmltKCkuc2xpY2UoMCwgMzIpID8/IFwiXCJ9XUAke2VsZW1lbnQucGFyZW50RWxlbWVudD8uY2xhc3NOYW1lID8/IFwiXCJ9OiR7cmVjdC5sZWZ0LnRvRml4ZWQoMSl9Li4ke3JlY3QucmlnaHQudG9GaXhlZCgxKX0+JHtpbm5lcldpZHRofWBdXG4gICAgICAgIDogW107XG4gICAgfSkpO1xuICAgIGV4cGVjdChzY2FsZWRPdmVyZmxvdykudG9FcXVhbChbXSk7XG4gICAgYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zdHlsZS5mb250U2l6ZSA9IFwiXCI7IH0pO1xuICAgIGF3YWl0IHBhZ2UuYWRkU2NyaXB0VGFnKHsgY29udGVudDogYXhlLnNvdXJjZSB9KTtcbiAgICBjb25zdCB2aW9sYXRpb25zID0gYXdhaXQgcGFnZS5ldmFsdWF0ZShhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCAod2luZG93IGFzIHVua25vd24gYXMgeyBheGU6IHR5cGVvZiBpbXBvcnQoXCJheGUtY29yZVwiKSB9KS5heGUucnVuKGRvY3VtZW50LFxuICAgICAgICB7IHJ1bk9ubHk6IHsgdHlwZTogXCJ0YWdcIiwgdmFsdWVzOiBbXCJ3Y2FnMmFcIiwgXCJ3Y2FnMmFhXCIsIFwid2NhZzIxYWFcIl0gfSB9KTtcbiAgICAgIHJldHVybiByZXN1bHQudmlvbGF0aW9ucy5maWx0ZXIoKHsgaW1wYWN0IH0pID0+IGltcGFjdCA9PT0gXCJzZXJpb3VzXCIgfHwgaW1wYWN0ID09PSBcImNyaXRpY2FsXCIpO1xuICAgIH0pO1xuICAgIGV4cGVjdCh2aW9sYXRpb25zKS50b0VxdWFsKFtdKTtcbiAgfSk7XG5cbiAgdGVzdChcIm1pZ3JhdGVzIGxlZ2FjeSBnbG9iYWwgdGhlbWUgYW5kIGxvY2FsZSBvbmNlIHdpdGhvdXQgbGVha2luZyB0aGVtIHRvIGEgc2Vjb25kIGFjY291bnRcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5hZGRJbml0U2NyaXB0KCgpID0+IHtcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKFwidXh1di10aGVtZVwiLCBcImRhcmtcIik7XG4gICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShcInV4dXYtbG9jYWxlXCIsIFwiemgtVFdcIik7XG4gICAgfSk7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLoqK3lrppcIiwgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtdGhlbWVcIiwgXCJkYXJrXCIpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGxvY2FsU3RvcmFnZS5nZXRJdGVtKFwidXh1di10aGVtZTphY2NvdW50LWFcIikpKS50b0JlKFwiZGFya1wiKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtbG9jYWxlOmFjY291bnQtYVwiKSkpLnRvQmUoXCJ6aC1UV1wiKTtcblxuICAgIHdvcmtlci5zZXRBY2NvdW50KFwiYWNjb3VudC1iXCIpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6K6+572uXCIsIGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCJodG1sXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLXRoZW1lXCIsIFwiZGFya1wiKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtdGhlbWU6YWNjb3VudC1iXCIpKSkudG9CZShcInN5c3RlbVwiKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtbG9jYWxlOmFjY291bnQtYlwiKSkpLnRvQmUoXCJ6aC1DTlwiKTtcbiAgfSk7XG5cbiAgdGVzdChcImtlZXBzIHRoZSBTMjEtVDEwIHNldHRpbmdzIHN0cnVjdHVyZSBzdGFibGUgaW4gdGhyZWUgbGFuZ3VhZ2VzIGFuZCBmb3VyIHZpZXdwb3J0c1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBtb2NrV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmVtdWxhdGVNZWRpYSh7IHJlZHVjZWRNb3Rpb246IFwicmVkdWNlXCIgfSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5nc1wiKTtcbiAgICBjb25zdCBjaG9pY2VzID0geyBcInpoLUNOXCI6IFwi566A5L2T5Lit5paHXCIsIFwiemgtVFdcIjogXCLnuYHpq5TkuK3mlodcIiwgZW46IFwiRW5nbGlzaFwiIH0gYXMgY29uc3Q7XG4gICAgZm9yIChjb25zdCBbbG9jYWxlLCBsYWJlbF0gb2YgT2JqZWN0LmVudHJpZXMoY2hvaWNlcykpIHtcbiAgICAgIGF3YWl0IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cImRpc3BsYXlcIl0nKS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBuZXcgUmVnRXhwKGxhYmVsKSB9KS5jbGljaygpO1xuICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImh0bWxcIikpLnRvSGF2ZUF0dHJpYnV0ZShcImxhbmdcIiwgbG9jYWxlKTtcbiAgICAgIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gd2luZG93LnNjcm9sbFRvKDAsIDApKTtcbiAgICAgIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgICAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICAgICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5zZXR0aW5ncy1kb21haW4tbGlzdFwiKSkudG9CZVZpc2libGUoKTtcbiAgICAgICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IGlubmVyV2lkdGgpKS50b0JlKHRydWUpO1xuICAgICAgfVxuICAgIH1cbiAgfSk7XG59KTtcbiJdLCJtYXBwaW5ncyI6IkFBQUEsU0FBU0EsTUFBTSxFQUFFQyxJQUFJLFFBQXlDLGtCQUFrQjtBQUNoRixPQUFPQyxHQUFHLE1BQU0sVUFBVTtBQUUxQixNQUFNQyxXQUFXLEdBQUcsQ0FBQyxTQUFTLEVBQUUsU0FBUyxFQUFFLFVBQVUsRUFBRSxTQUFTLEVBQUUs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