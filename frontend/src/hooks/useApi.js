import { useState, useCallback } from "react";
import axios from "axios";
import { useAppBridge } from "@shopify/app-bridge-react";

export function useApi() {
    const shopify = useAppBridge();
    const [loading, setLoading] = useState(false);

    const request = useCallback(async (method, url, data = null, params = null) => {
        setLoading(true);
        try {
            // En App Bridge v4+, obtenemos el token directamente
            const token = await shopify.idToken();
            const response = await axios({
                method,
                url: `/api${url}`,
                data,
                params,
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            return response.data;
        } catch (error) {
            console.error("API Error:", error.response?.data || error.message);
            throw error;
        } finally {
            setLoading(false);
        }
    }, [shopify]);

    return {
        get: (url, params) => request("GET", url, null, params),
        post: (url, data) => request("POST", url, data),
        patch: (url, data) => request("PATCH", url, data),
        del: (url) => request("DELETE", url),
        loading,
    };
}
