/**
 * Genkit flows for Ziely Email Platform
 * - Intent Classification
 * - Interviewer (The "conversational agent")
 * - PRD Generator
 */

import { genkit, z } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";
import * as dotenv from "dotenv";

dotenv.config();
dotenv.config({ path: ".env.local" });

const googleGenaiApiKey = process.env.GOOGLE_GENAI_API_KEY;

import { enableFirebaseTelemetry } from "@genkit-ai/firebase";
enableFirebaseTelemetry();

const ai = genkit({
    plugins: [googleAI({ apiKey: googleGenaiApiKey })],
});

/**
 * Schema for intent classification
 */
const IntentClassificationSchema = z.object({
    intent: z.enum(["Bug Report", "New Feature", "Change Request", "Unknown"]),
    confidence: z.number().min(0).max(1),
    reasoning: z.string(),
});

/**
 * Flow 1: Classify the user's intent
 * Uses gemini-1.5-flash for quick classification
 */
export const classifyIntentFlow = ai.defineFlow(
    {
        name: "classifyIntentFlow",
        inputSchema: z.string().describe("User's initial message"),
        outputSchema: IntentClassificationSchema,
    },
    async (userMessage: string) => {
        // Debug
        console.log('=== DEBUG INFO ===');
        console.log('API Key exists:', !!googleGenaiApiKey);
        console.log('API Key length:', googleGenaiApiKey?.length);
        console.log('User message:', userMessage);
        
        const prompt = `You are an expert at understanding software development requests.

Analyze the following message and classify it into one of these categories:
- Bug Report: User is reporting something that's broken or not working as expected
- New Feature: User wants to add new functionality
- Change Request: User wants to modify existing functionality
- Unknown: Cannot determine the intent

Message: "${userMessage}"

Respond with the classification, confidence level (0-1), and brief reasoning.`;

        try {
            const result = await ai.generate({
                model: googleAI.model("gemini-2.0-flash-exp"),
                prompt,
                output: { schema: IntentClassificationSchema },
            });
            
            console.log('Full result:', JSON.stringify(result, null, 2));
            console.log('Result.data:', result.data);
            
            // Extract data from response
            let data = result.data;
            
            // If data is null, try to parse from message content
            if (!data && result.message?.content?.[0]?.text) {
                console.log('Parsing JSON from message content');
                const jsonText = result.message.content[0].text;
                data = JSON.parse(jsonText);
                console.log('Parsed data:', data);
            }
            
            if (!data) {
                throw new Error("Failed to classify intent: no data returned");
            }

            return data;
        } catch (error) {
            console.error('=== GENERATION ERROR ===');
            console.error(error);
            throw error;
        }
    }
);

/**
 * Schema for interview response
 */
const InterviewResponseSchema = z.object({
    shouldContinue: z.boolean(),
    nextQuestion: z.string().optional(),
    reasoning: z.string(),
});

/**
 * Flow 2: The Interviewer
 * Decides what question to ask next or whether to terminate
 * Uses gemini-1.5-pro for complex reasoning
 */
export const interviewerFlow = ai.defineFlow(
    {
        name: "interviewerFlow",
        inputSchema: z.object({
            intent: z.string(),
            conversationHistory: z.string(),
            currentRound: z.number(),
            maxRounds: z.number().default(3),
        }),
        outputSchema: InterviewResponseSchema,
    },
    async (input) => {
        const { intent, conversationHistory, currentRound, maxRounds } = input;

        const prompt = `You are Ziely, an AI Product Manager assistant. Your job is to extract clear requirements from users.

Current Intent: ${intent}
Conversation Round: ${currentRound}/${maxRounds}

Conversation so far:
${conversationHistory}

Rules:
1. Ask a maximum of ${maxRounds} clarifying questions (Rule of 3)
2. Each question should be specific and help create a better PRD
3. For Bug Reports: ask about reproduction steps, environment, expected vs actual behavior
4. For New Features: ask about business goals, user stories, success criteria
5. For Change Requests: ask for reference to original ticket and what needs to change
6. If you have enough information OR reached max rounds, set shouldContinue to false

Based on the conversation, decide:
- Should we continue asking questions? (shouldContinue)
- If yes, what's the next question? (nextQuestion)
- Brief reasoning for your decision`;

        const result = await ai.generate({
            model: googleAI.model("gemini-2.0-flash-exp"),
            prompt,
            output: { schema: InterviewResponseSchema },
            config: {
                temperature: 0.7,
            },
        });

        let data = result.data;
        
        // If data is null, try to parse from message content
        if (!data && result.message?.content?.[0]?.text) {
            const jsonText = result.message.content[0].text;
            data = JSON.parse(jsonText);
        }

        if (!data) {
            throw new Error("Failed to generate interview response: no data returned");
        }

        return data;
    }
);

/**
 * Schema for "The Critic" - auto-review mode
 */
const CriticResponseSchema = z.object({
    hasGaps: z.boolean(),
    gaps: z.array(z.string()),
    suggestions: z.array(z.string()),
});

