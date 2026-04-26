import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai"; // DeepSeek y GPT-4o mini son compatibles
import { GoogleGenerativeAI } from "@google/generative-ai";

export class AiProvider {
    constructor() {
        this.defaultProvider = process.env.AI_DEFAULT_PROVIDER || "deepseek";

        // 1. Anthropic (Claude 3.5 Sonnet) - Premium
        this.claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

        // 2. DeepSeek (DeepSeek V3) - Alta calidad / Bajo costo
        this.deepseek = new OpenAI({
            baseURL: "https://api.deepseek.com",
            apiKey: process.env.DEEPSEEK_API_KEY,
        });

        // 3. OpenAI (GPT-4o mini) - Fallback Robusto
        this.openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
        });

        // 4. Google (Gemini 1.5 Flash) - Volumen extremo / Costo casi cero
        this.googleAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    }

    /**
     * Genera JSON estructurado usando el proveedor más eficiente para la tarea
     * @param {string} system Prompt de sistema
     * @param {string} prompt Prompt de usuario
     * @param {string} modelOverride Opcional: forza un modelo específico
     */
    async generateJson(system, prompt, modelOverride = null) {
        const provider = modelOverride || this.defaultProvider;

        try {
            switch (provider) {
                case "gemini":
                    return await this._callGemini(system, prompt);
                case "deepseek":
                    return await this._callDeepSeek(system, prompt);
                case "gpt-mini":
                    return await this._callGptMini(system, prompt);
                case "claude":
                    return await this._callClaude(system, prompt);
                default:
                    return await this._callDeepSeek(system, prompt);
            }
        } catch (error) {
            console.error(`Error en IA (${provider}), intentando fallback...`, error);
            // Fallback simple: Si falla el principal, intentamos con GPT-4o mini
            if (provider !== "gpt-mini") {
                return await this._callGptMini(system, prompt);
            }
            throw error;
        }
    }

    async _callGemini(system, prompt) {
        const model = this.googleAI.getGenerativeModel({
            model: "gemini-1.5-flash",
            generationConfig: { responseMimeType: "application/json" }
        });
        const result = await model.generateContent(`${system}\n\n${prompt}`);
        return JSON.parse(result.response.text());
    }

    async _callDeepSeek(system, prompt) {
        const response = await this.deepseek.chat.completions.create({
            model: "deepseek-chat",
            messages: [
                { role: "system", content: system },
                { role: "user", content: prompt }
            ],
            response_format: { type: "json_object" }
        });
        return JSON.parse(response.choices[0].message.content);
    }

    async _callGptMini(system, prompt) {
        const response = await this.openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                { role: "system", content: system },
                { role: "user", content: prompt }
            ],
            response_format: { type: "json_object" }
        });
        return JSON.parse(response.choices[0].message.content);
    }

    async _callClaude(system, prompt) {
        const msg = await this.claude.messages.create({
            model: "claude-3-5-sonnet-20241022",
            max_tokens: 2000,
            system: system,
            messages: [{ role: "user", content: prompt }],
        });
        const text = msg.content[0].text.replace(/```json|```/g, "").trim();
        return JSON.parse(text);
    }
}
