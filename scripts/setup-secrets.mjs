import readline from "node:readline";
import { Writable } from "node:stream";
import {
  getAllStoresStatus,
  getSecret,
  KEYCHAIN_SERVICE,
  setSecret,
  STORE_SCHEMAS,
} from "./keychain.mjs";

function askField(promptLabel, isSecret = false) {
  return new Promise((resolve) => {
    let muted = false;
    const silentOut = new Writable({
      write(chunk, encoding, cb) {
        if (!muted) process.stdout.write(chunk, encoding);
        cb();
      },
    });
    const rl = readline.createInterface({
      input: process.stdin,
      output: silentOut,
      terminal: true,
    });
    rl.question(promptLabel, (answer) => {
      muted = false;
      if (isSecret) process.stdout.write("\n");
      rl.close();
      resolve(answer.trim());
    });
    if (isSecret) muted = true;
  });
}

function printStatus() {
  console.log(`macOS Keychain service: ${KEYCHAIN_SERVICE}\n`);
  for (const s of getAllStoresStatus()) {
    if (s.ready) {
      console.log(`  ✓ ${s.label.padEnd(28)} Ready`);
    } else {
      console.log(`  ○ ${s.label.padEnd(28)} Missing: ${s.missing.join(", ")}`);
      console.log(`    ↳ Create keys: ${s.dashboard}`);
    }
  }
  console.log("\nTo configure a store cleanly in macOS Keychain:");
  console.log("  npm run setup-secrets -- firefox");
  console.log("  npm run setup-secrets -- chrome");
  console.log("  npm run setup-secrets -- edge");
  console.log("  npm run setup-secrets -- safari");
}

async function setupStore(storeName) {
  const schema = STORE_SCHEMAS[storeName];
  if (!schema) {
    console.error(`Unknown store "${storeName}". Valid options: status, ${Object.keys(STORE_SCHEMAS).join(", ")}`);
    process.exit(1);
  }
  console.log(`\n=== Configuring ${schema.label} in macOS Keychain (${KEYCHAIN_SERVICE}) ===`);
  console.log(`Dashboard: ${schema.dashboard}\n`);

  for (const field of [...schema.required, ...schema.optional]) {
    const existing = getSecret(field.key);
    const hint = existing
      ? " [already set — press Enter to keep]"
      : field.defaultValue
        ? ` [default: ${field.defaultValue}]`
        : "";
    const answer = await askField(`${field.label} (${field.key})${hint}: `, field.secret);
    if (answer) {
      setSecret(field.key, answer);
      console.log(`  ✓ Saved ${field.key} to Keychain`);
    } else if (!existing && field.defaultValue) {
      setSecret(field.key, field.defaultValue);
      console.log(`  ✓ Saved default ${field.key} to Keychain`);
    } else if (existing) {
      console.log(`  • Kept existing ${field.key}`);
    } else {
      console.log(`  ! Skipped ${field.key} (required for ${storeName})`);
    }
  }
  console.log("");
  printStatus();
}

const arg = (process.argv[2] || "status").trim().toLowerCase();
if (arg === "status" || arg === "--status") {
  printStatus();
} else {
  await setupStore(arg);
}
