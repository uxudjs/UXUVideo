// 58a40c29f91a78d9b44de9a1cbbee4fd43609cda
import { expect, test } from "@playwright/test";
test.use({
  locale: "zh-CN",
  timezoneId: "Asia/Taipei"
});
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
  authenticated: false
};
const paidCapability = {
  profile: "paid",
  limits: {
    sources: 32,
    searchConcurrency: 6,
    maxPages: 3,
    videos: 2000,
    probeVideos: 50,
    probeConcurrency: 6,
    probeVariants: 4
  }
};
const freeCapability = {
  profile: "free",
  limits: {
    sources: 12,
    searchConcurrency: 5,
    maxPages: 3,
    videos: 500,
    probeVideos: 6,
    probeConcurrency: 3,
    probeVariants: 2
  }
};
const unconfiguredUsage = {
  data: {
    configured: false,
    missing: ["CF_ANALYTICS_API_TOKEN", "CF_ACCOUNT_ID"],
    message: "Cloudflare usage analytics is not configured."
  }
};
const homeSubjects = {
  subjects: [{
    id: "home-1",
    title: "示例电影",
    cover: "placeholder-poster.svg",
    rate: "8.8",
    url: ""
  }]
};
const account = (id, username, name, role = "viewer") => ({
  id,
  username,
  name,
  role,
  customPermissions: [],
  createdAt: 1,
  updatedAt: 1
});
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
async function fulfill(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}
function capturePageErrors(page) {
  const errors = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  return errors;
}
async function expectNoLocalStorage(page) {
  const state = await page.context().storageState();
  expect(state.origins.flatMap(origin => origin.localStorage)).toEqual([]);
}
async function expectOnlyAccountSyncStorage(page, accountId) {
  const state = await page.context().storageState();
  const entries = state.origins.flatMap(origin => origin.localStorage);
  expect(entries.map(({
    name
  }) => name).sort()).toEqual([`uxuv-locale:${accountId}`, "uxuv-player-settings-account-migration-v1", `uxuv-sync-v1:${accountId}:config`, `uxuv-sync-v1:${accountId}:library`, `uxuv-theme:${accountId}`]);
  expect(JSON.stringify(entries)).not.toContain("admin-password");
}
function localeChoice(page, value) {
  const label = value === "zh-CN" ? "简体中文" : value === "zh-TW" ? "繁體中文" : "English";
  return page.locator('[data-settings-section="display"]').getByRole("button", {
    name: new RegExp(label)
  });
}
async function mockWorkerAuth(page) {
  let authenticated = false;
  let accounts = [account("admin-1", "admin", "Administrator", "super_admin")];
  const documents = {
    config: emptyDocument("config"),
    library: emptyDocument("library")
  };
  const mutations = [];
  await page.route("**/api/**", async route => {
    var _request$postDataJSON, _request$postDataJSON2;
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const body = (_request$postDataJSON = (_request$postDataJSON2 = request.postDataJSON) === null || _request$postDataJSON2 === void 0 ? void 0 : _request$postDataJSON2.call(request)) !== null && _request$postDataJSON !== void 0 ? _request$postDataJSON : null;
    if (path === "/api/config" && method === "GET") {
      return fulfill(route, {
        ...runtimeConfig,
        authenticated
      });
    }
    if (path === "/api/auth" && method === "POST") {
      mutations.push({
        method,
        path,
        body
      });
      authenticated = true;
      return fulfill(route, {
        valid: true,
        session: adminSession
      });
    }
    if (path === "/api/auth/session" && method === "GET") {
      return fulfill(route, authenticated ? {
        authenticated: true,
        session: adminSession
      } : {
        authenticated: false,
        session: null
      });
    }
    if (path === "/api/auth/session" && method === "DELETE") {
      authenticated = false;
      mutations.push({
        method,
        path,
        body
      });
      return fulfill(route, {
        success: true
      });
    }
    if (path === "/api/auth/accounts" && method === "GET") {
      return fulfill(route, {
        loginMode: "managed",
        managed: true,
        accounts,
        totalCount: accounts.length
      });
    }
    if (path === "/api/admin/usage" && method === "GET") return fulfill(route, unconfiguredUsage);
    if (path === "/api/app-update" && method === "GET") return fulfill(route, {
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      status: "up-to-date",
      checkedRemotely: true,
      source: {
        changelogUrl: "https://github.com/uxudjs/UXUVideo/blob/main/CHANGELOG.md"
      }
    });
    if (path === "/api/douban/tags" && method === "GET") return fulfill(route, {
      tags: ["热门"]
    });
    if (path === "/api/douban/recommend" && method === "GET") return fulfill(route, homeSubjects);
    const syncKind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (syncKind && method === "GET") return fulfill(route, documents[syncKind]);
    if (syncKind && method === "POST") {
      const current = documents[syncKind];
      const input = body;
      documents[syncKind] = {
        kind: syncKind,
        version: current.version + 1,
        updatedAt: Date.now(),
        payload: input.payload
      };
      return fulfill(route, documents[syncKind]);
    }
    if (path === "/api/auth/accounts" && method === "POST") {
      const input = body;
      const created = account("viewer-1", input.username, input.name, input.role);
      accounts = [...accounts, created];
      mutations.push({
        method,
        path,
        body
      });
      return fulfill(route, {
        account: created
      }, 201);
    }
    const match = /^\/api\/auth\/accounts\/([^/]+)$/.exec(path);
    if (match && method === "PATCH") {
      const patch = body;
      accounts = accounts.map(entry => entry.id === match[1] ? {
        ...entry,
        ...patch
      } : entry);
      const updated = accounts.find(entry => entry.id === match[1]);
      mutations.push({
        method,
        path,
        body
      });
      return fulfill(route, {
        account: updated
      });
    }
    if (match && method === "DELETE") {
      accounts = accounts.filter(entry => entry.id !== match[1]);
      mutations.push({
        method,
        path,
        body
      });
      return fulfill(route, {
        success: true
      });
    }
    return fulfill(route, {
      error: {
        message: "Unhandled test route"
      }
    }, 500);
  });
  return {
    mutations
  };
}
function createSyncServer() {
  return {
    documents: {
      config: emptyDocument("config"),
      library: emptyDocument("library")
    },
    pendingWrites: false,
    releaseWrite: undefined,
    unavailable: false,
    networkDown: false,
    quota: false,
    error: false,
    conflicts: 0,
    holdConflictRetry: false,
    releaseConflictRetry: undefined
  };
}
async function mockSyncWorker(context, server) {
  const session = {
    ...adminSession,
    accountId: "viewer-sync",
    profileId: "viewer-sync",
    username: "viewer",
    name: "Viewer",
    role: "viewer"
  };
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/config") return fulfill(route, {
      ...runtimeConfig,
      authenticated: true
    });
    if (path === "/api/auth/session") return fulfill(route, {
      authenticated: true,
      session
    });
    if (path === "/api/app-update") return fulfill(route, {
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      status: "up-to-date",
      checkedAt: "2026-08-11T08:00:00.000Z",
      source: {
        changelogUrl: "https://github.com/uxudjs/UXUVideo/blob/main/CHANGELOG.md",
        repositoryUrl: "https://github.com/uxudjs/UXUVideo"
      }
    });
    if (path === "/api/douban/tags") return fulfill(route, {
      tags: ["热门"]
    });
    if (path === "/api/douban/recommend") return fulfill(route, homeSubjects);
    if (path === "/api/detail") return fulfill(route, {
      success: true,
      data: {
        vod_id: "movie-1",
        vod_name: "Standard history",
        source: "source-a",
        vod_year: "2026",
        episodes: [{
          name: "第一集",
          url: "https://media.example/one.mp4",
          index: 0
        }]
      }
    });
    if (path === "/api/proxy") return route.fulfill({
      status: 206,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Range": "bytes 0-3/4",
        "Accept-Ranges": "bytes"
      },
      body: "test"
    });
    if (path === "/api/source-import" && method === "POST") {
      const body = request.postDataJSON();
      const suffix = body.url.includes("two") ? "two" : "one";
      return fulfill(route, {
        text: JSON.stringify([{
          id: `subscription-source-${suffix}`,
          name: `Subscription ${suffix} source`,
          baseUrl: `https://subscription-${suffix}.example/api`
        }])
      });
    }
    const kind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (!kind) return fulfill(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
    if (server.networkDown) return route.abort("internetdisconnected");
    const current = server.documents[kind];
    if (method === "GET") return fulfill(route, current);
    if (server.pendingWrites) {
      await new Promise(resolve => {
        server.releaseWrite = resolve;
      });
    }
    if (server.quota) return fulfill(route, {
      error: {
        code: "STORAGE_QUOTA_EXCEEDED"
      }
    }, 503);
    if (server.unavailable) return fulfill(route, {
      error: {
        code: "STORAGE_UNAVAILABLE"
      }
    }, 503);
    if (server.error) return fulfill(route, {
      error: {
        code: "DOCUMENT_TOO_LARGE"
      }
    }, 413);
    const body = request.postDataJSON();
    if (body.baseVersion !== current.version) {
      server.conflicts += 1;
      return fulfill(route, {
        error: {
          code: "SYNC_CONFLICT",
          details: {
            current
          }
        }
      }, 409);
    }
    if (server.holdConflictRetry && server.conflicts > 0) {
      await new Promise(resolve => {
        server.releaseConflictRetry = resolve;
      });
    }
    server.documents[kind] = {
      kind,
      version: current.version + 1,
      updatedAt: Date.now(),
      payload: body.payload
    };
    return fulfill(route, server.documents[kind]);
  });
}
async function localConfig(page) {
  return page.evaluate(() => {
    var _localStorage$getItem;
    return JSON.parse((_localStorage$getItem = localStorage.getItem("uxuv-sync-v1:viewer-sync:config")) !== null && _localStorage$getItem !== void 0 ? _localStorage$getItem : "null");
  });
}
function syncedConfig(server) {
  return server.documents.config.payload;
}
function syncedLibrary(server) {
  return server.documents.library.payload;
}
async function localLibrary(page) {
  return page.evaluate(() => {
    var _localStorage$getItem2;
    return JSON.parse((_localStorage$getItem2 = localStorage.getItem("uxuv-sync-v1:viewer-sync:library")) !== null && _localStorage$getItem2 !== void 0 ? _localStorage$getItem2 : "null");
  });
}
async function addSyncedSource(page, name, baseUrl) {
  const section = page.locator('[data-settings-section="sources"]');
  await section.getByRole("button", {
    name: "添加源"
  }).click();
  const modal = page.getByRole("dialog", {
    name: "添加单独来源"
  });
  await modal.getByLabel("源名称").fill(name);
  await modal.getByLabel("接口地址").fill(baseUrl);
  await modal.getByRole("button", {
    name: "添加",
    exact: true
  }).click();
  await expect(section.getByText(name, {
    exact: true
  })).toBeVisible();
}
async function addSyncedSubscription(page, name, url) {
  const modal = await openSourceImport(page);
  await modal.getByRole("tab", {
    name: "订阅",
    exact: true
  }).click();
  await modal.getByLabel("订阅名称").fill(name);
  await modal.getByLabel("订阅链接").fill(url);
  await modal.getByRole("button", {
    name: "预览并添加订阅"
  }).click();
  await modal.locator(".import-preview").getByRole("button", {
    name: "导入有效来源"
  }).click();
  await expect(modal.getByText(name, {
    exact: true
  })).toBeVisible();
  return modal;
}
async function openSourceImport(page) {
  const section = page.locator('[data-settings-section="sources"]');
  await section.getByRole("button", {
    name: "添加源"
  }).click();
  const addModal = page.getByRole("dialog", {
    name: "添加单独来源"
  });
  await addModal.getByRole("button", {
    name: "导入来源"
  }).click();
  return page.getByRole("dialog", {
    name: "导入视频源"
  });
}
async function mockContentWorker(context) {
  const source = {
    id: "source-a",
    updatedAt: 1,
    name: "测试源",
    baseUrl: "https://media.example",
    searchPath: "",
    detailPath: "",
    enabled: true
  };
  const server = createSyncServer();
  server.documents.config.payload.sources = [source];
  let searchMode = "success";
  let releaseSearch = () => {};
  let searchGate = new Promise(resolve => {
    releaseSearch = resolve;
  });
  const searches = [];
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/config") return fulfill(route, {
      ...runtimeConfig,
      authenticated: true
    });
    if (path === "/api/auth/session") return fulfill(route, {
      authenticated: true,
      session: adminSession
    });
    if (path === "/api/admin/usage") return fulfill(route, unconfiguredUsage);
    if (path === "/api/app-update") return fulfill(route, {
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      status: "up-to-date",
      checkedAt: "2026-08-11T08:00:00.000Z",
      source: {
        changelogUrl: "https://github.com/uxudjs/UXUVideo/blob/main/CHANGELOG.md",
        repositoryUrl: "https://github.com/uxudjs/UXUVideo"
      }
    });
    if (path === "/api/douban/tags") return fulfill(route, {
      tags: ["热门"]
    });
    if (path === "/api/douban/recommend") return fulfill(route, homeSubjects);
    if (path === "/api/search-parallel" && method === "POST") {
      searches.push(request.postDataJSON());
      if (searchMode === "error") return fulfill(route, {
        error: {
          message: "Search unavailable"
        }
      }, 503);
      await searchGate;
      const events = [{
        type: "start",
        totalSources: 1,
        capability: freeCapability
      }, ...(searchMode === "success" ? [{
        type: "videos",
        source: "source-a",
        videos: [{
          vod_id: "movie-1",
          vod_name: "测试电影",
          vod_pic: "",
          vod_year: "2026",
          type_name: "剧情",
          source: "source-a",
          sourceName: "测试源"
        }]
      }] : []), {
        type: "progress",
        completedSources: 1,
        totalVideosFound: searchMode === "success" ? 1 : 0
      }, {
        type: "complete"
      }];
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map(event => `data: ${JSON.stringify(event)}\n\n`).join("")
      });
    }
    const kind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (!kind) return fulfill(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
    const current = server.documents[kind];
    if (method === "GET") return fulfill(route, current);
    const body = request.postDataJSON();
    server.documents[kind] = {
      kind,
      version: current.version + 1,
      updatedAt: Date.now(),
      payload: body.payload
    };
    return fulfill(route, server.documents[kind]);
  });
  return {
    searches,
    release: () => releaseSearch(),
    setMode: mode => {
      searchMode = mode;
      searchGate = new Promise(resolve => {
        releaseSearch = resolve;
      });
      if (mode === "error") releaseSearch();
    }
  };
}
async function mockPremiumWorker(context, initiallyUnlocked = false) {
  const premiumSource = {
    id: "premium-a",
    updatedAt: 1,
    name: "高级源",
    baseUrl: "https://premium.example",
    searchPath: "/api.php/provide/vod/",
    detailPath: "/api.php/provide/vod/",
    enabled: true,
    group: "premium"
  };
  const server = createSyncServer();
  server.documents.config.payload.sources = [premiumSource];
  let unlocked = initiallyUnlocked;
  let releaseSearch = () => {};
  let searchGate = new Promise(resolve => {
    releaseSearch = resolve;
  });
  const premiumPasswords = [];
  const probes = [];
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/config") return fulfill(route, {
      ...runtimeConfig,
      authenticated: true
    });
    if (path === "/api/auth/session") return fulfill(route, {
      authenticated: true,
      session: {
        ...adminSession,
        role: "viewer"
      }
    });
    if (path === "/api/app-update") return fulfill(route, {
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      status: "up-to-date"
    });
    if (path === "/api/auth" && method === "POST") {
      const body = request.postDataJSON();
      premiumPasswords.push(body);
      if (body.type !== "premium" || body.password !== "premium-password") {
        return fulfill(route, {
          error: {
            code: "INVALID_PREMIUM_CREDENTIALS",
            message: "Premium 密码不正确。"
          }
        }, 401);
      }
      unlocked = true;
      return fulfill(route, {
        valid: true
      });
    }
    if ((path === "/api/premium/types" || path === "/api/premium/category") && !unlocked) {
      return fulfill(route, {
        error: {
          code: "PREMIUM_REQUIRED",
          message: "Premium access is required."
        }
      }, 403);
    }
    if (path === "/api/premium/types") return fulfill(route, {
      tags: [{
        id: "recommend",
        label: "今日推荐",
        value: ""
      }, {
        id: "drama",
        label: "剧情",
        value: "premium-a:1"
      }],
      capability: paidCapability
    });
    if (path === "/api/premium/category") return fulfill(route, {
      videos: [{
        vod_id: "premium-1",
        vod_name: "高级电影",
        source: "premium-a",
        sourceDisplayName: "高级源"
      }],
      capability: paidCapability
    });
    if (path === "/api/search-parallel") {
      await searchGate;
      const events = [{
        type: "start",
        totalSources: 1,
        capability: paidCapability
      }, {
        type: "videos",
        source: "premium-a",
        videos: [{
          vod_id: "premium-search",
          vod_name: "高级搜索结果",
          source: "premium-a"
        }]
      }, {
        type: "progress",
        completedSources: 1,
        totalVideosFound: 1
      }, {
        type: "complete"
      }];
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map(event => `data: ${JSON.stringify(event)}\n\n`).join("")
      });
    }
    if (path === "/api/probe-resolution") {
      probes.push(request.postDataJSON());
      const events = [{
        type: "start",
        capability: paidCapability
      }, {
        id: "premium-1",
        source: "premium-a",
        resolution: {
          width: 1920,
          height: 1080,
          label: "1080P"
        }
      }, {
        done: true
      }];
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map(event => `data: ${JSON.stringify(event)}\n\n`).join("")
      });
    }
    const kind = path === "/api/user/config" ? "config" : path === "/api/user/sync" ? "library" : null;
    if (!kind) return fulfill(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
    const current = server.documents[kind];
    if (method === "GET") return fulfill(route, current);
    const body = request.postDataJSON();
    server.documents[kind] = {
      kind,
      version: current.version + 1,
      updatedAt: Date.now(),
      payload: body.payload
    };
    return fulfill(route, server.documents[kind]);
  });
  return {
    premiumPasswords,
    probes,
    releaseSearch: () => releaseSearch(),
    resetSearch: () => {
      searchGate = new Promise(resolve => {
        releaseSearch = resolve;
      });
    },
    expirePremium: () => {
      unlocked = false;
    }
  };
}
test("auth: direct GitHub Pages shows guidance and makes no authentication request", async ({
  page,
  request
}) => {
  const pageErrors = capturePageErrors(page);
  let apiRequests = 0;
  await page.route("https://uxudjs.github.io:4173/**", async route => {
    const requested = new URL(route.request().url());
    const response = await request.get(`http://127.0.0.1:4173${requested.pathname}${requested.search}`);
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: await response.body()
    });
  });
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests += 1;
  });
  await page.goto("https://uxudjs.github.io:4173/UXUV-Pages/");
  await expect(page.getByText("请从你的 UXUVideo Worker 域名访问完整应用。")).toBeVisible();
  await expect(page.getByRole("heading", {
    name: "访问受限"
  })).toHaveCount(0);
  await page.waitForTimeout(100);
  expect(apiRequests).toBe(0);
  await expectNoLocalStorage(page);
  expect(pageErrors).toEqual([]);
});
test("auth: Worker origin supports login, account CRUD, permission state, and logout", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  const worker = await mockWorkerAuth(page);
  await page.goto("./");
  await expect(page.getByRole("heading", {
    name: "访问受限"
  })).toBeVisible();
  await page.getByLabel("用户名").fill("admin");
  await page.getByLabel("密码").fill("admin-password");
  await page.getByRole("button", {
    name: "登录",
    exact: true
  }).click();
  await expect(page.getByRole("link", {
    name: "打开设置"
  })).toHaveText("A");
  await expect(page.getByText("Administrator", {
    exact: true
  })).toHaveCount(0);
  await page.goto("./settings/");
  await expect(page.getByRole("heading", {
    name: "账户管理"
  })).toBeVisible();
  await page.getByLabel("用户名").fill("viewer");
  await page.getByLabel("显示名称").fill("New Viewer");
  await page.getByLabel("初始密码").fill("viewer-password");
  await page.getByRole("button", {
    name: "创建账户"
  }).click();
  const viewerRow = page.locator(".account-row").filter({
    hasText: "New Viewer"
  });
  await expect(viewerRow).toBeVisible();
  await viewerRow.getByLabel("角色").selectOption("admin");
  await expect(viewerRow.getByLabel("角色")).toHaveValue("admin");
  await viewerRow.getByRole("button", {
    name: "删除"
  }).click();
  const deleteDialog = page.getByRole("alertdialog", {
    name: "删除这个账户？"
  });
  await expect(deleteDialog.getByRole("button", {
    name: "取消"
  })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(deleteDialog.getByRole("button", {
    name: "确认删除"
  })).toBeFocused();
  await deleteDialog.getByRole("button", {
    name: "确认删除"
  }).click();
  await expect(viewerRow).toHaveCount(0);
  await localeChoice(page, "zh-TW").click();
  await expect(page.getByRole("heading", {
    name: "帳戶管理"
  })).toBeVisible();
  await expect(page.getByRole("heading", {
    name: "同步與離線"
  })).toBeVisible();
  await localeChoice(page, "en").click();
  await expect(page.getByRole("heading", {
    name: "Account management"
  })).toBeVisible();
  await expect(page.getByRole("heading", {
    name: "Sync and offline"
  })).toBeVisible();
  await expect(page.locator('[data-sync-detail="synced"]')).toContainText("Local data is synced with the cloud");
  await localeChoice(page, "zh-CN").click();
  const accountsSection = page.locator('[data-settings-section="accounts"]');
  const syncSection = page.locator('[data-settings-section="sync"]');
  const displaySection = page.locator('[data-settings-section="display"]');
  const styles = await page.locator('[data-settings-section="accounts"], [data-settings-section="sync"], [data-settings-section="display"]').evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element);
    return {
      background: style.backgroundColor,
      border: style.borderTopColor,
      radius: style.borderRadius,
      padding: style.padding
    };
  }));
  expect(styles[0]).toEqual(styles[2]);
  expect(styles[1]).toEqual(styles[2]);
  await page.setViewportSize({
    width: 1024,
    height: 900
  });
  await expect(accountsSection).toBeVisible();
  await expect(syncSection).toBeVisible();
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({
      width,
      height: 900
    });
    await expect(accountsSection).toBeVisible();
    await expect(syncSection).toBeVisible();
    await expect(displaySection).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.goto("./");
  await page.getByRole("button", {
    name: "退出登录"
  }).click();
  await expect(page.getByRole("heading", {
    name: "访问受限"
  })).toBeVisible();
  expect(worker.mutations.map(({
    method,
    path
  }) => `${method} ${path}`)).toEqual(["POST /api/auth", "POST /api/auth/accounts", "PATCH /api/auth/accounts/viewer-1", "DELETE /api/auth/accounts/viewer-1", "DELETE /api/auth/session"]);
  expect(worker.mutations[0].body).toEqual({
    username: "admin",
    password: "admin-password"
  });
  await expectOnlyAccountSyncStorage(page, "admin-1");
  expect(pageErrors).toEqual([]);
});
test("auth: ordinary users cannot request or render account management", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  let accountRequests = 0;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/accounts") accountRequests += 1;
    if (path === "/api/config") {
      return fulfill(route, {
        ...runtimeConfig,
        capabilities: {
          ...runtimeConfig.capabilities,
          premium: false
        }
      });
    }
    if (path === "/api/user/config") return fulfill(route, emptyDocument("config"));
    if (path === "/api/user/sync") return fulfill(route, emptyDocument("library"));
    return fulfill(route, {
      authenticated: true,
      session: {
        ...adminSession,
        accountId: "viewer-1",
        profileId: "viewer-1",
        username: "viewer",
        name: "Viewer",
        role: "viewer"
      }
    });
  });
  await page.goto("./settings/");
  await expect(page.getByText("只有 super_admin 可以查看和修改账户。")).toBeVisible();
  await expect(page.getByRole("button", {
    name: "创建账户"
  })).toHaveCount(0);
  expect(accountRequests).toBe(0);
  expect(pageErrors).toEqual([]);
});
test("auth: an expired account-management request invalidates the local session", async ({
  page
}) => {
  let accountRequests = 0;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/config") return fulfill(route, {
      ...runtimeConfig,
      authenticated: true
    });
    if (path === "/api/auth/session") return fulfill(route, {
      authenticated: true,
      session: adminSession
    });
    if (path === "/api/auth/accounts") {
      accountRequests += 1;
      return fulfill(route, {
        error: {
          code: "SESSION_INVALID",
          message: "Session expired."
        }
      }, 401);
    }
    if (path === "/api/admin/usage") return fulfill(route, unconfiguredUsage);
    if (path === "/api/user/config") return fulfill(route, emptyDocument("config"));
    if (path === "/api/user/sync") return fulfill(route, emptyDocument("library"));
    return fulfill(route, {
      error: {
        code: "NOT_FOUND"
      }
    }, 404);
  });
  await page.goto("./settings/");
  await expect(page.getByRole("heading", {
    name: "访问受限"
  })).toBeVisible();
  expect(accountRequests).toBe(1);
});
test("auth: loading and expired-session states return safely to login", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  let releaseConfig = () => {};
  const configPending = new Promise(resolve => {
    releaseConfig = resolve;
  });
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/config") {
      await configPending;
      return fulfill(route, runtimeConfig);
    }
    return fulfill(route, {
      authenticated: false,
      session: null
    });
  });
  await page.goto("./");
  await expect(page.getByRole("status")).toHaveText("正在确认运行配置与安全会话…");
  releaseConfig();
  await expect(page.getByRole("heading", {
    name: "访问受限"
  })).toBeVisible();
  await expectNoLocalStorage(page);
  expect(pageErrors).toEqual([]);
});
test("auth: configuration failure renders a retry state", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    return path === "/api/config" ? fulfill(route, {
      error: {
        message: "Unavailable"
      }
    }, 503) : fulfill(route, {
      authenticated: false,
      session: null
    });
  });
  await page.goto("./");
  await expect(page.getByRole("heading", {
    name: "无法启动应用"
  })).toBeVisible();
  await expect(page.getByRole("button", {
    name: "重试"
  })).toBeVisible();
  expect(pageErrors.filter(message => !message.includes("status of 503"))).toEqual([]);
});
test("sync: local changes remain queued while storage is unavailable and recover explicitly", async ({
  page
}) => {
  const server = createSyncServer();
  await mockSyncWorker(page.context(), server);
  await page.goto("./settings/");
  await expect(page.locator('[data-sync-status="synced"]')).toContainText("本地数据已与云端同步");
  server.unavailable = true;
  await localeChoice(page, "zh-TW").click();
  await expect.poll(async () => (await localConfig(page)).dirty).toBe(true);
  await expect(page.locator('[data-sync-status="offline"]')).toContainText("本機變更已保留");
  await expect(page.locator('[data-sync-detail="offline"]')).toContainText("本機變更已保留");
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.clock.fastForward(5000);
  await expect(page.locator('[data-sync-status="offline"]')).toBeVisible();
  server.unavailable = false;
  await page.locator('[data-settings-section="sync"]').getByRole("button", {
    name: "重試同步"
  }).click();
  await expect(page.locator('[data-sync-status="synced"]')).toBeVisible();
  await page.clock.fastForward(2999);
  await expect(page.locator('[data-sync-status="synced"]')).toBeVisible();
  await page.clock.fastForward(1);
  await expect(page.locator('[data-sync-status="synced"]')).toBeHidden();
  await expect.poll(async () => (await localConfig(page)).dirty).toBe(false);
  expect(server.documents.config.payload.fields.locale.value).toBe("zh-TW");
});
test("sync: a disconnected write stays local and the online event retries it", async ({
  page
}) => {
  const server = createSyncServer();
  await mockSyncWorker(page.context(), server);
  await page.goto("./settings/");
  await expect(page.locator('[data-sync-status="synced"]')).toHaveCount(1);
  server.networkDown = true;
  await localeChoice(page, "en").click();
  await expect.poll(async () => (await localConfig(page)).dirty).toBe(true);
  await expect(page.locator('[data-sync-status="offline"]')).toContainText("Local changes are preserved");
  server.networkDown = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator('[data-sync-status="synced"]')).toBeVisible();
  await expect.poll(async () => (await localConfig(page)).dirty).toBe(false);
  expect(server.documents.config.payload.fields.locale.value).toBe("en");
});
test("sync: settings exposes the pending phase while a write is in flight", async ({
  page
}) => {
  var _server$releaseWrite;
  const server = createSyncServer();
  await mockSyncWorker(page.context(), server);
  await page.goto("./settings/");
  await expect(page.locator('[data-sync-detail="synced"]')).toBeVisible();
  server.pendingWrites = true;
  await localeChoice(page, "en").click();
  await expect(page.locator('[data-sync-detail="pending"]')).toContainText("Local changes are saved and waiting for a safe sync window.");
  server.pendingWrites = false;
  (_server$releaseWrite = server.releaseWrite) === null || _server$releaseWrite === void 0 || _server$releaseWrite.call(server);
  await expect(page.locator('[data-sync-detail="synced"]')).toBeVisible();
});
test("sync: quota errors preserve local data and explain UTC reset, cleanup, and upgrade", async ({
  page
}) => {
  const server = createSyncServer();
  server.quota = true;
  await mockSyncWorker(page.context(), server);
  await page.goto("./settings/");
  await expect(page.locator('[data-sync-status="synced"]')).toHaveCount(1);
  await localeChoice(page, "en").click();
  const quota = page.locator('[data-sync-status="quota"]');
  await expect(quota).toContainText("UTC 00:00");
  await expect(quota).toContainText("clean D1 data, or upgrade the plan");
  await expect.poll(async () => (await localConfig(page)).dirty).toBe(true);
  await expect(page.locator('[data-sync-detail="quota"]')).toContainText("clean D1 data");
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.clock.fastForward(5000);
  await expect(quota).toBeVisible();
});
test("sync: a non-retryable server error remains visible without discarding local data", async ({
  page
}) => {
  const server = createSyncServer();
  server.error = true;
  await mockSyncWorker(page.context(), server);
  await page.goto("./settings/");
  await expect(page.locator('[data-sync-status="synced"]')).toHaveCount(1);
  await localeChoice(page, "zh-TW").click();
  await expect(page.locator('[data-sync-status="error"]')).toContainText("本機變更仍保留在此裝置");
  await expect(page.locator('[data-sync-detail="error"]')).toContainText("本機變更仍保留在此裝置");
  await expect.poll(async () => (await localConfig(page)).dirty).toBe(true);
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.clock.fastForward(5000);
  await expect(page.locator('[data-sync-status="error"]')).toBeVisible();
});
test("settings: a standalone video source is synced and becomes available to search", async ({
  page
}) => {
  const server = createSyncServer();
  await mockSyncWorker(page.context(), server);
  await page.goto("./settings/");
  await expect(page.getByRole("heading", {
    name: "视频源管理"
  })).toBeVisible();
  await page.getByRole("button", {
    name: "添加源"
  }).click();
  const modal = page.getByRole("dialog", {
    name: "添加单独来源"
  });
  await modal.getByLabel("源名称").fill("测试源");
  await modal.getByLabel("接口地址").fill("https://media.example");
  await modal.getByRole("button", {
    name: "添加",
    exact: true
  }).click();
  await expect(page.locator(".source-manager-row").filter({
    hasText: "测试源"
  })).toBeVisible();
  await expect.poll(() => {
    const sources = server.documents.config.payload.sources;
    return Array.isArray(sources) ? sources.length : 0;
  }).toBe(1);
  await page.goto("./");
  await expect(page.getByText("尚未配置可用视频源，请先前往设置。")).toHaveCount(0);
  await page.getByLabel("搜索视频内容").fill("测试");
  await expect(page.getByRole("button", {
    name: "搜索",
    exact: true
  })).toBeEnabled();
});
test("sync: two browser contexts explain a CAS conflict and converge without reviving stale state", async ({
  browser
}) => {
  var _server$releaseConfli;
  const server = createSyncServer();
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  await mockSyncWorker(firstContext, server);
  await mockSyncWorker(secondContext, server);
  const first = await firstContext.newPage();
  const second = await secondContext.newPage();
  await Promise.all([first.goto("./settings/"), second.goto("./settings/")]);
  await Promise.all([expect(first.locator('[data-sync-status="synced"]')).toHaveCount(1), expect(second.locator('[data-sync-status="synced"]')).toHaveCount(1)]);
  await localeChoice(first, "zh-TW").click();
  await expect.poll(() => server.documents.config.version).toBe(1);
  await expect(first.locator('[data-sync-status="synced"]')).toHaveCount(1);
  server.holdConflictRetry = true;
  await localeChoice(second, "en").click();
  await expect(second.locator('[data-sync-status="conflict"]')).toContainText("local merge is retrying");
  await expect(second.locator('[data-sync-detail="conflict"]')).toContainText("local merge is retrying");
  await second.clock.install();
  await second.clock.pauseAt(await second.evaluate(() => Date.now() + 100));
  await second.clock.fastForward(5000);
  await expect(second.locator('[data-sync-status="conflict"]')).toBeVisible();
  server.holdConflictRetry = false;
  (_server$releaseConfli = server.releaseConflictRetry) === null || _server$releaseConfli === void 0 || _server$releaseConfli.call(server);
  await expect.poll(() => server.documents.config.version).toBe(2);
  await expect(second.locator('[data-sync-status="synced"]')).toBeVisible();
  expect(server.conflicts).toBe(1);
  await first.reload();
  await expect(first.locator('[data-sync-status="synced"]')).toHaveCount(1);
  await expect(localeChoice(first, "en")).toHaveAttribute("aria-pressed", "true");
  await firstContext.close();
  await secondContext.close();
});
test("sync: standard sources survive offline and quota failures, then converge without crossing premium data", async ({
  browser
}) => {
  const server = createSyncServer();
  const initial = syncedConfig(server);
  initial.fields.futureSetting = {
    value: {
      enabled: true
    },
    updatedAt: 1
  };
  initial.sources.push({
    id: "premium-seed",
    updatedAt: 1,
    name: "Premium seed",
    baseUrl: "https://premium.example/api",
    enabled: true,
    group: "premium",
    kind: "personal",
    priority: 1
  });
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  await mockSyncWorker(firstContext, server);
  await mockSyncWorker(secondContext, server);
  const first = await firstContext.newPage();
  const second = await secondContext.newPage();
  await Promise.all([first.goto("./settings/"), second.goto("./settings/")]);
  await Promise.all([expect(first.locator('[data-sync-status="synced"]')).toHaveCount(1), expect(second.locator('[data-sync-status="synced"]')).toHaveCount(1)]);
  await expect(first.locator('[data-settings-section="sources"]').getByText("Premium seed", {
    exact: true
  })).toHaveCount(0);
  server.unavailable = true;
  await addSyncedSource(first, "Standard one", "https://one.example/api");
  await expect(first.locator('[data-sync-status="offline"]')).toBeVisible();
  await expect.poll(async () => (await localConfig(first)).dirty).toBe(true);
  server.unavailable = false;
  await first.locator('[data-settings-section="sync"]').getByRole("button", {
    name: "重试同步"
  }).click();
  await expect.poll(() => server.documents.config.version).toBe(1);
  await expect(first.locator('[data-sync-status="synced"]')).toBeVisible();
  server.quota = true;
  await addSyncedSource(second, "Standard two", "https://two.example/api");
  await expect(second.locator('[data-sync-status="quota"]')).toBeVisible();
  await expect.poll(async () => (await localConfig(second)).dirty).toBe(true);
  server.quota = false;
  await second.locator('[data-settings-section="sync"]').getByRole("button", {
    name: "重试同步"
  }).click();
  await expect(second.locator('[data-sync-status="conflict"]')).toContainText("已在本地合并");
  await expect.poll(() => server.documents.config.version).toBe(2);
  await expect(second.locator('[data-sync-status="synced"]')).toBeVisible();
  const final = syncedConfig(server);
  expect(server.conflicts).toBe(1);
  expect(final.fields.futureSetting.value).toEqual({
    enabled: true
  });
  expect(final.sources).toEqual(expect.arrayContaining([expect.objectContaining({
    id: "premium-seed",
    group: "premium"
  }), expect.objectContaining({
    id: "standard-one",
    group: "normal"
  }), expect.objectContaining({
    id: "standard-two",
    group: "normal"
  })]));
  await firstContext.close();
  await secondContext.close();
});
test("sync: subscriptions retain tombstones and mode isolation across offline, quota, and CAS recovery", async ({
  browser
}) => {
  const server = createSyncServer();
  const initial = syncedConfig(server);
  initial.fields.futureSetting = {
    value: "preserved",
    updatedAt: 1
  };
  initial.sources.push({
    id: "premium-seed",
    updatedAt: 1,
    name: "Premium seed",
    baseUrl: "https://premium.example/api",
    enabled: true,
    group: "premium",
    kind: "personal",
    priority: 1
  });
  initial.subscriptions.push({
    id: "premium-sub",
    updatedAt: 1,
    name: "Premium subscription",
    url: "https://premium.example/sub.json",
    lastUpdated: 1,
    sourceIds: ["premium-seed"],
    mode: "premium"
  });
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  await mockSyncWorker(firstContext, server);
  await mockSyncWorker(secondContext, server);
  const first = await firstContext.newPage();
  const second = await secondContext.newPage();
  await Promise.all([first.goto("./settings/"), second.goto("./settings/")]);
  await Promise.all([expect(first.locator('[data-sync-status="synced"]')).toHaveCount(1), expect(second.locator('[data-sync-status="synced"]')).toHaveCount(1)]);
  server.unavailable = true;
  const firstModal = await addSyncedSubscription(first, "Subscription one", "https://safe.example/one.json");
  await first.keyboard.press("Escape");
  await expect(firstModal).toBeHidden();
  await expect(first.locator('[data-sync-status="offline"]')).toBeVisible();
  await expect.poll(async () => (await localConfig(first)).dirty).toBe(true);
  server.unavailable = false;
  await first.locator('[data-settings-section="sync"]').getByRole("button", {
    name: "重试同步"
  }).click();
  await expect.poll(() => server.documents.config.version).toBe(1);
  await expect(first.locator('[data-sync-status="synced"]')).toBeVisible();
  server.quota = true;
  const secondModal = await addSyncedSubscription(second, "Subscription two", "https://safe.example/two.json");
  await second.keyboard.press("Escape");
  await expect(secondModal).toBeHidden();
  await expect(second.locator('[data-sync-status="quota"]')).toBeVisible();
  server.quota = false;
  await second.locator('[data-settings-section="sync"]').getByRole("button", {
    name: "重试同步"
  }).click();
  await expect(second.locator('[data-sync-status="conflict"]')).toBeVisible();
  await expect.poll(() => server.documents.config.version).toBe(2);
  await expect(second.locator('[data-sync-status="synced"]')).toBeVisible();
  server.quota = true;
  const deleteModal = await openSourceImport(first);
  await deleteModal.getByRole("tab", {
    name: "订阅",
    exact: true
  }).click();
  await deleteModal.getByRole("button", {
    name: "删除 Subscription one"
  }).click();
  const confirmation = first.getByRole("alertdialog", {
    name: "删除此订阅？"
  });
  await confirmation.getByRole("button", {
    name: "删除",
    exact: true
  }).click();
  await first.keyboard.press("Escape");
  await expect(deleteModal).toBeHidden();
  await expect(first.locator('[data-sync-status="quota"]')).toBeVisible();
  server.quota = false;
  await first.locator('[data-settings-section="sync"]').getByRole("button", {
    name: "重试同步"
  }).click();
  await expect(first.locator('[data-sync-status="conflict"]')).toBeVisible();
  await expect.poll(() => server.documents.config.version).toBe(3);
  await expect(first.locator('[data-sync-status="synced"]')).toBeVisible();
  const final = syncedConfig(server);
  expect(server.conflicts).toBe(2);
  expect(final.fields.futureSetting.value).toBe("preserved");
  expect(final.sources).toEqual(expect.arrayContaining([expect.objectContaining({
    id: "premium-seed",
    group: "premium"
  }), expect.objectContaining({
    id: "subscription-source-one",
    group: "normal"
  }), expect.objectContaining({
    id: "subscription-source-two",
    group: "normal"
  })]));
  expect(final.subscriptions).toEqual(expect.arrayContaining([expect.objectContaining({
    id: "premium-sub",
    mode: "premium"
  }), expect.objectContaining({
    name: "Subscription two",
    mode: "standard"
  })]));
  expect(final.subscriptions).not.toEqual(expect.arrayContaining([expect.objectContaining({
    name: "Subscription one"
  })]));
  expect(final.tombstones).toEqual(expect.arrayContaining([expect.objectContaining({
    collection: "subscriptions"
  })]));
  await firstContext.close();
  await secondContext.close();
});
test("sync: standard and Premium favorites stay isolated through offline, quota, and CAS recovery", async ({
  browser
}) => {
  const server = createSyncServer();
  syncedLibrary(server).favorites.push({
    id: "standard:source-a:movie-1",
    updatedAt: 1,
    videoId: "movie-1",
    title: "Standard favorite",
    source: "source-a",
    addedAt: 1,
    mode: "standard"
  }, {
    id: "premium:premium-a:premium-1",
    updatedAt: 1,
    videoId: "premium-1",
    title: "Premium favorite",
    source: "premium-a",
    addedAt: 1,
    mode: "premium"
  });
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  await mockSyncWorker(firstContext, server);
  await mockSyncWorker(secondContext, server);
  const standard = await firstContext.newPage();
  const premium = await secondContext.newPage();
  await Promise.all([standard.goto("./favorites/"), premium.goto("./premium/favorites/")]);
  await Promise.all([expect(standard.locator('[data-sync-status="synced"]')).toHaveCount(1), expect(premium.locator('[data-sync-status="synced"]')).toHaveCount(1)]);
  await expect(standard.getByRole("heading", {
    name: "Standard favorite"
  })).toBeVisible();
  await expect(standard.getByRole("heading", {
    name: "Premium favorite"
  })).toHaveCount(0);
  await expect(premium.getByRole("heading", {
    name: "Premium favorite"
  })).toBeVisible();
  await expect(premium.getByRole("heading", {
    name: "Standard favorite"
  })).toHaveCount(0);
  server.unavailable = true;
  await standard.getByRole("button", {
    name: "取消收藏 Standard favorite"
  }).click();
  await expect(standard.locator('[data-sync-status="offline"]')).toBeVisible();
  await expect.poll(async () => (await localLibrary(standard)).dirty).toBe(true);
  server.unavailable = false;
  await standard.getByRole("button", {
    name: "重试同步"
  }).click();
  await expect.poll(() => server.documents.library.version).toBe(1);
  await expect(standard.locator('[data-sync-status="synced"]')).toBeVisible();
  expect(syncedLibrary(server).favorites).toEqual([expect.objectContaining({
    id: "premium:premium-a:premium-1",
    mode: "premium"
  })]);
  server.quota = true;
  await premium.getByRole("button", {
    name: "取消收藏 Premium favorite"
  }).click();
  await expect(premium.locator('[data-sync-status="quota"]')).toBeVisible();
  await expect.poll(async () => (await localLibrary(premium)).dirty).toBe(true);
  server.quota = false;
  await premium.getByRole("button", {
    name: "重试同步"
  }).click();
  await expect(premium.locator('[data-sync-status="conflict"]')).toBeVisible();
  await expect.poll(() => server.documents.library.version).toBe(2);
  await expect(premium.locator('[data-sync-status="synced"]')).toBeVisible();
  const final = syncedLibrary(server);
  expect(server.conflicts).toBe(1);
  expect(final.favorites).toEqual([]);
  expect(final.tombstones).toEqual(expect.arrayContaining([expect.objectContaining({
    collection: "favorites",
    id: "standard:source-a:movie-1"
  }), expect.objectContaining({
    collection: "favorites",
    id: "premium:premium-a:premium-1"
  })]));
  await firstContext.close();
  await secondContext.close();
});
test("sync: a stale offline progress write cannot revive remotely deleted history", async ({
  browser
}) => {
  const server = createSyncServer();
  syncedConfig(server).sources.push({
    id: "source-a",
    updatedAt: 1,
    name: "Source A",
    baseUrl: "https://catalog.example",
    searchPath: "/api.php/provide/vod/",
    detailPath: "/api.php/provide/vod/",
    enabled: true,
    group: "normal"
  });
  syncedLibrary(server).history.push({
    id: "standard:source-a:movie-1",
    updatedAt: 1,
    videoId: "movie-1",
    title: "Standard history",
    source: "source-a",
    episodeIndex: 0,
    playbackPosition: 10,
    duration: 100,
    mode: "standard"
  }, {
    id: "premium:premium-a:premium-1",
    updatedAt: 1,
    videoId: "premium-1",
    title: "Premium history",
    source: "premium-a",
    episodeIndex: 0,
    playbackPosition: 20,
    duration: 100,
    mode: "premium"
  });
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  await mockSyncWorker(firstContext, server);
  await mockSyncWorker(secondContext, server);
  const first = await firstContext.newPage();
  const stale = await secondContext.newPage();
  await stale.clock.install();
  await Promise.all([first.goto("./"), stale.goto("./player/?id=movie-1&source=source-a&title=Standard%20history")]);
  await Promise.all([expect(first.locator('[data-sync-status="synced"]')).toHaveCount(1), expect(stale.locator('[data-sync-status="synced"]')).toHaveCount(1)]);
  await expect(stale.getByRole("heading", {
    name: "Standard history"
  })).toBeVisible();
  server.unavailable = true;
  await first.getByRole("button", {
    name: "打开观看历史"
  }).click();
  await first.getByRole("button", {
    name: "删除记录 Standard history"
  }).click();
  await first.getByRole("alertdialog", {
    name: "删除这条历史记录？"
  }).getByRole("button", {
    name: "确认删除"
  }).click();
  await expect(first.locator('[data-sync-status="offline"]')).toBeVisible();
  await first.getByRole("dialog", {
    name: "观看历史"
  }).getByRole("button", {
    name: "关闭观看历史"
  }).click();
  server.unavailable = false;
  await first.getByRole("button", {
    name: "重试同步"
  }).click();
  await expect.poll(() => server.documents.library.version).toBe(1);
  await expect(first.locator('[data-sync-status="synced"]')).toBeVisible();
  server.unavailable = true;
  const video = stale.getByLabel("视频播放器");
  await video.evaluate(element => {
    Object.defineProperty(element, "duration", {
      configurable: true,
      value: 100
    });
    Object.defineProperty(element, "currentTime", {
      configurable: true,
      writable: true,
      value: 40
    });
    element.dispatchEvent(new Event("timeupdate"));
  });
  await expect.poll(async () => {
    var _local$payload$histor;
    const local = await localLibrary(stale);
    return (_local$payload$histor = local.payload.history.find(record => record.id === "standard:source-a:movie-1")) === null || _local$payload$histor === void 0 ? void 0 : _local$payload$histor.playbackPosition;
  }).toBe(40);
  await expect(stale.locator('[data-sync-status="pending"]')).toBeVisible();
  await stale.clock.fastForward(60000);
  await expect(stale.locator('[data-sync-status="offline"]')).toBeVisible();
  server.unavailable = false;
  await stale.getByRole("button", {
    name: "重试同步"
  }).click();
  await expect(stale.locator('[data-sync-status="conflict"]')).toBeVisible();
  await stale.clock.fastForward(400);
  await expect.poll(() => server.documents.library.version).toBe(2);
  await expect(stale.locator('[data-sync-status="synced"]')).toBeVisible();
  const final = syncedLibrary(server);
  expect(server.conflicts).toBe(1);
  expect(final.history).toEqual([expect.objectContaining({
    id: "premium:premium-a:premium-1",
    mode: "premium"
  })]);
  expect(final.tombstones).toEqual(expect.arrayContaining([expect.objectContaining({
    collection: "history",
    id: "standard:source-a:movie-1"
  })]));
  await firstContext.close();
  await secondContext.close();
});
test("content: search streams results, navigates to detail, and persists favorites", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  const worker = await mockContentWorker(page.context());
  await page.goto("./");
  await expect(page.getByRole("heading", {
    name: "示例电影"
  })).toBeVisible();
  await page.getByLabel("搜索视频内容").fill("测试");
  await page.getByRole("button", {
    name: "搜索",
    exact: true
  }).click();
  await expect(page.locator(".kvideo-search-progress[role=status]")).toContainText("正在搜索");
  worker.release();
  await expect(page.getByRole("heading", {
    name: "测试电影"
  })).toBeVisible();
  await expect(page.getByText("服务端 Free：最多 12 个源、500 条结果。")).toBeVisible();
  expect(worker.searches).toEqual([{
    query: "测试",
    sources: [expect.objectContaining({
      id: "source-a"
    })],
    page: 1
  }]);
  const detail = page.getByRole("link", {
    name: "查看 测试电影"
  });
  await expect(detail).toHaveAttribute("href", /\/player\?.*id=movie-1.*source=source-a/);
  await page.getByRole("button", {
    name: "收藏 测试电影"
  }).click();
  await expect(page.getByRole("button", {
    name: "取消收藏 测试电影"
  })).toBeVisible();
  await expect(page.getByRole("status").filter({
    hasText: "已收藏"
  })).toBeVisible();
  await page.goto("./favorites/");
  await expect(page.getByRole("heading", {
    name: "我的收藏"
  })).toBeVisible();
  await expect(page.getByRole("heading", {
    name: "测试电影"
  })).toBeVisible();
  await page.getByRole("button", {
    name: "取消收藏 测试电影"
  }).click();
  await expect(page.getByText("暂无收藏", {
    exact: true
  })).toBeVisible();
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({
      width,
      height: 900
    });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  expect(pageErrors).toEqual([]);
});
test("content: search renders deterministic empty and error states", async ({
  page
}) => {
  const worker = await mockContentWorker(page.context());
  worker.setMode("empty");
  await page.goto("./");
  await page.getByLabel("搜索视频内容").fill("不存在");
  await page.getByRole("button", {
    name: "搜索",
    exact: true
  }).click();
  worker.release();
  await expect(page.locator(".content-message[role=status]")).toHaveText("没有找到匹配结果，请尝试其他关键词。");
  worker.setMode("error");
  await page.getByLabel("搜索视频内容").fill("错误");
  await page.getByRole("button", {
    name: "搜索",
    exact: true
  }).click();
  await expect(page.locator(".content-message[role=alert]")).toContainText("Search unavailable");
});
test("premium: server authorization unlocks content, favorites, and synced source settings", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  const worker = await mockPremiumWorker(page.context());
  await page.goto("./premium/");
  await expect(page.getByRole("heading", {
    name: "解锁 Premium"
  })).toBeVisible();
  await page.getByLabel("Premium 密码").fill("premium-password");
  await page.getByRole("button", {
    name: "解锁"
  }).click();
  await expect(page.getByRole("heading", {
    name: "Premium 内容"
  })).toBeVisible();
  await expect(page.getByText("服务端 Paid · 最多 32 个源 · 2000 条")).toBeVisible();
  await expect(page.getByRole("heading", {
    name: "高级电影"
  })).toBeVisible();
  expect(worker.premiumPasswords).toEqual([{
    type: "premium",
    password: "premium-password"
  }]);
  await page.getByRole("button", {
    name: "收藏 高级电影"
  }).click();
  await expect(page.getByRole("status").filter({
    hasText: "已收藏"
  })).toBeVisible();
  await page.goto("./premium/favorites/");
  await expect(page.getByRole("heading", {
    name: "Premium 收藏"
  })).toBeVisible();
  await expect(page.getByRole("heading", {
    name: "高级电影"
  })).toBeVisible();
  await page.goto("./premium/settings/");
  await expect(page.getByRole("heading", {
    name: "高级模式设置"
  })).toBeVisible();
  const premiumSources = page.locator('[data-settings-section="premium-sources"]');
  await expect(premiumSources.getByText("高级源", {
    exact: true
  })).toBeVisible();
  await premiumSources.getByRole("button", {
    name: "添加源"
  }).click();
  const sourceDialog = page.getByRole("dialog", {
    name: "添加 Premium 视频源"
  });
  await sourceDialog.getByLabel("源名称").fill("备用高级源");
  await sourceDialog.getByLabel("接口地址").fill("https://backup.example");
  await sourceDialog.getByRole("button", {
    name: "添加",
    exact: true
  }).click();
  await expect(premiumSources.getByText("备用高级源", {
    exact: true
  })).toBeVisible();
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({
      width,
      height: 900
    });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  expect(pageErrors.filter(message => !message.includes("status of 403"))).toEqual([]);
});
test("premium: search cancellation, resolution probing, and expired authorization stay visible", async ({
  page
}) => {
  const pageErrors = capturePageErrors(page);
  const worker = await mockPremiumWorker(page.context(), true);
  await page.goto("./premium/");
  await expect(page.getByRole("heading", {
    name: "高级电影"
  })).toBeVisible();
  worker.resetSearch();
  await page.getByLabel("搜索 Premium 内容").fill("测试");
  await page.getByRole("button", {
    name: "搜索",
    exact: true
  }).click();
  await expect(page.getByRole("button", {
    name: "取消"
  })).toBeVisible();
  await page.getByRole("button", {
    name: "取消"
  }).click();
  worker.releaseSearch();
  await expect(page.getByRole("button", {
    name: "取消"
  })).toHaveCount(0);
  await page.getByRole("button", {
    name: "探测清晰度 高级电影"
  }).click();
  await expect(page.getByRole("button", {
    name: "探测清晰度 高级电影"
  })).toHaveText("1080P");
  expect(worker.probes).toEqual([{
    videos: [{
      id: "premium-1",
      source: "premium-a"
    }],
    sourceConfigs: [expect.objectContaining({
      id: "premium-a"
    })]
  }]);
  worker.expirePremium();
  await page.getByRole("button", {
    name: "剧情"
  }).click();
  await expect(page.getByRole("heading", {
    name: "解锁 Premium"
  })).toBeVisible();
  await expect(page.getByText("Premium 授权已失效，请重新解锁。")).toBeVisible();
  expect(pageErrors.filter(message => !message.includes("status of 403"))).toEqual([]);
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJleHBlY3QiLCJ0ZXN0IiwidXNlIiwibG9jYWxlIiwidGltZXpvbmVJZCIsImFkbWluU2Vzc2lvbiIsImFjY291bnRJZCIsInByb2ZpbGVJZCIsInVzZXJuYW1lIiwibmFtZSIsInJvbGUiLCJjdXN0b21QZXJtaXNzaW9ucyIsIm1vZGUiLCJydW50aW1lQ29uZmlnIiwicmVsZWFzZSIsIndvcmtlciIsInBhZ2VzIiwiYXBpQ29udHJhY3QiLCJzaXRlIiwidGl0bGUiLCJkZXNjcmlwdGlvbiIsImljb25VcmwiLCJjYXBhYmlsaXRpZXMiLCJwcmVtaXVtIiwiZGFubWFrdSIsImFkS2V5d29yZHMiLCJ0aGlyZFBhcnR5U2NyaXB0cyIsInZpZGVvVG9nZXRoZXIiLCJlbmFibGVkIiwic2NyaXB0VXJsIiwic2V0dGluZ1VybCIsImF1dGhlbnRpY2F0ZWQiLCJwYWlkQ2FwYWJpbGl0eSIsInByb2ZpbGUiLCJsaW1pdHMiLCJzb3VyY2VzIiwic2VhcmNoQ29uY3VycmVuY3kiLCJtYXhQYWdlcyIsInZpZGVvcyIsInByb2JlVmlkZW9zIiwicHJvYmVDb25jdXJyZW5jeSIsInByb2JlVmFyaWFudHMiLCJmcmVlQ2FwYWJpbGl0eSIsInVuY29uZmlndXJlZFVzYWdlIiwiZGF0YSIsImNvbmZpZ3VyZWQiLCJtaXNzaW5nIiwibWVzc2FnZSIsImhvbWVTdWJqZWN0cyIsInN1YmplY3RzIiwiaWQiLCJjb3ZlciIsInJhdGUiLCJ1cmwiLCJhY2NvdW50IiwiY3JlYXRlZEF0IiwidXBkYXRlZEF0IiwiZW1wdHlEb2N1bWVudCIsImtpbmQiLCJ2ZXJzaW9uIiwicGF5bG9hZCIsImZpZWxkcyIsInN1YnNjcmlwdGlvbnMiLCJ0b21ic3RvbmVzIiwiaGlzdG9yeSIsImZhdm9yaXRlcyIsImZ1bGZpbGwiLCJyb3V0ZSIsImJvZHkiLCJzdGF0dXMiLCJjb250ZW50VHlwZSIsIkpTT04iLCJzdHJpbmdpZnkiLCJjYXB0dXJlUGFnZUVycm9ycyIsInBhZ2UiLCJlcnJvcnMiLCJvbiIsInR5cGUiLCJwdXNoIiwidGV4dCIsImVycm9yIiwiZXhwZWN0Tm9Mb2NhbFN0b3JhZ2UiLCJzdGF0ZSIsImNvbnRleHQiLCJzdG9yYWdlU3RhdGUiLCJvcmlnaW5zIiwiZmxhdE1hcCIsIm9yaWdpbiIsImxvY2FsU3RvcmFnZSIsInRvRXF1YWwiLCJleHBlY3RPbmx5QWNjb3VudFN5bmNTdG9yYWdlIiwiZW50cmllcyIsIm1hcCIsInNvcnQiLCJub3QiLCJ0b0NvbnRhaW4iLCJsb2NhbGVDaG9pY2UiLCJ2YWx1ZSIsImxhYmVsIiwibG9jYXRvciIsImdldEJ5Um9sZSIsIlJlZ0V4cCIsIm1vY2tXb3JrZXJBdXRoIiwiYWNjb3VudHMiLCJkb2N1bWVudHMiLCJjb25maWciLCJsaWJyYXJ5IiwibXV0YXRpb25zIiwiX3JlcXVlc3QkcG9zdERhdGFKU09OIiwiX3JlcXVlc3QkcG9zdERhdGFKU09OMiIsInJlcXVlc3QiLCJwYXRoIiwiVVJMIiwicGF0aG5hbWUiLCJtZXRob2QiLCJwb3N0RGF0YUpTT04iLCJjYWxsIiwidmFsaWQiLCJzZXNzaW9uIiwic3VjY2VzcyIsImxvZ2luTW9kZSIsIm1hbmFnZWQiLCJ0b3RhbENvdW50IiwibGVuZ3RoIiwiY3VycmVudFZlcnNpb24iLCJsYXRlc3RWZXJzaW9uIiwiY2hlY2tlZFJlbW90ZWx5Iiwic291cmNlIiwiY2hhbmdlbG9nVXJsIiwidGFncyIsInN5bmNLaW5kIiwiY3VycmVudCIsImlucHV0IiwiRGF0ZSIsIm5vdyIsImNyZWF0ZWQiLCJtYXRjaCIsImV4ZWMiLCJwYXRjaCIsImVudHJ5IiwidXBkYXRlZCIsImZpbmQiLCJmaWx0ZXIiLCJjcmVhdGVTeW5jU2VydmVyIiwicGVuZGluZ1dyaXRlcyIsInJlbGVhc2VXcml0ZSIsInVuZGVmaW5lZCIsInVuYXZhaWxhYmxlIiwibmV0d29ya0Rvd24iLCJxdW90YSIsImNvbmZsaWN0cyIsImhvbGRDb25mbGljdFJldHJ5IiwicmVsZWFzZUNvbmZsaWN0UmV0cnkiLCJtb2NrU3luY1dvcmtlciIsInNlcnZlciIsImNoZWNrZWRBdCIsInJlcG9zaXRvcnlVcmwiLCJ2b2RfaWQiLCJ2b2RfbmFtZSIsInZvZF95ZWFyIiwiZXBpc29kZXMiLCJpbmRleCIsImhlYWRlcnMiLCJzdWZmaXgiLCJpbmNsdWRlcyIsImJhc2VVcmwiLCJjb2RlIiwiYWJvcnQiLCJQcm9taXNlIiwicmVzb2x2ZSIsImJhc2VWZXJzaW9uIiwiZGV0YWlscyIsImxvY2FsQ29uZmlnIiwiZXZhbHVhdGUiLCJfbG9jYWxTdG9yYWdlJGdldEl0ZW0iLCJwYXJzZSIsImdldEl0ZW0iLCJzeW5jZWRDb25maWciLCJzeW5jZWRMaWJyYXJ5IiwibG9jYWxMaWJyYXJ5IiwiX2xvY2FsU3RvcmFnZSRnZXRJdGVtMiIsImFkZFN5bmNlZFNvdXJjZSIsInNlY3Rpb24iLCJjbGljayIsIm1vZGFsIiwiZ2V0QnlMYWJlbCIsImZpbGwiLCJleGFjdCIsImdldEJ5VGV4dCIsInRvQmVWaXNpYmxlIiwiYWRkU3luY2VkU3Vic2NyaXB0aW9uIiwib3BlblNvdXJjZUltcG9ydCIsImFkZE1vZGFsIiwibW9ja0NvbnRlbnRXb3JrZXIiLCJzZWFyY2hQYXRoIiwiZGV0YWlsUGF0aCIsInNlYXJjaE1vZGUiLCJyZWxlYXNlU2VhcmNoIiwic2VhcmNoR2F0ZSIsInNlYXJjaGVzIiwiZXZlbnRzIiwidG90YWxTb3VyY2VzIiwiY2FwYWJpbGl0eSIsInZvZF9waWMiLCJ0eXBlX25hbWUiLCJzb3VyY2VOYW1lIiwiY29tcGxldGVkU291cmNlcyIsInRvdGFsVmlkZW9zRm91bmQiLCJldmVudCIsImpvaW4iLCJzZXRNb2RlIiwibW9ja1ByZW1pdW1Xb3JrZXIiLCJpbml0aWFsbHlVbmxvY2tlZCIsInByZW1pdW1Tb3VyY2UiLCJncm91cCIsInVubG9ja2VkIiwicHJlbWl1bVBhc3N3b3JkcyIsInByb2JlcyIsInBhc3N3b3JkIiwic291cmNlRGlzcGxheU5hbWUiLCJyZXNvbHV0aW9uIiwid2lkdGgiLCJoZWlnaHQiLCJkb25lIiwicmVzZXRTZWFyY2giLCJleHBpcmVQcmVtaXVtIiwicGFnZUVycm9ycyIsImFwaVJlcXVlc3RzIiwicmVxdWVzdGVkIiwicmVzcG9uc2UiLCJnZXQiLCJzZWFyY2giLCJzdGFydHNXaXRoIiwiZ290byIsInRvSGF2ZUNvdW50Iiwid2FpdEZvclRpbWVvdXQiLCJ0b0JlIiwidG9IYXZlVGV4dCIsInZpZXdlclJvdyIsImhhc1RleHQiLCJzZWxlY3RPcHRpb24iLCJ0b0hhdmVWYWx1ZSIsImRlbGV0ZURpYWxvZyIsInRvQmVGb2N1c2VkIiwia2V5Ym9hcmQiLCJwcmVzcyIsInRvQ29udGFpblRleHQiLCJhY2NvdW50c1NlY3Rpb24iLCJzeW5jU2VjdGlvbiIsImRpc3BsYXlTZWN0aW9uIiwic3R5bGVzIiwiZXZhbHVhdGVBbGwiLCJlbGVtZW50cyIsImVsZW1lbnQiLCJzdHlsZSIsImdldENvbXB1dGVkU3R5bGUiLCJiYWNrZ3JvdW5kIiwiYmFja2dyb3VuZENvbG9yIiwiYm9yZGVyIiwiYm9yZGVyVG9wQ29sb3IiLCJyYWRpdXMiLCJib3JkZXJSYWRpdXMiLCJwYWRkaW5nIiwic2V0Vmlld3BvcnRTaXplIiwicG9sbCIsImRvY3VtZW50IiwiZG9jdW1lbnRFbGVtZW50Iiwic2Nyb2xsV2lkdGgiLCJ3aW5kb3ciLCJpbm5lcldpZHRoIiwiYWNjb3VudFJlcXVlc3RzIiwicmVsZWFzZUNvbmZpZyIsImNvbmZpZ1BlbmRpbmciLCJkaXJ0eSIsImNsb2NrIiwiaW5zdGFsbCIsInBhdXNlQXQiLCJmYXN0Rm9yd2FyZCIsInRvQmVIaWRkZW4iLCJkaXNwYXRjaEV2ZW50IiwiRXZlbnQiLCJfc2VydmVyJHJlbGVhc2VXcml0ZSIsIkFycmF5IiwiaXNBcnJheSIsInRvQmVFbmFibGVkIiwiYnJvd3NlciIsIl9zZXJ2ZXIkcmVsZWFzZUNvbmZsaSIsImZpcnN0Q29udGV4dCIsIm5ld0NvbnRleHQiLCJzZWNvbmRDb250ZXh0IiwiZmlyc3QiLCJuZXdQYWdlIiwic2Vjb25kIiwiYWxsIiwicmVsb2FkIiwidG9IYXZlQXR0cmlidXRlIiwiY2xvc2UiLCJpbml0aWFsIiwiZnV0dXJlU2V0dGluZyIsInByaW9yaXR5IiwiZmluYWwiLCJhcnJheUNvbnRhaW5pbmciLCJvYmplY3RDb250YWluaW5nIiwibGFzdFVwZGF0ZWQiLCJzb3VyY2VJZHMiLCJmaXJzdE1vZGFsIiwic2Vjb25kTW9kYWwiLCJkZWxldGVNb2RhbCIsImNvbmZpcm1hdGlvbiIsImNvbGxlY3Rpb24iLCJ2aWRlb0lkIiwiYWRkZWRBdCIsInN0YW5kYXJkIiwiZXBpc29kZUluZGV4IiwicGxheWJhY2tQb3NpdGlvbiIsImR1cmF0aW9uIiwic3RhbGUiLCJ2aWRlbyIsIk9iamVjdCIsImRlZmluZVByb3BlcnR5IiwiY29uZmlndXJhYmxlIiwid3JpdGFibGUiLCJfbG9jYWwkcGF5bG9hZCRoaXN0b3IiLCJsb2NhbCIsInJlY29yZCIsInF1ZXJ5IiwiZGV0YWlsIiwicHJlbWl1bVNvdXJjZXMiLCJzb3VyY2VEaWFsb2ciLCJzb3VyY2VDb25maWdzIl0sInNvdXJjZXMiOlsiYXBwLWZsb3dzLmUyZS5zcGVjLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4cGVjdCwgdGVzdCwgdHlwZSBCcm93c2VyQ29udGV4dCwgdHlwZSBQYWdlLCB0eXBlIFJvdXRlIH0gZnJvbSBcIkBwbGF5d3JpZ2h0L3Rlc3RcIjtcblxudGVzdC51c2UoeyBsb2NhbGU6IFwiemgtQ05cIiwgdGltZXpvbmVJZDogXCJBc2lhL1RhaXBlaVwiIH0pO1xuXG5jb25zdCBhZG1pblNlc3Npb24gPSB7XG4gIGFjY291bnRJZDogXCJhZG1pbi0xXCIsXG4gIHByb2ZpbGVJZDogXCJhZG1pbi0xXCIsXG4gIHVzZXJuYW1lOiBcImFkbWluXCIsXG4gIG5hbWU6IFwiQWRtaW5pc3RyYXRvclwiLFxuICByb2xlOiBcInN1cGVyX2FkbWluXCIsXG4gIGN1c3RvbVBlcm1pc3Npb25zOiBbXSxcbiAgbW9kZTogXCJtYW5hZ2VkXCIsXG59O1xuXG5jb25zdCBydW50aW1lQ29uZmlnID0ge1xuICByZWxlYXNlOiB7IHdvcmtlcjogXCIxLjAuMFwiLCBwYWdlczogXCIwLjEuMlwiLCBhcGlDb250cmFjdDogMSB9LFxuICBzaXRlOiB7IG5hbWU6IFwiVVhVVmlkZW9cIiwgdGl0bGU6IFwiVVhVVmlkZW9cIiwgZGVzY3JpcHRpb246IFwiUHJpdmF0ZSB2aWRlb1wiLCBpY29uVXJsOiBcIi9pY29uLnBuZ1wiIH0sXG4gIGNhcGFiaWxpdGllczogeyBwcmVtaXVtOiB0cnVlLCBkYW5tYWt1OiBmYWxzZSB9LFxuICBhZEtleXdvcmRzOiBbXSxcbiAgdGhpcmRQYXJ0eVNjcmlwdHM6IHtcbiAgICB2aWRlb1RvZ2V0aGVyOiB7IGVuYWJsZWQ6IGZhbHNlLCBzY3JpcHRVcmw6IG51bGwsIHNldHRpbmdVcmw6IG51bGwgfSxcbiAgfSxcbiAgYXV0aGVudGljYXRlZDogZmFsc2UsXG59O1xuY29uc3QgcGFpZENhcGFiaWxpdHkgPSB7XG4gIHByb2ZpbGU6IFwicGFpZFwiLFxuICBsaW1pdHM6IHsgc291cmNlczogMzIsIHNlYXJjaENvbmN1cnJlbmN5OiA2LCBtYXhQYWdlczogMywgdmlkZW9zOiAyMDAwLCBwcm9iZVZpZGVvczogNTAsIHByb2JlQ29uY3VycmVuY3k6IDYsIHByb2JlVmFyaWFudHM6IDQgfSxcbn07XG5jb25zdCBmcmVlQ2FwYWJpbGl0eSA9IHtcbiAgcHJvZmlsZTogXCJmcmVlXCIsXG4gIGxpbWl0czogeyBzb3VyY2VzOiAxMiwgc2VhcmNoQ29uY3VycmVuY3k6IDUsIG1heFBhZ2VzOiAzLCB2aWRlb3M6IDUwMCwgcHJvYmVWaWRlb3M6IDYsIHByb2JlQ29uY3VycmVuY3k6IDMsIHByb2JlVmFyaWFudHM6IDIgfSxcbn07XG5jb25zdCB1bmNvbmZpZ3VyZWRVc2FnZSA9IHtcbiAgZGF0YToge1xuICAgIGNvbmZpZ3VyZWQ6IGZhbHNlLFxuICAgIG1pc3Npbmc6IFtcIkNGX0FOQUxZVElDU19BUElfVE9LRU5cIiwgXCJDRl9BQ0NPVU5UX0lEXCJdLFxuICAgIG1lc3NhZ2U6IFwiQ2xvdWRmbGFyZSB1c2FnZSBhbmFseXRpY3MgaXMgbm90IGNvbmZpZ3VyZWQuXCIsXG4gIH0sXG59O1xuY29uc3QgaG9tZVN1YmplY3RzID0ge1xuICBzdWJqZWN0czogW1xuICAgIHsgaWQ6IFwiaG9tZS0xXCIsIHRpdGxlOiBcIuekuuS+i+eUteW9sVwiLCBjb3ZlcjogXCJwbGFjZWhvbGRlci1wb3N0ZXIuc3ZnXCIsIHJhdGU6IFwiOC44XCIsIHVybDogXCJcIiB9LFxuICBdLFxufTtcblxuY29uc3QgYWNjb3VudCA9IChpZDogc3RyaW5nLCB1c2VybmFtZTogc3RyaW5nLCBuYW1lOiBzdHJpbmcsIHJvbGUgPSBcInZpZXdlclwiKSA9PiAoe1xuICBpZCxcbiAgdXNlcm5hbWUsXG4gIG5hbWUsXG4gIHJvbGUsXG4gIGN1c3RvbVBlcm1pc3Npb25zOiBbXSxcbiAgY3JlYXRlZEF0OiAxLFxuICB1cGRhdGVkQXQ6IDEsXG59KTtcblxuaW50ZXJmYWNlIE1vY2tEb2N1bWVudCB7XG4gIGtpbmQ6IFwiY29uZmlnXCIgfCBcImxpYnJhcnlcIjtcbiAgdmVyc2lvbjogbnVtYmVyO1xuICB1cGRhdGVkQXQ6IG51bWJlciB8IG51bGw7XG4gIHBheWxvYWQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+ICYgeyB0b21ic3RvbmVzOiB1bmtub3duW10gfTtcbn1cblxuaW50ZXJmYWNlIE1vY2tDb25maWdSZWNvcmQge1xuICBpZDogc3RyaW5nO1xuICB1cGRhdGVkQXQ6IG51bWJlcjtcbiAgW2tleTogc3RyaW5nXTogdW5rbm93bjtcbn1cblxuaW50ZXJmYWNlIE1vY2tDb25maWdQYXlsb2FkIHtcbiAgZmllbGRzOiBSZWNvcmQ8c3RyaW5nLCB7IHZhbHVlOiB1bmtub3duOyB1cGRhdGVkQXQ6IG51bWJlciB9PjtcbiAgc291cmNlczogTW9ja0NvbmZpZ1JlY29yZFtdO1xuICBzdWJzY3JpcHRpb25zOiBNb2NrQ29uZmlnUmVjb3JkW107XG4gIHRvbWJzdG9uZXM6IEFycmF5PHsgY29sbGVjdGlvbjogc3RyaW5nOyBpZDogc3RyaW5nOyBkZWxldGVkQXQ6IG51bWJlciB9Pjtcbn1cblxuaW50ZXJmYWNlIE1vY2tMaWJyYXJ5UGF5bG9hZCB7XG4gIGhpc3Rvcnk6IE1vY2tDb25maWdSZWNvcmRbXTtcbiAgZmF2b3JpdGVzOiBNb2NrQ29uZmlnUmVjb3JkW107XG4gIHRvbWJzdG9uZXM6IEFycmF5PHsgY29sbGVjdGlvbjogc3RyaW5nOyBpZDogc3RyaW5nOyBkZWxldGVkQXQ6IG51bWJlciB9Pjtcbn1cblxuY29uc3QgZW1wdHlEb2N1bWVudCA9IChraW5kOiBcImNvbmZpZ1wiIHwgXCJsaWJyYXJ5XCIpOiBNb2NrRG9jdW1lbnQgPT4gKHtcbiAga2luZCxcbiAgdmVyc2lvbjogMCxcbiAgdXBkYXRlZEF0OiBudWxsLFxuICBwYXlsb2FkOiBraW5kID09PSBcImNvbmZpZ1wiXG4gICAgPyB7IGZpZWxkczoge30sIHNvdXJjZXM6IFtdLCBzdWJzY3JpcHRpb25zOiBbXSwgdG9tYnN0b25lczogW10gfVxuICAgIDogeyBoaXN0b3J5OiBbXSwgZmF2b3JpdGVzOiBbXSwgdG9tYnN0b25lczogW10gfSxcbn0pO1xuXG5hc3luYyBmdW5jdGlvbiBmdWxmaWxsKHJvdXRlOiBSb3V0ZSwgYm9keTogdW5rbm93biwgc3RhdHVzID0gMjAwKSB7XG4gIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXMsIGNvbnRlbnRUeXBlOiBcImFwcGxpY2F0aW9uL2pzb25cIiwgYm9keTogSlNPTi5zdHJpbmdpZnkoYm9keSkgfSk7XG59XG5cbmZ1bmN0aW9uIGNhcHR1cmVQYWdlRXJyb3JzKHBhZ2U6IFBhZ2UpOiBzdHJpbmdbXSB7XG4gIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcbiAgcGFnZS5vbihcImNvbnNvbGVcIiwgKG1lc3NhZ2UpID0+IHtcbiAgICBpZiAobWVzc2FnZS50eXBlKCkgPT09IFwiZXJyb3JcIikgZXJyb3JzLnB1c2gobWVzc2FnZS50ZXh0KCkpO1xuICB9KTtcbiAgcGFnZS5vbihcInBhZ2VlcnJvclwiLCAoZXJyb3IpID0+IGVycm9ycy5wdXNoKGVycm9yLm1lc3NhZ2UpKTtcbiAgcmV0dXJuIGVycm9ycztcbn1cblxuYXN5bmMgZnVuY3Rpb24gZXhwZWN0Tm9Mb2NhbFN0b3JhZ2UocGFnZTogUGFnZSkge1xuICBjb25zdCBzdGF0ZSA9IGF3YWl0IHBhZ2UuY29udGV4dCgpLnN0b3JhZ2VTdGF0ZSgpO1xuICBleHBlY3Qoc3RhdGUub3JpZ2lucy5mbGF0TWFwKChvcmlnaW4pID0+IG9yaWdpbi5sb2NhbFN0b3JhZ2UpKS50b0VxdWFsKFtdKTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gZXhwZWN0T25seUFjY291bnRTeW5jU3RvcmFnZShwYWdlOiBQYWdlLCBhY2NvdW50SWQ6IHN0cmluZykge1xuICBjb25zdCBzdGF0ZSA9IGF3YWl0IHBhZ2UuY29udGV4dCgpLnN0b3JhZ2VTdGF0ZSgpO1xuICBjb25zdCBlbnRyaWVzID0gc3RhdGUub3JpZ2lucy5mbGF0TWFwKChvcmlnaW4pID0+IG9yaWdpbi5sb2NhbFN0b3JhZ2UpO1xuICBleHBlY3QoZW50cmllcy5tYXAoKHsgbmFtZSB9KSA9PiBuYW1lKS5zb3J0KCkpLnRvRXF1YWwoW1xuICAgIGB1eHV2LWxvY2FsZToke2FjY291bnRJZH1gLFxuICAgIFwidXh1di1wbGF5ZXItc2V0dGluZ3MtYWNjb3VudC1taWdyYXRpb24tdjFcIixcbiAgICBgdXh1di1zeW5jLXYxOiR7YWNjb3VudElkfTpjb25maWdgLFxuICAgIGB1eHV2LXN5bmMtdjE6JHthY2NvdW50SWR9OmxpYnJhcnlgLFxuICAgIGB1eHV2LXRoZW1lOiR7YWNjb3VudElkfWAsXG4gIF0pO1xuICBleHBlY3QoSlNPTi5zdHJpbmdpZnkoZW50cmllcykpLm5vdC50b0NvbnRhaW4oXCJhZG1pbi1wYXNzd29yZFwiKTtcbn1cblxuZnVuY3Rpb24gbG9jYWxlQ2hvaWNlKHBhZ2U6IFBhZ2UsIHZhbHVlOiBcInpoLUNOXCIgfCBcInpoLVRXXCIgfCBcImVuXCIpIHtcbiAgY29uc3QgbGFiZWwgPSB2YWx1ZSA9PT0gXCJ6aC1DTlwiID8gXCLnroDkvZPkuK3mlodcIiA6IHZhbHVlID09PSBcInpoLVRXXCIgPyBcIue5gemrlOS4reaWh1wiIDogXCJFbmdsaXNoXCI7XG4gIHJldHVybiBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkaXNwbGF5XCJdJykuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogbmV3IFJlZ0V4cChsYWJlbCkgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIG1vY2tXb3JrZXJBdXRoKHBhZ2U6IFBhZ2UpIHtcbiAgbGV0IGF1dGhlbnRpY2F0ZWQgPSBmYWxzZTtcbiAgbGV0IGFjY291bnRzID0gW2FjY291bnQoXCJhZG1pbi0xXCIsIFwiYWRtaW5cIiwgXCJBZG1pbmlzdHJhdG9yXCIsIFwic3VwZXJfYWRtaW5cIildO1xuICBjb25zdCBkb2N1bWVudHMgPSB7IGNvbmZpZzogZW1wdHlEb2N1bWVudChcImNvbmZpZ1wiKSwgbGlicmFyeTogZW1wdHlEb2N1bWVudChcImxpYnJhcnlcIikgfTtcbiAgY29uc3QgbXV0YXRpb25zOiBBcnJheTx7IG1ldGhvZDogc3RyaW5nOyBwYXRoOiBzdHJpbmc7IGJvZHk6IHVua25vd24gfT4gPSBbXTtcblxuICBhd2FpdCBwYWdlLnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHJlcXVlc3QgPSByb3V0ZS5yZXF1ZXN0KCk7XG4gICAgY29uc3QgcGF0aCA9IG5ldyBVUkwocmVxdWVzdC51cmwoKSkucGF0aG5hbWU7XG4gICAgY29uc3QgbWV0aG9kID0gcmVxdWVzdC5tZXRob2QoKTtcbiAgICBjb25zdCBib2R5ID0gcmVxdWVzdC5wb3N0RGF0YUpTT04/LigpID8/IG51bGw7XG5cbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2NvbmZpZ1wiICYmIG1ldGhvZCA9PT0gXCJHRVRcIikge1xuICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgLi4ucnVudGltZUNvbmZpZywgYXV0aGVudGljYXRlZCB9KTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgbXV0YXRpb25zLnB1c2goeyBtZXRob2QsIHBhdGgsIGJvZHkgfSk7XG4gICAgICBhdXRoZW50aWNhdGVkID0gdHJ1ZTtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IHZhbGlkOiB0cnVlLCBzZXNzaW9uOiBhZG1pblNlc3Npb24gfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIgJiYgbWV0aG9kID09PSBcIkdFVFwiKSB7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgYXV0aGVudGljYXRlZFxuICAgICAgICA/IHsgYXV0aGVudGljYXRlZDogdHJ1ZSwgc2Vzc2lvbjogYWRtaW5TZXNzaW9uIH1cbiAgICAgICAgOiB7IGF1dGhlbnRpY2F0ZWQ6IGZhbHNlLCBzZXNzaW9uOiBudWxsIH0pO1xuICAgIH1cbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvc2Vzc2lvblwiICYmIG1ldGhvZCA9PT0gXCJERUxFVEVcIikge1xuICAgICAgYXV0aGVudGljYXRlZCA9IGZhbHNlO1xuICAgICAgbXV0YXRpb25zLnB1c2goeyBtZXRob2QsIHBhdGgsIGJvZHkgfSk7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBzdWNjZXNzOiB0cnVlIH0pO1xuICAgIH1cbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvYWNjb3VudHNcIiAmJiBtZXRob2QgPT09IFwiR0VUXCIpIHtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGxvZ2luTW9kZTogXCJtYW5hZ2VkXCIsIG1hbmFnZWQ6IHRydWUsIGFjY291bnRzLCB0b3RhbENvdW50OiBhY2NvdW50cy5sZW5ndGggfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYWRtaW4vdXNhZ2VcIiAmJiBtZXRob2QgPT09IFwiR0VUXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB1bmNvbmZpZ3VyZWRVc2FnZSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hcHAtdXBkYXRlXCIgJiYgbWV0aG9kID09PSBcIkdFVFwiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwge1xuICAgICAgY3VycmVudFZlcnNpb246IFwiMS4wLjBcIiwgbGF0ZXN0VmVyc2lvbjogXCIxLjAuMFwiLCBzdGF0dXM6IFwidXAtdG8tZGF0ZVwiLCBjaGVja2VkUmVtb3RlbHk6IHRydWUsXG4gICAgICBzb3VyY2U6IHsgY2hhbmdlbG9nVXJsOiBcImh0dHBzOi8vZ2l0aHViLmNvbS91eHVkanMvVVhVVmlkZW8vYmxvYi9tYWluL0NIQU5HRUxPRy5tZFwiIH0sXG4gICAgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9kb3ViYW4vdGFnc1wiICYmIG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgdGFnczogW1wi54Ot6ZeoXCJdIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvZG91YmFuL3JlY29tbWVuZFwiICYmIG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGhvbWVTdWJqZWN0cyk7XG4gICAgY29uc3Qgc3luY0tpbmQgPSBwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIiA/IFwiY29uZmlnXCIgOiBwYXRoID09PSBcIi9hcGkvdXNlci9zeW5jXCIgPyBcImxpYnJhcnlcIiA6IG51bGw7XG4gICAgaWYgKHN5bmNLaW5kICYmIG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGRvY3VtZW50c1tzeW5jS2luZF0pO1xuICAgIGlmIChzeW5jS2luZCAmJiBtZXRob2QgPT09IFwiUE9TVFwiKSB7XG4gICAgICBjb25zdCBjdXJyZW50ID0gZG9jdW1lbnRzW3N5bmNLaW5kXTtcbiAgICAgIGNvbnN0IGlucHV0ID0gYm9keSBhcyB7IHBheWxvYWQ6IHR5cGVvZiBjdXJyZW50LnBheWxvYWQgfTtcbiAgICAgIGRvY3VtZW50c1tzeW5jS2luZF0gPSB7IGtpbmQ6IHN5bmNLaW5kLCB2ZXJzaW9uOiBjdXJyZW50LnZlcnNpb24gKyAxLCB1cGRhdGVkQXQ6IERhdGUubm93KCksIHBheWxvYWQ6IGlucHV0LnBheWxvYWQgfTtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCBkb2N1bWVudHNbc3luY0tpbmRdKTtcbiAgICB9XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoL2FjY291bnRzXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgaW5wdXQgPSBib2R5IGFzIHsgdXNlcm5hbWU6IHN0cmluZzsgbmFtZTogc3RyaW5nOyByb2xlOiBzdHJpbmcgfTtcbiAgICAgIGNvbnN0IGNyZWF0ZWQgPSBhY2NvdW50KFwidmlld2VyLTFcIiwgaW5wdXQudXNlcm5hbWUsIGlucHV0Lm5hbWUsIGlucHV0LnJvbGUpO1xuICAgICAgYWNjb3VudHMgPSBbLi4uYWNjb3VudHMsIGNyZWF0ZWRdO1xuICAgICAgbXV0YXRpb25zLnB1c2goeyBtZXRob2QsIHBhdGgsIGJvZHkgfSk7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBhY2NvdW50OiBjcmVhdGVkIH0sIDIwMSk7XG4gICAgfVxuICAgIGNvbnN0IG1hdGNoID0gL15cXC9hcGlcXC9hdXRoXFwvYWNjb3VudHNcXC8oW14vXSspJC8uZXhlYyhwYXRoKTtcbiAgICBpZiAobWF0Y2ggJiYgbWV0aG9kID09PSBcIlBBVENIXCIpIHtcbiAgICAgIGNvbnN0IHBhdGNoID0gYm9keSBhcyB7IHJvbGU/OiBzdHJpbmcgfTtcbiAgICAgIGFjY291bnRzID0gYWNjb3VudHMubWFwKChlbnRyeSkgPT4gZW50cnkuaWQgPT09IG1hdGNoWzFdID8geyAuLi5lbnRyeSwgLi4ucGF0Y2ggfSA6IGVudHJ5KTtcbiAgICAgIGNvbnN0IHVwZGF0ZWQgPSBhY2NvdW50cy5maW5kKChlbnRyeSkgPT4gZW50cnkuaWQgPT09IG1hdGNoWzFdKTtcbiAgICAgIG11dGF0aW9ucy5wdXNoKHsgbWV0aG9kLCBwYXRoLCBib2R5IH0pO1xuICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgYWNjb3VudDogdXBkYXRlZCB9KTtcbiAgICB9XG4gICAgaWYgKG1hdGNoICYmIG1ldGhvZCA9PT0gXCJERUxFVEVcIikge1xuICAgICAgYWNjb3VudHMgPSBhY2NvdW50cy5maWx0ZXIoKGVudHJ5KSA9PiBlbnRyeS5pZCAhPT0gbWF0Y2hbMV0pO1xuICAgICAgbXV0YXRpb25zLnB1c2goeyBtZXRob2QsIHBhdGgsIGJvZHkgfSk7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBzdWNjZXNzOiB0cnVlIH0pO1xuICAgIH1cbiAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBlcnJvcjogeyBtZXNzYWdlOiBcIlVuaGFuZGxlZCB0ZXN0IHJvdXRlXCIgfSB9LCA1MDApO1xuICB9KTtcblxuICByZXR1cm4geyBtdXRhdGlvbnMgfTtcbn1cblxuZnVuY3Rpb24gY3JlYXRlU3luY1NlcnZlcigpIHtcbiAgcmV0dXJuIHtcbiAgICBkb2N1bWVudHM6IHsgY29uZmlnOiBlbXB0eURvY3VtZW50KFwiY29uZmlnXCIpLCBsaWJyYXJ5OiBlbXB0eURvY3VtZW50KFwibGlicmFyeVwiKSB9LFxuICAgIHBlbmRpbmdXcml0ZXM6IGZhbHNlLFxuICAgIHJlbGVhc2VXcml0ZTogdW5kZWZpbmVkIGFzICgoKSA9PiB2b2lkKSB8IHVuZGVmaW5lZCxcbiAgICB1bmF2YWlsYWJsZTogZmFsc2UsXG4gICAgbmV0d29ya0Rvd246IGZhbHNlLFxuICAgIHF1b3RhOiBmYWxzZSxcbiAgICBlcnJvcjogZmFsc2UsXG4gICAgY29uZmxpY3RzOiAwLFxuICAgIGhvbGRDb25mbGljdFJldHJ5OiBmYWxzZSxcbiAgICByZWxlYXNlQ29uZmxpY3RSZXRyeTogdW5kZWZpbmVkIGFzICgoKSA9PiB2b2lkKSB8IHVuZGVmaW5lZCxcbiAgfTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbW9ja1N5bmNXb3JrZXIoY29udGV4dDogQnJvd3NlckNvbnRleHQsIHNlcnZlcjogUmV0dXJuVHlwZTx0eXBlb2YgY3JlYXRlU3luY1NlcnZlcj4pIHtcbiAgY29uc3Qgc2Vzc2lvbiA9IHsgLi4uYWRtaW5TZXNzaW9uLCBhY2NvdW50SWQ6IFwidmlld2VyLXN5bmNcIiwgcHJvZmlsZUlkOiBcInZpZXdlci1zeW5jXCIsIHVzZXJuYW1lOiBcInZpZXdlclwiLCBuYW1lOiBcIlZpZXdlclwiLCByb2xlOiBcInZpZXdlclwiIH07XG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdCA9IHJvdXRlLnJlcXVlc3QoKTtcbiAgICBjb25zdCBwYXRoID0gbmV3IFVSTChyZXF1ZXN0LnVybCgpKS5wYXRobmFtZTtcbiAgICBjb25zdCBtZXRob2QgPSByZXF1ZXN0Lm1ldGhvZCgpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IC4uLnJ1bnRpbWVDb25maWcsIGF1dGhlbnRpY2F0ZWQ6IHRydWUgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoL3Nlc3Npb25cIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgYXV0aGVudGljYXRlZDogdHJ1ZSwgc2Vzc2lvbiB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2FwcC11cGRhdGVcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHtcbiAgICAgIGN1cnJlbnRWZXJzaW9uOiBcIjEuMC4wXCIsIGxhdGVzdFZlcnNpb246IFwiMS4wLjBcIiwgc3RhdHVzOiBcInVwLXRvLWRhdGVcIiwgY2hlY2tlZEF0OiBcIjIwMjYtMDgtMTFUMDg6MDA6MDAuMDAwWlwiLFxuICAgICAgc291cmNlOiB7IGNoYW5nZWxvZ1VybDogXCJodHRwczovL2dpdGh1Yi5jb20vdXh1ZGpzL1VYVVZpZGVvL2Jsb2IvbWFpbi9DSEFOR0VMT0cubWRcIiwgcmVwb3NpdG9yeVVybDogXCJodHRwczovL2dpdGh1Yi5jb20vdXh1ZGpzL1VYVVZpZGVvXCIgfSxcbiAgICB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2RvdWJhbi90YWdzXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IHRhZ3M6IFtcIueDremXqFwiXSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2RvdWJhbi9yZWNvbW1lbmRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGhvbWVTdWJqZWN0cyk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9kZXRhaWxcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHtcbiAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICBkYXRhOiB7XG4gICAgICAgIHZvZF9pZDogXCJtb3ZpZS0xXCIsIHZvZF9uYW1lOiBcIlN0YW5kYXJkIGhpc3RvcnlcIiwgc291cmNlOiBcInNvdXJjZS1hXCIsIHZvZF95ZWFyOiBcIjIwMjZcIixcbiAgICAgICAgZXBpc29kZXM6IFt7IG5hbWU6IFwi56ys5LiA6ZuGXCIsIHVybDogXCJodHRwczovL21lZGlhLmV4YW1wbGUvb25lLm1wNFwiLCBpbmRleDogMCB9XSxcbiAgICAgIH0sXG4gICAgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9wcm94eVwiKSByZXR1cm4gcm91dGUuZnVsZmlsbCh7XG4gICAgICBzdGF0dXM6IDIwNixcbiAgICAgIGhlYWRlcnM6IHsgXCJDb250ZW50LVR5cGVcIjogXCJ2aWRlby9tcDRcIiwgXCJDb250ZW50LVJhbmdlXCI6IFwiYnl0ZXMgMC0zLzRcIiwgXCJBY2NlcHQtUmFuZ2VzXCI6IFwiYnl0ZXNcIiB9LFxuICAgICAgYm9keTogXCJ0ZXN0XCIsXG4gICAgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9zb3VyY2UtaW1wb3J0XCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyB1cmw6IHN0cmluZyB9O1xuICAgICAgY29uc3Qgc3VmZml4ID0gYm9keS51cmwuaW5jbHVkZXMoXCJ0d29cIikgPyBcInR3b1wiIDogXCJvbmVcIjtcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IHRleHQ6IEpTT04uc3RyaW5naWZ5KFt7XG4gICAgICAgIGlkOiBgc3Vic2NyaXB0aW9uLXNvdXJjZS0ke3N1ZmZpeH1gLCBuYW1lOiBgU3Vic2NyaXB0aW9uICR7c3VmZml4fSBzb3VyY2VgLFxuICAgICAgICBiYXNlVXJsOiBgaHR0cHM6Ly9zdWJzY3JpcHRpb24tJHtzdWZmaXh9LmV4YW1wbGUvYXBpYCxcbiAgICAgIH1dKSB9KTtcbiAgICB9XG4gICAgY29uc3Qga2luZCA9IHBhdGggPT09IFwiL2FwaS91c2VyL2NvbmZpZ1wiID8gXCJjb25maWdcIiA6IHBhdGggPT09IFwiL2FwaS91c2VyL3N5bmNcIiA/IFwibGlicmFyeVwiIDogbnVsbDtcbiAgICBpZiAoIWtpbmQpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICAgIGlmIChzZXJ2ZXIubmV0d29ya0Rvd24pIHJldHVybiByb3V0ZS5hYm9ydChcImludGVybmV0ZGlzY29ubmVjdGVkXCIpO1xuICAgIGNvbnN0IGN1cnJlbnQgPSBzZXJ2ZXIuZG9jdW1lbnRzW2tpbmRdO1xuICAgIGlmIChtZXRob2QgPT09IFwiR0VUXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCBjdXJyZW50KTtcbiAgICBpZiAoc2VydmVyLnBlbmRpbmdXcml0ZXMpIHtcbiAgICAgIGF3YWl0IG5ldyBQcm9taXNlPHZvaWQ+KChyZXNvbHZlKSA9PiB7XG4gICAgICAgIHNlcnZlci5yZWxlYXNlV3JpdGUgPSByZXNvbHZlO1xuICAgICAgfSk7XG4gICAgfVxuICAgIGlmIChzZXJ2ZXIucXVvdGEpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiU1RPUkFHRV9RVU9UQV9FWENFRURFRFwiIH0gfSwgNTAzKTtcbiAgICBpZiAoc2VydmVyLnVuYXZhaWxhYmxlKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIlNUT1JBR0VfVU5BVkFJTEFCTEVcIiB9IH0sIDUwMyk7XG4gICAgaWYgKHNlcnZlci5lcnJvcikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJET0NVTUVOVF9UT09fTEFSR0VcIiB9IH0sIDQxMyk7XG4gICAgY29uc3QgYm9keSA9IHJlcXVlc3QucG9zdERhdGFKU09OKCkgYXMgeyBiYXNlVmVyc2lvbjogbnVtYmVyOyBwYXlsb2FkOiB0eXBlb2YgY3VycmVudC5wYXlsb2FkIH07XG4gICAgaWYgKGJvZHkuYmFzZVZlcnNpb24gIT09IGN1cnJlbnQudmVyc2lvbikge1xuICAgICAgc2VydmVyLmNvbmZsaWN0cyArPSAxO1xuICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJTWU5DX0NPTkZMSUNUXCIsIGRldGFpbHM6IHsgY3VycmVudCB9IH0gfSwgNDA5KTtcbiAgICB9XG4gICAgaWYgKHNlcnZlci5ob2xkQ29uZmxpY3RSZXRyeSAmJiBzZXJ2ZXIuY29uZmxpY3RzID4gMCkge1xuICAgICAgYXdhaXQgbmV3IFByb21pc2U8dm9pZD4oKHJlc29sdmUpID0+IHtcbiAgICAgICAgc2VydmVyLnJlbGVhc2VDb25mbGljdFJldHJ5ID0gcmVzb2x2ZTtcbiAgICAgIH0pO1xuICAgIH1cbiAgICBzZXJ2ZXIuZG9jdW1lbnRzW2tpbmRdID0geyBraW5kLCB2ZXJzaW9uOiBjdXJyZW50LnZlcnNpb24gKyAxLCB1cGRhdGVkQXQ6IERhdGUubm93KCksIHBheWxvYWQ6IGJvZHkucGF5bG9hZCB9O1xuICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCBzZXJ2ZXIuZG9jdW1lbnRzW2tpbmRdKTtcbiAgfSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGxvY2FsQ29uZmlnKHBhZ2U6IFBhZ2UpIHtcbiAgcmV0dXJuIHBhZ2UuZXZhbHVhdGUoKCkgPT4gSlNPTi5wYXJzZShsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtc3luYy12MTp2aWV3ZXItc3luYzpjb25maWdcIikgPz8gXCJudWxsXCIpKTtcbn1cblxuZnVuY3Rpb24gc3luY2VkQ29uZmlnKHNlcnZlcjogUmV0dXJuVHlwZTx0eXBlb2YgY3JlYXRlU3luY1NlcnZlcj4pOiBNb2NrQ29uZmlnUGF5bG9hZCB7XG4gIHJldHVybiBzZXJ2ZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkIGFzIHVua25vd24gYXMgTW9ja0NvbmZpZ1BheWxvYWQ7XG59XG5cbmZ1bmN0aW9uIHN5bmNlZExpYnJhcnkoc2VydmVyOiBSZXR1cm5UeXBlPHR5cGVvZiBjcmVhdGVTeW5jU2VydmVyPik6IE1vY2tMaWJyYXJ5UGF5bG9hZCB7XG4gIHJldHVybiBzZXJ2ZXIuZG9jdW1lbnRzLmxpYnJhcnkucGF5bG9hZCBhcyB1bmtub3duIGFzIE1vY2tMaWJyYXJ5UGF5bG9hZDtcbn1cblxuYXN5bmMgZnVuY3Rpb24gbG9jYWxMaWJyYXJ5KHBhZ2U6IFBhZ2UpIHtcbiAgcmV0dXJuIHBhZ2UuZXZhbHVhdGUoKCkgPT4gSlNPTi5wYXJzZShsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcInV4dXYtc3luYy12MTp2aWV3ZXItc3luYzpsaWJyYXJ5XCIpID8/IFwibnVsbFwiKSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGFkZFN5bmNlZFNvdXJjZShwYWdlOiBQYWdlLCBuYW1lOiBzdHJpbmcsIGJhc2VVcmw6IHN0cmluZykge1xuICBjb25zdCBzZWN0aW9uID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwic291cmNlc1wiXScpO1xuICBhd2FpdCBzZWN0aW9uLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5re75Yqg5rqQXCIgfSkuY2xpY2soKTtcbiAgY29uc3QgbW9kYWwgPSBwYWdlLmdldEJ5Um9sZShcImRpYWxvZ1wiLCB7IG5hbWU6IFwi5re75Yqg5Y2V54us5p2l5rqQXCIgfSk7XG4gIGF3YWl0IG1vZGFsLmdldEJ5TGFiZWwoXCLmupDlkI3np7BcIikuZmlsbChuYW1lKTtcbiAgYXdhaXQgbW9kYWwuZ2V0QnlMYWJlbChcIuaOpeWPo+WcsOWdgFwiKS5maWxsKGJhc2VVcmwpO1xuICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua3u+WKoFwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3Qoc2VjdGlvbi5nZXRCeVRleHQobmFtZSwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gYWRkU3luY2VkU3Vic2NyaXB0aW9uKHBhZ2U6IFBhZ2UsIG5hbWU6IHN0cmluZywgdXJsOiBzdHJpbmcpIHtcbiAgY29uc3QgbW9kYWwgPSBhd2FpdCBvcGVuU291cmNlSW1wb3J0KHBhZ2UpO1xuICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJ0YWJcIiwgeyBuYW1lOiBcIuiuoumYhVwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICBhd2FpdCBtb2RhbC5nZXRCeUxhYmVsKFwi6K6i6ZiF5ZCN56ewXCIpLmZpbGwobmFtZSk7XG4gIGF3YWl0IG1vZGFsLmdldEJ5TGFiZWwoXCLorqLpmIXpk77mjqVcIikuZmlsbCh1cmwpO1xuICBhd2FpdCBtb2RhbC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumihOiniOW5tua3u+WKoOiuoumYhVwiIH0pLmNsaWNrKCk7XG4gIGF3YWl0IG1vZGFsLmxvY2F0b3IoXCIuaW1wb3J0LXByZXZpZXdcIikuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlr7zlhaXmnInmlYjmnaXmupBcIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QobW9kYWwuZ2V0QnlUZXh0KG5hbWUsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIHJldHVybiBtb2RhbDtcbn1cblxuYXN5bmMgZnVuY3Rpb24gb3BlblNvdXJjZUltcG9ydChwYWdlOiBQYWdlKSB7XG4gIGNvbnN0IHNlY3Rpb24gPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJzb3VyY2VzXCJdJyk7XG4gIGF3YWl0IHNlY3Rpb24uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmt7vliqDmupBcIiB9KS5jbGljaygpO1xuICBjb25zdCBhZGRNb2RhbCA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCLmt7vliqDljZXni6zmnaXmupBcIiB9KTtcbiAgYXdhaXQgYWRkTW9kYWwuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlr7zlhaXmnaXmupBcIiB9KS5jbGljaygpO1xuICByZXR1cm4gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIuWvvOWFpeinhumikea6kFwiIH0pO1xufVxuXG5hc3luYyBmdW5jdGlvbiBtb2NrQ29udGVudFdvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCkge1xuICBjb25zdCBzb3VyY2UgPSB7XG4gICAgaWQ6IFwic291cmNlLWFcIixcbiAgICB1cGRhdGVkQXQ6IDEsXG4gICAgbmFtZTogXCLmtYvor5XmupBcIixcbiAgICBiYXNlVXJsOiBcImh0dHBzOi8vbWVkaWEuZXhhbXBsZVwiLFxuICAgIHNlYXJjaFBhdGg6IFwiXCIsXG4gICAgZGV0YWlsUGF0aDogXCJcIixcbiAgICBlbmFibGVkOiB0cnVlLFxuICB9O1xuICBjb25zdCBzZXJ2ZXIgPSBjcmVhdGVTeW5jU2VydmVyKCk7XG4gIHNlcnZlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQuc291cmNlcyA9IFtzb3VyY2VdO1xuICBsZXQgc2VhcmNoTW9kZTogXCJzdWNjZXNzXCIgfCBcImVtcHR5XCIgfCBcImVycm9yXCIgPSBcInN1Y2Nlc3NcIjtcbiAgbGV0IHJlbGVhc2VTZWFyY2g6ICgpID0+IHZvaWQgPSAoKSA9PiB7fTtcbiAgbGV0IHNlYXJjaEdhdGUgPSBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZSkgPT4geyByZWxlYXNlU2VhcmNoID0gcmVzb2x2ZTsgfSk7XG4gIGNvbnN0IHNlYXJjaGVzOiB1bmtub3duW10gPSBbXTtcblxuICBhd2FpdCBjb250ZXh0LnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHJlcXVlc3QgPSByb3V0ZS5yZXF1ZXN0KCk7XG4gICAgY29uc3QgcGF0aCA9IG5ldyBVUkwocmVxdWVzdC51cmwoKSkucGF0aG5hbWU7XG4gICAgY29uc3QgbWV0aG9kID0gcmVxdWVzdC5tZXRob2QoKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2NvbmZpZ1wiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyAuLi5ydW50aW1lQ29uZmlnLCBhdXRoZW50aWNhdGVkOiB0cnVlIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb246IGFkbWluU2Vzc2lvbiB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2FkbWluL3VzYWdlXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB1bmNvbmZpZ3VyZWRVc2FnZSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hcHAtdXBkYXRlXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7XG4gICAgICBjdXJyZW50VmVyc2lvbjogXCIxLjAuMFwiLCBsYXRlc3RWZXJzaW9uOiBcIjEuMC4wXCIsIHN0YXR1czogXCJ1cC10by1kYXRlXCIsIGNoZWNrZWRBdDogXCIyMDI2LTA4LTExVDA4OjAwOjAwLjAwMFpcIixcbiAgICAgIHNvdXJjZTogeyBjaGFuZ2Vsb2dVcmw6IFwiaHR0cHM6Ly9naXRodWIuY29tL3V4dWRqcy9VWFVWaWRlby9ibG9iL21haW4vQ0hBTkdFTE9HLm1kXCIsIHJlcG9zaXRvcnlVcmw6IFwiaHR0cHM6Ly9naXRodWIuY29tL3V4dWRqcy9VWFVWaWRlb1wiIH0sXG4gICAgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9kb3ViYW4vdGFnc1wiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyB0YWdzOiBbXCLng63pl6hcIl0gfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9kb3ViYW4vcmVjb21tZW5kXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCBob21lU3ViamVjdHMpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvc2VhcmNoLXBhcmFsbGVsXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgc2VhcmNoZXMucHVzaChyZXF1ZXN0LnBvc3REYXRhSlNPTigpKTtcbiAgICAgIGlmIChzZWFyY2hNb2RlID09PSBcImVycm9yXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGVycm9yOiB7IG1lc3NhZ2U6IFwiU2VhcmNoIHVuYXZhaWxhYmxlXCIgfSB9LCA1MDMpO1xuICAgICAgYXdhaXQgc2VhcmNoR2F0ZTtcbiAgICAgIGNvbnN0IGV2ZW50cyA9IFtcbiAgICAgICAgeyB0eXBlOiBcInN0YXJ0XCIsIHRvdGFsU291cmNlczogMSwgY2FwYWJpbGl0eTogZnJlZUNhcGFiaWxpdHkgfSxcbiAgICAgICAgLi4uKHNlYXJjaE1vZGUgPT09IFwic3VjY2Vzc1wiID8gW3tcbiAgICAgICAgICB0eXBlOiBcInZpZGVvc1wiLFxuICAgICAgICAgIHNvdXJjZTogXCJzb3VyY2UtYVwiLFxuICAgICAgICAgIHZpZGVvczogW3tcbiAgICAgICAgICAgIHZvZF9pZDogXCJtb3ZpZS0xXCIsXG4gICAgICAgICAgICB2b2RfbmFtZTogXCLmtYvor5XnlLXlvbFcIixcbiAgICAgICAgICAgIHZvZF9waWM6IFwiXCIsXG4gICAgICAgICAgICB2b2RfeWVhcjogXCIyMDI2XCIsXG4gICAgICAgICAgICB0eXBlX25hbWU6IFwi5Ymn5oOFXCIsXG4gICAgICAgICAgICBzb3VyY2U6IFwic291cmNlLWFcIixcbiAgICAgICAgICAgIHNvdXJjZU5hbWU6IFwi5rWL6K+V5rqQXCIsXG4gICAgICAgICAgfV0sXG4gICAgICAgIH1dIDogW10pLFxuICAgICAgICB7IHR5cGU6IFwicHJvZ3Jlc3NcIiwgY29tcGxldGVkU291cmNlczogMSwgdG90YWxWaWRlb3NGb3VuZDogc2VhcmNoTW9kZSA9PT0gXCJzdWNjZXNzXCIgPyAxIDogMCB9LFxuICAgICAgICB7IHR5cGU6IFwiY29tcGxldGVcIiB9LFxuICAgICAgXTtcbiAgICAgIHJldHVybiByb3V0ZS5mdWxmaWxsKHtcbiAgICAgICAgc3RhdHVzOiAyMDAsXG4gICAgICAgIGNvbnRlbnRUeXBlOiBcInRleHQvZXZlbnQtc3RyZWFtXCIsXG4gICAgICAgIGJvZHk6IGV2ZW50cy5tYXAoKGV2ZW50KSA9PiBgZGF0YTogJHtKU09OLnN0cmluZ2lmeShldmVudCl9XFxuXFxuYCkuam9pbihcIlwiKSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICBjb25zdCBraW5kID0gcGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgPyBcImNvbmZpZ1wiIDogcGF0aCA9PT0gXCIvYXBpL3VzZXIvc3luY1wiID8gXCJsaWJyYXJ5XCIgOiBudWxsO1xuICAgIGlmICgha2luZCkgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gICAgY29uc3QgY3VycmVudCA9IHNlcnZlci5kb2N1bWVudHNba2luZF07XG4gICAgaWYgKG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGN1cnJlbnQpO1xuICAgIGNvbnN0IGJvZHkgPSByZXF1ZXN0LnBvc3REYXRhSlNPTigpIGFzIHsgYmFzZVZlcnNpb246IG51bWJlcjsgcGF5bG9hZDogdHlwZW9mIGN1cnJlbnQucGF5bG9hZCB9O1xuICAgIHNlcnZlci5kb2N1bWVudHNba2luZF0gPSB7IGtpbmQsIHZlcnNpb246IGN1cnJlbnQudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSwgcGF5bG9hZDogYm9keS5wYXlsb2FkIH07XG4gICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHNlcnZlci5kb2N1bWVudHNba2luZF0pO1xuICB9KTtcblxuICByZXR1cm4ge1xuICAgIHNlYXJjaGVzLFxuICAgIHJlbGVhc2U6ICgpID0+IHJlbGVhc2VTZWFyY2goKSxcbiAgICBzZXRNb2RlOiAobW9kZTogXCJzdWNjZXNzXCIgfCBcImVtcHR5XCIgfCBcImVycm9yXCIpID0+IHtcbiAgICAgIHNlYXJjaE1vZGUgPSBtb2RlO1xuICAgICAgc2VhcmNoR2F0ZSA9IG5ldyBQcm9taXNlPHZvaWQ+KChyZXNvbHZlKSA9PiB7IHJlbGVhc2VTZWFyY2ggPSByZXNvbHZlOyB9KTtcbiAgICAgIGlmIChtb2RlID09PSBcImVycm9yXCIpIHJlbGVhc2VTZWFyY2goKTtcbiAgICB9LFxuICB9O1xufVxuXG5hc3luYyBmdW5jdGlvbiBtb2NrUHJlbWl1bVdvcmtlcihjb250ZXh0OiBCcm93c2VyQ29udGV4dCwgaW5pdGlhbGx5VW5sb2NrZWQgPSBmYWxzZSkge1xuICBjb25zdCBwcmVtaXVtU291cmNlID0ge1xuICAgIGlkOiBcInByZW1pdW0tYVwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwi6auY57qn5rqQXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9wcmVtaXVtLmV4YW1wbGVcIixcbiAgICBzZWFyY2hQYXRoOiBcIi9hcGkucGhwL3Byb3ZpZGUvdm9kL1wiLCBkZXRhaWxQYXRoOiBcIi9hcGkucGhwL3Byb3ZpZGUvdm9kL1wiLCBlbmFibGVkOiB0cnVlLCBncm91cDogXCJwcmVtaXVtXCIsXG4gIH07XG4gIGNvbnN0IHNlcnZlciA9IGNyZWF0ZVN5bmNTZXJ2ZXIoKTtcbiAgc2VydmVyLmRvY3VtZW50cy5jb25maWcucGF5bG9hZC5zb3VyY2VzID0gW3ByZW1pdW1Tb3VyY2VdO1xuICBsZXQgdW5sb2NrZWQgPSBpbml0aWFsbHlVbmxvY2tlZDtcbiAgbGV0IHJlbGVhc2VTZWFyY2ggPSAoKSA9PiB7fTtcbiAgbGV0IHNlYXJjaEdhdGUgPSBuZXcgUHJvbWlzZTx2b2lkPigocmVzb2x2ZSkgPT4geyByZWxlYXNlU2VhcmNoID0gcmVzb2x2ZTsgfSk7XG4gIGNvbnN0IHByZW1pdW1QYXNzd29yZHM6IHVua25vd25bXSA9IFtdO1xuICBjb25zdCBwcm9iZXM6IHVua25vd25bXSA9IFtdO1xuXG4gIGF3YWl0IGNvbnRleHQucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdCA9IHJvdXRlLnJlcXVlc3QoKTtcbiAgICBjb25zdCBwYXRoID0gbmV3IFVSTChyZXF1ZXN0LnVybCgpKS5wYXRobmFtZTtcbiAgICBjb25zdCBtZXRob2QgPSByZXF1ZXN0Lm1ldGhvZCgpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvY29uZmlnXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IC4uLnJ1bnRpbWVDb25maWcsIGF1dGhlbnRpY2F0ZWQ6IHRydWUgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9hdXRoL3Nlc3Npb25cIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgYXV0aGVudGljYXRlZDogdHJ1ZSwgc2Vzc2lvbjogeyAuLi5hZG1pblNlc3Npb24sIHJvbGU6IFwidmlld2VyXCIgfSB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2FwcC11cGRhdGVcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgY3VycmVudFZlcnNpb246IFwiMS4wLjBcIiwgbGF0ZXN0VmVyc2lvbjogXCIxLjAuMFwiLCBzdGF0dXM6IFwidXAtdG8tZGF0ZVwiIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aFwiICYmIG1ldGhvZCA9PT0gXCJQT1NUXCIpIHtcbiAgICAgIGNvbnN0IGJvZHkgPSByZXF1ZXN0LnBvc3REYXRhSlNPTigpIGFzIHsgdHlwZT86IHN0cmluZzsgcGFzc3dvcmQ/OiBzdHJpbmcgfTtcbiAgICAgIHByZW1pdW1QYXNzd29yZHMucHVzaChib2R5KTtcbiAgICAgIGlmIChib2R5LnR5cGUgIT09IFwicHJlbWl1bVwiIHx8IGJvZHkucGFzc3dvcmQgIT09IFwicHJlbWl1bS1wYXNzd29yZFwiKSB7XG4gICAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiSU5WQUxJRF9QUkVNSVVNX0NSRURFTlRJQUxTXCIsIG1lc3NhZ2U6IFwiUHJlbWl1bSDlr4bnoIHkuI3mraPnoa7jgIJcIiB9IH0sIDQwMSk7XG4gICAgICB9XG4gICAgICB1bmxvY2tlZCA9IHRydWU7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyB2YWxpZDogdHJ1ZSB9KTtcbiAgICB9XG4gICAgaWYgKChwYXRoID09PSBcIi9hcGkvcHJlbWl1bS90eXBlc1wiIHx8IHBhdGggPT09IFwiL2FwaS9wcmVtaXVtL2NhdGVnb3J5XCIpICYmICF1bmxvY2tlZCkge1xuICAgICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJQUkVNSVVNX1JFUVVJUkVEXCIsIG1lc3NhZ2U6IFwiUHJlbWl1bSBhY2Nlc3MgaXMgcmVxdWlyZWQuXCIgfSB9LCA0MDMpO1xuICAgIH1cbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3ByZW1pdW0vdHlwZXNcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHtcbiAgICAgIHRhZ3M6IFt7IGlkOiBcInJlY29tbWVuZFwiLCBsYWJlbDogXCLku4rml6XmjqjojZBcIiwgdmFsdWU6IFwiXCIgfSwgeyBpZDogXCJkcmFtYVwiLCBsYWJlbDogXCLliafmg4VcIiwgdmFsdWU6IFwicHJlbWl1bS1hOjFcIiB9XSxcbiAgICAgIGNhcGFiaWxpdHk6IHBhaWRDYXBhYmlsaXR5LFxuICAgIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvcHJlbWl1bS9jYXRlZ29yeVwiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwge1xuICAgICAgdmlkZW9zOiBbeyB2b2RfaWQ6IFwicHJlbWl1bS0xXCIsIHZvZF9uYW1lOiBcIumrmOe6p+eUteW9sVwiLCBzb3VyY2U6IFwicHJlbWl1bS1hXCIsIHNvdXJjZURpc3BsYXlOYW1lOiBcIumrmOe6p+a6kFwiIH1dLFxuICAgICAgY2FwYWJpbGl0eTogcGFpZENhcGFiaWxpdHksXG4gICAgfSk7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9zZWFyY2gtcGFyYWxsZWxcIikge1xuICAgICAgYXdhaXQgc2VhcmNoR2F0ZTtcbiAgICAgIGNvbnN0IGV2ZW50cyA9IFtcbiAgICAgICAgeyB0eXBlOiBcInN0YXJ0XCIsIHRvdGFsU291cmNlczogMSwgY2FwYWJpbGl0eTogcGFpZENhcGFiaWxpdHkgfSxcbiAgICAgICAgeyB0eXBlOiBcInZpZGVvc1wiLCBzb3VyY2U6IFwicHJlbWl1bS1hXCIsIHZpZGVvczogW3sgdm9kX2lkOiBcInByZW1pdW0tc2VhcmNoXCIsIHZvZF9uYW1lOiBcIumrmOe6p+aQnOe0oue7k+aenFwiLCBzb3VyY2U6IFwicHJlbWl1bS1hXCIgfV0gfSxcbiAgICAgICAgeyB0eXBlOiBcInByb2dyZXNzXCIsIGNvbXBsZXRlZFNvdXJjZXM6IDEsIHRvdGFsVmlkZW9zRm91bmQ6IDEgfSxcbiAgICAgICAgeyB0eXBlOiBcImNvbXBsZXRlXCIgfSxcbiAgICAgIF07XG4gICAgICByZXR1cm4gcm91dGUuZnVsZmlsbCh7IHN0YXR1czogMjAwLCBjb250ZW50VHlwZTogXCJ0ZXh0L2V2ZW50LXN0cmVhbVwiLCBib2R5OiBldmVudHMubWFwKChldmVudCkgPT4gYGRhdGE6ICR7SlNPTi5zdHJpbmdpZnkoZXZlbnQpfVxcblxcbmApLmpvaW4oXCJcIikgfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvcHJvYmUtcmVzb2x1dGlvblwiKSB7XG4gICAgICBwcm9iZXMucHVzaChyZXF1ZXN0LnBvc3REYXRhSlNPTigpKTtcbiAgICAgIGNvbnN0IGV2ZW50cyA9IFtcbiAgICAgICAgeyB0eXBlOiBcInN0YXJ0XCIsIGNhcGFiaWxpdHk6IHBhaWRDYXBhYmlsaXR5IH0sXG4gICAgICAgIHsgaWQ6IFwicHJlbWl1bS0xXCIsIHNvdXJjZTogXCJwcmVtaXVtLWFcIiwgcmVzb2x1dGlvbjogeyB3aWR0aDogMTkyMCwgaGVpZ2h0OiAxMDgwLCBsYWJlbDogXCIxMDgwUFwiIH0gfSxcbiAgICAgICAgeyBkb25lOiB0cnVlIH0sXG4gICAgICBdO1xuICAgICAgcmV0dXJuIHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IDIwMCwgY29udGVudFR5cGU6IFwidGV4dC9ldmVudC1zdHJlYW1cIiwgYm9keTogZXZlbnRzLm1hcCgoZXZlbnQpID0+IGBkYXRhOiAke0pTT04uc3RyaW5naWZ5KGV2ZW50KX1cXG5cXG5gKS5qb2luKFwiXCIpIH0pO1xuICAgIH1cbiAgICBjb25zdCBraW5kID0gcGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIgPyBcImNvbmZpZ1wiIDogcGF0aCA9PT0gXCIvYXBpL3VzZXIvc3luY1wiID8gXCJsaWJyYXJ5XCIgOiBudWxsO1xuICAgIGlmICgha2luZCkgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgZXJyb3I6IHsgY29kZTogXCJOT1RfRk9VTkRcIiB9IH0sIDQwNCk7XG4gICAgY29uc3QgY3VycmVudCA9IHNlcnZlci5kb2N1bWVudHNba2luZF07XG4gICAgaWYgKG1ldGhvZCA9PT0gXCJHRVRcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGN1cnJlbnQpO1xuICAgIGNvbnN0IGJvZHkgPSByZXF1ZXN0LnBvc3REYXRhSlNPTigpIGFzIHsgcGF5bG9hZDogdHlwZW9mIGN1cnJlbnQucGF5bG9hZCB9O1xuICAgIHNlcnZlci5kb2N1bWVudHNba2luZF0gPSB7IGtpbmQsIHZlcnNpb246IGN1cnJlbnQudmVyc2lvbiArIDEsIHVwZGF0ZWRBdDogRGF0ZS5ub3coKSwgcGF5bG9hZDogYm9keS5wYXlsb2FkIH07XG4gICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHNlcnZlci5kb2N1bWVudHNba2luZF0pO1xuICB9KTtcblxuICByZXR1cm4ge1xuICAgIHByZW1pdW1QYXNzd29yZHMsIHByb2JlcyxcbiAgICByZWxlYXNlU2VhcmNoOiAoKSA9PiByZWxlYXNlU2VhcmNoKCksXG4gICAgcmVzZXRTZWFyY2g6ICgpID0+IHsgc2VhcmNoR2F0ZSA9IG5ldyBQcm9taXNlPHZvaWQ+KChyZXNvbHZlKSA9PiB7IHJlbGVhc2VTZWFyY2ggPSByZXNvbHZlOyB9KTsgfSxcbiAgICBleHBpcmVQcmVtaXVtOiAoKSA9PiB7IHVubG9ja2VkID0gZmFsc2U7IH0sXG4gIH07XG59XG5cbnRlc3QoXCJhdXRoOiBkaXJlY3QgR2l0SHViIFBhZ2VzIHNob3dzIGd1aWRhbmNlIGFuZCBtYWtlcyBubyBhdXRoZW50aWNhdGlvbiByZXF1ZXN0XCIsIGFzeW5jICh7IHBhZ2UsIHJlcXVlc3QgfSkgPT4ge1xuICBjb25zdCBwYWdlRXJyb3JzID0gY2FwdHVyZVBhZ2VFcnJvcnMocGFnZSk7XG4gIGxldCBhcGlSZXF1ZXN0cyA9IDA7XG4gIGF3YWl0IHBhZ2Uucm91dGUoXCJodHRwczovL3V4dWRqcy5naXRodWIuaW86NDE3My8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCByZXF1ZXN0ZWQgPSBuZXcgVVJMKHJvdXRlLnJlcXVlc3QoKS51cmwoKSk7XG4gICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCByZXF1ZXN0LmdldChgaHR0cDovLzEyNy4wLjAuMTo0MTczJHtyZXF1ZXN0ZWQucGF0aG5hbWV9JHtyZXF1ZXN0ZWQuc2VhcmNofWApO1xuICAgIGF3YWl0IHJvdXRlLmZ1bGZpbGwoeyBzdGF0dXM6IHJlc3BvbnNlLnN0YXR1cygpLCBoZWFkZXJzOiByZXNwb25zZS5oZWFkZXJzKCksIGJvZHk6IGF3YWl0IHJlc3BvbnNlLmJvZHkoKSB9KTtcbiAgfSk7XG4gIHBhZ2Uub24oXCJyZXF1ZXN0XCIsIChyZXF1ZXN0KSA9PiB7XG4gICAgaWYgKG5ldyBVUkwocmVxdWVzdC51cmwoKSkucGF0aG5hbWUuc3RhcnRzV2l0aChcIi9hcGkvXCIpKSBhcGlSZXF1ZXN0cyArPSAxO1xuICB9KTtcblxuICBhd2FpdCBwYWdlLmdvdG8oXCJodHRwczovL3V4dWRqcy5naXRodWIuaW86NDE3My9VWFVWLVBhZ2VzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlUZXh0KFwi6K+35LuO5L2g55qEIFVYVVZpZGVvIFdvcmtlciDln5/lkI3orr/pl67lrozmlbTlupTnlKjjgIJcIikpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuiuv+mXruWPl+mZkFwiIH0pKS50b0hhdmVDb3VudCgwKTtcbiAgYXdhaXQgcGFnZS53YWl0Rm9yVGltZW91dCgxMDApO1xuICBleHBlY3QoYXBpUmVxdWVzdHMpLnRvQmUoMCk7XG4gIGF3YWl0IGV4cGVjdE5vTG9jYWxTdG9yYWdlKHBhZ2UpO1xuICBleHBlY3QocGFnZUVycm9ycykudG9FcXVhbChbXSk7XG59KTtcblxudGVzdChcImF1dGg6IFdvcmtlciBvcmlnaW4gc3VwcG9ydHMgbG9naW4sIGFjY291bnQgQ1JVRCwgcGVybWlzc2lvbiBzdGF0ZSwgYW5kIGxvZ291dFwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgY29uc3QgcGFnZUVycm9ycyA9IGNhcHR1cmVQYWdlRXJyb3JzKHBhZ2UpO1xuICBjb25zdCB3b3JrZXIgPSBhd2FpdCBtb2NrV29ya2VyQXV0aChwYWdlKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG5cbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6K6/6Zeu5Y+X6ZmQXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIueUqOaIt+WQjVwiKS5maWxsKFwiYWRtaW5cIik7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuWvhueggVwiKS5maWxsKFwiYWRtaW4tcGFzc3dvcmRcIik7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnmbvlvZVcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwibGlua1wiLCB7IG5hbWU6IFwi5omT5byA6K6+572uXCIgfSkpLnRvSGF2ZVRleHQoXCJBXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCJBZG1pbmlzdHJhdG9yXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvSGF2ZUNvdW50KDApO1xuXG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLotKbmiLfnrqHnkIZcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi55So5oi35ZCNXCIpLmZpbGwoXCJ2aWV3ZXJcIik7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaYvuekuuWQjeensFwiKS5maWxsKFwiTmV3IFZpZXdlclwiKTtcbiAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwi5Yid5aeL5a+G56CBXCIpLmZpbGwoXCJ2aWV3ZXItcGFzc3dvcmRcIik7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliJvlu7rotKbmiLdcIiB9KS5jbGljaygpO1xuICBjb25zdCB2aWV3ZXJSb3cgPSBwYWdlLmxvY2F0b3IoXCIuYWNjb3VudC1yb3dcIikuZmlsdGVyKHsgaGFzVGV4dDogXCJOZXcgVmlld2VyXCIgfSk7XG4gIGF3YWl0IGV4cGVjdCh2aWV3ZXJSb3cpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHZpZXdlclJvdy5nZXRCeUxhYmVsKFwi6KeS6ImyXCIpLnNlbGVjdE9wdGlvbihcImFkbWluXCIpO1xuICBhd2FpdCBleHBlY3Qodmlld2VyUm93LmdldEJ5TGFiZWwoXCLop5LoibJcIikpLnRvSGF2ZVZhbHVlKFwiYWRtaW5cIik7XG4gIGF3YWl0IHZpZXdlclJvdy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWIoOmZpFwiIH0pLmNsaWNrKCk7XG4gIGNvbnN0IGRlbGV0ZURpYWxvZyA9IHBhZ2UuZ2V0QnlSb2xlKFwiYWxlcnRkaWFsb2dcIiwgeyBuYW1lOiBcIuWIoOmZpOi/meS4qui0puaIt++8n1wiIH0pO1xuICBhd2FpdCBleHBlY3QoZGVsZXRlRGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Y+W5raIXCIgfSkpLnRvQmVGb2N1c2VkKCk7XG4gIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJUYWJcIik7XG4gIGF3YWl0IGV4cGVjdChkZWxldGVEaWFsb2cuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLnoa7orqTliKDpmaRcIiB9KSkudG9CZUZvY3VzZWQoKTtcbiAgYXdhaXQgZGVsZXRlRGlhbG9nLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi56Gu6K6k5Yig6ZmkXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHZpZXdlclJvdykudG9IYXZlQ291bnQoMCk7XG5cbiAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiemgtVFdcIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi5biz5oi2566h55CGXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuWQjOatpeiIh+mboue3mlwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBsb2NhbGVDaG9pY2UocGFnZSwgXCJlblwiKS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJBY2NvdW50IG1hbmFnZW1lbnRcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwiU3luYyBhbmQgb2ZmbGluZVwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLWRldGFpbD1cInN5bmNlZFwiXScpKS50b0NvbnRhaW5UZXh0KFwiTG9jYWwgZGF0YSBpcyBzeW5jZWQgd2l0aCB0aGUgY2xvdWRcIik7XG4gIGF3YWl0IGxvY2FsZUNob2ljZShwYWdlLCBcInpoLUNOXCIpLmNsaWNrKCk7XG5cbiAgY29uc3QgYWNjb3VudHNTZWN0aW9uID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiYWNjb3VudHNcIl0nKTtcbiAgY29uc3Qgc3luY1NlY3Rpb24gPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJzeW5jXCJdJyk7XG4gIGNvbnN0IGRpc3BsYXlTZWN0aW9uID0gcGFnZS5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwiZGlzcGxheVwiXScpO1xuICBjb25zdCBzdHlsZXMgPSBhd2FpdCBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJhY2NvdW50c1wiXSwgW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInN5bmNcIl0sIFtkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJkaXNwbGF5XCJdJylcbiAgICAuZXZhbHVhdGVBbGwoKGVsZW1lbnRzKSA9PiBlbGVtZW50cy5tYXAoKGVsZW1lbnQpID0+IHtcbiAgICAgIGNvbnN0IHN0eWxlID0gZ2V0Q29tcHV0ZWRTdHlsZShlbGVtZW50KTtcbiAgICAgIHJldHVybiB7IGJhY2tncm91bmQ6IHN0eWxlLmJhY2tncm91bmRDb2xvciwgYm9yZGVyOiBzdHlsZS5ib3JkZXJUb3BDb2xvciwgcmFkaXVzOiBzdHlsZS5ib3JkZXJSYWRpdXMsIHBhZGRpbmc6IHN0eWxlLnBhZGRpbmcgfTtcbiAgICB9KSk7XG4gIGV4cGVjdChzdHlsZXNbMF0pLnRvRXF1YWwoc3R5bGVzWzJdKTtcbiAgZXhwZWN0KHN0eWxlc1sxXSkudG9FcXVhbChzdHlsZXNbMl0pO1xuICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoOiAxMDI0LCBoZWlnaHQ6IDkwMCB9KTtcbiAgYXdhaXQgZXhwZWN0KGFjY291bnRzU2VjdGlvbikudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHN5bmNTZWN0aW9uKS50b0JlVmlzaWJsZSgpO1xuICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBleHBlY3QoYWNjb3VudHNTZWN0aW9uKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IGV4cGVjdChzeW5jU2VjdGlvbikudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QoZGlzcGxheVNlY3Rpb24pLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gcGFnZS5ldmFsdWF0ZSgoKSA9PiBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsV2lkdGggPD0gd2luZG93LmlubmVyV2lkdGgpKS50b0JlKHRydWUpO1xuICB9XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YCA5Ye655m75b2VXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6K6/6Zeu5Y+X6ZmQXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG5cbiAgZXhwZWN0KHdvcmtlci5tdXRhdGlvbnMubWFwKCh7IG1ldGhvZCwgcGF0aCB9KSA9PiBgJHttZXRob2R9ICR7cGF0aH1gKSkudG9FcXVhbChbXG4gICAgXCJQT1NUIC9hcGkvYXV0aFwiLFxuICAgIFwiUE9TVCAvYXBpL2F1dGgvYWNjb3VudHNcIixcbiAgICBcIlBBVENIIC9hcGkvYXV0aC9hY2NvdW50cy92aWV3ZXItMVwiLFxuICAgIFwiREVMRVRFIC9hcGkvYXV0aC9hY2NvdW50cy92aWV3ZXItMVwiLFxuICAgIFwiREVMRVRFIC9hcGkvYXV0aC9zZXNzaW9uXCIsXG4gIF0pO1xuICBleHBlY3Qod29ya2VyLm11dGF0aW9uc1swXS5ib2R5KS50b0VxdWFsKHsgdXNlcm5hbWU6IFwiYWRtaW5cIiwgcGFzc3dvcmQ6IFwiYWRtaW4tcGFzc3dvcmRcIiB9KTtcbiAgYXdhaXQgZXhwZWN0T25seUFjY291bnRTeW5jU3RvcmFnZShwYWdlLCBcImFkbWluLTFcIik7XG4gIGV4cGVjdChwYWdlRXJyb3JzKS50b0VxdWFsKFtdKTtcbn0pO1xuXG50ZXN0KFwiYXV0aDogb3JkaW5hcnkgdXNlcnMgY2Fubm90IHJlcXVlc3Qgb3IgcmVuZGVyIGFjY291bnQgbWFuYWdlbWVudFwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgY29uc3QgcGFnZUVycm9ycyA9IGNhcHR1cmVQYWdlRXJyb3JzKHBhZ2UpO1xuICBsZXQgYWNjb3VudFJlcXVlc3RzID0gMDtcbiAgYXdhaXQgcGFnZS5yb3V0ZShcIioqL2FwaS8qKlwiLCBhc3luYyAocm91dGUpID0+IHtcbiAgICBjb25zdCBwYXRoID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpLnBhdGhuYW1lO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9hY2NvdW50c1wiKSBhY2NvdW50UmVxdWVzdHMgKz0gMTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2NvbmZpZ1wiKSB7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyAuLi5ydW50aW1lQ29uZmlnLCBjYXBhYmlsaXRpZXM6IHsgLi4ucnVudGltZUNvbmZpZy5jYXBhYmlsaXRpZXMsIHByZW1pdW06IGZhbHNlIH0gfSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9jb25maWdcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIGVtcHR5RG9jdW1lbnQoXCJjb25maWdcIikpO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvdXNlci9zeW5jXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCBlbXB0eURvY3VtZW50KFwibGlicmFyeVwiKSk7XG4gICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHtcbiAgICAgIGF1dGhlbnRpY2F0ZWQ6IHRydWUsXG4gICAgICBzZXNzaW9uOiB7IC4uLmFkbWluU2Vzc2lvbiwgYWNjb3VudElkOiBcInZpZXdlci0xXCIsIHByb2ZpbGVJZDogXCJ2aWV3ZXItMVwiLCB1c2VybmFtZTogXCJ2aWV3ZXJcIiwgbmFtZTogXCJWaWV3ZXJcIiwgcm9sZTogXCJ2aWV3ZXJcIiB9LFxuICAgIH0pO1xuICB9KTtcblxuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlUZXh0KFwi5Y+q5pyJIHN1cGVyX2FkbWluIOWPr+S7peafpeeci+WSjOS/ruaUuei0puaIt+OAglwiKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliJvlu7rotKbmiLdcIiB9KSkudG9IYXZlQ291bnQoMCk7XG4gIGV4cGVjdChhY2NvdW50UmVxdWVzdHMpLnRvQmUoMCk7XG4gIGV4cGVjdChwYWdlRXJyb3JzKS50b0VxdWFsKFtdKTtcbn0pO1xuXG50ZXN0KFwiYXV0aDogYW4gZXhwaXJlZCBhY2NvdW50LW1hbmFnZW1lbnQgcmVxdWVzdCBpbnZhbGlkYXRlcyB0aGUgbG9jYWwgc2Vzc2lvblwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgbGV0IGFjY291bnRSZXF1ZXN0cyA9IDA7XG4gIGF3YWl0IHBhZ2Uucm91dGUoXCIqKi9hcGkvKipcIiwgYXN5bmMgKHJvdXRlKSA9PiB7XG4gICAgY29uc3QgcGF0aCA9IG5ldyBVUkwocm91dGUucmVxdWVzdCgpLnVybCgpKS5wYXRobmFtZTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2NvbmZpZ1wiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyAuLi5ydW50aW1lQ29uZmlnLCBhdXRoZW50aWNhdGVkOiB0cnVlIH0pO1xuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYXV0aC9zZXNzaW9uXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGF1dGhlbnRpY2F0ZWQ6IHRydWUsIHNlc3Npb246IGFkbWluU2Vzc2lvbiB9KTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL2F1dGgvYWNjb3VudHNcIikge1xuICAgICAgYWNjb3VudFJlcXVlc3RzICs9IDE7XG4gICAgICByZXR1cm4gZnVsZmlsbChyb3V0ZSwgeyBlcnJvcjogeyBjb2RlOiBcIlNFU1NJT05fSU5WQUxJRFwiLCBtZXNzYWdlOiBcIlNlc3Npb24gZXhwaXJlZC5cIiB9IH0sIDQwMSk7XG4gICAgfVxuICAgIGlmIChwYXRoID09PSBcIi9hcGkvYWRtaW4vdXNhZ2VcIikgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHVuY29uZmlndXJlZFVzYWdlKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3VzZXIvY29uZmlnXCIpIHJldHVybiBmdWxmaWxsKHJvdXRlLCBlbXB0eURvY3VtZW50KFwiY29uZmlnXCIpKTtcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBpL3VzZXIvc3luY1wiKSByZXR1cm4gZnVsZmlsbChyb3V0ZSwgZW1wdHlEb2N1bWVudChcImxpYnJhcnlcIikpO1xuICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCB7IGVycm9yOiB7IGNvZGU6IFwiTk9UX0ZPVU5EXCIgfSB9LCA0MDQpO1xuICB9KTtcblxuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6K6/6Zeu5Y+X6ZmQXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGV4cGVjdChhY2NvdW50UmVxdWVzdHMpLnRvQmUoMSk7XG59KTtcblxudGVzdChcImF1dGg6IGxvYWRpbmcgYW5kIGV4cGlyZWQtc2Vzc2lvbiBzdGF0ZXMgcmV0dXJuIHNhZmVseSB0byBsb2dpblwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgY29uc3QgcGFnZUVycm9ycyA9IGNhcHR1cmVQYWdlRXJyb3JzKHBhZ2UpO1xuICBsZXQgcmVsZWFzZUNvbmZpZyA9ICgpID0+IHt9O1xuICBjb25zdCBjb25maWdQZW5kaW5nID0gbmV3IFByb21pc2U8dm9pZD4oKHJlc29sdmUpID0+IHsgcmVsZWFzZUNvbmZpZyA9IHJlc29sdmU7IH0pO1xuICBhd2FpdCBwYWdlLnJvdXRlKFwiKiovYXBpLyoqXCIsIGFzeW5jIChyb3V0ZSkgPT4ge1xuICAgIGNvbnN0IHBhdGggPSBuZXcgVVJMKHJvdXRlLnJlcXVlc3QoKS51cmwoKSkucGF0aG5hbWU7XG4gICAgaWYgKHBhdGggPT09IFwiL2FwaS9jb25maWdcIikge1xuICAgICAgYXdhaXQgY29uZmlnUGVuZGluZztcbiAgICAgIHJldHVybiBmdWxmaWxsKHJvdXRlLCBydW50aW1lQ29uZmlnKTtcbiAgICB9XG4gICAgcmV0dXJuIGZ1bGZpbGwocm91dGUsIHsgYXV0aGVudGljYXRlZDogZmFsc2UsIHNlc3Npb246IG51bGwgfSk7XG4gIH0pO1xuXG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJzdGF0dXNcIikpLnRvSGF2ZVRleHQoXCLmraPlnKjnoa7orqTov5DooYzphY3nva7kuI7lronlhajkvJror53igKZcIik7XG4gIHJlbGVhc2VDb25maWcoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6K6/6Zeu5Y+X6ZmQXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdE5vTG9jYWxTdG9yYWdlKHBhZ2UpO1xuICBleHBlY3QocGFnZUVycm9ycykudG9FcXVhbChbXSk7XG59KTtcblxudGVzdChcImF1dGg6IGNvbmZpZ3VyYXRpb24gZmFpbHVyZSByZW5kZXJzIGEgcmV0cnkgc3RhdGVcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGNvbnN0IHBhZ2VFcnJvcnMgPSBjYXB0dXJlUGFnZUVycm9ycyhwYWdlKTtcbiAgYXdhaXQgcGFnZS5yb3V0ZShcIioqL2FwaS8qKlwiLCAocm91dGUpID0+IHtcbiAgICBjb25zdCBwYXRoID0gbmV3IFVSTChyb3V0ZS5yZXF1ZXN0KCkudXJsKCkpLnBhdGhuYW1lO1xuICAgIHJldHVybiBwYXRoID09PSBcIi9hcGkvY29uZmlnXCJcbiAgICAgID8gZnVsZmlsbChyb3V0ZSwgeyBlcnJvcjogeyBtZXNzYWdlOiBcIlVuYXZhaWxhYmxlXCIgfSB9LCA1MDMpXG4gICAgICA6IGZ1bGZpbGwocm91dGUsIHsgYXV0aGVudGljYXRlZDogZmFsc2UsIHNlc3Npb246IG51bGwgfSk7XG4gIH0pO1xuXG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLml6Dms5XlkK/liqjlupTnlKhcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLph43or5VcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgZXhwZWN0KHBhZ2VFcnJvcnMuZmlsdGVyKChtZXNzYWdlKSA9PiAhbWVzc2FnZS5pbmNsdWRlcyhcInN0YXR1cyBvZiA1MDNcIikpKS50b0VxdWFsKFtdKTtcbn0pO1xuXG50ZXN0KFwic3luYzogbG9jYWwgY2hhbmdlcyByZW1haW4gcXVldWVkIHdoaWxlIHN0b3JhZ2UgaXMgdW5hdmFpbGFibGUgYW5kIHJlY292ZXIgZXhwbGljaXRseVwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgY29uc3Qgc2VydmVyID0gY3JlYXRlU3luY1NlcnZlcigpO1xuICBhd2FpdCBtb2NrU3luY1dvcmtlcihwYWdlLmNvbnRleHQoKSwgc2VydmVyKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9zZXR0aW5ncy9cIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvQ29udGFpblRleHQoXCLmnKzlnLDmlbDmja7lt7LkuI7kupHnq6/lkIzmraVcIik7XG5cbiAgc2VydmVyLnVuYXZhaWxhYmxlID0gdHJ1ZTtcbiAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiemgtVFdcIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoYXN5bmMgKCkgPT4gKGF3YWl0IGxvY2FsQ29uZmlnKHBhZ2UpKS5kaXJ0eSkudG9CZSh0cnVlKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJvZmZsaW5lXCJdJykpLnRvQ29udGFpblRleHQoXCLmnKzmqZ/orormm7Tlt7Lkv53nlZlcIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtZGV0YWlsPVwib2ZmbGluZVwiXScpKS50b0NvbnRhaW5UZXh0KFwi5pys5qmf6K6K5pu05bey5L+d55WZXCIpO1xuICBhd2FpdCBwYWdlLmNsb2NrLmluc3RhbGwoKTtcbiAgYXdhaXQgcGFnZS5jbG9jay5wYXVzZUF0KGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gRGF0ZS5ub3coKSArIDEwMCkpO1xuICBhd2FpdCBwYWdlLmNsb2NrLmZhc3RGb3J3YXJkKDVfMDAwKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJvZmZsaW5lXCJdJykpLnRvQmVWaXNpYmxlKCk7XG5cbiAgc2VydmVyLnVuYXZhaWxhYmxlID0gZmFsc2U7XG4gIGF3YWl0IHBhZ2UubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInN5bmNcIl0nKS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumHjeippuWQjOatpVwiIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHBhZ2UuY2xvY2suZmFzdEZvcndhcmQoMl85OTkpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBwYWdlLmNsb2NrLmZhc3RGb3J3YXJkKDEpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0JlSGlkZGVuKCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbENvbmZpZyhwYWdlKSkuZGlydHkpLnRvQmUoZmFsc2UpO1xuICBleHBlY3QoKHNlcnZlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQgYXMgdW5rbm93biBhcyB7IGZpZWxkczogeyBsb2NhbGU6IHsgdmFsdWU6IHN0cmluZyB9IH0gfSkuZmllbGRzLmxvY2FsZS52YWx1ZSkudG9CZShcInpoLVRXXCIpO1xufSk7XG5cbnRlc3QoXCJzeW5jOiBhIGRpc2Nvbm5lY3RlZCB3cml0ZSBzdGF5cyBsb2NhbCBhbmQgdGhlIG9ubGluZSBldmVudCByZXRyaWVzIGl0XCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBzZXJ2ZXIgPSBjcmVhdGVTeW5jU2VydmVyKCk7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKHBhZ2UuY29udGV4dCgpLCBzZXJ2ZXIpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9IYXZlQ291bnQoMSk7XG5cbiAgc2VydmVyLm5ldHdvcmtEb3duID0gdHJ1ZTtcbiAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiZW5cIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoYXN5bmMgKCkgPT4gKGF3YWl0IGxvY2FsQ29uZmlnKHBhZ2UpKS5kaXJ0eSkudG9CZSh0cnVlKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJvZmZsaW5lXCJdJykpLnRvQ29udGFpblRleHQoXCJMb2NhbCBjaGFuZ2VzIGFyZSBwcmVzZXJ2ZWRcIik7XG5cbiAgc2VydmVyLm5ldHdvcmtEb3duID0gZmFsc2U7XG4gIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gd2luZG93LmRpc3BhdGNoRXZlbnQobmV3IEV2ZW50KFwib25saW5lXCIpKSk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbENvbmZpZyhwYWdlKSkuZGlydHkpLnRvQmUoZmFsc2UpO1xuICBleHBlY3QoKHNlcnZlci5kb2N1bWVudHMuY29uZmlnLnBheWxvYWQgYXMgdW5rbm93biBhcyB7IGZpZWxkczogeyBsb2NhbGU6IHsgdmFsdWU6IHN0cmluZyB9IH0gfSkuZmllbGRzLmxvY2FsZS52YWx1ZSkudG9CZShcImVuXCIpO1xufSk7XG5cbnRlc3QoXCJzeW5jOiBzZXR0aW5ncyBleHBvc2VzIHRoZSBwZW5kaW5nIHBoYXNlIHdoaWxlIGEgd3JpdGUgaXMgaW4gZmxpZ2h0XCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBzZXJ2ZXIgPSBjcmVhdGVTeW5jU2VydmVyKCk7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKHBhZ2UuY29udGV4dCgpLCBzZXJ2ZXIpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1kZXRhaWw9XCJzeW5jZWRcIl0nKSkudG9CZVZpc2libGUoKTtcblxuICBzZXJ2ZXIucGVuZGluZ1dyaXRlcyA9IHRydWU7XG4gIGF3YWl0IGxvY2FsZUNob2ljZShwYWdlLCBcImVuXCIpLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtZGV0YWlsPVwicGVuZGluZ1wiXScpKS50b0NvbnRhaW5UZXh0KFwiTG9jYWwgY2hhbmdlcyBhcmUgc2F2ZWQgYW5kIHdhaXRpbmcgZm9yIGEgc2FmZSBzeW5jIHdpbmRvdy5cIik7XG5cbiAgc2VydmVyLnBlbmRpbmdXcml0ZXMgPSBmYWxzZTtcbiAgc2VydmVyLnJlbGVhc2VXcml0ZT8uKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtZGV0YWlsPVwic3luY2VkXCJdJykpLnRvQmVWaXNpYmxlKCk7XG59KTtcblxudGVzdChcInN5bmM6IHF1b3RhIGVycm9ycyBwcmVzZXJ2ZSBsb2NhbCBkYXRhIGFuZCBleHBsYWluIFVUQyByZXNldCwgY2xlYW51cCwgYW5kIHVwZ3JhZGVcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGNvbnN0IHNlcnZlciA9IGNyZWF0ZVN5bmNTZXJ2ZXIoKTtcbiAgc2VydmVyLnF1b3RhID0gdHJ1ZTtcbiAgYXdhaXQgbW9ja1N5bmNXb3JrZXIocGFnZS5jb250ZXh0KCksIHNlcnZlcik7XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vc2V0dGluZ3MvXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0hhdmVDb3VudCgxKTtcblxuICBhd2FpdCBsb2NhbGVDaG9pY2UocGFnZSwgXCJlblwiKS5jbGljaygpO1xuICBjb25zdCBxdW90YSA9IHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJxdW90YVwiXScpO1xuICBhd2FpdCBleHBlY3QocXVvdGEpLnRvQ29udGFpblRleHQoXCJVVEMgMDA6MDBcIik7XG4gIGF3YWl0IGV4cGVjdChxdW90YSkudG9Db250YWluVGV4dChcImNsZWFuIEQxIGRhdGEsIG9yIHVwZ3JhZGUgdGhlIHBsYW5cIik7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbENvbmZpZyhwYWdlKSkuZGlydHkpLnRvQmUodHJ1ZSk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtZGV0YWlsPVwicXVvdGFcIl0nKSkudG9Db250YWluVGV4dChcImNsZWFuIEQxIGRhdGFcIik7XG4gIGF3YWl0IHBhZ2UuY2xvY2suaW5zdGFsbCgpO1xuICBhd2FpdCBwYWdlLmNsb2NrLnBhdXNlQXQoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBEYXRlLm5vdygpICsgMTAwKSk7XG4gIGF3YWl0IHBhZ2UuY2xvY2suZmFzdEZvcndhcmQoNV8wMDApO1xuICBhd2FpdCBleHBlY3QocXVvdGEpLnRvQmVWaXNpYmxlKCk7XG59KTtcblxudGVzdChcInN5bmM6IGEgbm9uLXJldHJ5YWJsZSBzZXJ2ZXIgZXJyb3IgcmVtYWlucyB2aXNpYmxlIHdpdGhvdXQgZGlzY2FyZGluZyBsb2NhbCBkYXRhXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBzZXJ2ZXIgPSBjcmVhdGVTeW5jU2VydmVyKCk7XG4gIHNlcnZlci5lcnJvciA9IHRydWU7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKHBhZ2UuY29udGV4dCgpLCBzZXJ2ZXIpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9IYXZlQ291bnQoMSk7XG5cbiAgYXdhaXQgbG9jYWxlQ2hvaWNlKHBhZ2UsIFwiemgtVFdcIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJlcnJvclwiXScpKS50b0NvbnRhaW5UZXh0KFwi5pys5qmf6K6K5pu05LuN5L+d55WZ5Zyo5q2k6KOd572uXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLWRldGFpbD1cImVycm9yXCJdJykpLnRvQ29udGFpblRleHQoXCLmnKzmqZ/orormm7Tku43kv53nlZnlnKjmraToo53nva5cIik7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbENvbmZpZyhwYWdlKSkuZGlydHkpLnRvQmUodHJ1ZSk7XG4gIGF3YWl0IHBhZ2UuY2xvY2suaW5zdGFsbCgpO1xuICBhd2FpdCBwYWdlLmNsb2NrLnBhdXNlQXQoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBEYXRlLm5vdygpICsgMTAwKSk7XG4gIGF3YWl0IHBhZ2UuY2xvY2suZmFzdEZvcndhcmQoNV8wMDApO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImVycm9yXCJdJykpLnRvQmVWaXNpYmxlKCk7XG59KTtcblxudGVzdChcInNldHRpbmdzOiBhIHN0YW5kYWxvbmUgdmlkZW8gc291cmNlIGlzIHN5bmNlZCBhbmQgYmVjb21lcyBhdmFpbGFibGUgdG8gc2VhcmNoXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBzZXJ2ZXIgPSBjcmVhdGVTeW5jU2VydmVyKCk7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKHBhZ2UuY29udGV4dCgpLCBzZXJ2ZXIpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3NldHRpbmdzL1wiKTtcblxuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLop4bpopHmupDnrqHnkIZcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua3u+WKoOa6kFwiIH0pLmNsaWNrKCk7XG4gIGNvbnN0IG1vZGFsID0gcGFnZS5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIua3u+WKoOWNleeLrOadpea6kFwiIH0pO1xuICBhd2FpdCBtb2RhbC5nZXRCeUxhYmVsKFwi5rqQ5ZCN56ewXCIpLmZpbGwoXCLmtYvor5XmupBcIik7XG4gIGF3YWl0IG1vZGFsLmdldEJ5TGFiZWwoXCLmjqXlj6PlnLDlnYBcIikuZmlsbChcImh0dHBzOi8vbWVkaWEuZXhhbXBsZVwiKTtcbiAgYXdhaXQgbW9kYWwuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmt7vliqBcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcIi5zb3VyY2UtbWFuYWdlci1yb3dcIikuZmlsdGVyKHsgaGFzVGV4dDogXCLmtYvor5XmupBcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4ge1xuICAgIGNvbnN0IHNvdXJjZXMgPSBzZXJ2ZXIuZG9jdW1lbnRzLmNvbmZpZy5wYXlsb2FkLnNvdXJjZXM7XG4gICAgcmV0dXJuIEFycmF5LmlzQXJyYXkoc291cmNlcykgPyBzb3VyY2VzLmxlbmd0aCA6IDA7XG4gIH0pLnRvQmUoMSk7XG5cbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5VGV4dChcIuWwmuacqumFjee9ruWPr+eUqOinhumikea6kO+8jOivt+WFiOWJjeW+gOiuvue9ruOAglwiKSkudG9IYXZlQ291bnQoMCk7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaQnOe0ouinhumikeWGheWuuVwiKS5maWxsKFwi5rWL6K+VXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaQnOe0olwiLCBleGFjdDogdHJ1ZSB9KSkudG9CZUVuYWJsZWQoKTtcbn0pO1xuXG50ZXN0KFwic3luYzogdHdvIGJyb3dzZXIgY29udGV4dHMgZXhwbGFpbiBhIENBUyBjb25mbGljdCBhbmQgY29udmVyZ2Ugd2l0aG91dCByZXZpdmluZyBzdGFsZSBzdGF0ZVwiLCBhc3luYyAoeyBicm93c2VyIH0pID0+IHtcbiAgY29uc3Qgc2VydmVyID0gY3JlYXRlU3luY1NlcnZlcigpO1xuICBjb25zdCBmaXJzdENvbnRleHQgPSBhd2FpdCBicm93c2VyLm5ld0NvbnRleHQoKTtcbiAgY29uc3Qgc2Vjb25kQ29udGV4dCA9IGF3YWl0IGJyb3dzZXIubmV3Q29udGV4dCgpO1xuICBhd2FpdCBtb2NrU3luY1dvcmtlcihmaXJzdENvbnRleHQsIHNlcnZlcik7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKHNlY29uZENvbnRleHQsIHNlcnZlcik7XG4gIGNvbnN0IGZpcnN0ID0gYXdhaXQgZmlyc3RDb250ZXh0Lm5ld1BhZ2UoKTtcbiAgY29uc3Qgc2Vjb25kID0gYXdhaXQgc2Vjb25kQ29udGV4dC5uZXdQYWdlKCk7XG4gIGF3YWl0IFByb21pc2UuYWxsKFtmaXJzdC5nb3RvKFwiLi9zZXR0aW5ncy9cIiksIHNlY29uZC5nb3RvKFwiLi9zZXR0aW5ncy9cIildKTtcbiAgYXdhaXQgUHJvbWlzZS5hbGwoW1xuICAgIGV4cGVjdChmaXJzdC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0hhdmVDb3VudCgxKSxcbiAgICBleHBlY3Qoc2Vjb25kLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpLFxuICBdKTtcblxuICBhd2FpdCBsb2NhbGVDaG9pY2UoZmlyc3QsIFwiemgtVFdcIikuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gc2VydmVyLmRvY3VtZW50cy5jb25maWcudmVyc2lvbikudG9CZSgxKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpO1xuICBzZXJ2ZXIuaG9sZENvbmZsaWN0UmV0cnkgPSB0cnVlO1xuICBhd2FpdCBsb2NhbGVDaG9pY2Uoc2Vjb25kLCBcImVuXCIpLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChzZWNvbmQubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJjb25mbGljdFwiXScpKS50b0NvbnRhaW5UZXh0KFwibG9jYWwgbWVyZ2UgaXMgcmV0cnlpbmdcIik7XG4gIGF3YWl0IGV4cGVjdChzZWNvbmQubG9jYXRvcignW2RhdGEtc3luYy1kZXRhaWw9XCJjb25mbGljdFwiXScpKS50b0NvbnRhaW5UZXh0KFwibG9jYWwgbWVyZ2UgaXMgcmV0cnlpbmdcIik7XG4gIGF3YWl0IHNlY29uZC5jbG9jay5pbnN0YWxsKCk7XG4gIGF3YWl0IHNlY29uZC5jbG9jay5wYXVzZUF0KGF3YWl0IHNlY29uZC5ldmFsdWF0ZSgoKSA9PiBEYXRlLm5vdygpICsgMTAwKSk7XG4gIGF3YWl0IHNlY29uZC5jbG9jay5mYXN0Rm9yd2FyZCg1XzAwMCk7XG4gIGF3YWl0IGV4cGVjdChzZWNvbmQubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJjb25mbGljdFwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBzZXJ2ZXIuaG9sZENvbmZsaWN0UmV0cnkgPSBmYWxzZTtcbiAgc2VydmVyLnJlbGVhc2VDb25mbGljdFJldHJ5Py4oKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gc2VydmVyLmRvY3VtZW50cy5jb25maWcudmVyc2lvbikudG9CZSgyKTtcbiAgYXdhaXQgZXhwZWN0KHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBleHBlY3Qoc2VydmVyLmNvbmZsaWN0cykudG9CZSgxKTtcblxuICBhd2FpdCBmaXJzdC5yZWxvYWQoKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpO1xuICBhd2FpdCBleHBlY3QobG9jYWxlQ2hvaWNlKGZpcnN0LCBcImVuXCIpKS50b0hhdmVBdHRyaWJ1dGUoXCJhcmlhLXByZXNzZWRcIiwgXCJ0cnVlXCIpO1xuICBhd2FpdCBmaXJzdENvbnRleHQuY2xvc2UoKTtcbiAgYXdhaXQgc2Vjb25kQ29udGV4dC5jbG9zZSgpO1xufSk7XG5cbnRlc3QoXCJzeW5jOiBzdGFuZGFyZCBzb3VyY2VzIHN1cnZpdmUgb2ZmbGluZSBhbmQgcXVvdGEgZmFpbHVyZXMsIHRoZW4gY29udmVyZ2Ugd2l0aG91dCBjcm9zc2luZyBwcmVtaXVtIGRhdGFcIiwgYXN5bmMgKHsgYnJvd3NlciB9KSA9PiB7XG4gIGNvbnN0IHNlcnZlciA9IGNyZWF0ZVN5bmNTZXJ2ZXIoKTtcbiAgY29uc3QgaW5pdGlhbCA9IHN5bmNlZENvbmZpZyhzZXJ2ZXIpO1xuICBpbml0aWFsLmZpZWxkcy5mdXR1cmVTZXR0aW5nID0geyB2YWx1ZTogeyBlbmFibGVkOiB0cnVlIH0sIHVwZGF0ZWRBdDogMSB9O1xuICBpbml0aWFsLnNvdXJjZXMucHVzaCh7XG4gICAgaWQ6IFwicHJlbWl1bS1zZWVkXCIsIHVwZGF0ZWRBdDogMSwgbmFtZTogXCJQcmVtaXVtIHNlZWRcIiwgYmFzZVVybDogXCJodHRwczovL3ByZW1pdW0uZXhhbXBsZS9hcGlcIixcbiAgICBlbmFibGVkOiB0cnVlLCBncm91cDogXCJwcmVtaXVtXCIsIGtpbmQ6IFwicGVyc29uYWxcIiwgcHJpb3JpdHk6IDEsXG4gIH0pO1xuICBjb25zdCBmaXJzdENvbnRleHQgPSBhd2FpdCBicm93c2VyLm5ld0NvbnRleHQoKTtcbiAgY29uc3Qgc2Vjb25kQ29udGV4dCA9IGF3YWl0IGJyb3dzZXIubmV3Q29udGV4dCgpO1xuICBhd2FpdCBtb2NrU3luY1dvcmtlcihmaXJzdENvbnRleHQsIHNlcnZlcik7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKHNlY29uZENvbnRleHQsIHNlcnZlcik7XG4gIGNvbnN0IGZpcnN0ID0gYXdhaXQgZmlyc3RDb250ZXh0Lm5ld1BhZ2UoKTtcbiAgY29uc3Qgc2Vjb25kID0gYXdhaXQgc2Vjb25kQ29udGV4dC5uZXdQYWdlKCk7XG4gIGF3YWl0IFByb21pc2UuYWxsKFtmaXJzdC5nb3RvKFwiLi9zZXR0aW5ncy9cIiksIHNlY29uZC5nb3RvKFwiLi9zZXR0aW5ncy9cIildKTtcbiAgYXdhaXQgUHJvbWlzZS5hbGwoW1xuICAgIGV4cGVjdChmaXJzdC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0hhdmVDb3VudCgxKSxcbiAgICBleHBlY3Qoc2Vjb25kLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpLFxuICBdKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJzb3VyY2VzXCJdJykuZ2V0QnlUZXh0KFwiUHJlbWl1bSBzZWVkXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvSGF2ZUNvdW50KDApO1xuXG4gIHNlcnZlci51bmF2YWlsYWJsZSA9IHRydWU7XG4gIGF3YWl0IGFkZFN5bmNlZFNvdXJjZShmaXJzdCwgXCJTdGFuZGFyZCBvbmVcIiwgXCJodHRwczovL29uZS5leGFtcGxlL2FwaVwiKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwib2ZmbGluZVwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QucG9sbChhc3luYyAoKSA9PiAoYXdhaXQgbG9jYWxDb25maWcoZmlyc3QpKS5kaXJ0eSkudG9CZSh0cnVlKTtcblxuICBzZXJ2ZXIudW5hdmFpbGFibGUgPSBmYWxzZTtcbiAgYXdhaXQgZmlyc3QubG9jYXRvcignW2RhdGEtc2V0dGluZ3Mtc2VjdGlvbj1cInN5bmNcIl0nKS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumHjeivleWQjOatpVwiIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHNlcnZlci5kb2N1bWVudHMuY29uZmlnLnZlcnNpb24pLnRvQmUoMSk7XG4gIGF3YWl0IGV4cGVjdChmaXJzdC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0JlVmlzaWJsZSgpO1xuXG4gIHNlcnZlci5xdW90YSA9IHRydWU7XG4gIGF3YWl0IGFkZFN5bmNlZFNvdXJjZShzZWNvbmQsIFwiU3RhbmRhcmQgdHdvXCIsIFwiaHR0cHM6Ly90d28uZXhhbXBsZS9hcGlcIik7XG4gIGF3YWl0IGV4cGVjdChzZWNvbmQubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJxdW90YVwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QucG9sbChhc3luYyAoKSA9PiAoYXdhaXQgbG9jYWxDb25maWcoc2Vjb25kKSkuZGlydHkpLnRvQmUodHJ1ZSk7XG5cbiAgc2VydmVyLnF1b3RhID0gZmFsc2U7XG4gIGF3YWl0IHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwic3luY1wiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+V5ZCM5q2lXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImNvbmZsaWN0XCJdJykpLnRvQ29udGFpblRleHQoXCLlt7LlnKjmnKzlnLDlkIjlubZcIik7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHNlcnZlci5kb2N1bWVudHMuY29uZmlnLnZlcnNpb24pLnRvQmUoMik7XG4gIGF3YWl0IGV4cGVjdChzZWNvbmQubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9CZVZpc2libGUoKTtcblxuICBjb25zdCBmaW5hbCA9IHN5bmNlZENvbmZpZyhzZXJ2ZXIpO1xuICBleHBlY3Qoc2VydmVyLmNvbmZsaWN0cykudG9CZSgxKTtcbiAgZXhwZWN0KGZpbmFsLmZpZWxkcy5mdXR1cmVTZXR0aW5nLnZhbHVlKS50b0VxdWFsKHsgZW5hYmxlZDogdHJ1ZSB9KTtcbiAgZXhwZWN0KGZpbmFsLnNvdXJjZXMpLnRvRXF1YWwoZXhwZWN0LmFycmF5Q29udGFpbmluZyhbXG4gICAgZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoeyBpZDogXCJwcmVtaXVtLXNlZWRcIiwgZ3JvdXA6IFwicHJlbWl1bVwiIH0pLFxuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgaWQ6IFwic3RhbmRhcmQtb25lXCIsIGdyb3VwOiBcIm5vcm1hbFwiIH0pLFxuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgaWQ6IFwic3RhbmRhcmQtdHdvXCIsIGdyb3VwOiBcIm5vcm1hbFwiIH0pLFxuICBdKSk7XG4gIGF3YWl0IGZpcnN0Q29udGV4dC5jbG9zZSgpO1xuICBhd2FpdCBzZWNvbmRDb250ZXh0LmNsb3NlKCk7XG59KTtcblxudGVzdChcInN5bmM6IHN1YnNjcmlwdGlvbnMgcmV0YWluIHRvbWJzdG9uZXMgYW5kIG1vZGUgaXNvbGF0aW9uIGFjcm9zcyBvZmZsaW5lLCBxdW90YSwgYW5kIENBUyByZWNvdmVyeVwiLCBhc3luYyAoeyBicm93c2VyIH0pID0+IHtcbiAgY29uc3Qgc2VydmVyID0gY3JlYXRlU3luY1NlcnZlcigpO1xuICBjb25zdCBpbml0aWFsID0gc3luY2VkQ29uZmlnKHNlcnZlcik7XG4gIGluaXRpYWwuZmllbGRzLmZ1dHVyZVNldHRpbmcgPSB7IHZhbHVlOiBcInByZXNlcnZlZFwiLCB1cGRhdGVkQXQ6IDEgfTtcbiAgaW5pdGlhbC5zb3VyY2VzLnB1c2goe1xuICAgIGlkOiBcInByZW1pdW0tc2VlZFwiLCB1cGRhdGVkQXQ6IDEsIG5hbWU6IFwiUHJlbWl1bSBzZWVkXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9wcmVtaXVtLmV4YW1wbGUvYXBpXCIsXG4gICAgZW5hYmxlZDogdHJ1ZSwgZ3JvdXA6IFwicHJlbWl1bVwiLCBraW5kOiBcInBlcnNvbmFsXCIsIHByaW9yaXR5OiAxLFxuICB9KTtcbiAgaW5pdGlhbC5zdWJzY3JpcHRpb25zLnB1c2goe1xuICAgIGlkOiBcInByZW1pdW0tc3ViXCIsIHVwZGF0ZWRBdDogMSwgbmFtZTogXCJQcmVtaXVtIHN1YnNjcmlwdGlvblwiLCB1cmw6IFwiaHR0cHM6Ly9wcmVtaXVtLmV4YW1wbGUvc3ViLmpzb25cIixcbiAgICBsYXN0VXBkYXRlZDogMSwgc291cmNlSWRzOiBbXCJwcmVtaXVtLXNlZWRcIl0sIG1vZGU6IFwicHJlbWl1bVwiLFxuICB9KTtcbiAgY29uc3QgZmlyc3RDb250ZXh0ID0gYXdhaXQgYnJvd3Nlci5uZXdDb250ZXh0KCk7XG4gIGNvbnN0IHNlY29uZENvbnRleHQgPSBhd2FpdCBicm93c2VyLm5ld0NvbnRleHQoKTtcbiAgYXdhaXQgbW9ja1N5bmNXb3JrZXIoZmlyc3RDb250ZXh0LCBzZXJ2ZXIpO1xuICBhd2FpdCBtb2NrU3luY1dvcmtlcihzZWNvbmRDb250ZXh0LCBzZXJ2ZXIpO1xuICBjb25zdCBmaXJzdCA9IGF3YWl0IGZpcnN0Q29udGV4dC5uZXdQYWdlKCk7XG4gIGNvbnN0IHNlY29uZCA9IGF3YWl0IHNlY29uZENvbnRleHQubmV3UGFnZSgpO1xuICBhd2FpdCBQcm9taXNlLmFsbChbZmlyc3QuZ290byhcIi4vc2V0dGluZ3MvXCIpLCBzZWNvbmQuZ290byhcIi4vc2V0dGluZ3MvXCIpXSk7XG4gIGF3YWl0IFByb21pc2UuYWxsKFtcbiAgICBleHBlY3QoZmlyc3QubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9IYXZlQ291bnQoMSksXG4gICAgZXhwZWN0KHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0hhdmVDb3VudCgxKSxcbiAgXSk7XG5cbiAgc2VydmVyLnVuYXZhaWxhYmxlID0gdHJ1ZTtcbiAgY29uc3QgZmlyc3RNb2RhbCA9IGF3YWl0IGFkZFN5bmNlZFN1YnNjcmlwdGlvbihmaXJzdCwgXCJTdWJzY3JpcHRpb24gb25lXCIsIFwiaHR0cHM6Ly9zYWZlLmV4YW1wbGUvb25lLmpzb25cIik7XG4gIGF3YWl0IGZpcnN0LmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuICBhd2FpdCBleHBlY3QoZmlyc3RNb2RhbCkudG9CZUhpZGRlbigpO1xuICBhd2FpdCBleHBlY3QoZmlyc3QubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJvZmZsaW5lXCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IChhd2FpdCBsb2NhbENvbmZpZyhmaXJzdCkpLmRpcnR5KS50b0JlKHRydWUpO1xuXG4gIHNlcnZlci51bmF2YWlsYWJsZSA9IGZhbHNlO1xuICBhd2FpdCBmaXJzdC5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwic3luY1wiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+V5ZCM5q2lXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gc2VydmVyLmRvY3VtZW50cy5jb25maWcudmVyc2lvbikudG9CZSgxKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvQmVWaXNpYmxlKCk7XG5cbiAgc2VydmVyLnF1b3RhID0gdHJ1ZTtcbiAgY29uc3Qgc2Vjb25kTW9kYWwgPSBhd2FpdCBhZGRTeW5jZWRTdWJzY3JpcHRpb24oc2Vjb25kLCBcIlN1YnNjcmlwdGlvbiB0d29cIiwgXCJodHRwczovL3NhZmUuZXhhbXBsZS90d28uanNvblwiKTtcbiAgYXdhaXQgc2Vjb25kLmtleWJvYXJkLnByZXNzKFwiRXNjYXBlXCIpO1xuICBhd2FpdCBleHBlY3Qoc2Vjb25kTW9kYWwpLnRvQmVIaWRkZW4oKTtcbiAgYXdhaXQgZXhwZWN0KHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInF1b3RhXCJdJykpLnRvQmVWaXNpYmxlKCk7XG5cbiAgc2VydmVyLnF1b3RhID0gZmFsc2U7XG4gIGF3YWl0IHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwic3luY1wiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+V5ZCM5q2lXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHNlY29uZC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImNvbmZsaWN0XCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHNlcnZlci5kb2N1bWVudHMuY29uZmlnLnZlcnNpb24pLnRvQmUoMik7XG4gIGF3YWl0IGV4cGVjdChzZWNvbmQubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9CZVZpc2libGUoKTtcblxuICBzZXJ2ZXIucXVvdGEgPSB0cnVlO1xuICBjb25zdCBkZWxldGVNb2RhbCA9IGF3YWl0IG9wZW5Tb3VyY2VJbXBvcnQoZmlyc3QpO1xuICBhd2FpdCBkZWxldGVNb2RhbC5nZXRCeVJvbGUoXCJ0YWJcIiwgeyBuYW1lOiBcIuiuoumYhVwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICBhd2FpdCBkZWxldGVNb2RhbC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWIoOmZpCBTdWJzY3JpcHRpb24gb25lXCIgfSkuY2xpY2soKTtcbiAgY29uc3QgY29uZmlybWF0aW9uID0gZmlyc3QuZ2V0QnlSb2xlKFwiYWxlcnRkaWFsb2dcIiwgeyBuYW1lOiBcIuWIoOmZpOatpOiuoumYhe+8n1wiIH0pO1xuICBhd2FpdCBjb25maXJtYXRpb24uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLliKDpmaRcIiwgZXhhY3Q6IHRydWUgfSkuY2xpY2soKTtcbiAgYXdhaXQgZmlyc3Qua2V5Ym9hcmQucHJlc3MoXCJFc2NhcGVcIik7XG4gIGF3YWl0IGV4cGVjdChkZWxldGVNb2RhbCkudG9CZUhpZGRlbigpO1xuICBhd2FpdCBleHBlY3QoZmlyc3QubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJxdW90YVwiXScpKS50b0JlVmlzaWJsZSgpO1xuXG4gIHNlcnZlci5xdW90YSA9IGZhbHNlO1xuICBhd2FpdCBmaXJzdC5sb2NhdG9yKCdbZGF0YS1zZXR0aW5ncy1zZWN0aW9uPVwic3luY1wiXScpLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+V5ZCM5q2lXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwiY29uZmxpY3RcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gc2VydmVyLmRvY3VtZW50cy5jb25maWcudmVyc2lvbikudG9CZSgzKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvQmVWaXNpYmxlKCk7XG5cbiAgY29uc3QgZmluYWwgPSBzeW5jZWRDb25maWcoc2VydmVyKTtcbiAgZXhwZWN0KHNlcnZlci5jb25mbGljdHMpLnRvQmUoMik7XG4gIGV4cGVjdChmaW5hbC5maWVsZHMuZnV0dXJlU2V0dGluZy52YWx1ZSkudG9CZShcInByZXNlcnZlZFwiKTtcbiAgZXhwZWN0KGZpbmFsLnNvdXJjZXMpLnRvRXF1YWwoZXhwZWN0LmFycmF5Q29udGFpbmluZyhbXG4gICAgZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoeyBpZDogXCJwcmVtaXVtLXNlZWRcIiwgZ3JvdXA6IFwicHJlbWl1bVwiIH0pLFxuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgaWQ6IFwic3Vic2NyaXB0aW9uLXNvdXJjZS1vbmVcIiwgZ3JvdXA6IFwibm9ybWFsXCIgfSksXG4gICAgZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoeyBpZDogXCJzdWJzY3JpcHRpb24tc291cmNlLXR3b1wiLCBncm91cDogXCJub3JtYWxcIiB9KSxcbiAgXSkpO1xuICBleHBlY3QoZmluYWwuc3Vic2NyaXB0aW9ucykudG9FcXVhbChleHBlY3QuYXJyYXlDb250YWluaW5nKFtcbiAgICBleHBlY3Qub2JqZWN0Q29udGFpbmluZyh7IGlkOiBcInByZW1pdW0tc3ViXCIsIG1vZGU6IFwicHJlbWl1bVwiIH0pLFxuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgbmFtZTogXCJTdWJzY3JpcHRpb24gdHdvXCIsIG1vZGU6IFwic3RhbmRhcmRcIiB9KSxcbiAgXSkpO1xuICBleHBlY3QoZmluYWwuc3Vic2NyaXB0aW9ucykubm90LnRvRXF1YWwoZXhwZWN0LmFycmF5Q29udGFpbmluZyhbXG4gICAgZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoeyBuYW1lOiBcIlN1YnNjcmlwdGlvbiBvbmVcIiB9KSxcbiAgXSkpO1xuICBleHBlY3QoZmluYWwudG9tYnN0b25lcykudG9FcXVhbChleHBlY3QuYXJyYXlDb250YWluaW5nKFtcbiAgICBleHBlY3Qub2JqZWN0Q29udGFpbmluZyh7IGNvbGxlY3Rpb246IFwic3Vic2NyaXB0aW9uc1wiIH0pLFxuICBdKSk7XG4gIGF3YWl0IGZpcnN0Q29udGV4dC5jbG9zZSgpO1xuICBhd2FpdCBzZWNvbmRDb250ZXh0LmNsb3NlKCk7XG59KTtcblxudGVzdChcInN5bmM6IHN0YW5kYXJkIGFuZCBQcmVtaXVtIGZhdm9yaXRlcyBzdGF5IGlzb2xhdGVkIHRocm91Z2ggb2ZmbGluZSwgcXVvdGEsIGFuZCBDQVMgcmVjb3ZlcnlcIiwgYXN5bmMgKHsgYnJvd3NlciB9KSA9PiB7XG4gIGNvbnN0IHNlcnZlciA9IGNyZWF0ZVN5bmNTZXJ2ZXIoKTtcbiAgc3luY2VkTGlicmFyeShzZXJ2ZXIpLmZhdm9yaXRlcy5wdXNoKFxuICAgIHtcbiAgICAgIGlkOiBcInN0YW5kYXJkOnNvdXJjZS1hOm1vdmllLTFcIiwgdXBkYXRlZEF0OiAxLCB2aWRlb0lkOiBcIm1vdmllLTFcIiwgdGl0bGU6IFwiU3RhbmRhcmQgZmF2b3JpdGVcIixcbiAgICAgIHNvdXJjZTogXCJzb3VyY2UtYVwiLCBhZGRlZEF0OiAxLCBtb2RlOiBcInN0YW5kYXJkXCIsXG4gICAgfSxcbiAgICB7XG4gICAgICBpZDogXCJwcmVtaXVtOnByZW1pdW0tYTpwcmVtaXVtLTFcIiwgdXBkYXRlZEF0OiAxLCB2aWRlb0lkOiBcInByZW1pdW0tMVwiLCB0aXRsZTogXCJQcmVtaXVtIGZhdm9yaXRlXCIsXG4gICAgICBzb3VyY2U6IFwicHJlbWl1bS1hXCIsIGFkZGVkQXQ6IDEsIG1vZGU6IFwicHJlbWl1bVwiLFxuICAgIH0sXG4gICk7XG4gIGNvbnN0IGZpcnN0Q29udGV4dCA9IGF3YWl0IGJyb3dzZXIubmV3Q29udGV4dCgpO1xuICBjb25zdCBzZWNvbmRDb250ZXh0ID0gYXdhaXQgYnJvd3Nlci5uZXdDb250ZXh0KCk7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKGZpcnN0Q29udGV4dCwgc2VydmVyKTtcbiAgYXdhaXQgbW9ja1N5bmNXb3JrZXIoc2Vjb25kQ29udGV4dCwgc2VydmVyKTtcbiAgY29uc3Qgc3RhbmRhcmQgPSBhd2FpdCBmaXJzdENvbnRleHQubmV3UGFnZSgpO1xuICBjb25zdCBwcmVtaXVtID0gYXdhaXQgc2Vjb25kQ29udGV4dC5uZXdQYWdlKCk7XG4gIGF3YWl0IFByb21pc2UuYWxsKFtzdGFuZGFyZC5nb3RvKFwiLi9mYXZvcml0ZXMvXCIpLCBwcmVtaXVtLmdvdG8oXCIuL3ByZW1pdW0vZmF2b3JpdGVzL1wiKV0pO1xuICBhd2FpdCBQcm9taXNlLmFsbChbXG4gICAgZXhwZWN0KHN0YW5kYXJkLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpLFxuICAgIGV4cGVjdChwcmVtaXVtLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpLFxuICBdKTtcbiAgYXdhaXQgZXhwZWN0KHN0YW5kYXJkLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIlN0YW5kYXJkIGZhdm9yaXRlXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChzdGFuZGFyZC5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJQcmVtaXVtIGZhdm9yaXRlXCIgfSkpLnRvSGF2ZUNvdW50KDApO1xuICBhd2FpdCBleHBlY3QocHJlbWl1bS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJQcmVtaXVtIGZhdm9yaXRlXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChwcmVtaXVtLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIlN0YW5kYXJkIGZhdm9yaXRlXCIgfSkpLnRvSGF2ZUNvdW50KDApO1xuXG4gIHNlcnZlci51bmF2YWlsYWJsZSA9IHRydWU7XG4gIGF3YWl0IHN0YW5kYXJkLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Y+W5raI5pS26JePIFN0YW5kYXJkIGZhdm9yaXRlXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHN0YW5kYXJkLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwib2ZmbGluZVwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QucG9sbChhc3luYyAoKSA9PiAoYXdhaXQgbG9jYWxMaWJyYXJ5KHN0YW5kYXJkKSkuZGlydHkpLnRvQmUodHJ1ZSk7XG5cbiAgc2VydmVyLnVuYXZhaWxhYmxlID0gZmFsc2U7XG4gIGF3YWl0IHN0YW5kYXJkLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi6YeN6K+V5ZCM5q2lXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gc2VydmVyLmRvY3VtZW50cy5saWJyYXJ5LnZlcnNpb24pLnRvQmUoMSk7XG4gIGF3YWl0IGV4cGVjdChzdGFuZGFyZC5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBleHBlY3Qoc3luY2VkTGlicmFyeShzZXJ2ZXIpLmZhdm9yaXRlcykudG9FcXVhbChbXG4gICAgZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoeyBpZDogXCJwcmVtaXVtOnByZW1pdW0tYTpwcmVtaXVtLTFcIiwgbW9kZTogXCJwcmVtaXVtXCIgfSksXG4gIF0pO1xuXG4gIHNlcnZlci5xdW90YSA9IHRydWU7XG4gIGF3YWl0IHByZW1pdW0uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlj5bmtojmlLbol48gUHJlbWl1bSBmYXZvcml0ZVwiIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChwcmVtaXVtLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwicXVvdGFcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0LnBvbGwoYXN5bmMgKCkgPT4gKGF3YWl0IGxvY2FsTGlicmFyeShwcmVtaXVtKSkuZGlydHkpLnRvQmUodHJ1ZSk7XG5cbiAgc2VydmVyLnF1b3RhID0gZmFsc2U7XG4gIGF3YWl0IHByZW1pdW0uZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLph43or5XlkIzmraVcIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocHJlbWl1bS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImNvbmZsaWN0XCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHNlcnZlci5kb2N1bWVudHMubGlicmFyeS52ZXJzaW9uKS50b0JlKDIpO1xuICBhd2FpdCBleHBlY3QocHJlbWl1bS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0JlVmlzaWJsZSgpO1xuXG4gIGNvbnN0IGZpbmFsID0gc3luY2VkTGlicmFyeShzZXJ2ZXIpO1xuICBleHBlY3Qoc2VydmVyLmNvbmZsaWN0cykudG9CZSgxKTtcbiAgZXhwZWN0KGZpbmFsLmZhdm9yaXRlcykudG9FcXVhbChbXSk7XG4gIGV4cGVjdChmaW5hbC50b21ic3RvbmVzKS50b0VxdWFsKGV4cGVjdC5hcnJheUNvbnRhaW5pbmcoW1xuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgY29sbGVjdGlvbjogXCJmYXZvcml0ZXNcIiwgaWQ6IFwic3RhbmRhcmQ6c291cmNlLWE6bW92aWUtMVwiIH0pLFxuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgY29sbGVjdGlvbjogXCJmYXZvcml0ZXNcIiwgaWQ6IFwicHJlbWl1bTpwcmVtaXVtLWE6cHJlbWl1bS0xXCIgfSksXG4gIF0pKTtcbiAgYXdhaXQgZmlyc3RDb250ZXh0LmNsb3NlKCk7XG4gIGF3YWl0IHNlY29uZENvbnRleHQuY2xvc2UoKTtcbn0pO1xuXG50ZXN0KFwic3luYzogYSBzdGFsZSBvZmZsaW5lIHByb2dyZXNzIHdyaXRlIGNhbm5vdCByZXZpdmUgcmVtb3RlbHkgZGVsZXRlZCBoaXN0b3J5XCIsIGFzeW5jICh7IGJyb3dzZXIgfSkgPT4ge1xuICBjb25zdCBzZXJ2ZXIgPSBjcmVhdGVTeW5jU2VydmVyKCk7XG4gIHN5bmNlZENvbmZpZyhzZXJ2ZXIpLnNvdXJjZXMucHVzaCh7XG4gICAgaWQ6IFwic291cmNlLWFcIiwgdXBkYXRlZEF0OiAxLCBuYW1lOiBcIlNvdXJjZSBBXCIsIGJhc2VVcmw6IFwiaHR0cHM6Ly9jYXRhbG9nLmV4YW1wbGVcIixcbiAgICBzZWFyY2hQYXRoOiBcIi9hcGkucGhwL3Byb3ZpZGUvdm9kL1wiLCBkZXRhaWxQYXRoOiBcIi9hcGkucGhwL3Byb3ZpZGUvdm9kL1wiLCBlbmFibGVkOiB0cnVlLCBncm91cDogXCJub3JtYWxcIixcbiAgfSk7XG4gIHN5bmNlZExpYnJhcnkoc2VydmVyKS5oaXN0b3J5LnB1c2goXG4gICAge1xuICAgICAgaWQ6IFwic3RhbmRhcmQ6c291cmNlLWE6bW92aWUtMVwiLCB1cGRhdGVkQXQ6IDEsIHZpZGVvSWQ6IFwibW92aWUtMVwiLCB0aXRsZTogXCJTdGFuZGFyZCBoaXN0b3J5XCIsXG4gICAgICBzb3VyY2U6IFwic291cmNlLWFcIiwgZXBpc29kZUluZGV4OiAwLCBwbGF5YmFja1Bvc2l0aW9uOiAxMCwgZHVyYXRpb246IDEwMCwgbW9kZTogXCJzdGFuZGFyZFwiLFxuICAgIH0sXG4gICAge1xuICAgICAgaWQ6IFwicHJlbWl1bTpwcmVtaXVtLWE6cHJlbWl1bS0xXCIsIHVwZGF0ZWRBdDogMSwgdmlkZW9JZDogXCJwcmVtaXVtLTFcIiwgdGl0bGU6IFwiUHJlbWl1bSBoaXN0b3J5XCIsXG4gICAgICBzb3VyY2U6IFwicHJlbWl1bS1hXCIsIGVwaXNvZGVJbmRleDogMCwgcGxheWJhY2tQb3NpdGlvbjogMjAsIGR1cmF0aW9uOiAxMDAsIG1vZGU6IFwicHJlbWl1bVwiLFxuICAgIH0sXG4gICk7XG4gIGNvbnN0IGZpcnN0Q29udGV4dCA9IGF3YWl0IGJyb3dzZXIubmV3Q29udGV4dCgpO1xuICBjb25zdCBzZWNvbmRDb250ZXh0ID0gYXdhaXQgYnJvd3Nlci5uZXdDb250ZXh0KCk7XG4gIGF3YWl0IG1vY2tTeW5jV29ya2VyKGZpcnN0Q29udGV4dCwgc2VydmVyKTtcbiAgYXdhaXQgbW9ja1N5bmNXb3JrZXIoc2Vjb25kQ29udGV4dCwgc2VydmVyKTtcbiAgY29uc3QgZmlyc3QgPSBhd2FpdCBmaXJzdENvbnRleHQubmV3UGFnZSgpO1xuICBjb25zdCBzdGFsZSA9IGF3YWl0IHNlY29uZENvbnRleHQubmV3UGFnZSgpO1xuICBhd2FpdCBzdGFsZS5jbG9jay5pbnN0YWxsKCk7XG4gIGF3YWl0IFByb21pc2UuYWxsKFtcbiAgICBmaXJzdC5nb3RvKFwiLi9cIiksXG4gICAgc3RhbGUuZ290byhcIi4vcGxheWVyLz9pZD1tb3ZpZS0xJnNvdXJjZT1zb3VyY2UtYSZ0aXRsZT1TdGFuZGFyZCUyMGhpc3RvcnlcIiksXG4gIF0pO1xuICBhd2FpdCBQcm9taXNlLmFsbChbXG4gICAgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvSGF2ZUNvdW50KDEpLFxuICAgIGV4cGVjdChzdGFsZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInN5bmNlZFwiXScpKS50b0hhdmVDb3VudCgxKSxcbiAgXSk7XG4gIGF3YWl0IGV4cGVjdChzdGFsZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJTdGFuZGFyZCBoaXN0b3J5XCIgfSkpLnRvQmVWaXNpYmxlKCk7XG5cbiAgc2VydmVyLnVuYXZhaWxhYmxlID0gdHJ1ZTtcbiAgYXdhaXQgZmlyc3QuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmiZPlvIDop4LnnIvljoblj7JcIiB9KS5jbGljaygpO1xuICBhd2FpdCBmaXJzdC5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWIoOmZpOiusOW9lSBTdGFuZGFyZCBoaXN0b3J5XCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZmlyc3QuZ2V0QnlSb2xlKFwiYWxlcnRkaWFsb2dcIiwgeyBuYW1lOiBcIuWIoOmZpOi/meadoeWOhuWPsuiusOW9le+8n1wiIH0pXG4gICAgLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi56Gu6K6k5Yig6ZmkXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwib2ZmbGluZVwiXScpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBmaXJzdC5nZXRCeVJvbGUoXCJkaWFsb2dcIiwgeyBuYW1lOiBcIuingueci+WOhuWPslwiIH0pLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5YWz6Zet6KeC55yL5Y6G5Y+yXCIgfSkuY2xpY2soKTtcblxuICBzZXJ2ZXIudW5hdmFpbGFibGUgPSBmYWxzZTtcbiAgYXdhaXQgZmlyc3QuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLph43or5XlkIzmraVcIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBzZXJ2ZXIuZG9jdW1lbnRzLmxpYnJhcnkudmVyc2lvbikudG9CZSgxKTtcbiAgYXdhaXQgZXhwZWN0KGZpcnN0LmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwic3luY2VkXCJdJykpLnRvQmVWaXNpYmxlKCk7XG5cbiAgc2VydmVyLnVuYXZhaWxhYmxlID0gdHJ1ZTtcbiAgY29uc3QgdmlkZW8gPSBzdGFsZS5nZXRCeUxhYmVsKFwi6KeG6aKR5pKt5pS+5ZmoXCIpO1xuICBhd2FpdCB2aWRlby5ldmFsdWF0ZSgoZWxlbWVudCkgPT4ge1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShlbGVtZW50LCBcImR1cmF0aW9uXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB2YWx1ZTogMTAwIH0pO1xuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShlbGVtZW50LCBcImN1cnJlbnRUaW1lXCIsIHsgY29uZmlndXJhYmxlOiB0cnVlLCB3cml0YWJsZTogdHJ1ZSwgdmFsdWU6IDQwIH0pO1xuICAgIGVsZW1lbnQuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJ0aW1ldXBkYXRlXCIpKTtcbiAgfSk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKGFzeW5jICgpID0+IHtcbiAgICBjb25zdCBsb2NhbCA9IGF3YWl0IGxvY2FsTGlicmFyeShzdGFsZSk7XG4gICAgcmV0dXJuIGxvY2FsLnBheWxvYWQuaGlzdG9yeS5maW5kKChyZWNvcmQ6IHsgaWQ6IHN0cmluZyB9KSA9PiByZWNvcmQuaWQgPT09IFwic3RhbmRhcmQ6c291cmNlLWE6bW92aWUtMVwiKT8ucGxheWJhY2tQb3NpdGlvbjtcbiAgfSkudG9CZSg0MCk7XG4gIGF3YWl0IGV4cGVjdChzdGFsZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cInBlbmRpbmdcIl0nKSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgc3RhbGUuY2xvY2suZmFzdEZvcndhcmQoNjBfMDAwKTtcbiAgYXdhaXQgZXhwZWN0KHN0YWxlLmxvY2F0b3IoJ1tkYXRhLXN5bmMtc3RhdHVzPVwib2ZmbGluZVwiXScpKS50b0JlVmlzaWJsZSgpO1xuXG4gIHNlcnZlci51bmF2YWlsYWJsZSA9IGZhbHNlO1xuICBhd2FpdCBzdGFsZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIumHjeivleWQjOatpVwiIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChzdGFsZS5sb2NhdG9yKCdbZGF0YS1zeW5jLXN0YXR1cz1cImNvbmZsaWN0XCJdJykpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHN0YWxlLmNsb2NrLmZhc3RGb3J3YXJkKDQwMCk7XG4gIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHNlcnZlci5kb2N1bWVudHMubGlicmFyeS52ZXJzaW9uKS50b0JlKDIpO1xuICBhd2FpdCBleHBlY3Qoc3RhbGUubG9jYXRvcignW2RhdGEtc3luYy1zdGF0dXM9XCJzeW5jZWRcIl0nKSkudG9CZVZpc2libGUoKTtcblxuICBjb25zdCBmaW5hbCA9IHN5bmNlZExpYnJhcnkoc2VydmVyKTtcbiAgZXhwZWN0KHNlcnZlci5jb25mbGljdHMpLnRvQmUoMSk7XG4gIGV4cGVjdChmaW5hbC5oaXN0b3J5KS50b0VxdWFsKFtcbiAgICBleHBlY3Qub2JqZWN0Q29udGFpbmluZyh7IGlkOiBcInByZW1pdW06cHJlbWl1bS1hOnByZW1pdW0tMVwiLCBtb2RlOiBcInByZW1pdW1cIiB9KSxcbiAgXSk7XG4gIGV4cGVjdChmaW5hbC50b21ic3RvbmVzKS50b0VxdWFsKGV4cGVjdC5hcnJheUNvbnRhaW5pbmcoW1xuICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHsgY29sbGVjdGlvbjogXCJoaXN0b3J5XCIsIGlkOiBcInN0YW5kYXJkOnNvdXJjZS1hOm1vdmllLTFcIiB9KSxcbiAgXSkpO1xuICBhd2FpdCBmaXJzdENvbnRleHQuY2xvc2UoKTtcbiAgYXdhaXQgc2Vjb25kQ29udGV4dC5jbG9zZSgpO1xufSk7XG5cbnRlc3QoXCJjb250ZW50OiBzZWFyY2ggc3RyZWFtcyByZXN1bHRzLCBuYXZpZ2F0ZXMgdG8gZGV0YWlsLCBhbmQgcGVyc2lzdHMgZmF2b3JpdGVzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBwYWdlRXJyb3JzID0gY2FwdHVyZVBhZ2VFcnJvcnMocGFnZSk7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tDb250ZW50V29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuekuuS+i+eUteW9sVwiIH0pKS50b0JlVmlzaWJsZSgpO1xuXG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaQnOe0ouinhumikeWGheWuuVwiKS5maWxsKFwi5rWL6K+VXCIpO1xuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pCc57SiXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIua3ZpZGVvLXNlYXJjaC1wcm9ncmVzc1tyb2xlPXN0YXR1c11cIikpLnRvQ29udGFpblRleHQoXCLmraPlnKjmkJzntKJcIik7XG4gIHdvcmtlci5yZWxlYXNlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIua1i+ivleeUteW9sVwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLmnI3liqHnq68gRnJlZe+8muacgOWkmiAxMiDkuKrmupDjgIE1MDAg5p2h57uT5p6c44CCXCIpKS50b0JlVmlzaWJsZSgpO1xuICBleHBlY3Qod29ya2VyLnNlYXJjaGVzKS50b0VxdWFsKFt7IHF1ZXJ5OiBcIua1i+ivlVwiLCBzb3VyY2VzOiBbZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoeyBpZDogXCJzb3VyY2UtYVwiIH0pXSwgcGFnZTogMSB9XSk7XG5cbiAgY29uc3QgZGV0YWlsID0gcGFnZS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogXCLmn6XnnIsg5rWL6K+V55S15b2xXCIgfSk7XG4gIGF3YWl0IGV4cGVjdChkZXRhaWwpLnRvSGF2ZUF0dHJpYnV0ZShcImhyZWZcIiwgL1xcL3BsYXllclxcPy4qaWQ9bW92aWUtMS4qc291cmNlPXNvdXJjZS1hLyk7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmlLbol48g5rWL6K+V55S15b2xXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlj5bmtojmlLbol48g5rWL6K+V55S15b2xXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcInN0YXR1c1wiKS5maWx0ZXIoeyBoYXNUZXh0OiBcIuW3suaUtuiXj1wiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIuL2Zhdm9yaXRlcy9cIik7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImhlYWRpbmdcIiwgeyBuYW1lOiBcIuaIkeeahOaUtuiXj1wiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLmtYvor5XnlLXlvbFcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWPlua2iOaUtuiXjyDmtYvor5XnlLXlvbFcIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLmmoLml6DmlLbol49cIiwgeyBleGFjdDogdHJ1ZSB9KSkudG9CZVZpc2libGUoKTtcblxuICBmb3IgKGNvbnN0IHdpZHRoIG9mIFszMjAsIDc2OCwgMTAyNCwgMTQ0MF0pIHtcbiAgICBhd2FpdCBwYWdlLnNldFZpZXdwb3J0U2l6ZSh7IHdpZHRoLCBoZWlnaHQ6IDkwMCB9KTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBwYWdlLmV2YWx1YXRlKCgpID0+IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zY3JvbGxXaWR0aCA8PSB3aW5kb3cuaW5uZXJXaWR0aCkpLnRvQmUodHJ1ZSk7XG4gIH1cbiAgZXhwZWN0KHBhZ2VFcnJvcnMpLnRvRXF1YWwoW10pO1xufSk7XG5cbnRlc3QoXCJjb250ZW50OiBzZWFyY2ggcmVuZGVycyBkZXRlcm1pbmlzdGljIGVtcHR5IGFuZCBlcnJvciBzdGF0ZXNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tDb250ZW50V29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgd29ya2VyLnNldE1vZGUoXCJlbXB0eVwiKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9cIik7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaQnOe0ouinhumikeWGheWuuVwiKS5maWxsKFwi5LiN5a2Y5ZyoXCIpO1xuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pCc57SiXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gIHdvcmtlci5yZWxlYXNlKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoXCIuY29udGVudC1tZXNzYWdlW3JvbGU9c3RhdHVzXVwiKSkudG9IYXZlVGV4dChcIuayoeacieaJvuWIsOWMuemFjee7k+aenO+8jOivt+WwneivleWFtuS7luWFs+mUruivjeOAglwiKTtcblxuICB3b3JrZXIuc2V0TW9kZShcImVycm9yXCIpO1xuICBhd2FpdCBwYWdlLmdldEJ5TGFiZWwoXCLmkJzntKLop4bpopHlhoXlrrlcIikuZmlsbChcIumUmeivr1wiKTtcbiAgYXdhaXQgcGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuaQnOe0olwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiLmNvbnRlbnQtbWVzc2FnZVtyb2xlPWFsZXJ0XVwiKSkudG9Db250YWluVGV4dChcIlNlYXJjaCB1bmF2YWlsYWJsZVwiKTtcbn0pO1xuXG50ZXN0KFwicHJlbWl1bTogc2VydmVyIGF1dGhvcml6YXRpb24gdW5sb2NrcyBjb250ZW50LCBmYXZvcml0ZXMsIGFuZCBzeW5jZWQgc291cmNlIHNldHRpbmdzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBwYWdlRXJyb3JzID0gY2FwdHVyZVBhZ2VFcnJvcnMocGFnZSk7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tQcmVtaXVtV29ya2VyKHBhZ2UuY29udGV4dCgpKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wcmVtaXVtL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6Kej6ZSBIFByZW1pdW1cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgcGFnZS5nZXRCeUxhYmVsKFwiUHJlbWl1bSDlr4bnoIFcIikuZmlsbChcInByZW1pdW0tcGFzc3dvcmRcIik7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLop6PplIFcIiB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJQcmVtaXVtIOWGheWuuVwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVRleHQoXCLmnI3liqHnq68gUGFpZCDCtyDmnIDlpJogMzIg5Liq5rqQIMK3IDIwMDAg5p2hXCIpKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLpq5jnuqfnlLXlvbFcIiB9KSkudG9CZVZpc2libGUoKTtcbiAgZXhwZWN0KHdvcmtlci5wcmVtaXVtUGFzc3dvcmRzKS50b0VxdWFsKFt7IHR5cGU6IFwicHJlbWl1bVwiLCBwYXNzd29yZDogXCJwcmVtaXVtLXBhc3N3b3JkXCIgfV0pO1xuXG4gIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLmlLbol48g6auY57qn55S15b2xXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwic3RhdHVzXCIpLmZpbHRlcih7IGhhc1RleHQ6IFwi5bey5pS26JePXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHBhZ2UuZ290byhcIi4vcHJlbWl1bS9mYXZvcml0ZXMvXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCJQcmVtaXVtIOaUtuiXj1wiIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLpq5jnuqfnlLXlvbFcIiB9KSkudG9CZVZpc2libGUoKTtcblxuICBhd2FpdCBwYWdlLmdvdG8oXCIuL3ByZW1pdW0vc2V0dGluZ3MvXCIpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJoZWFkaW5nXCIsIHsgbmFtZTogXCLpq5jnuqfmqKHlvI/orr7nva5cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgY29uc3QgcHJlbWl1bVNvdXJjZXMgPSBwYWdlLmxvY2F0b3IoJ1tkYXRhLXNldHRpbmdzLXNlY3Rpb249XCJwcmVtaXVtLXNvdXJjZXNcIl0nKTtcbiAgYXdhaXQgZXhwZWN0KHByZW1pdW1Tb3VyY2VzLmdldEJ5VGV4dChcIumrmOe6p+a6kFwiLCB7IGV4YWN0OiB0cnVlIH0pKS50b0JlVmlzaWJsZSgpO1xuICBhd2FpdCBwcmVtaXVtU291cmNlcy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua3u+WKoOa6kFwiIH0pLmNsaWNrKCk7XG4gIGNvbnN0IHNvdXJjZURpYWxvZyA9IHBhZ2UuZ2V0QnlSb2xlKFwiZGlhbG9nXCIsIHsgbmFtZTogXCLmt7vliqAgUHJlbWl1bSDop4bpopHmupBcIiB9KTtcbiAgYXdhaXQgc291cmNlRGlhbG9nLmdldEJ5TGFiZWwoXCLmupDlkI3np7BcIikuZmlsbChcIuWkh+eUqOmrmOe6p+a6kFwiKTtcbiAgYXdhaXQgc291cmNlRGlhbG9nLmdldEJ5TGFiZWwoXCLmjqXlj6PlnLDlnYBcIikuZmlsbChcImh0dHBzOi8vYmFja3VwLmV4YW1wbGVcIik7XG4gIGF3YWl0IHNvdXJjZURpYWxvZy5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIua3u+WKoFwiLCBleGFjdDogdHJ1ZSB9KS5jbGljaygpO1xuICBhd2FpdCBleHBlY3QocHJlbWl1bVNvdXJjZXMuZ2V0QnlUZXh0KFwi5aSH55So6auY57qn5rqQXCIsIHsgZXhhY3Q6IHRydWUgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGZvciAoY29uc3Qgd2lkdGggb2YgWzMyMCwgNzY4LCAxMDI0LCAxNDQwXSkge1xuICAgIGF3YWl0IHBhZ2Uuc2V0Vmlld3BvcnRTaXplKHsgd2lkdGgsIGhlaWdodDogOTAwIH0pO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IHBhZ2UuZXZhbHVhdGUoKCkgPT4gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnNjcm9sbFdpZHRoIDw9IHdpbmRvdy5pbm5lcldpZHRoKSkudG9CZSh0cnVlKTtcbiAgfVxuICBleHBlY3QocGFnZUVycm9ycy5maWx0ZXIoKG1lc3NhZ2UpID0+ICFtZXNzYWdlLmluY2x1ZGVzKFwic3RhdHVzIG9mIDQwM1wiKSkpLnRvRXF1YWwoW10pO1xufSk7XG5cbnRlc3QoXCJwcmVtaXVtOiBzZWFyY2ggY2FuY2VsbGF0aW9uLCByZXNvbHV0aW9uIHByb2JpbmcsIGFuZCBleHBpcmVkIGF1dGhvcml6YXRpb24gc3RheSB2aXNpYmxlXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICBjb25zdCBwYWdlRXJyb3JzID0gY2FwdHVyZVBhZ2VFcnJvcnMocGFnZSk7XG4gIGNvbnN0IHdvcmtlciA9IGF3YWl0IG1vY2tQcmVtaXVtV29ya2VyKHBhZ2UuY29udGV4dCgpLCB0cnVlKTtcbiAgYXdhaXQgcGFnZS5nb3RvKFwiLi9wcmVtaXVtL1wiKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6auY57qn55S15b2xXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG5cbiAgd29ya2VyLnJlc2V0U2VhcmNoKCk7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlMYWJlbChcIuaQnOe0oiBQcmVtaXVtIOWGheWuuVwiKS5maWxsKFwi5rWL6K+VXCIpO1xuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5pCc57SiXCIsIGV4YWN0OiB0cnVlIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Y+W5raIXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gIGF3YWl0IHBhZ2UuZ2V0QnlSb2xlKFwiYnV0dG9uXCIsIHsgbmFtZTogXCLlj5bmtohcIiB9KS5jbGljaygpO1xuICB3b3JrZXIucmVsZWFzZVNlYXJjaCgpO1xuICBhd2FpdCBleHBlY3QocGFnZS5nZXRCeVJvbGUoXCJidXR0b25cIiwgeyBuYW1lOiBcIuWPlua2iFwiIH0pKS50b0hhdmVDb3VudCgwKTtcblxuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5o6i5rWL5riF5pmw5bqmIOmrmOe6p+eUteW9sVwiIH0pLmNsaWNrKCk7XG4gIGF3YWl0IGV4cGVjdChwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5o6i5rWL5riF5pmw5bqmIOmrmOe6p+eUteW9sVwiIH0pKS50b0hhdmVUZXh0KFwiMTA4MFBcIik7XG4gIGV4cGVjdCh3b3JrZXIucHJvYmVzKS50b0VxdWFsKFt7IHZpZGVvczogW3sgaWQ6IFwicHJlbWl1bS0xXCIsIHNvdXJjZTogXCJwcmVtaXVtLWFcIiB9XSwgc291cmNlQ29uZmlnczogW2V4cGVjdC5vYmplY3RDb250YWluaW5nKHsgaWQ6IFwicHJlbWl1bS1hXCIgfSldIH1dKTtcblxuICB3b3JrZXIuZXhwaXJlUHJlbWl1bSgpO1xuICBhd2FpdCBwYWdlLmdldEJ5Um9sZShcImJ1dHRvblwiLCB7IG5hbWU6IFwi5Ymn5oOFXCIgfSkuY2xpY2soKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlSb2xlKFwiaGVhZGluZ1wiLCB7IG5hbWU6IFwi6Kej6ZSBIFByZW1pdW1cIiB9KSkudG9CZVZpc2libGUoKTtcbiAgYXdhaXQgZXhwZWN0KHBhZ2UuZ2V0QnlUZXh0KFwiUHJlbWl1bSDmjojmnYPlt7LlpLHmlYjvvIzor7fph43mlrDop6PplIHjgIJcIikpLnRvQmVWaXNpYmxlKCk7XG4gIGV4cGVjdChwYWdlRXJyb3JzLmZpbHRlcigobWVzc2FnZSkgPT4gIW1lc3NhZ2UuaW5jbHVkZXMoXCJzdGF0dXMgb2YgNDAzXCIpKSkudG9FcXVhbChbXSk7XG59KTtcbiJdLCJtYXBwaW5ncyI6IkFBQUEsU0FBU0EsTUFBTSxFQUFFQyxJQUFJLFFBQW9ELGtCQUFrQjtBQUUzRkEsSUFBSSxDQUFDQyxHQUFHLENBQUM7RUFBRUMsTUFBTSxFQUFFLE9BQU87RUFBRUMsVUFBVSxFQUFFO0FBQWMsQ0FBQyxDQUFDO0FBRXhELE1BQU1DLFlBQVksR0FBRztFQUNuQkMsU0FBUyxFQUFFLFNBQVM7RUFDcEJDLFNBQVMsRUFBRSxTQUFTO0VBQ3BCQyxRQUFRLEVBQUUsT0FBTztFQUNqQkMsSUFBSSxFQUFFLGVBQWU7RUFDckJDLElBQUksRUFBRSxhQUFhO0VBQ25CQyxpQkFBaUIsRUFBRSxFQUFFO0VBQ3JCQyxJQUFJLEVBQUU7QUFDUixDQUFDO0FBRUQsTUFBTUMsYUFBYSxHQUFHO0VBQ3BCQyxPQUFPLEVBQUU7SUFBRUMsTUFBTSxFQUFFLE9BQU87SUFBRUMsS0FBSyxFQUFFLE9BQU87SUFBRUMsV0FBVyxFQUFFO0VBQUUsQ0FBQztFQUM1REMsSUFBSSxFQUFFO0lBQUVULElBQUksRUFBRSxVQUFVO0lBQUVVLEtBQUssRUFBRSxVQUFVO0lBQUVDLFdBQVcsRUFBRSxlQUFlO0lBQUVDLE9BQU8sRUFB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