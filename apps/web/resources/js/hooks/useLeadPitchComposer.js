import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import {
    buildWhatsAppUrl,
    formatWaMessage,
    resolveActiveTemplate,
} from '../Components/WhatsAppTemplateHelper';

/**
 * Shared WhatsApp pitch composer state & AI personalization actions
 * used across LeadDrawer, QuickWaComposerModal, and FocusQueueWorkspace.
 */
export default function useLeadPitchComposer({
    lead,
    waTemplates = [],
    selectedTemplateId = null,
    activeCampaign = null,
    onSelectTemplate = null,
    onAfterSend = null,
}) {
    const activeTemplate = useMemo(
        () => resolveActiveTemplate(waTemplates, selectedTemplateId, lead, activeCampaign),
        [waTemplates, selectedTemplateId, lead, activeCampaign],
    );

    const [messageDraft, setMessageDraft] = useState('');
    const [generatingPitch, setGeneratingPitch] = useState(false);
    const [pitchStatus, setPitchStatus] = useState(null); // null | 'ai' | 'fallback' | 'saved_tpl'
    const [savingTemplate, setSavingTemplate] = useState(false);
    const [sendingWa, setSendingWa] = useState(false);

    const activeLeadIdRef = useRef(lead?.id ?? null);
    const pitchAbortRef = useRef(null);
    const sendingLockRef = useRef(false);

    activeLeadIdRef.current = lead?.id ?? null;

    useEffect(() => {
        if (pitchAbortRef.current) {
            pitchAbortRef.current.abort();
            pitchAbortRef.current = null;
        }
        setGeneratingPitch(false);
        setPitchStatus(null);
        if (!lead) {
            setMessageDraft('');
            return;
        }
        setMessageDraft(formatWaMessage(lead, activeTemplate.body));
    }, [lead?.id, activeTemplate.id, activeTemplate.body]);

    useEffect(() => {
        return () => {
            if (pitchAbortRef.current) {
                pitchAbortRef.current.abort();
            }
        };
    }, []);

    const handlePickTemplate = (tpl) => {
        if (!tpl) return;
        setPitchStatus(null);
        if (onSelectTemplate) {
            onSelectTemplate(tpl.id);
        }
        if (lead) {
            setMessageDraft(formatWaMessage(lead, tpl.body));
        }
    };

    const handlePersonalizeAi = async (offerOverride = null) => {
        const targetLeadId = lead?.id;
        if (!targetLeadId || generatingPitch) return;

        if (pitchAbortRef.current) {
            pitchAbortRef.current.abort();
        }
        const controller = new AbortController();
        pitchAbortRef.current = controller;

        setGeneratingPitch(true);
        setPitchStatus(null);

        try {
            const { data } = await axios.post(
                `/leads/${targetLeadId}/generate-pitch`,
                {
                    ...(offerOverride ? { offer_override: offerOverride } : {}),
                },
                { signal: controller.signal },
            );

            if (activeLeadIdRef.current !== targetLeadId) return;

            if (typeof data?.message === 'string' && data.message.trim() !== '') {
                setMessageDraft(data.message.trim());
            }
            setPitchStatus(data?.used_ai ? 'ai' : 'fallback');
        } catch (error) {
            if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
                return;
            }
            if (activeLeadIdRef.current !== targetLeadId) return;
            setPitchStatus('fallback');
        } finally {
            if (pitchAbortRef.current === controller) {
                pitchAbortRef.current = null;
            }
            if (activeLeadIdRef.current === targetLeadId) {
                setGeneratingPitch(false);
            }
        }
    };

    const handleSaveAsTemplate = () => {
        if (!messageDraft.trim() || savingTemplate) return;
        setSavingTemplate(true);

        const baseName =
            lead?.campaign?.offer_niche ||
            lead?.campaign?.name ||
            lead?.category ||
            'Custom Pitch';

        router.post(
            '/wa-templates',
            {
                name: String(baseName).slice(0, 80),
                body: messageDraft.trim(),
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSavingTemplate(false);
                    setPitchStatus('saved_tpl');
                },
                onError: () => setSavingTemplate(false),
            },
        );
    };

    const handleSendWhatsApp = () => {
        if (!lead?.phone_wa || sendingLockRef.current) return;

        sendingLockRef.current = true;
        setSendingWa(true);

        window.open(
            buildWhatsAppUrl(lead, activeTemplate.body, messageDraft),
            '_blank',
            'noopener,noreferrer',
        );

        router.patch(
            `/leads/${lead.id}`,
            { log_contact: true },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    if (onAfterSend) {
                        onAfterSend(lead);
                    }
                },
                onFinish: () => {
                    sendingLockRef.current = false;
                    setSendingWa(false);
                },
            },
        );
    };

    return {
        activeTemplate,
        messageDraft,
        setMessageDraft,
        generatingPitch,
        pitchStatus,
        savingTemplate,
        sendingWa,
        handlePickTemplate,
        handlePersonalizeAi,
        handleSaveAsTemplate,
        handleSendWhatsApp,
    };
}
