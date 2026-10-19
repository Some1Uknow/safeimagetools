function decodeXml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

export function parseXmlSitemap(xml) {
  const urls = [];
  const regex = /<loc>\s*([^<]+?)\s*<\/loc>/gi;
  let match;
  while ((match = regex.exec(xml)) !== null) urls.push(decodeXml(match[1].trim()));
  if (!urls.length) throw new Error("XML sitemap did not contain any <loc> URLs.");
  return urls;
}

export function parseTextSitemap(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

function duplicates(values) {
  const seen = new Set();
  const repeated = new Set();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return [...repeated];
}

export function compareSitemapInventories(xmlUrls, textUrls, siteOrigin) {
  const xmlSet = new Set(xmlUrls);
  const textSet = new Set(textUrls);
  const onlyXml = xmlUrls.filter((url) => !textSet.has(url));
  const onlyText = textUrls.filter((url) => !xmlSet.has(url));
  const duplicateXml = duplicates(xmlUrls);
  const duplicateText = duplicates(textUrls);
  const wrongOrigin = [...new Set([...xmlUrls, ...textUrls])].filter((url) => {
    try {
      return new URL(url).origin !== siteOrigin;
    } catch {
      return true;
    }
  });

  return {
    xmlCount: xmlUrls.length,
    textCount: textUrls.length,
    inventoriesMatch:
      onlyXml.length === 0 &&
      onlyText.length === 0 &&
      duplicateXml.length === 0 &&
      duplicateText.length === 0,
    onlyXml,
    onlyText,
    duplicateXml,
    duplicateText,
    wrongOrigin,
  };
}

async function fetchText(fetchImpl, url) {
  const response = await fetchImpl(url, {
    headers: { "user-agent": "safeimagetools-seo-control-room/1.0" },
  });
  const text = await response.text();
  return {
    url,
    status: response.status,
    ok: response.ok,
    contentType: response.headers.get("content-type") || "",
    text,
  };
}

export async function checkLiveSiteHealth({
  siteOrigin,
  fetchImpl = fetch,
}) {
  const [robots, xml, text] = await Promise.all([
    fetchText(fetchImpl, `${siteOrigin}/robots.txt`),
    fetchText(fetchImpl, `${siteOrigin}/sitemap.xml`),
    fetchText(fetchImpl, `${siteOrigin}/sitemap.txt`),
  ]);

  const errors = [];
  for (const result of [robots, xml, text]) {
    if (!result.ok) errors.push(`${result.url} returned HTTP ${result.status}`);
  }

  let xmlUrls = [];
  let textUrls = [];
  let comparison = null;

  if (xml.ok) {
    try {
      xmlUrls = parseXmlSitemap(xml.text);
    } catch (error) {
      errors.push(error.message);
    }
  }

  if (text.ok) textUrls = parseTextSitemap(text.text);

  if (xml.ok && text.ok && xmlUrls.length) {
    comparison = compareSitemapInventories(xmlUrls, textUrls, siteOrigin);
  }

  const expectedSitemap = `${siteOrigin}/sitemap.xml`;
  const robotsMentionsSitemap = robots.ok && robots.text.includes(expectedSitemap);

  return {
    robots: {
      status: robots.status,
      ok: robots.ok,
      mentionsSitemap: robotsMentionsSitemap,
    },
    sitemapXml: {
      status: xml.status,
      ok: xml.ok,
      contentType: xml.contentType,
      urls: xmlUrls,
    },
    sitemapText: {
      status: text.status,
      ok: text.ok,
      contentType: text.contentType,
      urls: textUrls,
    },
    comparison,
    errors,
  };
}

export async function getGscSitemapState(client) {
  try {
    const payload = await client.listSitemaps();
    return {
      ok: true,
      sitemaps: (payload.sitemap || []).map((sitemap) => ({
        path: sitemap.path || null,
        lastSubmitted: sitemap.lastSubmitted || null,
        lastDownloaded: sitemap.lastDownloaded || null,
        isPending: Boolean(sitemap.isPending),
        isSitemapsIndex: Boolean(sitemap.isSitemapsIndex),
        errors: Number(sitemap.errors || 0),
        warnings: Number(sitemap.warnings || 0),
        contents: sitemap.contents || [],
      })),
      error: null,
    };
  } catch (error) {
    return { ok: false, sitemaps: [], error: error.message };
  }
}
