/**
 * Gmail SMTP Integration for sending emails
 * FREE - 500 emails/day limit
 * Handles all outbound email communications from Ziely
 */

import * as nodemailer from "nodemailer";
import * as logger from "firebase-functions/logger";

/**
 * Create Gmail SMTP transporter
 */
function createGmailTransporter() {
    const gmailUser = process.env.GMAIL_SMTP_USER;
    const gmailAppPassword = process.env.GMAIL_SMTP_PASSWORD;

    if (!gmailUser || !gmailAppPassword) {
        throw new Error("Gmail SMTP credentials not configured. Set GMAIL_SMTP_USER and GMAIL_SMTP_PASSWORD");
    }

    return nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: gmailUser,
            pass: gmailAppPassword, // App Password from Google Account
        },
    });
}

/**
 * Email template for interviewer questions
 */
function buildInterviewEmailHTML(
    question: string,
    ticketId: string,
    subject: string
): string {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      border-radius: 8px 8px 0 0;
      text-align: center;
    }
    .content {
      background: white;
      padding: 30px;
      border: 1px solid #e0e0e0;
      border-top: none;
    }
    .question {
      background: #f8f9fa;
      padding: 20px;
      border-left: 4px solid #667eea;
      margin: 20px 0;
      border-radius: 4px;
    }
    .footer {
      background: #f8f9fa;
      padding: 20px;
      border-radius: 0 0 8px 8px;
      text-align: center;
      font-size: 12px;
      color: #666;
    }
    .ticket-id {
      background: #e3e8ff;
      padding: 8px 12px;
      border-radius: 4px;
      font-family: monospace;
      display: inline-block;
      margin-top: 10px;
    }
    .cta {
      margin-top: 20px;
      padding: 15px;
      background: #667eea;
      color: white;
      text-align: center;
      border-radius: 4px;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>🤖 Ziely - The AI Architect</h1>
  </div>
  <div class="content">
    <p>Hi there!</p>
    <p>I'm Ziely, your AI Product Manager assistant. I'm here to help transform your request into a clear technical specification.</p>
    
    <div class="question">
      <strong>📋 Question:</strong><br><br>
      ${question.replace(/\n/g, "<br>")}
    </div>

    <div class="cta">
      <strong>💬 Just reply to this email with your answer</strong><br>
      <small>I'll process your response and ask follow-up questions if needed</small>
    </div>

    <p style="margin-top: 30px; color: #666; font-size: 14px;">
      <strong>Ticket Reference:</strong><br>
      <span class="ticket-id">#${ticketId}</span>
    </p>
  </div>
  <div class="footer">
    This is an automated message from Ziely by CooWeb<br>
    Powered by AI to make your development process smoother
  </div>
</body>
</html>
  `;
}

/**
 * Email template for final PRD
 */
function buildPRDEmailHTML(
    prdMarkdown: string,
    ticketId: string,
    subject: string
): string {
    // Simple markdown to HTML conversion
    const htmlContent = prdMarkdown
        .replace(/^# (.*$)/gim, "<h1>$1</h1>")
        .replace(/^## (.*$)/gim, "<h2>$1</h2>")
        .replace(/^### (.*$)/gim, "<h3>$1</h3>")
        .replace(/\*\*(.*?)\*\*/gim, "<strong>$1</strong>")
        .replace(/\n/gim, "<br>");

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
      background: #f5f5f5;
    }
    .header {
      background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
      color: white;
      padding: 40px;
      border-radius: 8px 8px 0 0;
      text-align: center;
    }
    .content {
      background: white;
      padding: 40px;
      border: 1px solid #e0e0e0;
      border-top: none;
    }
    .prd-content {
      margin-top: 20px;
    }
    h1 { color: #11998e; border-bottom: 2px solid #38ef7d; padding-bottom: 10px; }
    h2 { color: #333; margin-top: 30px; }
    h3 { color: #666; }
    .footer {
      background: #2c3e50;
      color: white;
      padding: 30px;
      border-radius: 0 0 8px 8px;
      text-align: center;
    }
    .success-badge {
      background: #38ef7d;
      color: #2c3e50;
      padding: 10px 20px;
      border-radius: 20px;
      display: inline-block;
      font-weight: bold;
      margin-bottom: 20px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="success-badge">✅ PRD Ready for Review</div>
    <h1>Your Product Requirements Document</h1>
    <p>Generated by Ziely - The AI Architect</p>
  </div>
  <div class="content">
    <div class="prd-content">
      ${htmlContent}
    </div>
    
    <hr style="margin: 40px 0; border: none; border-top: 2px solid #e0e0e0;">
    
    <p style="color: #666; font-size: 14px;">
      <strong>Ticket ID:</strong> #${ticketId}<br>
      <strong>Next Steps:</strong> Review this PRD with your development team and provide feedback if adjustments are needed.
    </p>
  </div>
  <div class="footer">
    <p>Built with ❤️ by CooWeb</p>
    <p style="font-size: 12px; opacity: 0.8;">
      Ziely helped you save hours of requirement gathering
    </p>
  </div>
</body>
</html>
  `;
}

