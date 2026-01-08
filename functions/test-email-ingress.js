/**
 * Test script for Ziely Email Backend
 * Run with: node test-email-ingress.js
 */

const testEmailPayload = {
    from: "john@example.com",
    to: "ticket@cooweb.ai",
    subject: "Need a user dashboard",
    text: `Hi team,

I need a dashboard for our users to view their analytics.

It should show:
- Total number of visits this month
- Revenue charts
- User activity logs

Thanks!`
};

const testReplyPayload = {
    from: "john@example.com",
    to: "ticket@cooweb.ai",
    subject: "Re: Need a user dashboard [TICKET-abc123]",
    text: `Yes, we want both web and mobile versions.

The primary users will be our sales team who need to check metrics on the go.`
};

console.log("=== Test Email Payloads for Ziely ===\n");
console.log("1. New Ticket Request:");
console.log(JSON.stringify(testEmailPayload, null, 2));
console.log("\n2. Reply to Existing Ticket:");
console.log(JSON.stringify(testReplyPayload, null, 2));

console.log("\n=== To test locally ===");
console.log("1. Start Firebase emulators:");
console.log("   npm run serve");
console.log("\n2. Send test request:");
console.log(`   curl -X POST http://localhost:5001/YOUR_PROJECT_ID/us-central1/emailIngress \\
     -H "Content-Type: application/json" \\
     -d '${JSON.stringify(testEmailPayload)}'`);

console.log("\n=== To test with Genkit Dev UI ===");
console.log("1. npm run genkit:dev");
console.log("2. Go to http://localhost:4001");
console.log("3. Test individual flows:");
console.log("   - classifyIntentFlow");
console.log("   - interviewerFlow");
console.log("   - generatePrdFlow");
