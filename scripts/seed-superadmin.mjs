// Create or promote a super admin account.
//
// Usage:
//   1. Add SUPERADMIN_* values to .env.local
//   2. npm run seed:superadmin
//
// The password is re-hashed and updated on every run, so this doubles as a
// safe recovery tool if the only super admin loses access.
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env.local / .env manually (no dotenv dependency).
for (const file of [".env.local", ".env"]) {
  const envPath = path.resolve(__dirname, "..", file);
  if (!fs.existsSync(envPath)) continue;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([\w.]+)\s*=\s*(.*)?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = (match[2] ?? "").replace(/^["']|["']$/g, "");
    }
  }
}

const {
  MONGODB_URI,
  SUPERADMIN_NAME,
  SUPERADMIN_EMAIL,
  SUPERADMIN_PHONE,
  SUPERADMIN_PASSWORD,
} = process.env;

const missing = [
  ["MONGODB_URI", MONGODB_URI],
  ["SUPERADMIN_NAME", SUPERADMIN_NAME],
  ["SUPERADMIN_EMAIL", SUPERADMIN_EMAIL],
  ["SUPERADMIN_PHONE", SUPERADMIN_PHONE],
  ["SUPERADMIN_PASSWORD", SUPERADMIN_PASSWORD],
]
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const email = SUPERADMIN_EMAIL.trim().toLowerCase();
const phone = SUPERADMIN_PHONE.trim();

if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
  console.error("SUPERADMIN_EMAIL is not a valid email address");
  process.exit(1);
}
if (!/^\+?[1-9]\d{7,14}$/.test(phone)) {
  console.error("SUPERADMIN_PHONE must be in international format (e.g. +8801712345678)");
  process.exit(1);
}
if (
  SUPERADMIN_PASSWORD.length < 8 ||
  !/[a-z]/.test(SUPERADMIN_PASSWORD) ||
  !/[A-Z]/.test(SUPERADMIN_PASSWORD) ||
  !/\d/.test(SUPERADMIN_PASSWORD) ||
  !/[@$!%*?&]/.test(SUPERADMIN_PASSWORD)
) {
  console.error(
    "SUPERADMIN_PASSWORD must be 8+ chars with uppercase, lowercase, number and special character (@$!%*?&)"
  );
  process.exit(1);
}

function referralCode(name) {
  const base =
    name.replace(/[^a-zA-Z]/g, "").slice(0, 4).toUpperCase() || "CCG";
  return `${base}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

async function main() {
  await mongoose.connect(MONGODB_URI, { bufferCommands: false });
  const users = mongoose.connection.collection("users");
  const password = await bcrypt.hash(SUPERADMIN_PASSWORD, 12);
  const now = new Date();

  const existing = await users.findOne({ $or: [{ email }, { phone }] });

  if (existing) {
    await users.updateOne(
      { _id: existing._id },
      {
        $set: {
          name: SUPERADMIN_NAME.trim(),
          email,
          phone,
          password,
          role: "super_admin",
          isActive: true,
          isVerified: true,
          lockUntil: null,
          loginAttempts: 0,
          updatedAt: now,
        },
      }
    );
    console.log(`Promoted existing account to super admin: ${phone}`);
  } else {
    await users.insertOne({
      name: SUPERADMIN_NAME.trim(),
      email,
      phone,
      password,
      role: "super_admin",
      isActive: true,
      isVerified: true,
      avatar: null,
      loginAttempts: 0,
      lockUntil: null,
      lastLogin: null,
      refreshTokens: [],
      registrationIP: null,
      preferences: {
        notifications: { email: true, sms: true, push: true },
        privacy: { profileVisibility: "public", dataSharing: false },
      },
      referralCode: referralCode(SUPERADMIN_NAME),
      referredBy: null,
      referralRewards: 0,
      nid: { front: null, back: null, verified: true },
      emailVerification: { code: null, expires: null, attempts: 0 },
      passwordReset: { token: null, expires: null, attempts: 0 },
      profileCompletion: {
        basicInfo: true,
        contactVerified: true,
        identityVerified: true,
        percentage: 100,
      },
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Created super admin: ${phone}`);
  }

  await mongoose.disconnect();
  console.log("Done. Sign in on the mobile app with the super admin phone and password.");
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
