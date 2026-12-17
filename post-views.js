(() => {
  "use strict";

  const installed = Symbol.for("x-post-views:installed");
  if (window[installed]) return;
  window[installed] = true;

  const articleSelector = 'article[data-testid="tweet"]';
  const marker = "data-x-post-views";
  const slotMarker = "data-x-post-views-slot";
  const replySelector = '[data-testid="reply"], [data-engagement-action="reply"]';
  const likeSelector = '[data-testid="like"], [data-testid="unlike"], [data-engagement-action="like"]';
  const postIdPattern = /^\d{1,22}$/;
  const xHosts = new Set(["x.com", "api.x.com", "twitter.com", "api.twitter.com"]);
  const counts = new Map();
  const maxCounts = 3000;
  const maxResponseLength = 8_000_000;
  let frame;
  let formatters;

  function resolveUrl(value) {
    try {
      const url = new URL(value, location.origin);
      return url.protocol === "https:" && xHosts.has(url.hostname) ? url : null;
    } catch {
      return null;
    }
  }

  function isPostResponse(value) {
    if (!value) return false;
    const url = resolveUrl(value);
    return url !== null && /^\/(?:i\/api\/)?(?:graphql|2\/timeline|1\.1\/statuses)\//.test(url.pathname);
  }

  function toCount(value) {
    if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }

  function rememberCounts(payload) {
    const pending = [payload];
    let changed = false;
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;

      const id = node.rest_id ?? node.id_str ?? node.legacy?.id_str;
      if (typeof id === "string" && postIdPattern.test(id) && (!node.__typename || node.__typename === "Tweet")) {
        const value = node.views?.count ?? node.view_count_info?.count ?? node.ext_views?.count ??
          node.legacy?.ext_views?.count ?? node.views_count ?? node.view_count;
        const count = toCount(value);
        if (count !== null && counts.get(id) !== count) {
          counts.delete(id);
          counts.set(id, count);
          if (counts.size > maxCounts) counts.delete(counts.keys().next().value);
          changed = true;
        }
      }

      for (const child of Object.values(node)) {
        if (child && typeof child === "object") pending.push(child);
      }
    }
    if (changed) scheduleRender();
  }

  function readResponseText(body) {
    if (typeof body === "string" && body.length <= maxResponseLength) {
      rememberCounts(JSON.parse(body));
    }
  }

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const request = Reflect.apply(originalFetch, this, args);
    request.then(async response => {
      if (!response.ok || !isPostResponse(response.url)) return;
      if (Number(response.headers.get("content-length")) > maxResponseLength) return;
      readResponseText(await response.clone().text());
    }).catch(() => {});
    return request;
  };

  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    const read = () => {
      if (this.status < 200 || this.status >= 300 || !isPostResponse(this.responseURL)) return;
      try {
        if (this.responseType === "json") rememberCounts(this.response);
        else if (this.responseType === "" || this.responseType === "text") readResponseText(this.responseText);
      } catch {
        // The page still receives its original response if it is not valid JSON.
      }
    };
    this.addEventListener("loadend", read, { once: true });
    try {
      return Reflect.apply(originalSend, this, args);
    } catch (error) {
      this.removeEventListener("loadend", read);
      throw error;
    }
  };

  function ownedElements(article, selector) {
    return [...article.querySelectorAll(selector)].filter(element => element.closest("article") === article);
  }

  function readStatusLink(link) {
    const path = resolveUrl(link?.getAttribute("href") ?? "")?.pathname;
    return path?.match(/^\/(?:[\w]+|i\/web)\/status\/(\d{1,22})(?:\/(analytics))?\/?$/i) ?? null;
  }

  function findActionBar(article) {
    for (const reply of ownedElements(article, replySelector)) {
      const group = reply.closest('[role="group"]');
      if (group && group.closest("article") === article) return group;
      if (reply.parentElement?.querySelector(likeSelector)) return reply.parentElement;
    }
    return ownedElements(article, '[role="group"]').find(group => group.querySelector(likeSelector));
  }

  function findPostId(article, bar) {
    const times = ownedElements(article, 'a[href*="/status/"]:has(time)');
    const headerTime = times.find(link => link.closest('[data-testid="User-Name"]'));
    const analytics = [...bar.querySelectorAll('a[href*="/analytics"]')].find(link => readStatusLink(link)?.[2]);
    const possibleLinks = [headerTime, article.previousElementSibling, analytics, ...times];
    for (const link of possibleLinks) {
      if (!link?.matches('a[href*="/status/"]')) continue;
      const quote = link.parentElement?.closest('[role="link"]');
      if (quote && quote !== article && article.contains(quote)) continue;
      const match = readStatusLink(link);
      if (match) return match[1];
    }
    return null;
  }

  function localeFormatters() {
    const lang = document.documentElement?.lang || navigator.language;
    if (formatters?.lang === lang) return formatters;
    let locale;
    try {
      [locale] = Intl.getCanonicalLocales(lang);
    } catch {
      locale = "en";
    }
    const language = locale?.split("-")[0];
    const traditionalChinese = /^zh-(?:Hant\b|TW\b|HK\b|MO\b)/i.test(locale);
    const label = {
      zh: traditionalChinese ? count => `${count} 次瀏覽` : count => `${count} 次浏览`,
      ja: count => `${count} 件の表示`,
      ko: count => `조회수 ${count}회`
    }[language] ?? (count => `${count} ${count === "1" ? "view" : "views"}`);
    formatters = {
      lang,
      label,
      full: new Intl.NumberFormat(locale),
      compact: new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 })
    };
    return formatters;
  }

  function readViewLabel(value) {
    if (!value) return null;
    const text = value.normalize("NFKC");
    const result = /(?<![\p{L}\p{N}.,])(?:(\d+(?:[.,]\d+)?\s*[KMBT万萬亿億])|(\d+(?:[., ]\d{3})*))\s*(?:次\s*)?(?:views?|impressions?|浏览(?:量|次数)?|瀏覽(?:量|次數)?|观看(?:次数)?|觀看(?:次數)?|查看次数|曝光(?:量)?|件の表示|조회(?:수)?)(?![a-z])/iu.exec(text);
    if (!result) return null;
    if (result[1]) return { abbreviated: result[1] };
    const count = toCount(result[2].replace(/[., ]/g, ""));
    return count === null ? null : { count };
  }

  function nativeViews(article, id) {
    let label = null;
    for (const link of ownedElements(article, 'a[href*="/analytics"]')) {
      const match = readStatusLink(link);
      if (!match?.[2] || match[1] !== id) continue;
      if (/\p{N}/u.test(link.innerText) && link.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) {
        return { visible: true };
      }
      label ??= readViewLabel(link.getAttribute("aria-label")) ?? readViewLabel(link.innerText);
    }
    return { label };
  }

  function makeIndicator() {
    const indicator = document.createElement("span");
    indicator.setAttribute(marker, "");
    indicator.setAttribute("role", "img");
    Object.assign(indicator.style, {
      display: "inline-flex",
      alignItems: "center",
      gap: "0.25em",
      fontSize: "0.8125rem",
      lineHeight: "1.25",
      whiteSpace: "nowrap",
      fontVariantNumeric: "tabular-nums"
    });

    const chart = document.createElement("span");
    chart.setAttribute("aria-hidden", "true");
    Object.assign(chart.style, {
      display: "inline-flex", alignItems: "flex-end", justifyContent: "center",
      gap: "2px", width: "1em", height: "0.85em"
    });
    for (const height of ["45%", "100%", "70%"]) {
      const bar = document.createElement("span");
      Object.assign(bar.style, { width: "2px", height, borderRadius: "1px", backgroundColor: "currentColor" });
      chart.append(bar);
    }

    const text = document.createElement("span");
    text.setAttribute("aria-hidden", "true");
    indicator.append(chart, text);
    return indicator;
  }

  function renderArticle(article) {
    const bar = findActionBar(article);
    const existingSlot = ownedElements(article, `[${slotMarker}]`)[0];
    const id = bar && findPostId(article, bar);
    if (!id) {
      existingSlot?.remove();
      return;
    }

    const native = nativeViews(article, id);
    const responseCount = counts.get(id);
    const view = responseCount !== undefined ? { count: responseCount } :
      native.label ?? readViewLabel(bar.getAttribute("aria-label"));
    if (native.visible || !view) {
      existingSlot?.remove();
      return;
    }

    const { compact, full, label } = localeFormatters();
    const slot = existingSlot ?? document.createElement("span");
    const target = slot.firstElementChild ?? makeIndicator();
    if (!existingSlot) {
      slot.setAttribute(slotMarker, "");
      Object.assign(slot.style, { display: "inline-flex", alignItems: "center" });
      slot.append(target);
    }
    const text = view.abbreviated ?? compact.format(view.count);
    const title = label(view.abbreviated ?? full.format(view.count));
    if (target.lastElementChild.textContent !== text) target.lastElementChild.textContent = text;
    if (target.title !== title) {
      target.title = title;
      target.setAttribute("aria-label", title);
    }
    const replyIcon = bar.querySelector(replySelector)?.querySelector("svg");
    const color = replyIcon ? getComputedStyle(replyIcon).color : "#71767b";
    if (target.style.color !== color) target.style.color = color;

    const likeSlot = [...bar.children].find(child => child.matches(likeSelector) || child.querySelector(likeSelector));
    if (likeSlot) {
      const flex = getComputedStyle(likeSlot).flex;
      if (slot.style.flex !== flex) slot.style.flex = flex;
      if (slot.previousElementSibling !== likeSlot || slot.parentElement !== bar) likeSlot.after(slot);
    } else if (slot.parentElement !== bar) {
      bar.append(slot);
    }
  }

  function scheduleRender() {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      for (const article of document.querySelectorAll(articleSelector)) renderArticle(article);
    });
  }

  function needsRender(record) {
    if (record.type === "attributes" && record.attributeName === "lang") return true;
    if (record.target instanceof Element && record.target.closest(articleSelector)) {
      if (record.target.closest(`[${slotMarker}]`)) return false;
      if (record.type === "attributes") return true;
      return [...record.addedNodes, ...record.removedNodes].some(node =>
        !(node instanceof Element && node.hasAttribute(slotMarker)));
    }
    return [...record.addedNodes].some(node =>
      node instanceof Element && (node.matches(articleSelector) || node.querySelector(articleSelector)));
  }

  const observer = new MutationObserver(records => {
    if (records.some(needsRender)) scheduleRender();
  });
  observer.observe(document, {
    subtree: true, childList: true, attributes: true, attributeFilter: ["href", "aria-label", "hidden", "lang"]
  });
  scheduleRender();
})();
