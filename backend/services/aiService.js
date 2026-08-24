const { GoogleGenAI } = (() => {
    try {
        return require("@google/genai");
    } catch {
        return { GoogleGenAI: null };
    }
})();

// Helper to clean & parse JSON or structured text from LLM response
function parsePreVisitResponse(text, fallbackSymptoms) {
    let urgency = "Medium";
    let chiefComplaint = "";
    let suggestedQuestions = [];

    try {
        // Try JSON parse if LLM returned JSON
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.urgencyLevel || parsed.urgency) {
                const u = (parsed.urgencyLevel || parsed.urgency).toString().trim().toLowerCase();
                if (u.includes("high")) urgency = "High";
                else if (u.includes("low")) urgency = "Low";
                else urgency = "Medium";
            }
            if (parsed.chiefComplaint) chiefComplaint = parsed.chiefComplaint.trim();
            if (Array.isArray(parsed.suggestedQuestions) && parsed.suggestedQuestions.length > 0) {
                suggestedQuestions = parsed.suggestedQuestions.map(q => q.toString().trim()).filter(Boolean).slice(0, 3);
            }
        }
    } catch (e) {
        // Fallback to regex parsing if not valid JSON
    }

    if (!chiefComplaint || suggestedQuestions.length < 3) {
        // Regex extraction for urgency
        const urgencyMatch = text.match(/urgency\s*(?:level)?\s*[:\-]?\s*(Low|Medium|High)/i);
        if (urgencyMatch) {
            const u = urgencyMatch[1].toLowerCase();
            urgency = u === "high" ? "High" : u === "low" ? "Low" : "Medium";
        }

        // Regex extraction for chief complaint
        const complaintMatch = text.match(/chief\s*complaint\s*[:\-]?\s*([^\n\r]+)/i);
        if (complaintMatch) {
            chiefComplaint = complaintMatch[1].trim();
        }

        // Regex extraction for suggested questions
        const lines = text.split(/\r?\n/);
        for (const line of lines) {
            const clean = line.replace(/^[\s*\-0-9.)]+/, "").trim();
            if (clean.endsWith("?") && clean.length > 8 && !suggestedQuestions.includes(clean)) {
                suggestedQuestions.push(clean);
            }
        }
    }

    // Default chief complaint from symptoms if empty
    if (!chiefComplaint) {
        chiefComplaint = typeof fallbackSymptoms === "string" 
            ? fallbackSymptoms.split(".")[0].slice(0, 100) 
            : "General consultation";
    }

    // Ensure exactly 3 questions
    while (suggestedQuestions.length < 3) {
        if (suggestedQuestions.length === 0) suggestedQuestions.push("When did these symptoms first appear and how rapidly have they developed?");
        else if (suggestedQuestions.length === 1) suggestedQuestions.push("Have you tried any home remedies or over-the-counter medications for relief?");
        else suggestedQuestions.push("Are you currently experiencing any associated symptoms such as fever, dizziness, or localized pain?");
    }

    return {
        urgency,
        chiefComplaint,
        suggestedQuestions: suggestedQuestions.slice(0, 3)
    };
}

// Intelligent rule-based fallback when external LLM is offline or unconfigured
function generateRuleBasedPreVisit(symptomsText) {
    const text = (symptomsText || "").toLowerCase();

    let urgency = "Medium";
    const highKeywords = ["chest pain", "shortness of breath", "severe", "difficulty breathing", "blood", "unconscious", "stroke", "high fever", "crushing", "intense pain", "emergency"];
    const lowKeywords = ["mild", "routine", "annual", "checkup", "minor rash", "slight", "occasional", "itch", "general review"];

    if (highKeywords.some(kw => text.includes(kw))) {
        urgency = "High";
    } else if (lowKeywords.some(kw => text.includes(kw))) {
        urgency = "Low";
    }

    const firstSentence = symptomsText ? symptomsText.split(/[.\n]/)[0].trim() : "Patient seeking consultation";
    const chiefComplaint = firstSentence.length > 120 ? firstSentence.slice(0, 117) + "..." : firstSentence;

    const suggestedQuestions = [
        "How long have you been experiencing these primary symptoms, and are they worsening?",
        "Do you have any personal or family history related to these complaints?",
        "Are there any specific triggers, activities, or times of day when the symptoms intensify?"
    ];

    return {
        urgency,
        chiefComplaint,
        suggestedQuestions
    };
}

/**
 * Generate AI Pre-Visit Symptom Summary
 * Prompt format: "Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: <symptoms>"
 */
const generatePreVisitSummary = async (symptomsInput) => {
    const rawSymptoms = typeof symptomsInput === "object"
        ? `${symptomsInput.mainSymptoms || ""} ${symptomsInput.duration ? `(Duration: ${symptomsInput.duration})` : ""} ${symptomsInput.severity ? `(Severity: ${symptomsInput.severity})` : ""} ${symptomsInput.additionalInfo || ""}`.trim()
        : String(symptomsInput || "");

    const prompt = `Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: ${rawSymptoms}

Return response in this structured format:
Urgency Level: [Low/Medium/High]
Chief Complaint: [Brief summary]
Suggested Questions:
1. [Question 1]
2. [Question 2]
3. [Question 3]`;

    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey || apiKey === "your_gemini_api_key_here") {
            console.log("No GEMINI_API_KEY found. Utilizing clinical fallback engine for pre-visit summary.");
            const fallback = generateRuleBasedPreVisit(rawSymptoms);
            return {
                ...fallback,
                aiStatus: "completed",
                aiError: null
            };
        }

        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt
        });

        const outputText = response.text;
        const parsed = parsePreVisitResponse(outputText, rawSymptoms);

        return {
            ...parsed,
            aiStatus: "completed",
            aiError: null
        };
    } catch (err) {
        console.error("AI Pre-Visit generation failed, executing clinical fallback:", err.message);
        const fallback = generateRuleBasedPreVisit(rawSymptoms);
        return {
            ...fallback,
            aiStatus: "failed",
            aiError: err.message
        };
    }
};

