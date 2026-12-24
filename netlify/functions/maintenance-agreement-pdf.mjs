import { readFile } from "node:fs/promises";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { populateAgreementDocument } from "../../src/admin/js/agreement-document.js";
import { requireAdmin } from "./_shared/admin-auth.js";
import { agreementIdPattern, readAgreement, readCompletedAgreement } from "./_shared/maintenance-agreements-store.mjs";

// Embed trusted assets so the renderer never needs a site URL, login cookie or network access.
async function documentTemplate() {
  const [article, styles, print, logo] = await Promise.all([
    readFile("src/admin/maintenance-agreements/_document.njk", "utf8"),
    readFile("src/admin/styles/agreement-document.css", "utf8"),
    readFile("src/admin/styles/agreement-pdf.css", "utf8"),
    readFile("src/admin/img/admin-logo.svg", "base64"),
  ]);
  let css = styles + print;
  for (const [, path] of css.matchAll(/url\(['"](\/[^'"]+\.woff2)['"]\)/g)) {
    css = css.replace(path, "data:font/woff2;base64," + await readFile("src" + path, "base64"));
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:">
    <style>${css}</style></head><body>${article.replace("/admin/img/admin-logo.svg", "data:image/svg+xml;base64," + logo)}</body></html>`;
}

export async function renderAgreementPdf(agreement) {
  const html = await documentTemplate();
  const browser = await puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: "shell",
  });
  try {
    const page = await browser.newPage();
    await page.emulateMediaType("print");
    await page.setContent(html);
    await page.evaluate(populateAgreementDocument, agreement);
    await page.evaluate(async title => {
      document.title = title;
      await document.images[0].decode();
      await document.fonts.ready;
      if ([...document.fonts].some(font => font.status === "error")) throw new Error("Font load failed");
    }, agreement.title || "Maintenance Agreement");
    return await page.pdf({ preferCSSPageSize: true, displayHeaderFooter: false, printBackground: true });
  } finally {
    await browser.close();
  }
}

export default async request => {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  try {
    const params = new URL(request.url).searchParams;
    let agreement;
    if (params.has("id")) {
      const authError = await requireAdmin(request, { checkOrigin: false });
      if (authError) return authError;
      const id = params.get("id");
      if (agreementIdPattern.test(id)) agreement = await readAgreement(id);
    } else {
      agreement = await readCompletedAgreement(params.get("token") || "");
    }
    if (agreement?.deliveryStatus !== "signed" || !agreement.signedAt || !agreement.signature || !agreement.providerSignature) {
      return new Response("This agreement link is unavailable.", { status: 404, headers });
    }
    const filename = (agreement.title || "Maintenance Agreement").replace(/[^a-z0-9_-]+/gi, "-");
    return new Response(await renderAgreementPdf(agreement), { headers: {
      ...headers, "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}-signed.pdf"`,
    } });
  } catch (error) {
    console.error("Unable to download agreement.", error.name);
    return new Response("Unable to download the agreement. Please try again.", { status: 500, headers });
  }
};
