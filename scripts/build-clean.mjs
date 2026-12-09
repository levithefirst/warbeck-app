// next build that fails on any build warning (round 4 item 7). Used by `pnpm verify`.
// Prints the build output as it runs; exits 1 if a line says "warning" (Turbopack's
// "Dynamic filesystem access causes tracing of the whole project" included) or the build fails.
import { spawn } from "node:child_process";

const child = spawn("npx", ["next", "build"], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
let out = "";
const take = (b) => {
  const s = b.toString();
  out += s;
  process.stdout.write(s);
};
child.stdout.on("data", take);
child.stderr.on("data", take);
child.on("close", (code) => {
  // eslint-disable-next-line no-control-regex
  const plain = out.replace(/\x1b\[[0-9;]*m/g, "");
  const warnings = plain.split("\n").filter((l) => /\bwarning\b/i.test(l));
  if (code !== 0) {
    console.error(`\nbuild failed (exit ${code})`);
    process.exit(code ?? 1);
  }
  if (warnings.length) {
    console.error(`\nbuild has ${warnings.length} warning line(s):\n${warnings.join("\n")}`);
    process.exit(1);
  }
  console.log("\nbuild clean: no warnings");
});
