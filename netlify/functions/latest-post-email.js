import { readAudience } from "./_shared/contact-data.mjs";
import Parser from "rss-parser";
import { deliverEmailMessage } from "./_shared/email-delivery.mjs";
import { requireAdmin, toLegacyEvent, toResponse } from "./_shared/admin-auth.js";

const requiredEnv = ["RSS_URL", "SITE_URL"];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);

const rssUrl = process.env.RSS_URL;
const emailFrom = "andrew@craftandfunction.com";
const emailFromName = "Andrew at Craft and Function";
const siteUrl = process.env.SITE_URL;

const parser = new Parser();

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const resolveImageUrl = (imageUrl) => {
  if (!imageUrl) return "";
  if (!siteUrl) return imageUrl;

  try {
    const target = new URL(siteUrl);
    const current = new URL(imageUrl);
    if (target.origin !== current.origin) {
      return imageUrl.replace(current.origin, target.origin);
    }
  } catch (error) {
    // ignore URL parsing failures
  }

  return imageUrl;
};

const buildEmailHtml = (item, recipientEmail) => {
  const title = escapeHtml(item.title || "New blog post");
  const link = item.link || "#";
  const excerptRaw = item.contentSnippet || item.content || "";
  const excerpt = escapeHtml(excerptRaw);
  const imageUrlRaw =
    (item.enclosure && item.enclosure.url) ||
    (item["media:content"] && item["media:content"].url) ||
    (item["media:thumbnail"] && item["media:thumbnail"].url) ||
    "";
  const imageUrl = resolveImageUrl(imageUrlRaw);
  const imageTitle = title;

  const unsubscribeLink = `${siteUrl}/.netlify/functions/unsubscribe?email=${encodeURIComponent(
    recipientEmail || ""
  )}`;

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office" lang="en">
 <head>
  <meta charset="UTF-8">
  <meta content="width=device-width, initial-scale=1" name="viewport">
  <meta name="x-apple-disable-message-reformatting">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta content="telephone=no" name="format-detection">
  <title>${title}</title><!--[if (mso 16)]>
    <style type="text/css">
    a {text-decoration: none;}
    </style>
    <![endif]--><!--[if gte mso 9]><style>sup { font-size: 100% !important; }</style><![endif]--><!--[if gte mso 9]>
<noscript>
         <xml>
           <o:OfficeDocumentSettings>
           <o:AllowPNG></o:AllowPNG>
           <o:PixelsPerInch>96</o:PixelsPerInch>
           </o:OfficeDocumentSettings>
         </xml>
      </noscript>
<![endif]--><!--[if mso]><xml>
    <w:WordDocument xmlns:w="urn:schemas-microsoft-com:office:word">
      <w:DontUseAdvancedTypographyReadingMail/>
    </w:WordDocument>
    </xml><![endif]--><!--[if !mso]><!-- -->
  <link href="https://fonts.googleapis.com/css?family=Open+Sans:400,400i,700,700i" rel="stylesheet"><!--<![endif]-->
  <style type="text/css">.rollover:hover .rollover-first {
  max-height:0px!important;
  display:none!important;
}
.rollover:hover .rollover-second {
  max-height:none!important;
  display:block!important;
}
.rollover span {
  font-size:0px;
}
u + .body img ~ div div {
  display:none;
}
#outlook a {
  padding:0;
}
span.MsoHyperlink,
span.MsoHyperlinkFollowed {
  color:inherit;
  mso-style-priority:99;
}
a.f {
  mso-style-priority:100!important;
  text-decoration:none!important;
}
a[x-apple-data-detectors],
#MessageViewBody a {
  color:inherit!important;
  text-decoration:none!important;
  font-size:inherit!important;
  font-family:inherit!important;
  font-weight:inherit!important;
  line-height:inherit!important;
}
.k {
  display:none;
  float:left;
  overflow:hidden;
  width:0;
  max-height:0;
  line-height:0;
  mso-hide:all;
}
@media only screen and (max-width:600px) {.bp { padding:20px!important } .bo { padding-top:15px!important } .bn { padding-top:20px!important } .bm { padding-right:20px!important } .bl { padding-left:20px!important } .bk { padding-top:5px!important }  *[class="gmail-fix"] { display:none!important } p, a { line-height:150%!important } h1, h1 a { line-height:120%!important } h2 { font-size:32px!important; text-align:left } h3 { font-size:28px!important; text-align:left } h4 { font-size:24px!important; text-align:left } h5 { font-size:20px!important; text-align:left } h6 { font-size:16px!important; text-align:left }         .bh p, .bh a { font-size:14px!important } .bg p, .bg a { font-size:14px!important }       .bb .rollover:hover .rollover-second, .bc .rollover:hover .rollover-second, .bd .rollover:hover .rollover-second { display:inline!important }   a.f, button.f { font-size:14px!important; padding:10px 20px 10px 20px!important; line-height:120%!important } a.f, button.f, .z { display:inline-block!important }  .v, .v .f, .w, .w td, .i.h { display:inline-block!important } .s table, .t, .u { width:100%!important } .p table, .q table, .r table, .p, .r, .q { width:100%!important; max-width:600px!important } .adapt-img { width:100%!important; height:auto!important }          table.h, .esd-block-html table { width:auto!important } .h-auto { height:auto!important } a.f.g { font-size:16px!important } .d .e.c, .d .e.c * { font-size:16px!important } .a .b.c, .a .b.c * { font-size:12px!important } }
@media screen and (max-width:384px) {.mail-message-content { width:414px!important } }</style>
 </head>
 <body class="body" style="width:100%;height:100%;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;padding:0;Margin:0">
  <div dir="ltr" class="es-wrapper-color" lang="en" style="background-color:#21303C"><!--[if gte mso 9]>
 <v:background xmlns:v="urn:schemas-microsoft-com:vml" fill="t">
   <v:fill type="tile"  color="#21303c" ></v:fill>
 </v:background>
