import nextEnv from "@next/env";
import { verifyGeminiAccess } from "../src/lib/server/gemini.ts";

nextEnv.loadEnvConfig(process.cwd());
const result = await verifyGeminiAccess();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "verified") process.exitCode = 1;
