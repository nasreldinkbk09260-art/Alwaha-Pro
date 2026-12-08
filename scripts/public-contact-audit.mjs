import fs from "node:fs";
import path from "node:path";

const email = "AlwahaPro.app@gmail.com";
const mailto = "mailto:" + email;
const publicFiles = [
  "index.html",
  "README-AR.md",
  "official-site/index.html",
  "official-site/privacy.html",
  "official-site/terms.html",
  "official-site/child-safety.html",
  "official-site/delete-account.html"
];

const failures = [];
for (const file of publicFiles) {
  const content = fs.readFileSync(path.resolve(file), "utf8");
  if (!content.includes(email)) failures.push(`${file}: official email is missing`);
  if (content.includes("nasreldinkbk09260@gmail.com")) failures.push(`${file}: personal email remains`);
  if (content.includes("نصرالدين آدم أبكر")) failures.push(`${file}: personal contact name remains`);
}
for (const file of publicFiles.filter(file => file !== "README-AR.md")) {
  const content = fs.readFileSync(path.resolve(file), "utf8");
  if (!content.includes("mailto:") && !content.includes("mailto\\")) {
    failures.push(`${file}: mail link is missing`);
  }
}
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
if (pkg.author !== "Alwaha-Pro") failures.push("package.json: author metadata is not brand-only");

if (failures.length) {
  console.error("Public contact audit failed:");
  for (const failure of failures) console.error(" - " + failure);
  process.exit(1);
}
console.log(`Public contact audit passed: ${publicFiles.length} public surfaces use ${email}; no previous personal contact remains in the audited files.`);