/**
 * Generate AI Post-Visit Summary
 * Prompt format: "Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: <notes>"
 */
const generatePatientSummary = async (notesOrData) => {
    let rawNotes = "";
    if (typeof notesOrData === "object" && notesOrData !== null) {
        const { diagnosis, clinicalNotes, prescriptions, tests, followUpInstructions } = notesOrData;
        const rxList = (prescriptions || []).map(p => `${p.medicineName} (${p.dosage}, ${p.frequency} for ${p.duration}) - ${p.instructions || ''}`).join("; ");
        rawNotes = `Diagnosis: ${diagnosis || ''}. Clinical Notes: ${clinicalNotes || ''}. Prescribed Medications: ${rxList || 'None'}. Tests Ordered: ${(tests || []).join(', ') || 'None'}. Follow-up Instructions: ${followUpInstructions || 'Standard monitoring'}.`;
    } else {
        rawNotes = String(notesOrData || "");
    }

    const prompt = `Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: ${rawNotes}

Please structure your response clearly with:
1. Visit Summary: (A compassionate, simple explanation of the diagnosis and doctor's assessment)
2. Medication Schedule: (Clear, easy-to-read daily schedule for when and how to take each prescribed medicine)
3. Follow-up Steps: (Precise follow-up actions, warning signs to watch for, and next appointment recommendations)`;

    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey || apiKey === "your_gemini_api_key_here") {
            console.log("No GEMINI_API_KEY found. Utilizing clinical fallback engine for post-visit summary.");
            return generateFallbackPostVisitSummary(notesOrData);
        }

        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt
        });

        const outputText = response.text;
        
        // Extract sections
        let visitSummary = "";
        let medicationSchedule = "";
        let followUpSteps = "";

        const summaryMatch = outputText.match(/(?:1\.\s*|Visit Summary[:\-]?)([\s\S]*?)(?=(?:2\.\s*|Medication Schedule[:\-]?|$))/i);
        const medMatch = outputText.match(/(?:2\.\s*|Medication Schedule[:\-]?)([\s\S]*?)(?=(?:3\.\s*|Follow-up Steps[:\-]?|$))/i);
        const followMatch = outputText.match(/(?:3\.\s*|Follow-up Steps[:\-]?)([\s\S]*?)$/i);

        visitSummary = summaryMatch ? summaryMatch[1].trim() : outputText.slice(0, 300);
        medicationSchedule = medMatch ? medMatch[1].trim() : "Follow the dosage instructions on your prescription labels.";
        followUpSteps = followMatch ? followMatch[1].trim() : "Schedule a follow-up consultation if symptoms persist or worsen.";

        return {
            visitSummary,
            medicationSchedule,
            followUpSteps,
            rawResponse: outputText,
            aiStatus: "completed"
        };
    } catch (err) {
        console.error("AI Post-Visit generation failed, executing clinical fallback:", err.message);
        const fallback = generateFallbackPostVisitSummary(notesOrData);
        return {
            ...fallback,
            aiStatus: "failed",
            aiError: err.message
        };
    }
};

function generateFallbackPostVisitSummary(data) {
    if (typeof data === "string") {
        return {
            visitSummary: data,
            medicationSchedule: "Take all prescribed medications according to your doctor's instructions.",
            followUpSteps: "Contact the clinic if you experience any adverse reactions or if your condition does not improve.",
            rawResponse: data,
            aiStatus: "completed"
        };
    }

    const { diagnosis, clinicalNotes, prescriptions = [], tests = [], followUpInstructions } = data;

    const medSchedule = prescriptions.length > 0
        ? prescriptions.map(p => `• ${p.medicineName} (${p.dosage}): Take ${p.frequency} for ${p.duration}. ${p.instructions ? `Note: ${p.instructions}` : ""}`).join("\n")
        : "No prescription medications required at this time.";

    const testText = tests.length > 0 ? ` Please complete the following recommended tests: ${tests.join(", ")}.` : "";
    const followText = followUpInstructions ? followUpInstructions : "Rest, stay hydrated, and monitor your symptoms.";

    return {
        visitSummary: `During your visit, your doctor diagnosed you with ${diagnosis || "a medical condition"}. ${clinicalNotes ? `Doctor's observations: ${clinicalNotes}.` : ""}${testText}`,
        medicationSchedule: medSchedule,
        followUpSteps: `${followText} If you develop severe pain, high fever, or unexpected side effects, seek immediate medical attention.`,
        rawResponse: `Diagnosis: ${diagnosis}. Follow-up: ${followText}`,
        aiStatus: "completed"
    };
}

module.exports = {
    generatePreVisitSummary,
    generatePatientSummary
};