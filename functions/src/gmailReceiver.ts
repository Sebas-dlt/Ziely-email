/**
 * Gmail API Integration for receiving emails
 * Uses Pub/Sub to receive notifications when new emails arrive
 */

import { google } from "googleapis";
import { onMessagePublished } from "firebase-functions/v2/pubsub";
import * as logger from "firebase-functions/logger";
import { EmailPayload } from "./types";

const gmail = google.gmail("v1");

/**
 * Initialize Gmail API client with OAuth2
 */
function getGmailClient() {
    const oauth2Client = new google.auth.OAuth2(
        process.env.GMAIL_CLIENT_ID,
        process.env.GMAIL_CLIENT_SECRET,
        process.env.GMAIL_REDIRECT_URI || "http://localhost"
    );

    oauth2Client.setCredentials({
        refresh_token: process.env.GMAIL_REFRESH_TOKEN,
    });

    return oauth2Client;
}

/**
 * Parse Gmail message to EmailPayload
 */
async function parseGmailMessage(messageId: string): Promise<EmailPayload | null> {
    try {
        const auth = getGmailClient();

        const response = await gmail.users.messages.get({
            auth,
            userId: "me",
            id: messageId,
            format: "full",
        });

        const message = response.data;
        if (!message || !message.payload) {
            logger.error("Invalid message format", { messageId });
            return null;
        }

        // Extract headers
        const headers = message.payload.headers || [];
        const getHeader = (name: string) =>
            headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || "";

        const from = getHeader("From");
        const to = getHeader("To");
        const subject = getHeader("Subject");

        // Extract body
        let body = "";

        // Check for multipart message
        if (message.payload.parts) {
            const textPart = message.payload.parts.find(
                (part) => part.mimeType === "text/plain"
            );
            if (textPart && textPart.body?.data) {
                body = Buffer.from(textPart.body.data, "base64").toString("utf-8");
            }
        } else if (message.payload.body?.data) {
            // Simple message
            body = Buffer.from(message.payload.body.data, "base64").toString("utf-8");
        }

        return {
            from,
            to,
            subject,
            text: body,
        };
    } catch (error) {
        logger.error("Error parsing Gmail message", { error, messageId });
        return null;
    }
}

/**
 * Cloud Function triggered by Gmail Pub/Sub notifications
 * This receives notifications when new emails arrive at the watched Gmail account
 * 
 * Setup required:
 * 1. Enable Gmail API in Google Cloud Console
 * 2. Create OAuth2 credentials
 * 3. Get refresh token (see setup guide)
 * 4. Create Pub/Sub topic: gmail-notifications
 * 5. Set up Gmail watch (see setupGmailWatch function)
 */
export const gmailPubSubHandler = onMessagePublished(
    {
        topic: "gmail-notifications",
        secrets: ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"],
    },
    async (event) => {
        try {
            logger.info("Received Gmail Pub/Sub notification", { data: event.data });

            const messageData = event.data.message.data;
            if (!messageData) {
                logger.warn("No message data in Pub/Sub event");
                return;
            }

            // Decode the Pub/Sub message
            const decodedData = Buffer.from(messageData, "base64").toString("utf-8");
            const notification = JSON.parse(decodedData);

            logger.info("Gmail notification decoded", { notification });

            // The notification contains the historyId, we need to fetch new messages
            // For simplicity, we'll get the message ID from the notification
            // In production, you'd use the history API to get all new messages

            // Extract email address from notification


            // Get the latest message
            const auth = getGmailClient();
            const listResponse = await gmail.users.messages.list({
                auth,
                userId: "me",
                maxResults: 1,
                q: "is:unread", // Only process unread messages
            });

            const messages = listResponse.data.messages;
            if (!messages || messages.length === 0) {
                logger.info("No new unread messages");
                return;
            }

            const messageId = messages[0].id;
            if (!messageId) {
                logger.warn("No message ID found");
                return;
            }

            // Parse the email
            const emailPayload = await parseGmailMessage(messageId);
            if (!emailPayload) {
                logger.error("Failed to parse email", { messageId });
                return;
            }

            // Verify this notification is for us
            if (notification.emailAddress !== process.env.GMAIL_SMTP_USER) {
                logger.warn("Received notification for different email", {
                    actual: notification.emailAddress,
                    expected: process.env.GMAIL_SMTP_USER
                });
            }

            logger.info("Email parsed successfully", { emailPayload });

            // Import dynamically to avoid circular dependencies
            // Note: In ESM/NodeNext, we need the .js extension for imports
            const { processEmail } = await import("./emailIngress.js");
            await processEmail(emailPayload);

            // Mark the message as read (optional)
            await gmail.users.messages.modify({
                auth,
                userId: "me",
                id: messageId,
                requestBody: {
                    removeLabelIds: ["UNREAD"],
                },
            });

            logger.info("Email processed successfully", { messageId });
        } catch (error) {
            logger.error("Error handling Gmail Pub/Sub event", { error });
            throw error;
        }
    }
);

/**
 * Helper function to set up Gmail watch (call this once to start watching)
 * This is typically called manually or via a scheduled function
 * Gmail watch expires after 7 days, so you need to renew it periodically
 */
export async function setupGmailWatch(): Promise<void> {
    try {
        const auth = getGmailClient();

        const response = await gmail.users.watch({
            auth,
            userId: "me",
            requestBody: {
                topicName: `projects/${process.env.GCLOUD_PROJECT}/topics/gmail-notifications`,
                labelIds: ["INBOX"], // Watch only inbox
                labelFilterAction: "include",
            },
        });

        logger.info("Gmail watch setup successful", {
            historyId: response.data.historyId,
            expiration: response.data.expiration,
        });
    } catch (error) {
        logger.error("Error setting up Gmail watch", { error });
        throw error;
    }
}

/**
 * Scheduled function to renew Gmail watch every 6 days
 * (Gmail watch expires after 7 days)
 */
import { onSchedule } from "firebase-functions/v2/scheduler";

export const renewGmailWatch = onSchedule(
    {
        schedule: "0 0 */6 * *", // Every 6 days at midnight
        timeZone: "America/New_York",
        secrets: ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"],
    },
    async () => {
        logger.info("Renewing Gmail watch");
        await setupGmailWatch();
    }
);
