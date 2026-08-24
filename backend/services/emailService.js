const nodemailer = require("nodemailer");
const Notification = require("../models/Notification");

// Lazy-loaded transporter to avoid startup failure if credentials are absent
let transporter = null;

function getTransporter() {
    if (!transporter) {
        const host = process.env.EMAIL_HOST;
        const user = process.env.EMAIL_USER;
        const pass = process.env.EMAIL_PASS;

        if (host && user && pass && user !== "your_email@example.com") {
            transporter = nodemailer.createTransport({
                host: host,
                port: parseInt(process.env.EMAIL_PORT || "587"),
                secure: process.env.EMAIL_SECURE === "true",
                auth: { user, pass },
                tls: { rejectUnauthorized: false }
            });
        } else {
            // Null transporter -> fallback to console & DB notification simulation
            transporter = null;
        }
    }
    return transporter;
}

/**
 * HTML Email Generator
 */
function buildHtmlTemplate({ title, heading, bodyHtml, actionText, actionUrl }) {
    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
            .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
            .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 24px; text-align: center; color: #ffffff; }
            .header h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px; }
            .header p { margin: 4px 0 0; font-size: 13px; color: #93c5fd; }
            .content { padding: 32px 28px; line-height: 1.6; }
            .content h2 { margin-top: 0; color: #0f172a; font-size: 18px; }
            .details-box { background-color: #f1f5f9; border-left: 4px solid #3b82f6; padding: 16px; border-radius: 6px; margin: 20px 0; }
            .details-box p { margin: 6px 0; font-size: 14px; }
            .btn { display: inline-block; background-color: #2563eb; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; margin-top: 16px; }
            .footer { background-color: #f8fafc; padding: 16px 28px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🏥 CarePulse Healthcare</h1>
                <p>Advanced Appointment & Clinical Follow-up</p>
            </div>
            <div class="content">
                <h2>${heading}</h2>
                <div>${bodyHtml}</div>
                ${actionUrl ? `<p style="text-align: center;"><a href="${actionUrl}" class="btn">${actionText || "View in Portal"}</a></p>` : ""}
            </div>
            <div class="footer">
                <p>This is an automated healthcare notification. Please do not reply directly to this email.</p>
                <p>&copy; ${new Date().getFullYear()} CarePulse Healthcare Manager. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
    `;
}

/**
 * Enqueue & Send Email Notification with graceful error handling
 */
async function sendNotification({
    userId,
    recipientEmail,
    subject,
    message,
    type,
    appointmentId = null,
    htmlContent = null
}) {
    // 1. Always create the in-app Notification record in DB
    const notification = new Notification({
        user: userId,
        recipientEmail: recipientEmail || "",
        subject: subject || "Healthcare Notification",
        message: message,
        type: type,
        appointment: appointmentId,
        status: "PENDING",
        retryCount: 0,
        maxRetries: 3
    });

    await notification.save();

    // 2. Attempt email transmission
    try {
        const mailClient = getTransporter();
        
        if (!mailClient) {
            console.log(`[EMAIL SIMULATED - No SMTP] To: ${recipientEmail || userId} | Subject: ${subject}`);
            notification.status = "SENT";
            notification.lastAttemptAt = new Date();
            await notification.save();
            return { success: true, simulated: true, notification };
        }

        const mailOptions = {
            from: process.env.EMAIL_FROM || '"CarePulse Healthcare" <no-reply@carepulse.health>',
            to: recipientEmail,
            subject: subject,
            text: message,
            html: htmlContent || buildHtmlTemplate({
                title: subject,
                heading: subject,
                bodyHtml: `<p>${message.replace(/\n/g, "<br/>")}</p>`
            })
        };

        const info = await mailClient.sendMail(mailOptions);
        console.log(`[EMAIL SENT] To: ${recipientEmail} | MessageId: ${info.messageId}`);

        notification.status = "SENT";
        notification.lastAttemptAt = new Date();
        await notification.save();

        return { success: true, messageId: info.messageId, notification };
    } catch (err) {
        console.error(`[EMAIL ERROR] Failed delivering to ${recipientEmail}:`, err.message);
        notification.status = "RETRYING";
        notification.retryCount = 1;
        notification.lastAttemptAt = new Date();
        notification.errorLog = err.message;
        await notification.save();

        // Never throw exception to caller — returns safe response
        return { success: false, error: err.message, notification };
    }
}

/**
 * Background retry worker for pending & failed notifications
 */
async function retryFailedNotifications() {
    try {
        const pendingNotifications = await Notification.find({
            status: { $in: ["PENDING", "RETRYING"] },
            retryCount: { $lt: 3 },
            recipientEmail: { $ne: "" }
        }).limit(20);

        if (pendingNotifications.length === 0) return 0;

        const mailClient = getTransporter();
        let retriedCount = 0;

        for (const notif of pendingNotifications) {
            notif.retryCount += 1;
            notif.lastAttemptAt = new Date();

            try {
                if (!mailClient) {
                    notif.status = "SENT";
                    await notif.save();
                    retriedCount++;
                    continue;
                }

                await mailClient.sendMail({
                    from: process.env.EMAIL_FROM || '"CarePulse Healthcare" <no-reply@carepulse.health>',
                    to: notif.recipientEmail,
                    subject: notif.subject,
                    text: notif.message,
                    html: buildHtmlTemplate({
                        title: notif.subject,
                        heading: notif.subject,
                        bodyHtml: `<p>${notif.message.replace(/\n/g, "<br/>")}</p>`
                    })
                });

                notif.status = "SENT";
                notif.errorLog = "";
                await notif.save();
                retriedCount++;
            } catch (err) {
                notif.errorLog = `Attempt ${notif.retryCount}: ${err.message}`;
                if (notif.retryCount >= notif.maxRetries) {
                    notif.status = "FAILED";
                } else {
                    notif.status = "RETRYING";
                }
                await notif.save();
            }
        }

        return retriedCount;
    } catch (err) {
        console.error("Error in retryFailedNotifications:", err.message);
        return 0;
    }
}

module.exports = {
    sendNotification,
    retryFailedNotifications,
    buildHtmlTemplate
};
