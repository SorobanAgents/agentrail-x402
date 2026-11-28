/**
 * Example Autonomous AI Agent using x402Fetch
 */
import { X402AgentClient } from '../src/client';

async function runAutonomousBuyer() {
  console.log(`\n======================================================`);
  console.log(`  Autonomous AI Agent: 1-Paisa x402 Data Purchaser`);
  console.log(`======================================================\n`);

  const agentPublicKey = 'GBHM5SCH2R5W5S63HVMQCXOFGCEXPSE2KL4GYRJY7GRTL4MYDB6M2CKY';
  const client = new X402AgentClient(agentPublicKey);

  const targetUrl = 'http://localhost:3402/api/enterprise/market-intel';
  console.log(`[1] AI Agent fetching enterprise data: ${targetUrl}`);

  try {
    const response = await client.fetch(targetUrl);
    const data = await response.json();
    console.log(`\n[2] Response Status: HTTP ${response.status} OK`);
    console.log(`[3] Enterprise Payload Received:`);
    console.log(JSON.stringify(data, null, 2));
    console.log(`\n[4] 🟢 SUCCESS: Agent unlocked enterprise data without human subscription!`);
  } catch (err: any) {
    console.log(`[ERROR] Make sure enterprise-api-server is running: ${err.message}`);
  }
}

runAutonomousBuyer();