<![endif]-->
   <table width="100%" cellspacing="0" cellpadding="0" class="es-wrapper" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px;padding:0;Margin:0;width:100%;height:100%;background-color:#21303C">
     <tr>
      <td valign="top" style="padding:0;Margin:0">
       <table cellspacing="0" cellpadding="0" align="center" class="p" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px;width:100%;table-layout:fixed !important">
         <tr>
          <td align="center" style="padding:0;Margin:0">
           <table cellspacing="0" cellpadding="0" bgcolor="transparent" align="center" class="bh" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px;background-color:transparent;width:600px" role="none">
             <tr>
              <td align="left" style="padding:20px;Margin:0">
               <table width="100%" cellpadding="0" cellspacing="0" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                 <tr>
                  <td align="left" style="padding:0;Margin:0;width:560px">
                   <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                     <tr>
                      <td align="center" style="padding:0;Margin:0;font-size:0"><a target="_blank" href="https://craftandfunction.com?utm_source=mailchimp&utm_medium=email&utm_campaign=blog-email" style="mso-line-height-rule:exactly;text-decoration:underline;color:#1376C8;font-size:14px"><img src="https://fcvgyxu.stripocdn.email/content/guids/CABINET_bdadaa338d7c15051b5fae25779132c42eacc3c83575413136745c5ed0cd9a12/images/cflogo.png" alt="Craft and Function" width="180" title="Craft and Function" class="adapt-img" style="display:block;font-size:14px;border:0;outline:none;text-decoration:none;margin:0"></a></td>
                     </tr>
                   </table></td>
                 </tr>
               </table></td>
             </tr>
             <tr>
              <td align="left" style="padding:0;Margin:0">
               <table width="100%" cellspacing="0" cellpadding="0" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                 <tr>
                  <td valign="top" align="center" style="padding:0;Margin:0;width:600px">
                   <table width="100%" cellspacing="0" cellpadding="0" role="presentation" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                     <tr>
                      <td align="center" style="padding:0;Margin:0;font-size:0"><a target="_blank" href="${link}" style="mso-line-height-rule:exactly;text-decoration:underline;color:#1376C8;font-size:14px"><img src="${imageUrl}" alt="${imageTitle}" width="600" class="adapt-img" style="display:block;font-size:14px;border:0;outline:none;text-decoration:none;margin:0;border-radius:12px 12px 0 0"></a></td>
                     </tr>
                   </table></td>
                 </tr>
               </table></td>
             </tr>
             <tr>
              <td align="left" bgcolor="#f1ece6" class="bp" style="padding:30px;Margin:0;background-color:#f1ece6">
               <table cellspacing="0" cellpadding="0" align="left" class="t" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px;float:left">
                 <tr>
                  <td align="left" style="padding:0;Margin:0;width:540px">
                   <table width="100%" cellspacing="0" cellpadding="0" role="presentation" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                     <tr>
                      <td align="left" class="d" style="padding:0;Margin:0"><p class="e c" style="Margin:0;mso-line-height-rule:exactly;font-family:'open sans', 'helvetica neue', helvetica, arial, sans-serif;line-height:27px;letter-spacing:0;color:#121a21;font-size:18px">${excerpt}</p></td>
                     </tr>
                     <tr>
                      <td align="center" class="bo" style="padding:0;Margin:0;padding-top:20px"><span class="z" style="border-style:solid;border-color:#2CB543;background:#06666c;border-width:0;display:inline-block;border-radius:6px;width:auto"><a href="${link}" target="_blank" class="f g" style="mso-style-priority:100 !important;text-decoration:none !important;mso-line-height-rule:exactly;color:#FFFFFF;font-size:20px;padding:10px 20px 10px 20px;display:inline-block;background:#06666c;border-radius:6px;font-family:'open sans', 'helvetica neue', helvetica, arial, sans-serif;font-weight:bold;font-style:normal;line-height:24px;width:auto;text-align:center;letter-spacing:0;mso-padding-alt:0;mso-border-alt:10px solid #06666c">Read the Post</a></span></td>
                     </tr>
                   </table></td>
                 </tr>
               </table></td>
             </tr>
           </table></td>
         </tr>
       </table>
       <table cellspacing="0" cellpadding="0" align="center" class="r" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px;width:100%;table-layout:fixed !important;background-color:transparent">
         <tr>
          <td align="center" style="padding:0;Margin:0">
           <table cellspacing="0" cellpadding="0" bgcolor="transparent" align="center" class="bg" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px;background-color:transparent;width:600px" role="none">
             <tr>
              <td align="left" class="bn bl bm" style="padding:0;Margin:0;padding-top:30px;padding-right:30px;padding-left:30px">
               <table width="100%" cellpadding="0" cellspacing="0" role="none" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                 <tr>
                  <td align="left" style="padding:0;Margin:0;width:540px">
                   <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                     <tr>
                      <td align="center" style="padding:0;Margin:0;font-size:0">
                       <table cellspacing="0" cellpadding="0" class="h w" role="presentation" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-spacing:0px">
                         <tr>
                          <td valign="top" align="center" style="padding:0;Margin:0;padding-right:10px"><a target="_blank" href="https://www.facebook.com/craftandfn" style="mso-line-height-rule:exactly;text-decoration:underline;color:#1376C8;font-size:14px"><img src="https://fcvgyxu.stripocdn.email/content/assets/img/social-icons/logo-gray/facebook-logo-gray.png" alt="Fb" width="32" height="32" title="Facebook" style="display:block;font-size:14px;border:0;outline:none;text-decoration:none;margin:0"></a></td>
                          <td align="center" valign="top" style="padding:0;Margin:0;padding-right:10px"><a target="_blank" href="https://www.linkedin.com/company/craft-and-function" style="mso-line-height-rule:exactly;text-decoration:underline;color:#1376C8;font-size:14px"><img alt="In" width="32" height="32" title="LinkedIn" src="https://fcvgyxu.stripocdn.email/content/assets/img/social-icons/logo-gray/linkedin-logo-gray.png" style="display:block;font-size:14px;border:0;outline:none;text-decoration:none;margin:0"></a></td>
                         </tr>
                       </table></td>
                     </tr>
                     <tr>
                      <td align="center" class="a bk" style="padding:0;Margin:0;padding-top:10px"><p class="b c" style="Margin:0;mso-line-height-rule:exactly;font-family:arial, 'helvetica neue', helvetica, sans-serif;line-height:21px;letter-spacing:0;color:#ffffff;font-size:14px"><a href="https://craftandfunction.com" target="_blank" style="mso-line-height-rule:exactly;text-decoration:underline;color:#ffffff;font-size:14px">craftandfunction.com</a> &nbsp;• &nbsp;(<a href="tel:5189290010" target="_blank" style="mso-line-height-rule:exactly;text-decoration:underline;color:#ffffff;font-size:14px">518) 929-0010</a></p><p class="b c" style="Margin:0;mso-line-height-rule:exactly;font-family:arial, 'helvetica neue', helvetica, sans-serif;line-height:21px;letter-spacing:0;color:#ffffff;font-size:14px"><a target="_blank" href="${unsubscribeLink}" style="mso-line-height-rule:exactly;text-decoration:underline;color:#ffffff;font-size:14px">Unsubscribe</a></p><p class="b c" style="Margin:0;mso-line-height-rule:exactly;font-family:arial, 'helvetica neue', helvetica, sans-serif;line-height:21px;letter-spacing:0;color:#ffffff;font-size:14px">© 2026 All rights reserved.<br><br></p></td>
                     </tr>
                   </table></td>
                 </tr>
               </table></td>
             </tr>
           </table></td>
         </tr>
       </table></td>
     </tr>
   </table>
  </div>
 </body>
