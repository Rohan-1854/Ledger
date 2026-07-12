import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

async function main() {
  const key = process.env.FMP_API_KEY;
  const url = `https://financialmodelingprep.com/stable/profile?symbol=TSLA&apikey=${key}`;
  const res = await fetch(url);
  console.log("Status:", res.status);
  const data = await res.json();
  console.log("Response:", JSON.stringify(data, null, 2));
}

main();