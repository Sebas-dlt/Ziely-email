# Ziely Email Backend - Implementation Guide

## 🚀 Overview

This is the **Email Backend** for Ziely - The AI Architect. It processes incoming emails, conducts intelligent interviews with users, and generates structured PRDs (Product Requirements Documents).

## 📋 Features Implemented

### Core Components

1. **Email Ingress** (`emailIngress.ts`)
   - Receives email webhooks
   - Cleans and parses email content
   - Handles new tickets and replies to existing tickets
   - Orchestrates the conversation flow

2. **Genkit Flows** (`flows.ts`)
   - **classifyIntentFlow**: Classifies requests as Bug Report, New Feature, or Change Request
   - **interviewerFlow**: Conducts intelligent interviews (max 3 rounds)
   - **criticFlow**: "The Critic" - reviews conversations for gaps before PRD generation
   - **generatePrdFlow**: Generates structured PRDs with user stories and acceptance criteria

3. **Firestore Helpers** (`firestore.ts`)
   - Tenant management (clients)
   - Ticket CRUD operations
   - Message history tracking
   - Conversation context retrieval

4. **Type Definitions** (`types.ts`)
   - TypeScript interfaces for all data models
   - Enums for ticket states and intent types

## 🏗️ Architecture

```
Email → emailIngress → Firestore (Ticket + Messages)
                    ↓
              classifyIntentFlow
                    ↓
              interviewerFlow (1-3 rounds)
                    ↓
              criticFlow (gap detection)
                    ↓
              generatePrdFlow → PRD Markdown
```

## 📦 Setup

### 1. Environment Variables

Create a `.env.local` file in the `functions/` directory:

```env
GOOGLE_GENAI_API_KEY=your_gemini_api_key_here
```

Get your API key from: https://aistudio.google.com/app/apikey

### 2. Install Dependencies

```bash
cd functions
npm install
```

### 3. Test Flows with Genkit Dev UI

```bash
npm run genkit:dev
```

Then open http://localhost:4001 to test individual flows.

## 🧪 Testing the Email Ingress

### Option 1: Local Testing with curl

```bash
curl -X POST http://localhost:5001/YOUR_PROJECT_ID/us-central1/emailIngress \
  -H "Content-Type: application/json" \
  -d '{
    "from": "user@example.com",
    "to": "ticket@cooweb.ai",
    "subject": "Need a login page",
    "text": "I want to build a login page with Google OAuth for my app"
  }'
```

### Option 2: Gmail Integration ⭐ 100% FREE

The platform uses **Gmail** for both receiving and sending emails - completely free!

**Setup Guide**: See [`GMAIL_SETUP.md`](./GMAIL_SETUP.md)

**Features**:
- ✅ Receive emails via Gmail Pub/Sub
- ✅ Send beautiful HTML emails via Gmail SMTP
- ✅ **500 emails/day FREE** (15,000/month)
- ✅ Auto-renew Gmail watch every 6 days
- ✅ PRD attached as downloadable .md file
- ✅ Same inbox for receiving and sending

**Quick Start**:
```bash
# 1. Enable 2FA and create App Password
# Visit: https://myaccount.google.com/apppasswords

# 2. Get Gmail OAuth refresh token
node gmail-auth-setup.js

# 3. Add to .env.local
GMAIL_SMTP_USER=your-email@gmail.com
GMAIL_SMTP_PASSWORD=your_app_password
GMAIL_REFRESH_TOKEN=your_refresh_token

# 4. Deploy
firebase deploy --only functions
```

See full setup guide: [`GMAIL_SETUP.md`](./GMAIL_SETUP.md)

## 🔥 Deploy to Firebase

```bash
npm run deploy
```

Your functions will be available at:
- `emailIngress`: https://YOUR_REGION-YOUR_PROJECT_ID.cloudfunctions.net/emailIngress
- Flows are also deployed and callable via Genkit runtime

## 📊 Firestore Collections

### `tenants`
```typescript
{
  id: string,
  name: string,
  email: string,
  createdAt: Date,
  settings: {
    defaultStack?: string[],
    maxInterviewRounds?: number
  }
}
```

### `tickets`
```typescript
{
  id: string,
  tenantId: string,
  status: "Draft" | "Interviewing" | "Review" | "Approved",
  intent: "Bug Report" | "New Feature" | "Change Request",
  subject: string,
  userEmail: string,
  interviewRound: number,
  prdMarkdown?: string,
  metadata: {
    estimatedEffort?: "XS" | "S" | "M" | "L" | "XL",
    suggestedStack?: string[]
  }
}
```

### `messages`
```typescript
{
  id: string,
  ticketId: string,
  role: "user" | "assistant",
  content: string,
  timestamp: Date
}
```

## 🎯 Next Steps (TODOs)

1. **Email Sending**: Implement actual email responses (currently just logged)
   - Add SendGrid or Gmail API for outbound emails
   - Format responses nicely with HTML templates

2. **Webhooks**: Add webhook support to notify external systems when PRDs are ready

3. **RAG (Retrieval Augmented Generation)**: 
   - Store past projects in vector database
   - Enable context-aware responses like "as we did in project X"

4. **Testing**:
   - Unit tests for flows
   - Integration tests for emailIngress

5. **Dashboard**: Build a simple web UI to view tickets and PRDs

## 🐛 Troubleshooting

### Genkit Dev UI not connecting

1. Check terminal for errors
2. Verify `GOOGLE_GENAI_API_KEY` is set
3. Try killing port 3100/4001: `npx kill-port 3100 4001`
4. Restart: `npm run genkit:dev`

### TypeScript errors

```bash
npm run build
```

### Firebase deployment fails

- Ensure Firebase CLI is logged in: `firebase login`
- Check Node version: `node -v` (should be v18+)
- Verify project: `firebase use YOUR_PROJECT_ID`

## 📚 Key Design Decisions

1. **Serverless First**: Uses Cloud Functions for auto-scaling
2. **Genkit for AI Orchestration**: Structured flows with type safety
3. **"Rule of 3"**: Maximum 3 interview rounds to prevent user fatigue
4. **The Critic**: Auto-review step catches gaps before PRD finalization
5. **Email-Native**: Works entirely through email (zero UI friction)

## 🔗 Related

- Frontend: (separate repository)
- Slack Bot: (separate repository)

---

**Built with ❤️ for CooWeb by Ziely Team**
