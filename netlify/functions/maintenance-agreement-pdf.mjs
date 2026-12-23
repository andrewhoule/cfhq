import { Buffer } from "node:buffer";
import PDFDocument from "pdfkit";
import { readCompletedAgreement } from "./_shared/maintenance-agreements-store.mjs";

const date = value => new Date(value).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
const signed = value => new Date(value).toLocaleString("en-US", {
  dateStyle: "medium", timeStyle: "long", timeZone: "UTC",
});

export async function renderAgreementPdf(agreement) {
  const title = agreement.title || "Maintenance Agreement";
  const doc = new PDFDocument({ size: "LETTER", margin: 54, font: null, info: { Title: title } });
  const chunks = [];
  const output = new Promise((resolve, reject) => {
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const weight of [400, 700]) {
    for (const variant of ["", "-italic"]) {
      doc.registerFont(`${weight}${variant}`, `src/admin/fonts/nunito-sans-latin-${weight}${variant || "-normal"}.woff`);
    }
  }
  doc.image("src/admin/img/email-logo.png", 54, 48, { width: 110 });
  doc.fillColor("#26343d").font("700").fontSize(19).text(title, 54, 128);
  doc.moveDown(0.6).font("400").fontSize(11)
    .text(`Between ${agreement.clientName} and Craft and Function`)
    .text(`Effective ${date(agreement.startDate)} – ${date(agreement.endDate)}`).moveDown();

  function block(node, indent = 0, prefix = "") {
    const children = node.content || [];
    if (node.type === "orderedList" || node.type === "bulletList") {
      children.forEach((item, index) => block(item, indent + 16, node.type === "bulletList" ? "•  " : `${index + 1}.  `));
    } else if (node.type === "doc" || node.type === "listItem") {
      children.forEach((child, index) => block(child, indent, index ? "" : prefix));
    } else {
      const heading = node.type === "heading";
      if (doc.y + (heading ? 54 : 18) > doc.page.height - 54) doc.addPage();
      doc.fontSize(heading ? 14 : 11);
      doc.x = 54 + indent;
      children.forEach((part, index) => {
        const marks = part.marks?.map(mark => mark.type) || [];
        const weight = heading || marks.includes("bold") ? "700" : "400";
        doc.font(weight + (marks.includes("italic") ? "-italic" : ""));
        const text = part.type === "hardBreak" ? "\n" : part.text;
        doc.text((index ? "" : prefix) + text, { continued: index < children.length - 1, lineGap: 2 });
      });
      doc.moveDown(indent ? 0.25 : 0.6);
    }
  }
  block(agreement.termsContent);
  if (doc.y + 150 > doc.page.height - 54) doc.addPage();
  doc.x = 54;
  doc.moveDown().font("700").fontSize(14).text("Signatures");
  for (const [role, name, time] of [
    ["Craft and Function", agreement.providerSignature, agreement.providerSignedAt],
    [agreement.organization || "Client", agreement.signature, agreement.clientSignedAt],
  ]) {
    doc.moveDown(0.7).font("700-italic").fontSize(13).text(name);
    doc.font("400").fontSize(10).text(`${role} · Signed ${signed(time || agreement.signedAt)}`);
  }
  doc.end();
  return output;
}

export default async request => {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  try {
    const token = new URL(request.url).searchParams.get("token") || "";
    const agreement = await readCompletedAgreement(token);
    if (!agreement) return new Response("This agreement link is unavailable.", { status: 404, headers });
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