</html>`;
};

const sendEmail = (subject, html, toEmail) => deliverEmailMessage({
  From: { Email: emailFrom, Name: emailFromName },
  ReplyTo: { Email: emailFrom },
  To: [{ Email: toEmail }],
  Subject: subject,
  HTMLPart: html,
}, { allowConfiguredSmtp: true });

const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: { Allow: "POST" },
      body: "Method Not Allowed",
    };
  }

  if (missingEnv.length) {
    return {
      statusCode: 500,
      body: `Missing required env vars: ${missingEnv.join(", ")}`,
    };
  }

  let payload = {};
  try {
    payload = JSON.parse(event.body || "{}");
  } catch (error) {
    return {
      statusCode: 400,
      body: "Invalid JSON payload",
    };
  }

  const mode = String(payload.mode || "audience").toLowerCase();
  const requestedTags = Array.isArray(payload.tags)
    ? payload.tags.map((tag) => String(tag || "").toLowerCase()).filter(Boolean)
    : [];
  const testEmail = String(payload.testEmail || "").trim();
  const itemLink = String(payload.itemLink || "").trim();

  const feed = await parser.parseURL(rssUrl);
  const items = feed.items || [];
  let post = items[0];

  if (itemLink) {
    const matched = items.find((item) => item.link === itemLink || item.guid === itemLink);
    if (matched) post = matched;
  }

  if (!post) {
    return {
      statusCode: 400,
      body: "No RSS items available",
    };
  }

  const subject = `${post.title || "New post"}`;

  if (mode === "test") {
    if (!testEmail) {
      return {
        statusCode: 400,
        body: "Test email address is required",
      };
    }

    const html = buildEmailHtml(post, testEmail);
    await sendEmail(subject, html, testEmail);
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sent: 1, mode: "test" }),
    };
  }

  if (requestedTags.length === 0) {
    return {
      statusCode: 400,
      body: "Select at least one tag before sending to your contacts.",
    };
  }

  const audience = await readAudience();
  const segments = requestedTags;
  const wantsUntagged = segments.includes("untagged");
  const normalizedSegments = segments.filter((tag) => tag !== "untagged");

  const recipients = new Map();
  for (const person of audience) {
    const email = String(person.email || "").trim();
    if (!email) continue;
    if (person.unsubscribed === true) continue;
    const tags = Array.isArray(person.tags) ? person.tags : [];
    const normalizedTags = tags.map((tag) => String(tag).toLowerCase());
    const isUntagged = normalizedTags.length === 0;
    const matches =
      (wantsUntagged && isUntagged) ||
      normalizedSegments.some((segment) => normalizedTags.includes(segment));
    if (!matches) continue;

    recipients.set(email.toLowerCase(), { Email: email });
  }

  const recipientList = Array.from(recipients.values());

  if (!recipientList.length) {
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sent: 0, mode: "audience" }),
    };
  }

  for (const recipient of recipientList) {
    const html = buildEmailHtml(post, recipient.Email);
    await sendEmail(subject, html, recipient.Email);
  }

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sent: recipientList.length, mode: "audience" }),
  };
};

export default async (request) => {
  const authError = await requireAdmin(request, { checkOrigin: true });
  if (authError) return authError;

  return toResponse(await handler(await toLegacyEvent(request)));
};
