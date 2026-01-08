/**
 * Email Ingress Handler for Ziely
 * Receives email webhooks, processes them, and orchestrates the conversation flow
 */

import { onRequest } from "firebase-functions/https";
import * as logger from "firebase-functions/logger";
import {
    getOrCreateTenant,
    createTicket,
    updateTicket,
    addMessage,
    getConversationHistory,
    getTicket,
} from "./firestore";
import {
    classifyIntentFlow,
    interviewerFlow,
    criticFlow,
    generatePrdFlow,
    prdToMarkdown,
} from "./flows";
import { TicketStatus, IntentType, EmailPayload } from "./types";
import {
    sendInterviewEmail,
    sendPRDEmail,
    sendCriticEmail,
} from "./gmailSender";

/**
 * Helper: Clean email text
 * Removes signatures, disclaimers, and quoted replies
 */
function cleanEmailText(text: string): string {
    // Remove common email signatures
    let cleaned = text.split(/\n---\n|\n--\n|^-- $/m)[0];

    // Remove "On [date], [person] wrote:" and everything after
    cleaned = cleaned.split(/On .+ wrote:/i)[0];

    // Remove excessive whitespace
    cleaned = cleaned.replace(/\n{3,}/g, "\n\n").trim();

    return cleaned;
}

/**
 * Helper: Extract ticket ID from subject line
 * Looks for patterns like [TICKET-123] or #123
 */
function extractTicketId(subject: string): string | null {
    const patterns = [
        /\[TICKET-([a-zA-Z0-9]+)\]/,
        /#([a-zA-Z0-9]+)/,
        /ticket[:\s]+([a-zA-Z0-9]+)/i,
    ];

    for (const pattern of patterns) {
        const match = subject.match(pattern);
        if (match) {
            return match[1];
        }
    }

    return null;
}

/**
 * Main Email Ingress Function
 * Handles incoming emails from ticket@cooweb.ai (or your configured address)
 */
export const emailIngress = onRequest(
    { cors: true },
    async (request, response) => {
        try {
            logger.info("Received email webhook", { body: request.body });

            // Parse email payload (adjust based on your email provider's format)
            // This is a generic structure - adapt for SendGrid, Mailgun, etc.
            const email: EmailPayload = {
                from: request.body.from || request.body.sender,
                to: request.body.to || request.body.recipient,
                subject: request.body.subject || "No Subject",
                text: request.body.text || request.body.body_plain || "",
                html: request.body.html || request.body.body_html,
            };

            if (!email.from || !email.text) {
                logger.error("Invalid email payload", { email });
                response.status(400).json({ error: "Missing required fields" });
                return;
            }

            await processEmail(email);
            response.status(200).json({ success: true, message: "Email processed" });
        } catch (error: any) {
            logger.error("Error processing email", { error });
            // Return full error details for debugging
            response.status(500).json({
                error: error.message || "Internal server error",
                details: error.toString(),
                stack: error.stack
            });
        }
    }
);

/**
 * Process email (exported for use by Gmail receiver)
 */
export async function processEmail(email: EmailPayload): Promise<void> {
    // Clean the email text
    const cleanedText = cleanEmailText(email.text);
    logger.info("Cleaned email text", { cleanedText });

    // Check if this is a reply to an existing ticket
    const existingTicketId = extractTicketId(email.subject);

    if (existingTicketId) {
        logger.info("Found existing ticket reference", { ticketId: existingTicketId });
        await handleExistingTicket(existingTicketId, email.from, cleanedText, email.subject);
    } else {
        logger.info("Creating new ticket");
        await handleNewTicket(email.from, email.subject, cleanedText);
    }
}

/**
 * Handle a new ticket creation
 */
async function handleNewTicket(
    userEmail: string,
    subject: string,
    message: string
): Promise<void> {
    // 1. Get or create tenant
    const tenant = await getOrCreateTenant(userEmail);
    logger.info("Tenant resolved", { tenantId: tenant.id });

    // 2. Create ticket
    const ticket = await createTicket(tenant.id, userEmail, subject, message);
    logger.info("Ticket created", { ticketId: ticket.id });

    // 3. Classify intent
    const classification = await classifyIntentFlow(message);
    logger.info("Intent classified", classification);

    await updateTicket(ticket.id, {
        intent: classification.intent as IntentType,
        status: TicketStatus.INTERVIEWING,
    });

    // 4. Start interview
    const conversationHistory = await getConversationHistory(ticket.id);
    const interviewResponse = await interviewerFlow({
        intent: classification.intent,
        conversationHistory,
        currentRound: 1,
        maxRounds: tenant.settings?.maxInterviewRounds || 3,
    });

    logger.info("Interview response", interviewResponse);

    if (interviewResponse.shouldContinue && interviewResponse.nextQuestion) {
        // Store assistant's question
        await addMessage(ticket.id, "assistant", interviewResponse.nextQuestion);
        await updateTicket(ticket.id, { interviewRound: 1 });

        // Send email response with the question
        const emailSent = await sendInterviewEmail(
            userEmail,
            subject,
            interviewResponse.nextQuestion,
            ticket.id
        );

        if (emailSent) {
            logger.info("Interview email sent successfully", { ticketId: ticket.id });
        } else {
            logger.error("Failed to send interview email", { ticketId: ticket.id });
        }
    } else {
        // No more questions, generate PRD
        await finalizePRD(ticket.id, classification.intent as IntentType, tenant.settings?.defaultStack);
    }
}

