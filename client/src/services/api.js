/**
 * Single entry point for talking to the Express API.
 *
 * All requests are made against VITE_API_URL (see client/.env), e.g.
 *   GET    /products
 *   POST   /products
 *   PUT    /products/:id
 *   DELETE /products/:id
 * plus the auth routes used by UserContext.
 *
 * `credentials: "include"` is kept so the cookie-based session that the
 * backend is expected to use is sent along with every request.
 */

const API_URL = import.meta.env.VITE_API_URL;

export async function apiRequest(endpoint, options = {}) {
    const { headers, body, ...rest } = options;

    // Only send a JSON content-type when we actually send a JSON body.
    // A bodyless request (GET/DELETE) avoids an unnecessary CORS preflight.
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...rest,
        credentials: "include",
        headers: {
            ...(body && !isFormData ? { "Content-Type": "application/json" } : {}),
            ...headers,
        },
        ...(body === undefined ? {} : { body }),
    });

    // 204 No Content (a common DELETE response) has no body to parse.
    if (response.status === 204) {
        return null;
    }

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const rawBody = await response.text();
    const hasBody = rawBody.trim().length > 0;

    if (!response.ok) {
        // Prefer the API's own message, fall back to the status code.
        let message = `Request failed with status ${response.status}`;

        if (isJson && hasBody) {
            try {
                const parsed = JSON.parse(rawBody);

                message = parsed?.message || parsed?.error || message;
            } catch {
                // Not valid JSON after all — keep the status-based message.
            }
        }

        throw new Error(message);
    }

    if (!hasBody) {
        return null;
    }

    if (!isJson) {
        console.error("Expected JSON but received:", rawBody);

        throw new Error(
            `Expected JSON but received ${contentType || "unknown content type"}`
        );
    }

    return JSON.parse(rawBody);
}
