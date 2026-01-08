/**
 * Type definitions for Ziely Email Platform
 */

// Ticket states
export enum TicketStatus {
    DRAFT = "Draft",
    INTERVIEWING = "Interviewing",
    REVIEW = "Review",
    APPROVED = "Approved"
}

// Intent classification types
export enum IntentType {
    BUG_REPORT = "Bug Report",
    NEW_FEATURE = "New Feature",
    CHANGE_REQUEST = "Change Request",
    UNKNOWN = "Unknown"
}

// Firestore document types
export interface Tenant {
    id: string;
    name: string;
    email: string;
    createdAt: Date;
    settings?: {
        defaultStack?: string[];
        maxInterviewRounds?: number;
    };
}

export interface Ticket {
    id: string;
    tenantId: string;
    status: TicketStatus;
    intent?: IntentType;
    subject: string;
    userEmail: string;
    interviewRound: number;
    createdAt: Date;
    updatedAt: Date;
    prdMarkdown?: string;
    metadata?: {
        estimatedEffort?: string; // T-shirt sizing: XS, S, M, L, XL
        suggestedStack?: string[];
    };
}

export interface Message {
    id?: string;
    ticketId: string;
    role: "user" | "assistant";
    content: string;
    timestamp: Date;
}

// Email payload structure (simplified - adapt based on your email provider)
export interface EmailPayload {
    from: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
    headers?: Record<string, string>;
}
