import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

async function main() {
  const { buildLedgerGraph } = await import("../src/agents/graph");

  console.log("Building graph...");
  const graph = buildLedgerGraph();

  console.log("Running research on: Tesla (ticker: TSLA)\n");

  for await (const chunk of await graph.stream(
    { companyName: "Tesla", ticker: "TSLA" },
    { streamMode: "updates" }
  )) {
    const nodeName = Object.keys(chunk)[0] as keyof typeof chunk;
    console.log(`\n=== NODE: ${nodeName} ===`);
    console.log(JSON.stringify(chunk[nodeName], null, 2));
  }

  console.log("\n\nDone.");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});