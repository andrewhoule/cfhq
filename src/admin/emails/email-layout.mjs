import { readFileSync } from "node:fs";
import { usesLocalMailHog } from "../../../netlify/functions/_shared/email-delivery.mjs";

const logoId = "logo@craftandfunction.com";

export const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

export function brandedEmail(content, width = 600) {
  // Inline the fallback for email clients that ignore CSS custom properties.
  const khaki = "#f1ece6";
  // MailHog displays nested multipart/related messages as raw MIME.
  const local = usesLocalMailHog();
  const logoSrc = local ? "http://localhost:8890/admin/img/email-logo.png" : `cid:${logoId}`;
  return {
    InlinedAttachments: local ? undefined : [{
      ContentType: "image/png",
      Filename: "craft-and-function.png",
      ContentID: logoId,
      Base64Content: readFileSync("src/admin/img/email-logo.png", "base64"),
    }],
    HTMLPart: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    :root { --color--khaki: ${khaki}; }
    @media (max-width: 520px) { .email-body { padding: 20px !important; } }
  </style>
</head>
<body bgcolor="${khaki}" style="margin:0;padding:0;background-color:${khaki};background-color:var(--color--khaki)">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${khaki}" style="background-color:${khaki};background-color:var(--color--khaki)">
    <tr><td align="center" style="padding:0 14px 40px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${width}px">
        <tr><td align="center" style="padding:32px 0">
          <a href="https://craftandfunction.com" style="color:#21303c">
            <img src="${logoSrc}" alt="Craft and Function" width="170" style="display:block;border:0;width:170px;height:auto">
          </a>
        </td></tr>
        <tr><td class="email-body" align="left" bgcolor="#ffffff" style="background-color:#ffffff;padding:32px;border-radius:10px;font:16px/1.55 Arial,sans-serif;color:#21303c;overflow-wrap:anywhere">
          ${content}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
