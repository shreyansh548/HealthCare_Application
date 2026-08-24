const { google } = (() => {
    try {
        return require("googleapis");
    } catch {
        return { google: null };
    }
})();

function getOAuth2Client() {
    if (!google) return null;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || "http://localhost:5000/api/calendar/oauth2callback";

    if (!clientId || !clientSecret || clientId === "your_google_client_id") {
        return null;
    }

    return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

/**
 * Generate Google OAuth 2.0 Authorization URL
 */
function getAuthUrl(userId) {
    const oauth2Client = getOAuth2Client();
    if (!oauth2Client) {
        // Return simulated mock URL if credentials not configured
        return `http://localhost:5000/api/calendar/oauth2callback?code=mock_oauth_code_${userId}&state=${userId}`;
    }

    const scopes = [
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/userinfo.email"
    ];

    return oauth2Client.generateAuthUrl({
        access_type: "offline",
        scope: scopes,
        prompt: "consent",
        state: userId.toString()
    });
}

/**
 * Exchange Authorization Code for Access & Refresh Tokens
 */
async function exchangeCodeForTokens(code) {
    const oauth2Client = getOAuth2Client();
    if (!oauth2Client) {
        // Return realistic mock tokens for demonstration and testing
        return {
            accessToken: "mock_access_token_" + Date.now(),
            refreshToken: "mock_refresh_token_" + Date.now(),
            expiryDate: Date.now() + 3600 * 1000,
            calendarEmail: "connected.user@gmail.com"
        };
    }

    const { tokens } = await oauth2Client.getToken(code);
    let calendarEmail = "user@gmail.com";

    try {
        oauth2Client.setCredentials(tokens);
        const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
        const userInfo = await oauth2.userinfo.get();
        calendarEmail = userInfo.data.email || calendarEmail;
    } catch (e) {
        console.log("Could not fetch user email for Google Calendar:", e.message);
    }

    return {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiryDate: tokens.expiry_date,
        calendarEmail
    };
}

/**
 * Helper to build Google Calendar Event Object
 */
function buildEventResource({ appointment, doctorName, patientName, specialization }) {
    const [startH, startM] = (appointment.time || "09:00").split(":").map(Number);
    const duration = appointment.duration || 30;
    
    // Calculate end time
    const endMinutes = startH * 60 + startM + duration;
    const endH = Math.floor(endMinutes / 60);
    const endM = endMinutes % 60;
    const endTimeStr = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;

    const startDateTime = `${appointment.date}T${appointment.time}:00`;
    const endDateTime = `${appointment.date}T${endTimeStr}:00`;

    return {
        summary: `Medical Consultation: Dr. ${doctorName.replace(/^Dr\.\s*/i, "")} & ${patientName}`,
        description: `Healthcare Appointment with Dr. ${doctorName} (${specialization}).\nChief Complaint: ${appointment.chiefComplaint || 'Consultation'}\nUrgency: ${appointment.urgency || 'Standard'}\nAppointment ID: ${appointment._id}`,
        start: {
            dateTime: new Date(startDateTime).toISOString(),
            timeZone: "UTC"
        },
        end: {
            dateTime: new Date(endDateTime).toISOString(),
            timeZone: "UTC"
        },
        reminders: {
            useDefault: false,
            overrides: [
                { method: "email", minutes: 24 * 60 },
                { method: "popup", minutes: 60 }
            ]
        }
    };
}

/**
 * Create Google Calendar Event for user (Patient or Doctor)
 */
async function createCalendarEvent(user, { appointment, doctorName, patientName, specialization }) {
    if (!user?.googleCalendar?.isConnected || !user.googleCalendar.accessToken) {
        return { success: false, status: "not_connected" };
    }

    try {
        const oauth2Client = getOAuth2Client();
        if (!oauth2Client) {
            // Simulated event ID in mock mode
            const mockEventId = `gcal_evt_${Date.now()}_${Math.random().toString(36).substring(7)}`;
            console.log(`[GCAL SIMULATED EVENT CREATED] User: ${user.email} | EventId: ${mockEventId}`);
            return { success: true, eventId: mockEventId, status: "synced" };
        }

        oauth2Client.setCredentials({
            access_token: user.googleCalendar.accessToken,
            refresh_token: user.googleCalendar.refreshToken,
            expiry_date: user.googleCalendar.expiryDate
        });

        const calendar = google.calendar({ version: "v3", auth: oauth2Client });
        const eventResource = buildEventResource({ appointment, doctorName, patientName, specialization });

        const response = await calendar.events.insert({
            calendarId: "primary",
            resource: eventResource
        });

        return { success: true, eventId: response.data.id, status: "synced" };
    } catch (err) {
        console.error(`[GCAL CREATE ERROR] Failed for user ${user.email}:`, err.message);
        return { success: false, error: err.message, status: "failed" };
    }
}

/**
 * Update Google Calendar Event on Reschedule
 */
async function updateCalendarEvent(user, eventId, { appointment, doctorName, patientName, specialization }) {
    if (!user?.googleCalendar?.isConnected || !eventId) {
        return { success: false, status: "not_connected" };
    }

    try {
        const oauth2Client = getOAuth2Client();
        if (!oauth2Client || eventId.startsWith("gcal_evt_")) {
            console.log(`[GCAL SIMULATED EVENT UPDATED] User: ${user.email} | EventId: ${eventId}`);
            return { success: true, eventId, status: "synced" };
        }

        oauth2Client.setCredentials({
            access_token: user.googleCalendar.accessToken,
            refresh_token: user.googleCalendar.refreshToken,
            expiry_date: user.googleCalendar.expiryDate
        });

        const calendar = google.calendar({ version: "v3", auth: oauth2Client });
        const eventResource = buildEventResource({ appointment, doctorName, patientName, specialization });

        const response = await calendar.events.update({
            calendarId: "primary",
            eventId: eventId,
            resource: eventResource
        });

        return { success: true, eventId: response.data.id, status: "synced" };
    } catch (err) {
        console.error(`[GCAL UPDATE ERROR] Failed for user ${user.email}:`, err.message);
        return { success: false, error: err.message, status: "failed" };
    }
}

/**
 * Delete Google Calendar Event on Cancellation
 */
async function deleteCalendarEvent(user, eventId) {
    if (!user?.googleCalendar?.isConnected || !eventId) {
        return { success: false, status: "not_connected" };
    }

    try {
        const oauth2Client = getOAuth2Client();
        if (!oauth2Client || eventId.startsWith("gcal_evt_")) {
            console.log(`[GCAL SIMULATED EVENT DELETED] User: ${user.email} | EventId: ${eventId}`);
            return { success: true, status: "deleted" };
        }

        oauth2Client.setCredentials({
            access_token: user.googleCalendar.accessToken,
            refresh_token: user.googleCalendar.refreshToken,
            expiry_date: user.googleCalendar.expiryDate
        });

        const calendar = google.calendar({ version: "v3", auth: oauth2Client });
        await calendar.events.delete({
            calendarId: "primary",
            eventId: eventId
        });

        return { success: true, status: "deleted" };
    } catch (err) {
        console.error(`[GCAL DELETE ERROR] Failed for user ${user.email}:`, err.message);
        return { success: false, error: err.message, status: "failed" };
    }
}

module.exports = {
    getAuthUrl,
    exchangeCodeForTokens,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent
};
