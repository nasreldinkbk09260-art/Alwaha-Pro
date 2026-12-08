import fs from "node:fs";
import path from "node:path";

const fail = [];
const read = (file) => fs.readFileSync(path.resolve(file), "utf8");
const site = read("official-site/index.html");
const build = read("scripts/build-web.mjs");

for (const [text, label] of [
  ['https://www.facebook.com/share/1HweNWAsqA/', "official Facebook page"],
  ['https://alwaha-pro.pages.dev/official/', "canonical official website"],
  ['https://wa.me/?text=', "WhatsApp share link"],
  ['https://t.me/share/url?', "Telegram share link"],
  ['https://www.facebook.com/sharer/sharer.php?', "Facebook share link"],
  ['id="recommend"', "recommendation section"],
  ['og:image', "Open Graph image metadata"],
  ['name="twitter:card"', "social preview metadata"]
]) if (!site.includes(text)) fail.push("Official site is missing " + label);

const googleVerificationFile = "googlea030f7063a8ee9f9.html";
const googleVerificationExpected = "google-site-verification: googlea030f7063a8ee9f9.html";
if (!fs.existsSync(googleVerificationFile)) {
  fail.push("Google Search Console HTML verification file is missing");
} else if (read(googleVerificationFile).trim() !== googleVerificationExpected) {
  fail.push("Google Search Console verification file content does not match Google's token");
}
if (!build.includes(googleVerificationFile)) {
  fail.push("Web build does not copy the Google verification file to the site root");
}

for (const file of ["robots.txt", "sitemap.xml", "_headers", ".well-known/security.txt"]) {
  if (!fs.existsSync(file)) fail.push("Missing public discovery/security file: " + file);
  if (!build.includes(file.replace(".well-known/security.txt", ".well-known"))) {
    fail.push("Web build does not publish " + file);
  }
}
if (!read("robots.txt").includes("sitemap.xml")) fail.push("robots.txt does not point to sitemap.xml");
if (!read("sitemap.xml").includes("https://alwaha-pro.pages.dev/official/")) fail.push("sitemap.xml does not include official website");
if (!read("_headers").includes("X-Content-Type-Options: nosniff")) fail.push("Cloudflare security headers are missing");

if (fail.length) {
  console.error("Public discovery audit failed:");
  fail.forEach((item) => console.error(" - " + item));
  process.exit(1);
}
console.log("Public discovery audit passed: Facebook, referral links, social previews, sitemap, robots, security headers and disclosure contact are present.");
