import {
    initFormGate,
    verifyBeforeSubmit,
    completeFormSubmission
} from "../../form-gate.js?v=4";

/**
 * Adaptador hacia el gatekeeper universal (`assets/form-gate.js`).
 */
export function createFormGateAdapter(options = {}) {
    return {
        async init(slug) {
            return initFormGate(slug, options);
        },
        async verifyBeforeSubmit(slug) {
            return verifyBeforeSubmit(slug);
        },
        async completeSubmission(slug, thankYouUrl = "thank-you.html") {
            return completeFormSubmission(slug, thankYouUrl);
        }
    };
}