/**
 * Send an interview question via Gmail SMTP
 */
export async function sendInterviewEmail(
    to: string,
    subject: string,
    question: string,
    ticketId: string
): Promise<boolean> {
    try {
        const transporter = createGmailTransporter();

        const mailOptions = {
            from: {
                name: "Ziely - AI Architect",
                address: process.env.GMAIL_SMTP_USER || "ziely@cooweb.ai",
            },
            to,
            subject: `Re: ${subject} [TICKET-${ticketId}]`,
            text: `Ziely Question:\n\n${question}\n\n---\nTicket: #${ticketId}\nJust reply to this email with your answer.`,
            html: buildInterviewEmailHTML(question, ticketId, subject),
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("Gmail email sent successfully", {
            messageId: info.messageId,
            to,
            ticketId,
        });

        return true;
    } catch (error) {
        logger.error("Error sending interview email via Gmail", { error, to });
        return false;
    }
}

/**
 * Send final PRD via Gmail SMTP
 */
export async function sendPRDEmail(
    to: string,
    subject: string,
    prdMarkdown: string,
    ticketId: string
): Promise<boolean> {
    try {
        const transporter = createGmailTransporter();

        const mailOptions = {
            from: {
                name: "Ziely - AI Architect",
                address: process.env.GMAIL_SMTP_USER || "ziely@cooweb.ai",
            },
            to,
            subject: `✅ PRD Ready: ${subject} [TICKET-${ticketId}]`,
            text: prdMarkdown, // Plain text fallback
            html: buildPRDEmailHTML(prdMarkdown, ticketId, subject),
            attachments: [
                {
                    filename: `PRD-${ticketId}.md`,
                    content: prdMarkdown,
                    contentType: "text/markdown",
                },
            ],
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("Gmail PRD email sent successfully", {
            messageId: info.messageId,
            to,
            ticketId,
        });

        return true;
    } catch (error) {
        logger.error("Error sending PRD email via Gmail", { error, to });
        return false;
    }
}

/**
 * Send critic's gap questions via Gmail SMTP
 */
export async function sendCriticEmail(
    to: string,
    subject: string,
    gaps: string[],
    suggestions: string[],
    ticketId: string
): Promise<boolean> {
    const criticMessage = `Before I finalize the PRD, I noticed some potential gaps:\n\n${gaps
        .map((gap, idx) => `${idx + 1}. ${gap}`)
        .join("\n")}\n\nSuggestions to improve:\n${suggestions
            .map((sug, idx) => `${idx + 1}. ${sug}`)
            .join("\n")}\n\nCould you clarify these points?`;

    return sendInterviewEmail(to, subject, criticMessage, ticketId);
}
