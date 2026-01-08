/**
 * Firestore helper functions for Ziely
 */

import * as admin from "firebase-admin";
import { Ticket, Message, Tenant, TicketStatus } from "./types";

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) {
    admin.initializeApp();
}

const db = admin.firestore();

/**
 * Get or create a tenant by email
 */
export async function getOrCreateTenant(email: string, name?: string): Promise<Tenant> {
    const tenantsRef = db.collection("tenants");
    const snapshot = await tenantsRef.where("email", "==", email).limit(1).get();

    if (!snapshot.empty) {
        const doc = snapshot.docs[0];
        return { id: doc.id, ...doc.data() } as Tenant;
    }

    // Create new tenant
    const newTenant: Omit<Tenant, "id"> = {
        name: name || email.split("@")[0],
        email,
        createdAt: new Date(),
        settings: {
            maxInterviewRounds: 3,
        },
    };

    const docRef = await tenantsRef.add(newTenant);
    return { id: docRef.id, ...newTenant };
}

/**
 * Create a new ticket
 */
export async function createTicket(
    tenantId: string,
    userEmail: string,
    subject: string,
    initialMessage: string
): Promise<Ticket> {
    const ticketsRef = db.collection("tickets");
    const newTicket: Omit<Ticket, "id"> = {
        tenantId,
        userEmail,
        subject,
        status: TicketStatus.DRAFT,
        interviewRound: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const docRef = await ticketsRef.add(newTicket);
    const ticket = { id: docRef.id, ...newTicket };

    // Add initial message
    await addMessage(ticket.id, "user", initialMessage);

    return ticket;
}

/**
 * Get ticket by ID
 */
export async function getTicket(ticketId: string): Promise<Ticket | null> {
    const doc = await db.collection("tickets").doc(ticketId).get();
    if (!doc.exists) {
        return null;
    }
    return { id: doc.id, ...doc.data() } as Ticket;
}

/**
 * Update ticket
 */
export async function updateTicket(
    ticketId: string,
    updates: Partial<Ticket>
): Promise<void> {
    await db.collection("tickets").doc(ticketId).update({
        ...updates,
        updatedAt: new Date(),
    });
}

/**
 * Add a message to a ticket
 */
export async function addMessage(
    ticketId: string,
    role: "user" | "assistant",
    content: string
): Promise<Message> {
    const messagesRef = db.collection("messages");
    const newMessage: Omit<Message, "id"> = {
        ticketId,
        role,
        content,
        timestamp: new Date(),
    };

    const docRef = await messagesRef.add(newMessage);
    return { id: docRef.id, ...newMessage };
}

/**
 * Get all messages for a ticket (ordered by timestamp)
 */
export async function getMessages(ticketId: string): Promise<Message[]> {
    const snapshot = await db
        .collection("messages")
        .where("ticketId", "==", ticketId)
        .orderBy("timestamp", "asc")
        .get();

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
    })) as Message[];
}

/**
 * Get conversation history formatted for Genkit
 */
export async function getConversationHistory(ticketId: string): Promise<string> {
    const messages = await getMessages(ticketId);
    return messages
        .map((msg) => `${msg.role.toUpperCase()}: ${msg.content}`)
        .join("\n\n");
}
