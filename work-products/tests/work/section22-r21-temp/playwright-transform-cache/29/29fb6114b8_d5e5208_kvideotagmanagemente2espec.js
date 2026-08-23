// 8a9844cbd4ac8d115f199e7384599b18e51809d7
import { expect, test } from "@playwright/test";
import axe from "axe-core";
const session = {
  accountId: "viewer-tags",
  profileId: "viewer-tags",
  username: "viewer",
  name: "Viewer",
  role: "viewer",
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
const history = [{
  id: "history-a",
  updatedAt: 2,
  videoId: "watched-a",
  title: "看过甲",
  source: "fixture"
}, {
  id: "history-b",
  updatedAt: 1,
  videoId: "watched-b",
  title: "看过乙",
  source: "fixture"
}];
const syncDocument = kind => ({
  kind,
  version: 0,
  updatedAt: null,
  payload: kind === "config" ? {
    fields: {},
    sources: [{
      id: "source",
      updatedAt: 1,
      name: "Fixture",
      baseUrl: "https://media.example",
      enabled: true
    }],
    subscriptions: [],
    tombstones: []
  } : {
    history,
    favorites: [],
    tombstones: []
  }
});
const subject = (id, title = id) => ({
  id,
  title,
  cover: "placeholder-poster.svg",
  rate: "8.8",
  url: ""
});
async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
async function mockT09Worker(context, delaySecondPage = false) {
  const recommendationRequests = [];
  let releaseSecondPage = () => {};
  const secondPageGate = delaySecondPage ? new Promise(resolve => {
    releaseSecondPage = resolve;
  }) : Promise.resolve();
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/config") return json(route, runtimeConfig);
    if (url.pathname === "/api/auth/session") return json(route, {
      authenticated: true,
      session
    });
    if (url.pathname === "/api/user/config") return json(route, syncDocument("config"));
    if (url.pathname === "/api/user/sync") return json(route, syncDocument("library"));
    if (url.pathname === "/api/douban/tags") {
      return json(route, {
        tags: url.searchParams.get("type") === "tv" ? ["热门", "纪录片"] : ["热门", "喜剧", "动作"]
      });
    }
    if (url.pathname === "/api/douban/recommend") {
      recommendationRequests.push(route.request().url());
      const type = url.searchParams.get("type");
      const tag = url.searchParams.get("tag");
      const start = Number(url.searchParams.get("page_start"));
      if (tag === "看过甲") return json(route, {
        subjects: start === 0 ? [subject("watched-a", "看过甲"), subject("shared", "共同推荐"), subject("rec-a", "推荐甲"), ...Array.from({
          length: 5
        }, (_, index) => subject(`rec-a-${index}`, `甲类推荐 ${index}`))] : [subject("shared", "共同推荐"), subject("rec-more-a", "推荐更多甲")]
      });
      if (tag === "看过乙") return json(route, {
        subjects: start === 0 ? [subject("shared", "共同推荐"), subject("rec-b", "推荐乙"), ...Array.from({
          length: 6
        }, (_, index) => subject(`rec-b-${index}`, `乙类推荐 ${index}`))] : [subject("rec-more-a", "推荐更多甲"), subject("rec-more-b", "推荐更多乙")]
      });
      if (type === "tv") return json(route, {
        subjects: Array.from({
          length: 20
        }, (_, index) => subject(`tv-${start + index}`, `电视剧 ${start + index}`))
      });
      if (start === 20) {
        await secondPageGate;
        const subjects = delaySecondPage ? [subject("stale-movie", "过期电影")] : [subject("popular-19", "热门 19"), subject("popular-20", "热门 20"), subject("popular-21", "热门 21")];
        try {
          return await json(route, {
            subjects
          });
        } catch {
          return;
        }
      }
      return json(route, {
        subjects: Array.from({
          length: 20
        }, (_, index) => subject(`popular-${index}`, `热门 ${index}`))
      });
    }
    if (url.pathname === "/api/search-parallel") {
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: "data: {\"type\":\"complete\"}\n\n"
      });
    }
    return json(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  return {
    recommendationRequests,
    releaseSecondPage
  };
}
test.describe("KVideo T09 tags, recommendations, and pagination", () => {
  test.use({
    locale: "zh-CN",
    timezoneId: "Asia/Taipei",
    colorScheme: "dark"
  });
  test("adds, deletes, restores, keyboard-sorts, and isolates persisted tags", async ({
    page
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("uxuv-home-tags:v1:viewer-tags:premium:movie", JSON.stringify(["Premium仅"]));
    });
    const worker = await mockT09Worker(page.context());
    await page.setViewportSize({
      width: 1024,
      height: 900
    });
    await page.goto("./");
    const managerBox = await page.getByRole("button", {
      name: "管理标签"
    }).boundingBox();
    const recommendationTagBox = await page.getByRole("button", {
      name: "为你推荐",
      exact: true
    }).boundingBox();
    expect(managerBox && {
      x: Math.round(managerBox.x),
      y: Math.round(managerBox.y),
      height: Math.round(managerBox.height)
    }).toEqual({
      x: 32,
      y: 366,
      height: 20
    });
    expect(recommendationTagBox && {
      x: Math.round(recommendationTagBox.x),
      y: Math.round(recommendationTagBox.y),
      height: Math.round(recommendationTagBox.height)
    }).toEqual({
      x: 94,
      y: 418,
      height: 40
    });
    await page.setViewportSize({
      width: 320,
      height: 1000
    });
    const mobileManagerBox = await page.getByRole("button", {
      name: "管理标签"
    }).boundingBox();
    const mobileRecommendationTagBox = await page.getByRole("button", {
      name: "为你推荐",
      exact: true
    }).boundingBox();
    expect(mobileManagerBox && {
      x: Math.round(mobileManagerBox.x),
      y: Math.round(mobileManagerBox.y),
      height: Math.round(mobileManagerBox.height)
    }).toEqual({
      x: 16,
      y: 336,
      height: 20
    });
    expect(mobileRecommendationTagBox && {
      x: Math.round(mobileRecommendationTagBox.x),
      y: Math.round(mobileRecommendationTagBox.y),
      height: Math.round(mobileRecommendationTagBox.height)
    }).toEqual({
      x: 78,
      y: 388,
      height: 40
    });
    await page.getByRole("button", {
      name: "为你推荐",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "电影",
      exact: true
    })).toHaveCount(0);
    await expect(page.getByRole("button", {
      name: "播放 推荐甲"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "播放 推荐乙"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "播放 看过甲"
    })).toHaveCount(0);
    await expect(page.getByRole("button", {
      name: "播放 共同推荐"
    })).toHaveCount(1);
    await page.locator("[data-infinite-sentinel]").scrollIntoViewIfNeeded();
    await expect.poll(() => worker.recommendationRequests.some(request => {
      const url = new URL(request);
      return url.searchParams.get("tag") === "看过甲" && url.searchParams.get("page_start") === "8";
    })).toBe(true);
    await expect(page.getByRole("button", {
      name: "播放 推荐更多甲"
    })).toBeVisible();
    await page.getByRole("button", {
      name: "热门",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "电影",
      exact: true
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "Premium仅",
      exact: true
    })).toHaveCount(0);
    await page.getByRole("button", {
      name: "管理标签"
    }).click();
    await expect(page.locator(".kvideo-popular-feed")).toHaveCount(0);
    await page.addScriptTag({
      content: axe.source
    });
    const violations = await page.evaluate(async () => {
      const api = window.axe;
      const result = await api.run(document, {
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
    await page.getByLabel("新标签").fill("科幻");
    await page.getByRole("button", {
      name: "添加",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "删除 科幻"
    })).toBeVisible();
    await page.getByRole("button", {
      name: "删除 科幻"
    }).click();
    await expect(page.getByRole("button", {
      name: "删除 科幻"
    })).toHaveCount(0);
    await page.getByLabel("新标签").fill("科幻");
    await page.getByRole("button", {
      name: "添加",
      exact: true
    }).click();
    await page.getByRole("button", {
      name: "排序 科幻"
    }).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Space");
    await page.getByRole("button", {
      name: "完成",
      exact: true
    }).click();
    const standardKey = await page.evaluate(() => Object.keys(localStorage).find(key => key.includes("uxuv-home-tags:v1:viewer-tags:standard:movie")));
    expect(standardKey).toBeTruthy();
    await page.reload();
    await expect(page.getByRole("button", {
      name: "科幻",
      exact: true
    })).toBeVisible();
    await page.getByRole("button", {
      name: "电视剧",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "纪录片",
      exact: true
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "科幻",
      exact: true
    })).toHaveCount(0);
    await page.getByRole("button", {
      name: "电影",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "科幻",
      exact: true
    })).toBeVisible();
    await page.getByRole("button", {
      name: "管理标签"
    }).click();
    await page.getByRole("button", {
      name: "恢复默认标签"
    }).click();
    await expect(page.getByRole("button", {
      name: "管理标签"
    })).toBeVisible();
    await expect(page.getByRole("button", {
      name: "科幻",
      exact: true
    })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("uxuv-home-tags:v1:viewer-tags:premium:movie"))).toBe('["Premium仅"]');
  });
  test("appends unique popular titles and stops at a short page", async ({
    page
  }) => {
    const worker = await mockT09Worker(page.context());
    await page.goto("./");
    const popularCards = page.locator(".kvideo-popular-feed .kvideo-movie-link");
    await expect(popularCards).toHaveCount(20);
    await page.locator("[data-infinite-sentinel]").scrollIntoViewIfNeeded();
    await expect.poll(() => worker.recommendationRequests.some(request => new URL(request).searchParams.get("page_start") === "20")).toBe(true);
    await expect(popularCards).toHaveCount(22);
    await expect(page.locator("[data-infinite-sentinel]")).toHaveCount(0);
  });
  test("does not append a cancelled stale page after switching content type", async ({
    page
  }) => {
    const worker = await mockT09Worker(page.context(), true);
    await page.goto("./");
    await expect(page.locator(".kvideo-popular-feed .kvideo-movie-link")).toHaveCount(20);
    await page.locator("[data-infinite-sentinel]").scrollIntoViewIfNeeded();
    await expect.poll(() => worker.recommendationRequests.some(request => new URL(request).searchParams.get("page_start") === "20")).toBe(true);
    await page.getByRole("button", {
      name: "电视剧",
      exact: true
    }).click();
    await expect(page.getByRole("button", {
      name: "播放 电视剧 0"
    })).toBeVisible();
    worker.releaseSecondPage();
    await expect(page.getByRole("button", {
      name: "播放 过期电影"
    })).toHaveCount(0);
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwiYXhlIiwic2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwibmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsIm1vZGUiLCJydW50aW1lQ29uZmlnIiwicmVsZWFzZSIsIndvcmtlciIsInBhZ2VzIiwiYXBpQ29udHJhY3QiLCJzaXRlIiwidGl0bGUiLCJkZXNjcmlwdGlvbiIsImljb25VcmwiLCJjYXBhYmlsaXRpZXMiLCJwcmVtaXVtIiwiZGFubWFrdSIsImFkS2V5d29yZHMiLCJ0aGlyZFBhcnR5U2NyaXB0cyIsInZpZGVvVG9nZXRoZXIiLCJlbmFibGVkIiwic2NyaXB0VXJsIiwic2V0dGluZ1VybCIsImF1dGhlbnRpY2F0ZWQiLCJoaXN0b3J5IiwiaWQiLCJ1cGRhdGVkQXQiLCJ2aWRlb0lkIiwic291cmNlIiwic3luY0RvY3VtZW50Iiwia2luZCIsInZlcnNpb24iLCJwYXlsb2FkIiwiZmllbGRzIiwic291cmNlcyIsImJhc2VVcmwiLCJzdWJzY3JpcHRpb25zIiwidG9tYnN0b25lcyIsImZhdm9yaXRlcyIsInN1YmplY3QiLCJjb3ZlciIsInJhdGUiLCJ1cmwiLCJqc29uIiwicm91dGUiLCJib2R5Iiwic3RhdHVzIiwiZnVsZmlsbCIsImNvbnRlbnRUeXBlIiwiSlNPTiIsInN0cmluZ2lmeSIsIm1vY2tUMDlXb3JrZXIiLCJjb250ZXh0IiwiZGVsYXlTZWNvbmRQYWdlIiwicmVjb21tZW5kYXRpb25SZXF1ZXN0cyIsInJlbGVhc2VTZWNvbmRQYWdlIiwic2Vjb25kUGFnZUdhdGUiLCJQcm9taXNlIiwicmVzb2x2ZSIsIlVSTCIsInJlcXVlc3QiLCJwYXRobmFtZSIsInRhZ3MiLCJzZWFyY2hQYXJhbXMiLCJnZXQiLCJwdXNoIiwidHlwZSIsInRhZyIsInN0YXJ0IiwiTnVtYmVyIiwic3ViamVjdHMiLCJBcnJheSIsImZyb20iLCJsZW5ndGgiLCJfIiwiaW5kZXgiLCJlcnJvciIsImNvZGUiLCJkZXNjcmliZSIsInVzZSIsImxvY2FsZSIsInRpbWV6b25lSWQiLCJjb2xvclNjaGVtZSIsInBhZ2UiLCJhZGRJbml0U2NyaXB0IiwibG9jYWxTdG9yYWdlIiwic2V0SXRlbSIsInNldFZpZXdwb3J0U2l6ZSIsIndpZHRoIiwiaGVpZ2h0IiwiZ290byIsIm1hbmFnZXJCb3giLCJnZXRCeVJvbGUiLCJib3VuZGluZ0JveCIsInJlY29tbWVuZGF0aW9uVGFnQm94IiwiZXhhY3QiLCJ4IiwiTWF0aCIsInJvdW5kIiwieSIsInRvRXF1YWwiLCJtb2JpbGVNYW5hZ2VyQm94IiwibW9iaWxlUmVjb21tZW5kYXRpb25UYWdCb3giLCJjbGljayIsInRvSGF2ZUNvdW50IiwidG9CZVZpc2libGUiLCJsb2NhdG9yIiwic2Nyb2xsSW50b1ZpZXdJZk5lZWRlZCIsInBvbGwiLCJzb21lIiwidG9CZSIsImFkZFNjcmlwdFRhZyIsImNvbnRlbnQiLCJ2aW9sYXRpb25zIiwiZXZhbHVhdGUiLCJhcGkiLCJ3aW5kb3ciLCJyZXN1bHQiLCJydW4iLCJkb2N1bWVudCIsInJ1bk9ubHkiLCJ2YWx1ZXMiLCJmaWx0ZXIiLCJpbXBhY3QiLCJnZXRCeUxhYmVsIiwiZmlsbCIsImZvY3VzIiwia2V5Ym9hcmQiLCJwcmVzcyIsInN0YW5kYXJkS2V5IiwiT2JqZWN0Iiwia2V5cyIsImZpbmQiLCJrZXkiLCJpbmNsdWRlcyIsInRvQmVUcnV0aHkiLCJyZWxvYWQiLCJnZXRJdGVtIiwicG9wdWxhckNhcmRzIl0sInNvdXJjZXMiOlsia3ZpZGVvLXRhZy1tYW5hZ2VtZW50LmUyZS5zcGVjLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4cGVjdCwgdGVzdCwgdHlwZSBCcm93c2VyQ29udGV4dCwgdHlwZSBSb3V0ZSB9IGZyb20gXCJAcGxheXdyaWdodC90ZXN0XCI7XG5pbXBvcnQgYXhlIGZyb20gXCJheGUtY29yZVwiO1xuXG5jb25zdCBzZXNzaW9uID0ge1xuICBhY2NvdW50SWQ6IFwidmlld2VyLXRhZ3NcIixcbiAgcHJvZmlsZUlkOiBcInZpZXdlci10YWdzXCIsXG4gIHVzZXJuYW1lOiBcInZpZXdlclwiLFxuICBuYW1lOiBcIlZpZXdlclwiLFxuICByb2xlOiBcInZpZXdlclwiLFxuICBjdXN0b21QZXJtaXNzaW9uczogW10sXG4gIG1vZGU6IFwibWFuYWdlZFwiLFxufTtcblxuY29uc3QgcnVudGltZUNvbmZpZyA9IHtcbiAgcmVsZWFzZTogeyB3b3JrZXI6IFwiMS4wLjBcIiwgcGFnZXM6IFwiMC4xLjJcIiwgYXBpQ29udHJhY3Q6IDEgfSxcbiAgc2l0ZTogeyBuYW1lOiBcIlVYVVZpZGVvXCIsIHRpdGxlOiBcIlVYVVZpZGVvXCIsIGRlc2NyaXB0aW9uOiBcIlByaXZhdGUgdmlkZW9cIiwgaWNvblVybDogXCIvaWNvbi5wbmdcIiB9LFxuICBjYXBhYmlsaXRpZXM6IHsgcHJlbWl1bTogdHJ1ZSwgZGFubWFrdTogZmFsc2UgfSxcbiAgYWRLZXl3b3JkczogW10sXG4gIHRoaXJkUGFydHlTY3JpcHRzOiB7IHZpZGVvVG9nZXRoZXI6IHsgZW5hYmxlZDogZmFsc2UsIHNjcmlwdFVybDogbnVsbCwgc2V0dGluZ1VybDogbnVsbCB9IH0sXG4gIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG59O1xuXG5jb25zdCBoaXN0b3J5ID0gW1xuICB7IGlkOiBcImhpc3RvcnktYVwiLCB1cGRhdGVkQXQ6IDIsIHZpZGVvSWQ6IFwid2F0Y2hlZC1hXCIsIHRpdGxlOiBcIueci+i/h+eUslwiLCBzb3VyY2U6IFwiZml4dHVyZVwiIH0sXG4gIHsgaWQ6IFwiaGlzdG9yeS1iXCIsIHVwZGF0ZWRBdDogMSwgdmlkZW9JZDogXCJ3YXRjaGVkLWJcIiwgdGl0bGU6IFwi55yL6L+H5LmZXCIsIHNvdXJjZTogXCJmaXh0dXJlXCIgfSxcbl07XG5cbmNvbnN0IHN5bmNEb2N1bWVudCA9IChraW5kOiBcImNvbmZpZ1wiIHwgXCJsaWJyYXJ5XCIpID0+ICh7XG4gIGtpbmQsXG4gIHZlcnNpb246IDAsXG4gIHVwZGF0ZWRBdDogbnVsbCxcbiAgcGF5bG9hZDoga2luZCA9PT0gXCJjb25maWdcIlxuICAgID8geyBmaWVsZHM6IHt9LCBzb3VyY2VzOiBbeyBpZDogXCJzb3VyY2VcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIkZpeHR1cmVcIiwgYmFzZVVybDogXCJodHRwczovL21lZGlhLmV4YW1wbGVcIiwgZW5hYmxlZDogdHJ1ZSB9XSwgc3Vic2NyaXB0aW9uczogW10sIHRvbWJzdG9uZXM6IFtdIH1cbiAgICA6IHsgaGlzdG9yeSwgZmF2b3JpdGVzOiBbXSwgdG9tYnN0b25lczogW10gfSxcbn0pO1xuXG5jb25zdCBzdWJqZWN0ID0gKGlkOiBzdHJpbmcsIHRpdGxlID0gaWQpID0+ICh7IGlkLCB0aXRsZSwgY292ZXI6IFwicGxhY2Vob2xkZXItcG9zdGVyLnN2Z1wiLCByYXRlOiBcIjguOFwiLCB1cmw6IFwiXCIgfSk7XG5cbmFzeW5jIGZ1bmN0aW9uIGpzb24ocm91dGU6IFJvdXRlLCBib2R5OiB1bmtub3duLCBzdGF0dXMgPSAyMDApIHtcbiAgYXdhaXQgcm91dGUuZnVsZmlsbCh7IHN0YXR1cywgY29udGVudFR5cGU6IFwiYXBwbGljYXRpb24vanNvblwiLCBib2R5OiBKU09OLnN0cmluZ2lmeShib2R5KSB9KTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja1QwOVdvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCwgZGVsYXlTZWNvbmRQYWdlID0gZmFsc2UpIHtcbiAgY29uc3QgcmVjb21tZW5kYXRpb25SZXF1ZXN0czogc3RyaW5nW10gPSBbXTtcbiAgbGV0IHJlbGVhc2VTZWNvbmRQYWdlID0gKCkgPT4ge307XG4gIGNvbnN0IHNlY29uZFBhZ2VHYXRlID0gZGVsYXlTZWNvbmRQYWdlXG4gICAgPyBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZSkgPT4geyByZWxlYXNlU2Vjb25kUGFnZSA9IHJlc29sdmU7IH0pXG4gICAgOiBQcm9taXNlLnJlc29sdmUoKTtcblxuICBhd2FpdCBjb250ZXh0LnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHVybCA9IG5ldyBVUkwocm91dGUucmVxdWVzdCgpLnVybCgpKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBydW50aW1lQ29uZmlnKTtcbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBqc29uKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb24gfSk7XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIpIHJldHVybiBqc29uKHJvdXRlLCBzeW5jRG9jdW1lbnQoXCJjb25maWdcIikpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS91c2VyL3N5bmNcIikgcmV0dXJuIGpzb24ocm91dGUsIHN5bmNEb2N1bWVudChcImxpYnJhcnlcIikpO1xuICAgIGlmICh1cmwucGF0aG5hbWUgPT09IFwiL2FwaS9kb3ViYW4vdGFnc1wiKSB7XG4gICAgICByZXR1cm4ganNvbihyb3V0ZSwgeyB0YWdzOiB1cmwuc2VhcmNoUGFyYW1zLmdldChcInR5cGVcIikgPT09IFwidHZcIiA/IFtcIueDremXqFwiLCBcIue6quW9leeJh1wiXSA6IFtcIueDremXqFwiLCBcIuWWnOWJp1wiLCBcIuWKqOS9nFwiXSB9KTtcbiAgICB9XG4gICAgaWYgKHVybC5wYXRobmFtZSA9PT0gXCIvYXBpL2RvdWJhbi9yZWNvbW1lbmRcIikge1xuICAgICAgcmVjb21tZW5kYXRpb25SZXF1ZXN0cy5wdXNoKHJvdXRlLnJlcXVlc3QoKS51cmwoKSk7XG4gICAgICBjb25zdCB0eXBlID0gdXJsLnNlYXJjaFBhcmFtcy5nZXQoXCJ0eXBlXCIpO1xuICAgICAgY29uc3QgdGFnID0gdXJsLnNlYXJjaFBhcmFtcy5nZXQoXCJ0YWdcIik7XG4gICAgICBjb25zdCBzdGFydCA9IE51bWJlcih1cmwuc2VhcmNoUGFyYW1zLmdldChcInBhZ2Vfc3RhcnRcIikpO1xuICAgICAgaWYgKHRhZyA9PT0gXCLnnIvov4fnlLJcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgc3ViamVjdHM6IHN0YXJ0ID09PSAwXG4gICAgICAgID8gW3N1YmplY3QoXCJ3YXRjaGVkLWFcIiwgXCLnnIvov4fnlLJcIiksIHN1YmplY3QoXCJzaGFyZWRcIiwgXCLlhbHlkIzmjqjojZBcIiksIHN1YmplY3QoXCJyZWMtYVwiLCBcIuaOqOiNkOeUslwiKSwgLi4uQXJyYXkuZnJvbSh7IGxlbmd0aDogNSB9LCAoXywgaW5kZXgpID0+IHN1YmplY3QoYHJlYy1hLSR7aW5kZXh9YCwgYOeUsuexu+aOqOiNkCAke2luZGV4fWApKV1cbiAgICAgICAgOiBbc3ViamVjdChcInNoYXJlZFwiLCBcIuWFseWQjOaOqOiNkFwiKSwgc3ViamVjdChcInJlYy1tb3JlLWFcIiwgXCLmjqjojZDmm7TlpJrnlLJcIildIH0pO1xuICAgICAgaWYgKHRhZyA9PT0gXCLnnIvov4fkuZlcIikgcmV0dXJuIGpzb24ocm91dGUsIHsgc3ViamVjdHM6IHN0YXJ0ID09PSAwXG4gICAgICAgID8gW3N1YmplY3QoXCJzaGFyZWRcIiwgXCLlhbHlkIzmjqjojZBcIiksIHN1YmplY3QoXCJyZWMtYlwiLCBcIuaOqOiNkOS5mVwiKSwgLi4uQXJyYXkuZnJvbSh7IGxlbmd0aDogNiB9LCAoXywgaW5kZXgpID0+IHN1YmplY3QoYHJlYy1iLSR7aW5kZXh9YCwgYOS5meexu+aOqOiNkCAke2luZGV4fWApKV1cbiAgICAgICAgOiBbc3ViamVjdChcInJlYy1tb3JlLWFcIiwgXCLmjqjojZDmm7TlpJrnlLJcIiksIHN1YmplY3QoXCJyZWMtbW9yZS1iXCIsIFwi5o6o6I2Q5pu05aSa5LmZXCIpXSB9KTtcbiAgICAgIGlmICh0eXBlID09PSBcInR2XCIpIHJldHVybiBqc29uKHJvdXRlLCB7IHN1YmplY3RzOiBBcnJheS5mcm9tKHsgbGVuZ3RoOiAyMCB9LCAoXywgaW5kZXgpID0+IHN1YmplY3QoYHR2LSR7c3RhcnQgKyBpbmRleH1gLCBg55S16KeG5YmnICR7c3RhcnQgKyBpbmRleH1gKSkgfSk7XG4gICAgICBpZiAoc3RhcnQgPT09IDIwKSB7XG4gICAgICAgIGF3YWl0IHNlY29uZFBhZ2VHYXRlO1xuICAgICAgICBjb25zdCBzdWJqZWN0cyA9IGRlbGF5U2Vjb25kUGFnZVxuICAgICAgICAgID8gW3N1YmplY3QoXCJzdGFsZS1tb3ZpZVwiLCBcIui/h+acn+eUteW9sVwiKV1cbiAgICAgICAgICA6IFtzdWJqZWN0KFwicG9wdWxhci0xOVwiLCBcIueDremXqCAxOVwiKSwgc3ViamVjdChcInBvcHVsYXItMjBcIiwgXCLng63pl6ggMjBcIiksIHN1YmplY3QoXCJwb3B1bGFyLTIxXCIsIFwi54Ot6ZeoIDIxXCIpXTtcbiAgICAgICAgdHJ5IHsgcmV0dXJuIGF3YWl0IGpzb24ocm91dGUsIHsgc3ViamVjdHMgfSk7IH0gY2F0Y2ggeyByZXR1cm47IH1cbiAgICAgIH1cbiAgICAgIHJldHVybiBqc29uKHJvdXRlLCB7IHN1YmplY3RzOiBBcnJheS5mcm9tKHsgbGVuZ3RoOiAyMCB9LCAoXywgaW5kZXgpID0+IHN1YmplY3QoYHBvcHVsYXItJHtpbmRleH1gLCBg54Ot6ZeoICR7aW5kZXh9YCkpIH0pO1xuICAgIH1cbiAgICBpZiAodXJsLnBhdGhuYW1lID09PSBcIi9hcGkvc2VhcmNoLXBhcmFsbGVsXCIpIHtcbiAgICAgIHJldHVybiByb3V0ZS5mdWxmaWxsKHsgc3RhdHVzOiAyMDAsIGNvbnRlbnRUeXBlOiBcInRleHQvZXZlbnQtc3RyZWFtXCIsIGJvZHk6IFwiZGF0YToge1xcXCJ0eXBlXFxcIjpcXFwiY29tcGxldGVcXFwifVxcblxcblwiIH0pO1xuICAgIH1cbiAgICByZXR1cm4ganNvbihyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIk5PVF9GT1VORFwiIH0gfSwgNDA0KTtcbiAgfSk7XG5cbiAgcmV0dXJuIHsgcmVjb21tZW5kYXRpb25SZXF1ZXN0cywgcmVsZWFzZVNlY29uZFBhZ2UgfTtcbn1cblxudGVzdC5kZXNjcmliZShcIktWaWRlbyBUMDkgdGFncywgcmVjb21tZW5kYXRpb25zLCBhbmQgcGFnaW5hdGlvblwiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgbG9jYWxlOiBcInpoLUNOXCIsIHRpbWV6b25lSWQ6IFwiQXNpYS9UYWlwZWlcIiwgY29sb3JTY2hlbWU6IFwiZGFya1wiIH0pO1xuXG4gIHRlc3QoXCJhZGRzLCBkZWxldGVzLCByZXN0b3Jlcywga2V5Ym9hcmQtc29ydHMsIGFuZCBpc29sYXRlcyBwZXJzaXN0ZWQgdGFnc1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBwYWdlLmFkZEluaXRTY3JpcHQoKCkgPT4ge1xuICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oXCJ1eHV2LWhvbWUtdGFnczp2MTp2aWV3ZXItdGFnczpwcmVtaXVtOm1vdmllXCIsIEpTT04uc3RyaW5naWZ5KFtcIlByZW1pdW3ku4VcIl0pKTtcbiAgICB9KTtcbiAgICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrVDA5V29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAxMDI0LCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcblxuICAgIGNvbnN0IG1hbmFnZXJCb3ggPSBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi566h55CG5qCH562+XCIgfSkuYm91bmRpbmdCb3goKTtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvblRhZ0JveCA9IGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLkuLrkvaDmjqjojZBcIiwgZXhhY3Q6IHRydWUgfSkuYm91bmRpbmdCb3goKTtcbiAgICBleHBlY3QobWFuYWdlckJveCAmJiB7IHg6IE1hdGgucm91bmQobWFuYWdlckJveC54KSwgeTogTWF0aC5yb3VuZChtYW5hZ2VyQm94LnkpLCBoZWlnaHQ6IE1hdGgucm91bmQobWFuYWdlckJveC5oZWlnaHQpIH0pXG4gICAgICAudG9FcXVhbCh7IHg6IDMyLCB5OiAzNjYsIGhlaWdodDogMjAgfSk7XG4gICAgZXhwZWN0KHJlY29tbWVuZGF0aW9uVGFnQm94ICYmIHsgeDogTWF0aC5yb3VuZChyZWNvbW1lbmRhdGlvblRhZ0JveC54KSwgeTogTWF0aC5yb3VuZChyZWNvbW1lbmRhdGlvblRhZ0JveC55KSwgaGVpZ2h0OiBNYXRoLnJvdW5kKHJlY29tbWVuZGF0aW9uVGFnQm94LmhlaWdodCkgfSlcbiAgICAgIC50b0VxdWFsKHsgeDogOTQsIHk6IDQxOCwgaGVpZ2h0OiA0MCB9KTtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAzMjAsIGhlaWdodDogMTAwMCB9KTtcbiAgICBjb25zdCBtb2JpbGVNYW5hZ2VyQm94ID0gYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueuoeeQhuagh+etvlwiIH0pLmJvdW5kaW5nQm94KCk7XG4gICAgY29uc3QgbW9iaWxlUmVjb21tZW5kYXRpb25UYWdCb3ggPSBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Li65L2g5o6o6I2QXCIsIGV4YWN0OiB0cnVlIH0pLmJvdW5kaW5nQm94KCk7XG4gICAgZXhwZWN0KG1vYmlsZU1hbmFnZXJCb3ggJiYgeyB4OiBNYXRoLnJvdW5kKG1vYmlsZU1hbmFnZXJCb3gueCksIHk6IE1hdGgucm91bmQobW9iaWxlTWFuYWdlckJveC55KSwgaGVpZ2h0OiBNYXRoLnJvdW5kKG1vYmlsZU1hbmFnZXJCb3guaGVpZ2h0KSB9KVxuICAgICAgLnRvRXF1YWwoeyB4OiAxNiwgeTogMzM2LCBoZWlnaHQ6IDIwIH0pO1xuICAgIGV4cGVjdChtb2JpbGVSZWNvbW1lbmRhdGlvblRhZ0JveCAmJiB7IHg6IE1hdGgucm91bmQobW9iaWxlUmVjb21tZW5kYXRpb25UYWdCb3gueCksIHk6IE1hdGgucm91bmQobW9iaWxlUmVjb21tZW5kYXRpb25UYWdCb3gueSksIGhlaWdodDogTWF0aC5yb3VuZChtb2JpbGVSZWNvbW1lbmRhdGlvblRhZ0JveC5oZWlnaHQpIH0pXG4gICAgICAudG9FcXVhbCh7IHg6IDc4LCB5OiAzODgsIGhlaWdodDogNDAgfSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuS4uuS9oOaOqOiNkFwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55S15b2xXCIsIGV4YWN0OiB0cnVlIH0pKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDmjqjojZDnlLJcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDmjqjojZDkuZlcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDnnIvov4fnlLJcIiB9KSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL4g5YWx5ZCM5o6o6I2QXCIgfSkpLnRvSGF2ZUNvdW50KDEpO1xuICAgIGF3YWl0IHBhZ2UubG9jYXRvcihcIltkYXRhLWluZmluaXRlLXNlbnRpbmVsXVwiKS5zY3JvbGxJbnRvVmlld0lmTmVlZGVkKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLnJlY29tbWVuZGF0aW9uUmVxdWVzdHMuc29tZSgocmVxdWVzdCkgPT4ge1xuICAgICAgY29uc3QgdXJsID0gbmV3IFVSTChyZXF1ZXN0KTtcbiAgICAgIHJldHVybiB1cmwuc2VhcmNoUGFyYW1zLmdldChcInRhZ1wiKSA9PT0gXCLnnIvov4fnlLJcIiAmJiB1cmwuc2VhcmNoUGFyYW1zLmdldChcInBhZ2Vfc3RhcnRcIikgPT09IFwiOFwiO1xuICAgIH0pKS50b0JlKHRydWUpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pKt5pS+IOaOqOiNkOabtOWkmueUslwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLng63pl6hcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueUteW9sVwiLCBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIlByZW1pdW3ku4VcIiwgZXhhY3Q6IHRydWUgfSkpLnRvSGF2ZUNvdW50KDApO1xuXG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueuoeeQhuagh+etvlwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5rdmlkZW8tcG9wdWxhci1mZWVkXCIpKS50b0hhdmVDb3VudCgwKTtcbiAgICBhd2FpdCBwYWdlLmFkZFNjcmlwdFRhZyh7IGNvbnRlbnQ6IGF4ZS5zb3VyY2UgfSk7XG4gICAgY29uc3QgdmlvbGF0aW9ucyA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgYXBpID0gKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgYXhlOiB0eXBlb2YgaW1wb3J0KFwiYXhlLWNvcmVcIikgfSkuYXhlO1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgYXBpLnJ1bihkb2N1bWVudCwgeyBydW5Pbmx5OiB7IHR5cGU6IFwidGFnXCIsIHZhbHVlczogW1wid2NhZzJhXCIsIFwid2NhZzJhYVwiLCBcIndjYWcyMWFhXCJdIH0gfSk7XG4gICAgICByZXR1cm4gcmVzdWx0LnZpb2xhdGlvbnMuZmlsdGVyKCh7IGltcGFjdCB9KSA9PiBpbXBhY3QgPT09IFwic2VyaW91c1wiIHx8IGltcGFjdCA9PT0gXCJjcml0aWNhbFwiKTtcbiAgICB9KTtcbiAgICBleHBlY3QodmlvbGF0aW9ucykudG9FcXVhbChbXSk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi5paw5qCH562+XCIpLmZpbGwoXCLnp5HlubtcIik7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua3u+WKoFwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Yig6ZmkIOenkeW5u1wiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliKDpmaQg56eR5bm7XCIgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWIoOmZpCDnp5HlubtcIiB9KSkudG9IYXZlQ291bnQoMCk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLmlrDmoIfnrb5cIikuZmlsbChcIuenkeW5u1wiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5re75YqgXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaOkuW6jyDnp5HlubtcIiB9KS5mb2N1cygpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJTcGFjZVwiKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiQXJyb3dMZWZ0XCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJTcGFjZVwiKTtcbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5a6M5oiQXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG5cbiAgICBjb25zdCBzdGFuZGFyZEtleSA9IGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gT2JqZWN0LmtleXMobG9jYWxTdG9yYWdlKS5maW5kKChrZXkpID0+IGtleS5pbmNsdWRlcyhcInV4dXYtaG9tZS10YWdzOnYxOnZpZXdlci10YWdzOnN0YW5kYXJkOm1vdmllXCIpKSk7XG4gICAgZXhwZWN0KHN0YW5kYXJkS2V5KS50b0JlVHJ1dGh5KCk7XG4gICAgYXdhaXQgcGFnZS5yZWxvYWQoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuenkeW5u1wiLCBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcblxuICAgIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnlLXop4bliadcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIue6quW9leeJh1wiLCBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuenkeW5u1wiLCBleGFjdDogdHJ1ZSB9KSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueUteW9sVwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi56eR5bm7XCIsIGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuXG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIueuoeeQhuagh+etvlwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaBouWkjem7mOiupOagh+etvlwiIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnrqHnkIbmoIfnrb5cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuenkeW5u1wiLCBleGFjdDogdHJ1ZSB9KSkudG9IYXZlQ291bnQoMCk7XG4gICAgZXhwZWN0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gbG9jYWxTdG9yYWdlLmdldEl0ZW0oXCJ1eHV2LWhvbWUtdGFnczp2MTp2aWV3ZXItdGFnczpwcmVtaXVtOm1vdmllXCIpKSkudG9CZSgnW1wiUHJlbWl1beS7hVwiXScpO1xuICB9KTtcblxuICB0ZXN0KFwiYXBwZW5kcyB1bmlxdWUgcG9wdWxhciB0aXRsZXMgYW5kIHN0b3BzIGF0IGEgc2hvcnQgcGFnZVwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrVDA5V29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgICBhd2FpdCBwYWdlLmdvdG8oXCIuL1wiKTtcbiAgICBjb25zdCBwb3B1bGFyQ2FyZHMgPSBwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLXBvcHVsYXItZmVlZCAua3ZpZGVvLW1vdmllLWxpbmtcIik7XG4gICAgYXdhaXQgZXhwZWN0KHBvcHVsYXJDYXJkcykudG9IYXZlQ291bnQoMjApO1xuICAgIGF3YWl0IHBhZ2UubG9jYXRvcihcIltkYXRhLWluZmluaXRlLXNlbnRpbmVsXVwiKS5zY3JvbGxJbnRvVmlld0lmTmVlZGVkKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gd29ya2VyLnJlY29tbWVuZGF0aW9uUmVxdWVzdHMuc29tZSgocmVxdWVzdCkgPT4gbmV3IFVSTChyZXF1ZXN0KS5zZWFyY2hQYXJhbXMuZ2V0KFwicGFnZV9zdGFydFwiKSA9PT0gXCIyMFwiKSkudG9CZSh0cnVlKTtcbiAgICBhd2FpdCBleHBlY3QocG9wdWxhckNhcmRzKS50b0hhdmVDb3VudCgyMik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIltkYXRhLWluZmluaXRlLXNlbnRpbmVsXVwiKSkudG9IYXZlQ291bnQoMCk7XG4gIH0pO1xuXG4gIHRlc3QoXCJkb2VzIG5vdCBhcHBlbmQgYSBjYW5jZWxsZWQgc3RhbGUgcGFnZSBhZnRlciBzd2l0Y2hpbmcgY29udGVudCB0eXBlXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tUMDlXb3JrZXIocGFnZS5jb250ZXh0KCksIHRydWUpO1xuICAgIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLXBvcHVsYXItZmVlZCAua3ZpZGVvLW1vdmllLWxpbmtcIikpLnRvSGF2ZUNvdW50KDIwKTtcbiAgICBhd2FpdCBwYWdlLmxvY2F0b3IoXCJbZGF0YS1pbmZpbml0ZS1zZW50aW5lbF1cIikuc2Nyb2xsSW50b1ZpZXdJZk5lZWRlZCgpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHdvcmtlci5yZWNvbW1lbmRhdGlvblJlcXVlc3RzLnNvbWUoKHJlcXVlc3QpID0+IG5ldyBVUkwocmVxdWVzdCkuc2VhcmNoUGFyYW1zLmdldChcInBhZ2Vfc3RhcnRcIikgPT09IFwiMjBcIikpLnRvQmUodHJ1ZSk7XG5cbiAgICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi55S16KeG5YmnXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmkq3mlL4g55S16KeG5YmnIDBcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgICB3b3JrZXIucmVsZWFzZVNlY29uZFBhZ2UoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaSreaUviDov4fmnJ/nlLXlvbFcIiB9KSkudG9IYXZlQ291bnQoMCk7XG4gIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLE1BQU0sRUFBRUMsSUFBSSxRQUF5QyxrQkFBa0I7QUFDaEYsT0FBT0MsR0FBRyxNQUFNLFVBQVU7QUFFMUIsTUFBTUMsT0FBTyxHQUFHO0VBQ2RDLFNBQVMsRUFBRSxhQUFhO0VBQ3hCQyxTQUFTLEVBQUUsYUFBYTtFQUN4QkMsUUFBUSxFQUFFLFFBQVE7RUFDbEJDLElBQUksRUFBRSxRQUFRO0VBQ2RDLElBQUksRUFBRSxRQUFRO0VBQ2RDLGlCQUFpQixFQUFFLEVBQUU7RUFDckJDLElBQUksRUFBRTtBQUNSLENBQUM7QUFFRCxNQUFNQyxhQUFhLEdBQUc7RUFDcEJDLE9BQU8sRUFBRTtJQUFFQyxNQUFNLEVBQUUsT0FBTztJQUFFQyxLQUFLLEVBQUUsT0FBTztJQUFFQyxXQUFXLEVBQUU7RUFBRSxDQUFDO0VBQzVEQyxJQUFJLEVBQUU7SUFBRVQsSUFBSSxFQUFFLFVBQVU7SUFBRVUsS0FBSyxFQUFFLFVBQVU7SUFBRUMsV0FBVyxFQUFFLGVBQWU7SUFBRUMsT0FBTyxFQUFFO0VBQVksQ0FBQztFQUNqR0MsWUFBWSxFQUFFO0lBQUVDLE9BQU8sRUFBRSxJQUFJO0lBQUVDLE9BQU8sRUFBRTtFQUFNLENBQUM7RUFDL0NDLFVBQVUsRUFBRSxFQUFFO0VBQ2RDLGlCQUFpQixFQUFFO0lBQUVDLGFBQWEsRUFBRTtNQUFFQyxPQUFPLEVBQUUsS0FBSztNQUFFQyxTQUFTLEVBQUUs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LEVBQUUsQ0FBQztJQUMxQyxNQUFNOUcsTUFBTSxDQUFDeUYsSUFBSSxDQUFDdUIsT0FBTyxDQUFDLDBCQUEwQixDQUFDLENBQUMsQ0FBQ0YsV0FBVyxDQUFDLENBQUMsQ0FBQztFQUN2RSxDQUFDLENBQUM7RUFFRjdHLElBQUksQ0FBQyxxRUFBcUUsRUFBRSxPQUFPO0lBQUV3RjtFQUFLLENBQUMsS0FBSztJQUM5RixNQUFNNUUsTUFBTSxHQUFHLE1BQU00QyxhQUFhLENBQUNnQyxJQUFJLENBQUMvQixPQUFPLENBQUMsQ0FBQyxFQUFFLElBQUksQ0FBQztJQUN4RCxNQUFNK0IsSUFBSSxDQUFDTyxJQUFJLENBQUMsSUFBSSxDQUFDO0lBQ3JCLE1BQU1oRyxNQUFNLENBQUN5RixJQUFJLENBQUN1QixPQUFPLENBQUMseUNBQXlDLENBQUMsQ0FBQyxDQUFDRixXQUFXLENBQUMsRUFBRSxDQUFDO0lBQ3JGLE1BQU1yQixJQUFJLENBQUN1QixPQUFPLENBQUMsMEJBQTBCLENBQUMsQ0FBQ0Msc0JBQXNCLENBQUMsQ0FBQztJQUN2RSxNQUFNakgsTUFBTSxDQUFDa0gsSUFBSSxDQUFDLE1BQU1yRyxNQUFNLENBQUMrQyxzQkFBc0IsQ0FBQ3VELElBQUksQ0FBRWpELE9BQU8sSUFBSyxJQUFJRCxHQUFHLENBQUNDLE9BQU8sQ0FBQyxDQUFDRyxZQUFZLENBQUNDLEdBQUcsQ0FBQyxZQUFZLENBQUMsS0FBSyxJQUFJLENBQUMsQ0FBQyxDQUFDOEMsSUFBSSxDQUFDLElBQUksQ0FBQztJQUU3SSxNQUFNM0IsSUFBSSxDQUFDUyxTQUFTLENBQUMsUUFBUSxFQUFFO01BQUUzRixJQUFJLEVBQUUsS0FBSztNQUFFOEYsS0FBSyxFQUFFO0lBQUssQ0FBQyxDQUFDLENBQUNRLEtBQUssQ0FBQyxDQUFDO0lBQ3BFLE1BQU03RyxNQUFNLENBQUN5RixJQUFJLENBQUNTLFNBQVMsQ0FBQyxRQUFRLEVBQUU7TUFBRTNGLElBQUksRUFBRTtJQUFXLENBQUMsQ0FBQyxDQUFDLENBQUN3RyxXQUFXLENBQUMsQ0FBQztJQUMxRWxHLE1BQU0sQ0FBQ2dELGlCQUFpQixDQUFDLENBQUM7SUFDMUIsTUFBTTdELE1BQU0sQ0FBQ3lGLElBQUksQ0FBQ1MsU0FBUyxDQUFDLFFBQVEsRUFBRTtNQUFFM0YsSUFBSSxFQUFFO0lBQVUsQ0FBQyxDQUFDLENBQUMsQ0FBQ3VHLFdBQVcsQ0FBQyxDQUFDLENBQUM7RUFDNUUsQ0FBQyxDQUFDO0FBQ0osQ0FBQyxDQUFDIiwiaWdub3JlTGlzdCI6W119