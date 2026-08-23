// e3d2b35f391f3029f9ad04ba01deb648b6d37f57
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
    description: "Private",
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
const standardFavorite = {
  id: "standard:shared:same",
  updatedAt: 3,
  videoId: "same",
  title: "Standard favorite",
  source: "shared",
  sourceName: "Standard source",
  addedAt: 3,
  mode: "standard"
};
const premiumFavorite = {
  id: "premium:shared:same",
  updatedAt: 4,
  videoId: "same",
  title: "Premium favorite",
  source: "premium-source",
  sourceName: "Premium source",
  addedAt: 4,
  mode: "premium"
};
const standardHistory = {
  id: "standard:shared:same",
  updatedAt: 5,
  videoId: "same",
  title: "Standard history",
  source: "shared",
  episodeIndex: 0,
  playbackPosition: 30,
  duration: 300,
  mode: "standard"
};
const premiumHistory = {
  id: "premium:shared:same",
  updatedAt: 6,
  videoId: "same",
  title: "Premium history",
  source: "premium-source",
  episodeIndex: 1,
  playbackPosition: 60,
  duration: 600,
  mode: "premium"
};
const session = accountId => ({
  accountId,
  profileId: accountId,
  username: accountId,
  name: accountId,
  role: "viewer",
  customPermissions: [],
  mode: "managed"
});
const library = (favorites, history) => ({
  kind: "library",
  version: 1,
  updatedAt: 1,
  payload: {
    favorites,
    history,
    tombstones: []
  }
});
const config = {
  kind: "config",
  version: 1,
  updatedAt: 1,
  payload: {
    fields: {},
    subscriptions: [],
    tombstones: [],
    sources: [{
      id: "shared",
      updatedAt: 1,
      name: "Standard source",
      baseUrl: "https://standard.example",
      enabled: true,
      group: "normal"
    }, {
      id: "premium-source",
      updatedAt: 1,
      name: "Premium source",
      baseUrl: "https://premium.example",
      enabled: true,
      group: "premium"
    }]
  }
};
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockWorker(context) {
  let active = "viewer-one";
  const libraries = new Map([["viewer-one", library([standardFavorite, premiumFavorite], [standardHistory, premiumHistory])], ["viewer-two", library([], [])]]);
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === "/api/config") return json(route, runtime);
    if (url.pathname === "/api/auth/session" && method === "GET") return active ? json(route, {
      authenticated: true,
      session: session(active)
    }) : json(route, {
      authenticated: false
    });
    if (url.pathname === "/api/auth/session" && method === "DELETE") {
      active = null;
      return json(route, {
        authenticated: false
      });
    }
    if (url.pathname === "/api/auth" && method === "POST") {
      const body = route.request().postDataJSON();
      active = body.username && libraries.has(body.username) ? body.username : "viewer-two";
      return json(route, {
        session: session(active)
      });
    }
    if (!active) return json(route, {
      error: {
        code: "UNAUTHORIZED"
      }
    }, 401);
    if (url.pathname === "/api/user/config") return json(route, config);
    if (url.pathname === "/api/user/sync" && method === "GET") return json(route, libraries.get(active));
    if (url.pathname === "/api/user/sync" && method === "POST") {
      const body = route.request().postDataJSON();
      const previous = libraries.get(active);
      const next = {
        kind: "library",
        version: previous.version + 1,
        updatedAt: Date.now(),
        payload: body.payload
      };
      libraries.set(active, next);
      return json(route, next);
    }
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    library: accountId => libraries.get(accountId)
  };
}
test.describe("KVideo T30 Premium library", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark",
    viewport: {
      width: 1440,
      height: 900
    }
  });
  test("isolates Premium records, preserves standard records, and traps keyboard and TV focus", async ({
    page
  }, testInfo) => {
    const worker = await mockWorker(page.context());
    await page.goto("./premium/favorites/");
    await expect(page.getByRole("heading", {
      name: "Premium 收藏"
    })).toBeVisible();
    await expect(page.getByRole("link", {
      name: "查看 Premium favorite"
    })).toHaveAttribute("href", /premium=1/);
    await expect(page.getByText("Standard favorite")).toHaveCount(0);
    await expect(page.getByText("收藏容量：1\/100")).toBeVisible();
    await expect(page.locator(".collection-actions")).toHaveAttribute("data-material", "regular");
    await page.evaluate(() => scrollTo(0, 0));
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({
        width,
        height: 900
      });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`premium-library-${width}.png`),
        animations: "disabled"
      });
    }
    await page.setViewportSize({
      width: 640,
      height: 900
    });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    await page.setViewportSize({
      width: 1440,
      height: 900
    });
    const favoritesToggle = page.getByRole("button", {
      name: "打开收藏夹"
    });
    await expect(favoritesToggle).toHaveAttribute("data-material", "regular");
    await favoritesToggle.click();
    const favoritesDialog = page.getByRole("dialog", {
      name: "收藏夹"
    });
    await expect(favoritesDialog).toHaveAttribute("data-material", "regular");
    await expect(favoritesDialog.getByText("Premium favorite")).toBeVisible();
    await expect(favoritesDialog.getByText("Standard favorite")).toHaveCount(0);
    await expect(favoritesDialog.getByRole("button", {
      name: "关闭收藏夹"
    })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    expect(await page.locator(":focus").evaluate(element => Boolean(element.closest(".favorites-sidebar")))).toBe(true);
    await favoritesDialog.getByRole("button", {
      name: "取消收藏 Premium favorite"
    }).click();
    const favoriteConfirm = page.getByRole("alertdialog", {
      name: "取消这项收藏？"
    });
    await expect(favoriteConfirm).toHaveAttribute("data-material", "regular");
    expect(await favoriteConfirm.evaluate(element => getComputedStyle(element).backdropFilter)).toBe("none");
    await expect(favoriteConfirm.getByRole("button", {
      name: "取消"
    })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(favoriteConfirm.getByRole("button", {
      name: "确认删除"
    })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(favoritesDialog.getByText("Premium favorite")).toHaveCount(0);
    await expect.poll(() => worker.library("viewer-one").payload.favorites.map(({
      title
    }) => title)).toEqual(["Standard favorite"]);
    await page.keyboard.press("Escape");
    await expect(favoritesToggle).toBeFocused();
    const historyToggle = page.getByRole("button", {
      name: "打开观看历史"
    });
    await expect(historyToggle).toHaveAttribute("data-material", "regular");
    await historyToggle.click();
    const historyDialog = page.getByRole("dialog", {
      name: "观看历史"
    });
    await expect(historyDialog).toHaveAttribute("data-material", "regular");
    await expect(historyDialog.getByRole("link", {
      name: "继续播放 Premium history"
    })).toHaveAttribute("href", /premium=1/);
    await expect(historyDialog.getByText("Standard history")).toHaveCount(0);
    await historyDialog.getByRole("button", {
      name: "清空历史"
    }).click();
    const historyConfirm = page.getByRole("alertdialog", {
      name: "清空全部观看历史？"
    });
    await page.keyboard.press("Escape");
    await expect(historyConfirm).toHaveCount(0);
    await expect(page.locator(":focus")).toBeFocused();
    await historyDialog.getByRole("button", {
      name: "清空历史"
    }).click();
    await page.getByRole("alertdialog").getByRole("button", {
      name: "确认删除"
    }).click();
    await expect(historyDialog.getByText("暂无观看历史")).toBeVisible();
    await expect.poll(() => worker.library("viewer-one").payload.history.map(({
      title
    }) => title)).toEqual(["Standard history"]);
  });
  test("clears the in-memory view on account switch and restores each account's own data", async ({
    page
  }) => {
    await mockWorker(page.context());
    await page.goto("./premium/favorites/");
    await expect(page.getByText("Premium favorite")).toBeVisible();
    await page.getByRole("button", {
      name: "退出登录"
    }).click();
    await page.getByLabel("用户名").fill("viewer-two");
    await page.getByLabel("密码").fill("account-two-password");
    await page.getByRole("button", {
      name: "登录"
    }).click();
    await expect(page.getByText("暂无收藏", {
      exact: true
    })).toBeVisible();
    await expect(page.getByText("Premium favorite")).toHaveCount(0);
    await page.getByRole("button", {
      name: "退出登录"
    }).click();
    await page.getByLabel("用户名").fill("viewer-one");
    await page.getByLabel("密码").fill("account-one-password");
    await page.getByRole("button", {
      name: "登录"
    }).click();
    await expect(page.getByText("Premium favorite")).toBeVisible();
  });
  test("localizes the Premium library and both sidebar controls in all three languages", async ({
    browser
  }) => {
    for (const scenario of [{
      locale: "zh-CN",
      heading: "Premium 收藏",
      favorites: "打开收藏夹",
      history: "打开观看历史"
    }, {
      locale: "zh-TW",
      heading: "Premium 收藏",
      favorites: "開啟收藏夾",
      history: "開啟觀看記錄"
    }, {
      locale: "en-US",
      heading: "Premium favorites",
      favorites: "Open favorites",
      history: "Open watch history"
    }]) {
      const context = await browser.newContext({
        locale: scenario.locale
      });
      await mockWorker(context);
      const page = await context.newPage();
      await page.goto("http://127.0.0.1:4173/premium/favorites/");
      await expect(page.getByRole("heading", {
        name: scenario.heading
      })).toBeVisible();
      await expect(page.getByRole("button", {
        name: scenario.favorites
      })).toBeVisible();
      await expect(page.getByRole("button", {
        name: scenario.history
      })).toBeVisible();
      await context.close();
    }
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwicnVudGltZSIsInJlbGVhc2UiLCJ3b3JrZXIiLCJwYWdlcyIsImFwaUNvbnRyYWN0Iiwic2l0ZSIsIm5hbWUiLCJ0aXRsZSIsImRlc2NyaXB0aW9uIiwiaWNvblVybCIsImNhcGFiaWxpdGllcyIsInByZW1pdW0iLCJkYW5tYWt1IiwiYWRLZXl3b3JkcyIsInRoaXJkUGFydHlTY3JpcHRzIiwidmlkZW9Ub2dldGhlciIsImVuYWJsZWQiLCJzY3JpcHRVcmwiLCJzZXR0aW5nVXJsIiwiYXV0aGVudGljYXRlZCIsInN0YW5kYXJkRmF2b3JpdGUiLCJpZCIsInVwZGF0ZWRBdCIsInZpZGVvSWQiLCJzb3VyY2UiLCJzb3VyY2VOYW1lIiwiYWRkZWRBdCIsIm1vZGUiLCJwcmVtaXVtRmF2b3JpdGUiLCJzdGFuZGFyZEhpc3RvcnkiLCJlcGlzb2RlSW5kZXgiLCJwbGF5YmFja1Bvc2l0aW9uIiwiZHVyYXRpb24iLCJwcmVtaXVtSGlzdG9yeSIsInNlc3Npb24iLCJhY2NvdW50SWQiLCJwcm9maWxlSWQiLCJ1c2VybmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsImxpYnJhcnkiLCJmYXZvcml0ZXMiLCJoaXN0b3J5Iiwia2luZCIsInZlcnNpb24iLCJwYXlsb2FkIiwidG9tYnN0b25lcyIsImNvbmZpZyIsImZpZWxkcyIsInN1YnNjcmlwdGlvbnMiLCJzb3VyY2VzIiwiYmFzZVVybCIsImdyb3VwIiwianNvbiIsInJvdXRlIiwiYm9keSIsInN0YXR1cyIsImZ1bGZpbGwiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJtb2NrV29ya2VyIiwiY29udGV4dCIsImFjdGl2ZSIsImxpYnJhcmllcyIsIk1hcCIsInVybCIsIlVSTCIsInJlcXVlc3QiLCJtZXRob2QiLCJwYXRobmFtZSIsInBvc3REYXRhSlNPTiIsImhhcyIsImVycm9yIiwiY29kZSIsImdldCIsInByZXZpb3VzIiwibmV4dCIsIkRhdGUiLCJub3ciLCJzZXQiLCJkZXNjcmliZSIsInVzZSIsImxvY2FsZSIsInRpbWV6b25lSWQiLCJjb2xvclNjaGVtZSIsInZpZXdwb3J0Iiwid2lkdGgiLCJoZWlnaHQiLCJwYWdlIiwidGVzdEluZm8iLCJnb3RvIiwiZ2V0QnlSb2xlIiwidG9CZVZpc2libGUiLCJ0b0hhdmVBdHRyaWJ1dGUiLCJnZXRCeVRleHQiLCJ0b0hhdmVDb3VudCIsImxvY2F0b3IiLCJldmFsdWF0ZSIsInNjcm9sbFRvIiwic2V0Vmlld3BvcnRTaXplIiwicG9sbCIsImRvY3VtZW50IiwiZG9jdW1lbnRFbGVtZW50Iiwic2Nyb2xsV2lkdGgiLCJpbm5lcldpZHRoIiwidG9CZSIsInNjcmVlbnNob3QiLCJwYXRoIiwib3V0cHV0UGF0aCIsImFuaW1hdGlvbnMiLCJzdHlsZSIsImZvbnRTaXplIiwiZmF2b3JpdGVzVG9nZ2xlIiwiY2xpY2siLCJmYXZvcml0ZXNEaWFsb2ciLCJ0b0JlRm9jdXNlZCIsImtleWJvYXJkIiwicHJlc3MiLCJlbGVtZW50IiwiQm9vbGVhbiIsImNsb3Nlc3QiLCJmYXZvcml0ZUNvbmZpcm0iLCJnZXRDb21wdXRlZFN0eWxlIiwiYmFja2Ryb3BGaWx0ZXIiLCJtYXAiLCJ0b0VxdWFsIiwiaGlzdG9yeVRvZ2dsZSIsImhpc3RvcnlEaWFsb2ciLCJoaXN0b3J5Q29uZmlybSIsImdldEJ5TGFiZWwiLCJmaWxsIiwiZXhhY3QiLCJicm93c2VyIiwic2NlbmFyaW8iLCJoZWFkaW5nIiwibmV3Q29udGV4dCIsIm5ld1BhZ2UiLCJjbG9zZSJdLCJzb3VyY2VzIjpbImt2aWRlby1wcmVtaXVtLWxpYnJhcnkuZTJlLnNwZWMudHMiXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgZXhwZWN0LCB0ZXN0LCB0eXBlIEJyb3dzZXJDb250ZXh0LCB0eXBlIFJvdXRlIH0gZnJvbSBcIkBwbGF5d3JpZ2h0L3Rlc3RcIjtcblxuY29uc3QgcnVudGltZSA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMS4wLjBcIiwgcGFnZXM6IFwiMC4xLjJcIiwgYXBpQ29udHJhY3Q6IDEgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlByaXZhdGVcIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogZmFsc2UgfSwgYWRLZXl3b3JkczogW10sXG4gIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuY29uc3Qgc3RhbmRhcmRGYXZvcml0ZSA9IHsgaWQ6IFwic3RhbmRhcmQ6c2hhcmVkOnNhbWVcIiwgdXBkYXRlZEF0OiAzLCB2aWRlb0lkOiBcInNhbWVcIiwgdGl0bGU6IFwiU3RhbmRhcmQgZmF2b3JpdGVcIixcbiAgc291cmNlOiBcInNoYXJlZFwiLCBzb3VyY2VOYW1lOiBcIlN0YW5kYXJkIHNvdXJjZVwiLCBhZGRlZEF0OiAzLCBtb2RlOiBcInN0YW5kYXJkXCIgfTtcbmNvbnN0IHByZW1pdW1GYXZvcml0ZSA9IHsgaWQ6IFwicHJlbWl1bTpzaGFyZWQ6c2FtZVwiLCB1cGRhdGVkQXQ6IDQsIHZpZGVvSWQ6IFwic2FtZVwiLCB0aXRsZTogXCJQcmVtaXVtIGZhdm9yaXRlXCIsXG4gIHNvdXJjZTogXCJwcmVtaXVtLXNvdXJjZVwiLCBzb3VyY2VOYW1lOiBcIlByZW1pdW0gc291cmNlXCIsIGFkZGVkQXQ6IDQsIG1vZGU6IFwicHJlbWl1bVwiIH07XG5jb25zdCBzdGFuZGFyZEhpc3RvcnkgPSB7IGlkOiBcInN0YW5kYXJkOnNoYXJlZDpzYW1lXCIsIHVwZGF0ZWRBdDogNSwgdmlkZW9JZDogXCJzYW1lXCIsIHRpdGxlOiBcIlN0YW5kYXJkIGhpc3RvcnlcIixcbiAgc291cmNlOiBcInNoYXJlZFwiLCBlcGlzb2RlSW5kZXg6IDAsIHBsYXliYWNrUG9zaXRpb246IDMwLCBkdXJhdGlvbjogMzAwLCBtb2RlOiBcInN0YW5kYXJkXCIgfTtcbmNvbnN0IHByZW1pdW1IaXN0b3J5ID0geyBpZDogXCJwcmVtaXVtOnNoYXJlZDpzYW1lXCIsIHVwZGF0ZWRBdDogNiwgdmlkZW9JZDogXCJzYW1lXCIsIHRpdGxlOiBcIlByZW1pdW0gaGlzdG9yeVwiLFxuICBzb3VyY2U6IFwicHJlbWl1bS1zb3VyY2VcIiwgZXBpc29kZUluZGV4OiAxLCBwbGF5YmFja1Bvc2l0aW9uOiA2MCwgZHVyYXRpb246IDYwMCwgbW9kZTogXCJwcmVtaXVtXCIgfTtcblxudHlwZSBMaWJyYXJ5ID0geyBraW5kOiBcImxpYnJhcnlcIjsgdmVyc2lvbjogbnVtYmVyOyB1cGRhdGVkQXQ6IG51bWJlcjsgcGF5bG9hZDoge1xuICBoaXN0b3J5OiBBcnJheTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj47IGZhdm9yaXRlczogQXJyYXk8UmVjb3JkPHN0cmluZywgdW5rbm93bj4+OyB0b21ic3RvbmVzOiBBcnJheTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj47XG59IH07XG5cbmNvbnN0IHNlc3Npb24gPSAoYWNjb3VudElkOiBzdHJpbmcpID0+ICh7IGFjY291bnRJZCwgcHJvZmlsZUlkOiBhY2NvdW50SWQsIHVzZXJuYW1lOiBhY2NvdW50SWQsIG5hbWU6IGFjY291bnRJZCxcbiAgcm9sZTogXCJ2aWV3ZXJcIiwgY3VzdG9tUGVybWlzc2lvbnM6IFtdLCBtb2RlOiBcIm1hbmFnZWRcIiB9KTtcbmNvbnN0IGxpYnJhcnkgPSAoZmF2b3JpdGVzOiBBcnJheTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj4sIGhpc3Rvcnk6IEFycmF5PFJlY29yZDxzdHJpbmcsIHVua25vd24+Pik6IExpYnJhcnkgPT4gKHtcbiAga2luZDogXCJsaWJyYXJ5XCIsIHZlcnNpb246IDEsIHVwZGF0ZWRBdDogMSwgcGF5bG9hZDogeyBmYXZvcml0ZXMsIGhpc3RvcnksIHRvbWJzdG9uZXM6IFtdIH0sXG59KTtcbmNvbnN0IGNvbmZpZyA9IHsga2luZDogXCJjb25maWdcIiwgdmVyc2lvbjogMSwgdXBkYXRlZEF0OiAxLCBwYXlsb2FkOiB7IGZpZWxkczoge30sIHN1YnNjcmlwdGlvbnM6IFtdLCB0b21ic3RvbmVzOiBbXSwgc291cmNlczogW1xuICB7IGlkOiBcInNoYXJlZFwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiU3RhbmRhcmQgc291cmNlXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9zdGFuZGFyZC5leGFtcGxlXCIsIGVuYWJsZWQ6IHRydWUsIGdyb3VwOiBcIm5vcm1hbFwiIH0sXG4gIHsgaWQ6IFwicHJlbWl1bS1zb3VyY2VcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIlByZW1pdW0gc291cmNlXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9wcmVtaXVtLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSwgZ3JvdXA6IFwicHJlbWl1bVwiIH0sXG5dIH0gfTtcblxuYXN5bmMgZnVuY3Rpb24ganNvbihyb3V0ZTogUm91dGUsIGJvZHk6IHVua25vd24sIHN0YXR1cyA9IDIwMCkge1xuICBhd2FpdCByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzLCBjb250ZW50VHlwZTogXCJhcHBsaWNhdGlvbi9qc29uXCIsIGJvZHk6IEpTT04uc3RyaW5naWZ5KGJvZHkpIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBtb2NrV29ya2VyKGNvbnRleHQ6IEJyb3dzZXJDb250ZXh0KSB7XG4gIGxldCBhY3RpdmU6IHN0cmluZyB8IG51bGwgPSBcInZpZXdlci1vbmVcIjtcbiAgY29uc3QgbGlicmFyaWVzID0gbmV3IE1hcDxzdHJpbmcsIExpYnJhcnk+KFtcbiAgICBbXCJ2aWV3ZXItb25lXCIsIGxpYnJhcnkoW3N0YW5kYXJkRmF2b3JpdGUsIHByZW1pdW1GYXZvcml0ZV0sIFtzdGFuZGFyZEhpc3RvcnksIHByZW1pdW1IaXN0b3J5XSldLFxuICAgIFtcInZpZXdlci10d29cIiwgbGlicmFyeShbXSwgW10pXSxcbiAgXSk7XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgdXJsID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpO1xuICAgIGNvbnN0IG1ldGhvZCA9IHJvdXRlLnJlcXVlc3QoKS5tZXRob2QoKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIgJiYgbWV0aG9kID09PSBcIkdFVFwiKSByZXR1cm4gYWN0aXZlXG4gICAgICA/IGpzb24ocm91dGUsIHsgYXV0aGVudGljYXRlZDogdHJ1ZSwgc2Vzc2lvbjogc2Vzc2lvbihhY3RpdmUpIH0pIDoganNvbihyb3V0ZSwgeyBhdXRoZW50aWNhdGVkOiBmYWxzZSB9KTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIgJiYgbWV0aG9kID09PSBcIkRFTEVURVwiKSB7IGFjdGl2ZSA9IG51bGw7IHJldHVybiBqc29uKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IGZhbHNlIH0pOyB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2F1dGhcIiAmJiBtZXRob2QgPT09IFwiUE9TVFwiKSB7XG4gICAgICBjb25zdCBib2R5ID0gcm91dGUucmVxdWVzdCgpLnBvc3REYXRhSlNPTigpIGFzIHsgdXNlcm5hbWU/OiBzdHJpbmcgfTtcbiAgICAgIGFjdGl2ZSA9IGJvZHkudXNlcm5hbWUgJiYgbGlicmFyaWVzLmhhcyhib2R5LnVzZXJuYW1lKSA/IGJvZHkudXNlcm5hbWUgOiBcInZpZXdlci10d29cIjtcbiAgICAgIHJldHVybiBqc29uKHJvdXRlLCB7IHNlc3Npb246IHNlc3Npb24oYWN0aXZlKSB9KTtcbiAgICB9XG4gICAgaWYgKCFhY3RpdmUpIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiVU5BVVRIT1JJWkVEXCIgfSB9LCA0MDEpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL2NvbmZpZ1wiKSByZXR1cm4ganNvbihyb3V0ZSwgY29uZmlnKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvdXNlci9zeW5jXCIgJiYgbWV0aG9kID09PSBcIkdFVFwiKSByZXR1cm4ganNvbihyb3V0ZSwgbGlicmFyaWVzLmdldChhY3RpdmUpKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvdXNlci9zeW5jXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJvdXRlLnJlcXVlc3QoKS5wb3N0RGF0YUpTT04oKSBhcyB7IHBheWxvYWQ6IExpYnJhcnlbXCJwYXlsb2FkXCJdIH07XG4gICAgICBjb25zdCBwcmV2aW91cyA9IGxpYnJhcmllcy5nZXQoYWN0aXZlKSE7XG4gICAgICBjb25zdCBuZXh0ID0geyBraW5kOiBcImxpYnJhcnlcIiBhcyBjb25zdCwgdmVyc2lvbjogcHJldmlvdXMudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSwgcGF5bG9hZDogYm9keS5wYXlsb2FkIH07XG4gICAgICBsaWJyYXJpZXMuc2V0KGFjdGl2ZSwgbmV4dCk7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgbmV4dCk7XG4gICAgfVxuICAgIHJldHVybiBqc29uKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICB9KTtcbiAgcmV0dXJuIHsgbGlicmFyeTogKGFjY291bnRJZDogc3RyaW5nKSA9PiBsaWJyYXJpZXMuZ2V0KGFjY291bnRJZCkhIH07XG59XG5cbnRlc3QuZGVzY3JpYmUoXCJLVmlkZW8gVDMwIFByZW1pdW0gbGlicmFyeVwiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiwgY29sb3JTY2hlbWU6IFwiZGFya1wiLCB2aWV3cG9ydDogeyB3aWR0aDogMTQ0MCwgaGVpZ2h0OiA5MDAgfSB9KTtcblxuICB0ZXN0KFwiaXNvbGF0ZXMgUHJlbWl1bSByZWNvcmRzLCBwcmVzZXJ2ZXMgc3RhbmRhcmQgcmVjb3JkcywgYW5kIHRyYXBzIGtleWJvYXJkIGFuZCBUViBmb2N1c1wiLCBhc3luYyAoeyBwYWdlIH0sIHRlc3RJbmZvKSA9PiB7XG4gICAgY29uc3Qgd29ya2VyID0gYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wcmVtaXVtL2Zhdm9yaXRlcy9cIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiUHJlbWl1bSDmlLbol49cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogXCLmn6XnnIsgUHJlbWl1bSBmYXZvcml0ZVwiIH0pKS50b0hhdmVBdHRyaWJ1dGUoXCJocmVmXCIsIC9wcmVtaXVtPTEvKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCJTdGFuZGFyZCBmYXZvcml0ZVwiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlUZXh0KFwi5pS26JeP5a656YeP77yaMVxcLzEwMFwiKSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmNvbGxlY3Rpb24tYWN0aW9uc1wiKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1tYXRlcmlhbFwiLCBcInJlZ3VsYXJcIik7XG5cbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHNjcm9sbFRvKDAsIDApKTtcbiAgICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHtcbiAgICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gcGFnZS5ldmFsdWF0ZSgoKSA9PiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGggPD0gaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gICAgICBhd2FpdCBwYWdlLnNjcmVlbnNob3QoeyBwYXRoOiB0ZXN0SW5mby5vdXRwdXRQYXRoKGBwcmVtaXVtLWxpYnJhcnktJHt3aWR0aH0ucG5nYCksIGFuaW1hdGlvbnM6IFwiZGlzYWJsZWRcIiB9KTtcbiAgICB9XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogNjQwLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHsgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnN0eWxlLmZvbnRTaXplID0gXCIyMDAlXCI7IH0pO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSBpbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgICBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHsgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnN0eWxlLmZvbnRTaXplID0gXCJcIjsgfSk7XG4gICAgYXdhaXQgcGFnZS5zZXRWaWV3cG9ydFNpemUoeyB3aWR0aDogMTQ0MCwgaGVpZ2h0OiA5MDAgfSk7XG5cbiAgICBjb25zdCBmYXZvcml0ZXNUb2dnbGUgPSBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5omT5byA5pS26JeP5aS5XCIgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGZhdm9yaXRlc1RvZ2dsZSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1tYXRlcmlhbFwiLCBcInJlZ3VsYXJcIik7XG4gICAgYXdhaXQgZmF2b3JpdGVzVG9nZ2xlLmNsaWNrKCk7XG4gICAgY29uc3QgZmF2b3JpdGVzRGlhbG9nID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIuaUtuiXj+WkuVwiIH0pO1xuICAgIGF3YWl0IGV4cGVjdChmYXZvcml0ZXNEaWFsb2cpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbWF0ZXJpYWxcIiwgXCJyZWd1bGFyXCIpO1xuICAgIGF3YWl0IGV4cGVjdChmYXZvcml0ZXNEaWFsb2cuZ2V0QnlUZXh0KFwiUHJlbWl1bSBmYXZvcml0ZVwiKSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoZmF2b3JpdGVzRGlhbG9nLmdldEJ5VGV4dChcIlN0YW5kYXJkIGZhdm9yaXRlXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QoZmF2b3JpdGVzRGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5YWz6Zet5pS26JeP5aS5XCIgfSkpLnRvQmVGb2N1c2VkKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkFycm93RG93blwiKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5sb2NhdG9yKFwiOmZvY3VzXCIpLmV2YWx1YXRlKChlbGVtZW50KSA9PiBCb29sZWFuKGVsZW1lbnQuY2xvc2VzdChcIi5mYXZvcml0ZXMtc2lkZWJhclwiKSkpKS50b0JlKHRydWUpO1xuICAgIGF3YWl0IGZhdm9yaXRlc0RpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWPlua2iOaUtuiXjyBQcmVtaXVtIGZhdm9yaXRlXCIgfSkuY2xpY2soKTtcbiAgICBjb25zdCBmYXZvcml0ZUNvbmZpcm0gPSBwYWdlLmdldEJ5Um9sZShcImFsZXJ0ZGlhbG9nXCIsIHsgbmFtZTogXCLlj5bmtojov5npobnmlLbol4/vvJ9cIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoZmF2b3JpdGVDb25maXJtKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLW1hdGVyaWFsXCIsIFwicmVndWxhclwiKTtcbiAgICBleHBlY3QoYXdhaXQgZmF2b3JpdGVDb25maXJtLmV2YWx1YXRlKChlbGVtZW50KSA9PiBnZXRDb21wdXRlZFN0eWxlKGVsZW1lbnQpLmJhY2tkcm9wRmlsdGVyKSkudG9CZShcIm5vbmVcIik7XG4gICAgYXdhaXQgZXhwZWN0KGZhdm9yaXRlQ29uZmlybS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWPlua2iFwiIH0pKS50b0JlRm9jdXNlZCgpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJBcnJvd1JpZ2h0XCIpO1xuICAgIGF3YWl0IGV4cGVjdChmYXZvcml0ZUNvbmZpcm0uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnoa7orqTliKDpmaRcIiB9KSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRW50ZXJcIik7XG4gICAgYXdhaXQgZXhwZWN0KGZhdm9yaXRlc0RpYWxvZy5nZXRCeVRleHQoXCJQcmVtaXVtIGZhdm9yaXRlXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiB3b3JrZXIubGlicmFyeShcInZpZXdlci1vbmVcIikucGF5bG9hZC5mYXZvcml0ZXMubWFwKCh7IHRpdGxlIH0pID0+IHRpdGxlKSkudG9FcXVhbChbXCJTdGFuZGFyZCBmYXZvcml0ZVwiXSk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkVzY2FwZVwiKTtcbiAgICBhd2FpdCBleHBlY3QoZmF2b3JpdGVzVG9nZ2xlKS50b0JlRm9jdXNlZCgpO1xuXG4gICAgY29uc3QgaGlzdG9yeVRvZ2dsZSA9IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmiZPlvIDop4LnnIvljoblj7JcIiB9KTtcbiAgICBhd2FpdCBleHBlY3QoaGlzdG9yeVRvZ2dsZSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1tYXRlcmlhbFwiLCBcInJlZ3VsYXJcIik7XG4gICAgYXdhaXQgaGlzdG9yeVRvZ2dsZS5jbGljaygpO1xuICAgIGNvbnN0IGhpc3RvcnlEaWFsb2cgPSBwYWdlLmdldEJ5Um9sZShcImRpYWxvZ1wiLCB7IG5hbWU6IFwi6KeC55yL5Y6G5Y+yXCIgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGhpc3RvcnlEaWFsb2cpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbWF0ZXJpYWxcIiwgXCJyZWd1bGFyXCIpO1xuICAgIGF3YWl0IGV4cGVjdChoaXN0b3J5RGlhbG9nLmdldEJ5Um9sZShcImxpbmtcIiwgeyBuYW1lOiBcIue7p+e7reaSreaUviBQcmVtaXVtIGhpc3RvcnlcIiB9KSkudG9IYXZlQXR0cmlidXRlKFwiaHJlZlwiLCAvcHJlbWl1bT0xLyk7XG4gICAgYXdhaXQgZXhwZWN0KGhpc3RvcnlEaWFsb2cuZ2V0QnlUZXh0KFwiU3RhbmRhcmQgaGlzdG9yeVwiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgaGlzdG9yeURpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua4heepuuWOhuWPslwiIH0pLmNsaWNrKCk7XG4gICAgY29uc3QgaGlzdG9yeUNvbmZpcm0gPSBwYWdlLmdldEJ5Um9sZShcImFsZXJ0ZGlhbG9nXCIsIHsgbmFtZTogXCLmuIXnqbrlhajpg6jop4LnnIvljoblj7LvvJ9cIiB9KTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuICAgIGF3YWl0IGV4cGVjdChoaXN0b3J5Q29uZmlybSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIjpmb2N1c1wiKSkudG9CZUZvY3VzZWQoKTtcbiAgICBhd2FpdCBoaXN0b3J5RGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5riF56m65Y6G5Y+yXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImFsZXJ0ZGlhbG9nXCIpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi56Gu6K6k5Yig6ZmkXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QoaGlzdG9yeURpYWxvZy5nZXRCeVRleHQoXCLmmoLml6Dop4LnnIvljoblj7JcIikpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLmxpYnJhcnkoXCJ2aWV3ZXItb25lXCIpLnBheWxvYWQuaGlzdG9yeS5tYXAoKHsgdGl0bGUgfSkgPT4gdGl0bGUpKS50b0VxdWFsKFtcIlN0YW5kYXJkIGhpc3RvcnlcIl0pO1xuICB9KTtcblxuICB0ZXN0KFwiY2xlYXJzIHRoZSBpbi1tZW1vcnkgdmlldyBvbiBhY2NvdW50IHN3aXRjaCBhbmQgcmVzdG9yZXMgZWFjaCBhY2NvdW50J3Mgb3duIGRhdGFcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgbW9ja1dvcmtlcihwYWdlLmNvbnRleHQoKSk7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wcmVtaXVtL2Zhdm9yaXRlcy9cIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlUZXh0KFwiUHJlbWl1bSBmYXZvcml0ZVwiKSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YCA5Ye655m75b2VXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLnlKjmiLflkI1cIikuZmlsbChcInZpZXdlci10d29cIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi5a+G56CBXCIpLmZpbGwoXCJhY2NvdW50LXR3by1wYXNzd29yZFwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55m75b2VXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLmmoLml6DmlLbol49cIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCJQcmVtaXVtIGZhdm9yaXRlXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YCA5Ye655m75b2VXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLnlKjmiLflkI1cIikuZmlsbChcInZpZXdlci1vbmVcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi5a+G56CBXCIpLmZpbGwoXCJhY2NvdW50LW9uZS1wYXNzd29yZFwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55m75b2VXCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCJQcmVtaXVtIGZhdm9yaXRlXCIpKS50b0JlVmlzaWJsZSgpO1xuICB9KTtcblxuICB0ZXN0KFwibG9jYWxpemVzIHRoZSBQcmVtaXVtIGxpYnJhcnkgYW5kIGJvdGggc2lkZWJhciBjb250cm9scyBpbiBhbGwgdGhyZWUgbGFuZ3VhZ2VzXCIsIGFzeW5jICh7IGJyb3dzZXIgfSkgPT4ge1xuICAgIGZvciAoY29uc3Qgc2NlbmFyaW8gb2YgW1xuICAgICAgeyBsb2NhbGU6IFwiemgtQ05cIiwgaGVhZGluZzogXCJQcmVtaXVtIOaUtuiXj1wiLCBmYXZvcml0ZXM6IFwi5omT5byA5pS26JeP5aS5XCIsIGhpc3Rvcnk6IFwi5omT5byA6KeC55yL5Y6G5Y+yXCIgfSxcbiAgICAgIHsgbG9jYWxlOiBcInpoLVRXXCIsIGhlYWRpbmc6IFwiUHJlbWl1bSDmlLbol49cIiwgZmF2b3JpdGVzOiBcIumWi+WVn+aUtuiXj+WkvlwiLCBoaXN0b3J5OiBcIumWi+WVn+ingOeci+iomOmMhFwiIH0sXG4gICAgICB7IGxvY2FsZTogXCJlbi1VU1wiLCBoZWFkaW5nOiBcIlByZW1pdW0gZmF2b3JpdGVzXCIsIGZhdm9yaXRlczogXCJPcGVuIGZhdm9yaXRlc1wiLCBoaXN0b3J5OiBcIk9wZW4gd2F0Y2ggaGlzdG9yeVwiIH0sXG4gICAgXSkge1xuICAgICAgY29uc3QgY29udGV4dCA9IGF3YWl0IGJyb3dzZXIubmV3Q29udGV4dCh7IGxvY2FsZTogc2NlbmFyaW8ubG9jYWxlIH0pO1xuICAgICAgYXdhaXQgbW9ja1dvcmtlcihjb250ZXh0KTtcbiAgICAgIGNvbnN0IHBhZ2UgPSBhd2FpdCBjb250ZXh0Lm5ld1BhZ2UoKTtcbiAgICAgIGF3YWl0IHBhZ2UuZ290byhcImh0dHA6Ly8xMjcuMC4wLjE6NDE3My9wcmVtaXVtL2Zhdm9yaXRlcy9cIik7XG4gICAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogc2NlbmFyaW8uaGVhZGluZyB9KSkudG9CZVZpc2libGUoKTtcbiAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IHNjZW5hcmlvLmZhdm9yaXRlcyB9KSkudG9CZVZpc2libGUoKTtcbiAgICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IHNjZW5hcmlvLmhpc3RvcnkgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgICBhd2FpdCBjb250ZXh0LmNsb3NlKCk7XG4gICAgfVxuICB9KTtcbn0pO1xuIl0sIm1hcHBpbmdzIjoiQUFBQSxTQUFTQSxNQUFNLEVBQUVDLElBQUksUUFBeUMsa0JBQWtCO0FBRWhGLE1BQU1DLE9BQU8sR0FBRztFQUNkQyxPQUFPLEVBQUU7SUFBRUMsTUFBTSxFQUFFLE9BQU87SUFBRUMsS0FBSyxFQUFFLE9BQU87SUFBRUMsV0FBVyxFQUFFO0VBQUUsQ0FBQztFQUM1REMsSUFBSSxFQUFFO0lBQUVDLElBQUksRUFBRSxVQUFVO0lBQUVDLEtBQUssRUFBRSxVQUFVO0lBQUVDLFdBQVcsRUFBRSxTQUFTO0lBQUVDLE9BQU8sRUFBRTtFQUFZLENBQUM7RUFDM0ZDLFlBQVksRUFBRTtJQUFFQyxPQUFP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