/**
 * Flow 2.5: The Critic (Auto-Review)
 * Detects logical gaps before finalizing PRD
 */
export const criticFlow = ai.defineFlow(
    {
        name: "criticFlow",
        inputSchema: z.object({
            conversationHistory: z.string(),
            intent: z.string(),
        }),
        outputSchema: CriticResponseSchema,
    },
    async (input) => {
        const { conversationHistory, intent } = input;

        const prompt = `You are "The Critic", a QA expert for Product Requirements Documents.

Review this conversation about a ${intent} request:
${conversationHistory}

Identify any logical gaps or missing critical information that would prevent proper implementation.

Examples of gaps:
- Login with Google mentioned, but no clarity on whether to restrict to corporate emails only
- Mobile app requested but no mention of iOS vs Android vs both
- API endpoint described but no authentication/authorization details mentioned
- Database changes needed but no migration strategy discussed

Return:
- hasGaps: true if there are critical missing pieces
- gaps: array of specific gaps found
- suggestions: array of questions to fill those gaps`;

        const result = await ai.generate({
            model: googleAI.model("gemini-2.0-flash-exp"),
            prompt,
            output: { schema: CriticResponseSchema },
            config: {
                temperature: 0.3, // Lower temperature for more consistent analysis
            },
        });

        let data = result.data;
        
        // If data is null, try to parse from message content
        if (!data && result.message?.content?.[0]?.text) {
            const jsonText = result.message.content[0].text;
            data = JSON.parse(jsonText);
        }

        if (!data) {
            throw new Error("Failed to run critic flow: no data returned");
        }

        return data;
    }
);

/**
 * Schema for PRD generation
 */
const PRDSchema = z.object({
    title: z.string(),
    executiveSummary: z.string(),
    userStories: z.array(z.string()),
    acceptanceCriteria: z.array(z.string()),
    suggestedStack: z.array(z.string()),
    estimatedEffort: z.enum(["XS", "S", "M", "L", "XL"]),
});

/**
 * Flow 3: Generate PRD
 * Creates a structured PRD from the conversation
 * Uses gemini-1.5-pro for complex document generation
 */
export const generatePrdFlow = ai.defineFlow(
    {
        name: "generatePrdFlow",
        inputSchema: z.object({
            conversationHistory: z.string(),
            intent: z.string(),
            tenantStack: z.array(z.string()).optional(),
        }),
        outputSchema: PRDSchema,
    },
    async (input) => {
        const { conversationHistory, intent, tenantStack } = input;

        const stackContext = tenantStack && tenantStack.length > 0
            ? `The client typically uses: ${tenantStack.join(", ")}`
            : "No specific stack preference available";

        const prompt = `You are an expert Technical Architect. Generate a Professional PRD (Product Requirements Document) from this conversation.

Intent Type: ${intent}
${stackContext}

Conversation:
${conversationHistory}

Create a structured PRD with:
1. Title: A clear, concise title for this ticket
2. Executive Summary: 2-3 sentences explaining what this is about
3. User Stories: In the format "As a [role], I want [action], so that [benefit]"
4. Acceptance Criteria: Clear checklist of what "done" means
5. Suggested Stack: Technologies/frameworks to use (consider the client's typical stack)
6. Estimated Effort: T-shirt size (XS=hours, S=1-2 days, M=3-5 days, L=1-2 weeks, XL=2+ weeks)

Be specific and technical. This will be used by developers to estimate and build.`;

        const result = await ai.generate({
            model: googleAI.model("gemini-2.0-flash-exp"),
            prompt,
            output: { schema: PRDSchema },
            config: {
                temperature: 0.5,
            },
        });

        let data = result.data;
        
        // If data is null, try to parse from message content
        if (!data && result.message?.content?.[0]?.text) {
            const jsonText = result.message.content[0].text;
            data = JSON.parse(jsonText);
        }

        if (!data) {
            throw new Error("Failed to generate PRD: no data returned");
        }

        return data;
    }
);

/**
 * Helper: Convert PRD object to Markdown
 */
export function prdToMarkdown(prd: z.infer<typeof PRDSchema>): string {
    const userStoriesFormatted = prd.userStories
        .map((story, idx) => `${idx + 1}. ${story}`)
        .join("\n");

    const acceptanceCriteriaFormatted = prd.acceptanceCriteria
        .map((criteria, idx) => `- [ ] ${criteria}`)
        .join("\n");

    const stackFormatted = prd.suggestedStack
        .map((tech) => `- ${tech}`)
        .join("\n");

    return `# ${prd.title}

## Executive Summary
${prd.executiveSummary}

## User Stories
${userStoriesFormatted}

## Acceptance Criteria
${acceptanceCriteriaFormatted}

## Suggested Stack
${stackFormatted}

## Estimated Effort
**${prd.estimatedEffort}** (T-Shirt Sizing)

---
*Generated by Ziely - The AI Architect*
`;
}