/**
 * Handle a reply to an existing ticket
 */
async function handleExistingTicket(
    ticketId: string,
    userEmail: string,
    message: string,
    subject: string
): Promise<void> {
    const ticket = await getTicket(ticketId);

    if (!ticket) {
        logger.error("Ticket not found", { ticketId });
        return;
    }

    // Add user's message
    await addMessage(ticketId, "user", message);

    // Continue interview if not at max rounds
    const tenant = await getOrCreateTenant(userEmail);
    const maxRounds = tenant.settings?.maxInterviewRounds || 3;

    if (ticket.interviewRound < maxRounds) {
        const conversationHistory = await getConversationHistory(ticketId);
        const interviewResponse = await interviewerFlow({
            intent: ticket.intent || "Unknown",
            conversationHistory,
            currentRound: ticket.interviewRound + 1,
            maxRounds,
        });

        logger.info("Interview response", interviewResponse);

        if (interviewResponse.shouldContinue && interviewResponse.nextQuestion) {
            await addMessage(ticketId, "assistant", interviewResponse.nextQuestion);
            await updateTicket(ticketId, { interviewRound: ticket.interviewRound + 1 });

            // Send email response
            const emailSent = await sendInterviewEmail(
                userEmail,
                subject,
                interviewResponse.nextQuestion,
                ticketId
            );

            if (emailSent) {
                logger.info("Interview email sent successfully", { ticketId });
            } else {
                logger.error("Failed to send interview email", { ticketId });
            }
        } else {
            // Interview complete, generate PRD
            await finalizePRD(ticketId, ticket.intent as IntentType, tenant.settings?.defaultStack);
        }
    } else {
        // Max rounds reached, finalize
        await finalizePRD(ticketId, ticket.intent as IntentType, tenant.settings?.defaultStack);
    }
}

/**
 * Finalize PRD generation with The Critic step
 */
async function finalizePRD(
    ticketId: string,
    intent: IntentType,
    tenantStack?: string[]
): Promise<void> {
    const ticket = await getTicket(ticketId);
    if (!ticket) {
        logger.error("Ticket not found in finalizePRD", { ticketId });
        return;
    }
    const conversationHistory = await getConversationHistory(ticketId);

    // Step 1: Run "The Critic"
    logger.info("Running The Critic review");
    const criticReview = await criticFlow({
        conversationHistory,
        intent,
    });

    if (criticReview.hasGaps && criticReview.suggestions.length > 0) {
        logger.info("The Critic found gaps", criticReview);

        // Add critic's suggestions as an assistant message
        const criticMessage = `Before I finalize the PRD, I noticed some potential gaps:\n\n${criticReview.gaps
            .map((gap, idx) => `${idx + 1}. ${gap}`)
            .join("\n")}\n\nSuggestions:\n${criticReview.suggestions
                .map((sug, idx) => `${idx + 1}. ${sug}`)
                .join("\n")}\n\nCould you clarify these points?`;

        await addMessage(ticketId, "assistant", criticMessage);
        await updateTicket(ticketId, { status: TicketStatus.REVIEW });

        // Send email with critic's questions
        const emailSent = await sendCriticEmail(
            ticket.userEmail,
            ticket.subject,
            criticReview.gaps,
            criticReview.suggestions,
            ticketId
        );

        if (emailSent) {
            logger.info("Critic email sent successfully", { ticketId });
        } else {
            logger.error("Failed to send critic email", { ticketId });
        }
        return;
    }

    // Step 2: Generate PRD
    logger.info("Generating PRD");
    const prd = await generatePrdFlow({
        conversationHistory,
        intent,
        tenantStack,
    });

    const prdMarkdown = prdToMarkdown(prd);
    logger.info("PRD generated", { prd });

    // Update ticket with PRD
    await updateTicket(ticketId, {
        status: TicketStatus.APPROVED,
        prdMarkdown,
        metadata: {
            estimatedEffort: prd.estimatedEffort,
            suggestedStack: prd.suggestedStack,
        },
    });

    // Send final PRD via email
    const emailSent = await sendPRDEmail(
        ticket.userEmail,
        ticket.subject,
        prdMarkdown,
        ticketId
    );

    if (emailSent) {
        logger.info("PRD email sent successfully", { ticketId });
    } else {
        logger.error("Failed to send PRD email", { ticketId });
    }
}
