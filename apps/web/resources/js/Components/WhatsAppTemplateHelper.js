export const DEFAULT_WA_TEMPLATE =
    'Halo {name}, izin perkenalan singkat. Saya lihat profil {category} Anda di {location} sangat potensial. Boleh saya kirimkan info singkat kerja sama yang mungkin relevan?';

export const WA_TEMPLATE_STORAGE_KEY = 'toufuleads_wa_template';

export function loadWaTemplate() {
    try {
        const saved = window.localStorage.getItem(WA_TEMPLATE_STORAGE_KEY);
        return saved && saved.trim() ? saved : DEFAULT_WA_TEMPLATE;
    } catch {
        return DEFAULT_WA_TEMPLATE;
    }
}

export function saveWaTemplate(template) {
    try {
        window.localStorage.setItem(WA_TEMPLATE_STORAGE_KEY, template);
    } catch {
        // Ignore storage quota errors
    }
}

export function resolveActiveTemplate(
    waTemplates = [],
    selectedTemplateId = null,
    lead = null,
    activeCampaign = null,
) {
    if (Array.isArray(waTemplates) && waTemplates.length > 0) {
        if (selectedTemplateId) {
            const found = waTemplates.find((t) => t.id === selectedTemplateId);
            if (found) return found;
        }
        const leadCampaignTplId = lead?.campaign?.default_wa_template_id;
        if (leadCampaignTplId) {
            const leadMatch = waTemplates.find((t) => t.id === leadCampaignTplId);
            if (leadMatch) return leadMatch;
        }
        const campaignTplId = activeCampaign?.default_wa_template_id;
        if (campaignTplId) {
            const campaignMatch = waTemplates.find((t) => t.id === campaignTplId);
            if (campaignMatch) return campaignMatch;
        }
        return waTemplates.find((t) => t.is_default) || waTemplates[0];
    }
    return { id: null, name: 'Default', body: loadWaTemplate(), is_default: true };
}

export function formatWaMessage(lead, template = DEFAULT_WA_TEMPLATE) {
    const base = template && template.trim() ? template : DEFAULT_WA_TEMPLATE;
    const name = lead?.name || 'Bapak/Ibu';
    const category = lead?.category || 'lokal';
    const location = lead?.address || lead?.campaign?.location || 'area Anda';

    return base
        .replace(/\{name\}/gi, name)
        .replace(/\{category\}/gi, category)
        .replace(/\{location\}/gi, location);
}

export function buildWhatsAppUrl(lead, template = DEFAULT_WA_TEMPLATE, preformattedMessage = null) {
    if (!lead?.phone_wa) return '#';
    const message =
        typeof preformattedMessage === 'string' && preformattedMessage.trim()
            ? preformattedMessage
            : formatWaMessage(lead, template);
    return `https://wa.me/${lead.phone_wa}?text=${encodeURIComponent(message)}`;
}
