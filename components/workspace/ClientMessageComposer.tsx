'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  RotateCcw,
} from 'lucide-react';
import {
  applyPortalUrl,
  DEFAULT_MESSAGE_OPTIONS,
  formatMailtoHref,
  formatWhatsAppHref,
  generateClientMessages,
  getQuestionsSignature,
  PORTAL_LINK_PLACEHOLDER,
  stripPortalUrl,
  type ClientMessageOptions,
  type ClientMessageQuestion,
  type MessageChannel,
} from '@/lib/workspace/clientMessage';
import { cn } from '@/lib/cn';

interface StoredCustomization {
  questionsSignature?: string;
  options?: Partial<ClientMessageOptions>;
  whatsapp?: string;
  emailSubject?: string;
  emailBody?: string;
}

interface ClientMessageComposerProps {
  projectId: string;
  roundId: string;
  roundNo: number;
  projectName: string;
  clientName: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  builderName?: string | null;
  questions: ClientMessageQuestion[];
  portalUrl?: string | null;
  isDraft?: boolean;
  className?: string;
}

function getStorageKey(projectId: string, roundId: string): string {
  return `briefready:client-msg:${projectId}:${roundId}`;
}

function readStored(key: string): StoredCustomization | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as StoredCustomization;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: StoredCustomization | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!value) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage errors (private browsing / restricted storage)
  }
}

export function ClientMessageComposer({
  projectId,
  roundId,
  roundNo,
  projectName,
  clientName,
  clientEmail = null,
  clientPhone = null,
  builderName = null,
  questions,
  portalUrl = null,
  isDraft = false,
  className,
}: ClientMessageComposerProps) {
  const storageKey = useMemo(
    () => getStorageKey(projectId, roundId),
    [projectId, roundId]
  );
  const questionsSignature = useMemo(
    () => getQuestionsSignature(questions),
    [questions]
  );
  const questionCount = useMemo(
    () => questions.filter((q) => q.text.trim().length > 0).length,
    [questions]
  );
  const [channel, setChannel] = useState<MessageChannel>('whatsapp');
  const [options, setOptions] = useState<ClientMessageOptions>(
    DEFAULT_MESSAGE_OPTIONS
  );
  const [customWhatsapp, setCustomWhatsapp] = useState<string | null>(null);
  const [customEmailSubject, setCustomEmailSubject] = useState<string | null>(
    null
  );
  const [customEmailBody, setCustomEmailBody] = useState<string | null>(null);
  const [syncedNotice, setSyncedNotice] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<
    null | 'whatsapp' | 'subject' | 'email'
  >(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const prevPortalUrlRef = useRef<string | null>(portalUrl);
  const prevSignatureRef = useRef<string>(questionsSignature);
  const copyTimerRef = useRef<number | null>(null);

  const hasChoiceOptions = useMemo(
    () =>
      questions.some(
        (q) =>
          q.answer_type !== 'text' &&
          Array.isArray(q.options) &&
          q.options.some((opt) => opt.trim().length > 0)
      ),
    [questions]
  );

  const hasContext = useMemo(
    () => questions.some((q) => Boolean(q.context?.trim())),
    [questions]
  );

  // Hydrate saved customization when the round changes
  useEffect(() => {
    const saved = readStored(storageKey);
    const hasSavedEdits =
      typeof saved?.whatsapp === 'string' ||
      typeof saved?.emailSubject === 'string' ||
      typeof saved?.emailBody === 'string';
    const questionsChanged =
      hasSavedEdits &&
      Boolean(saved?.questionsSignature) &&
      saved?.questionsSignature !== questionsSignature;

    setOptions({
      includePortalLink:
        saved?.options?.includePortalLink ??
        DEFAULT_MESSAGE_OPTIONS.includePortalLink,
      includeOptions:
        saved?.options?.includeOptions ??
        DEFAULT_MESSAGE_OPTIONS.includeOptions,
      includeContext:
        saved?.options?.includeContext ??
        DEFAULT_MESSAGE_OPTIONS.includeContext,
    });
    if (questionsChanged) {
      setCustomWhatsapp(null);
      setCustomEmailSubject(null);
      setCustomEmailBody(null);
      setSyncedNotice(
        `Updated for ${questionCount} ${questionCount === 1 ? 'question' : 'questions'}`
      );
    } else {
      setCustomWhatsapp(
        typeof saved?.whatsapp === 'string'
          ? applyPortalUrl(saved.whatsapp, portalUrl)
          : null
      );
      setCustomEmailSubject(
        typeof saved?.emailSubject === 'string' ? saved.emailSubject : null
      );
      setCustomEmailBody(
        typeof saved?.emailBody === 'string'
          ? applyPortalUrl(saved.emailBody, portalUrl)
          : null
      );
      setSyncedNotice(null);
    }
    setCopiedTarget(null);
    setCopyError(null);
    setHydratedKey(storageKey);
    prevPortalUrlRef.current = portalUrl;
    prevSignatureRef.current = questionsSignature;
    // Only re-hydrate from storage when the target round changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Dynamically regenerate messages whenever questions are added, edited, reordered, or removed
  useEffect(() => {
    if (hydratedKey !== storageKey) return;
    if (prevSignatureRef.current === questionsSignature) return;
    prevSignatureRef.current = questionsSignature;
    setCustomWhatsapp(null);
    setCustomEmailSubject(null);
    setCustomEmailBody(null);
    setSyncedNotice(
      questionCount > 0
        ? `Updated for ${questionCount} ${questionCount === 1 ? 'question' : 'questions'}`
        : null
    );
  }, [hydratedKey, storageKey, questionsSignature, questionCount]);

  // Swap placeholder (or previous rotated link) in memory when portalUrl arrives/changes
  useEffect(() => {
    const prevUrl = prevPortalUrlRef.current;
    if (prevUrl === portalUrl) return;
    prevPortalUrlRef.current = portalUrl;
    if (!portalUrl) return;

    const update = (current: string | null): string | null => {
      if (current === null) return null;
      const scrubbed = prevUrl ? stripPortalUrl(current, prevUrl) : current;
      return applyPortalUrl(scrubbed, portalUrl);
    };

    setCustomWhatsapp(update);
    setCustomEmailBody(update);
  }, [portalUrl]);

  // Persist customizations safely without storing live secret portal tokens
  useEffect(() => {
    if (hydratedKey !== storageKey) return;
    const isDefaultOptions =
      options.includePortalLink === DEFAULT_MESSAGE_OPTIONS.includePortalLink &&
      options.includeOptions === DEFAULT_MESSAGE_OPTIONS.includeOptions &&
      options.includeContext === DEFAULT_MESSAGE_OPTIONS.includeContext;

    if (
      isDefaultOptions &&
      customWhatsapp === null &&
      customEmailSubject === null &&
      customEmailBody === null
    ) {
      writeStored(storageKey, null);
      return;
    }

    writeStored(storageKey, {
      questionsSignature,
      options,
      ...(customWhatsapp !== null
        ? { whatsapp: stripPortalUrl(customWhatsapp, portalUrl) }
        : {}),
      ...(customEmailSubject !== null
        ? { emailSubject: customEmailSubject }
        : {}),
      ...(customEmailBody !== null
        ? { emailBody: stripPortalUrl(customEmailBody, portalUrl) }
        : {}),
    });
  }, [
    hydratedKey,
    storageKey,
    questionsSignature,
    options,
    customWhatsapp,
    customEmailSubject,
    customEmailBody,
    portalUrl,
  ]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const generated = useMemo(
    () =>
      generateClientMessages({
        projectName,
        clientName,
        builderName,
        roundNo,
        questions,
        portalUrl,
        options,
      }),
    [projectName, clientName, builderName, roundNo, questions, portalUrl, options]
  );

  const whatsappText = customWhatsapp ?? generated.whatsapp;
  const emailSubject = customEmailSubject ?? generated.emailSubject;
  const emailBody = customEmailBody ?? generated.emailBody;

  const isWhatsappCustom = customWhatsapp !== null;
  const isEmailCustom = customEmailSubject !== null || customEmailBody !== null;
  const isActiveCustom =
    channel === 'whatsapp' ? isWhatsappCustom : isEmailCustom;

  const showsPlaceholderHint =
    !portalUrl &&
    ((channel === 'whatsapp' && whatsappText.includes(PORTAL_LINK_PLACEHOLDER)) ||
      (channel === 'email' && emailBody.includes(PORTAL_LINK_PLACEHOLDER)));

  function toggleOption(key: keyof ClientMessageOptions) {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
    setCustomWhatsapp(null);
    setCustomEmailSubject(null);
    setCustomEmailBody(null);
    setSyncedNotice(null);
    setCopyError(null);
  }

  function handleResetActive() {
    if (channel === 'whatsapp') {
      setCustomWhatsapp(null);
    } else {
      setCustomEmailSubject(null);
      setCustomEmailBody(null);
    }
    setSyncedNotice(null);
    setCopyError(null);
  }

  async function copyText(
    text: string,
    target: 'whatsapp' | 'subject' | 'email'
  ) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTarget(null);
      }, 2000);
    } catch {
      setCopyError('Could not copy automatically. Select the text and copy it manually.');
    }
  }

  const shareHref =
    channel === 'whatsapp'
      ? formatWhatsAppHref({ phone: clientPhone, text: whatsappText })
      : formatMailtoHref({
          to: clientEmail,
          subject: emailSubject,
          body: emailBody,
        });

  return (
    <section
      aria-label="Customizable client message"
      className={cn(
        'space-y-3 rounded-2xl border border-line bg-tray/50 p-4',
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-semibold text-ink">
              Message for client
            </h3>
            <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[10px] font-medium text-muted">
              {questionCount} {questionCount === 1 ? 'question' : 'questions'}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted">
            {isDraft
              ? 'Updates automatically as you add, edit, or reorder questions'
              : channel === 'whatsapp'
                ? 'Friendly WhatsApp format · edit freely before copying'
                : 'Formal email format · edit freely before copying'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Message format"
          className="inline-flex shrink-0 rounded-full border border-line bg-white p-0.5 dark:bg-[#2c2c29]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'whatsapp'}
            onClick={() => {
              setChannel('whatsapp');
              setCopyError(null);
            }}
            className={cn(
              'inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition sm:min-h-0',
              channel === 'whatsapp'
                ? 'bg-ink text-white shadow-pill'
                : 'text-muted hover:text-ink'
            )}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'email'}
            onClick={() => {
              setChannel('email');
              setCopyError(null);
            }}
            className={cn(
              'inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition sm:min-h-0',
              channel === 'email'
                ? 'bg-ink text-white shadow-pill'
                : 'text-muted hover:text-ink'
            )}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Email</span>
          </button>
        </div>
      </div>

      {/* Format toggles + reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'includePortalLink', label: 'Include link', show: true },
              {
                key: 'includeOptions',
                label: 'Include options',
                show: hasChoiceOptions,
              },
              {
                key: 'includeContext',
                label: 'Include context',
                show: hasContext,
              },
            ] as const
          )
            .filter((item) => item.show)
            .map(({ key, label }) => {
              const active = options[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleOption(key)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition',
                    active
                      ? 'border-ink/25 bg-white text-ink shadow-sm dark:border-line dark:bg-[#3c3c37]'
                      : 'border-line bg-transparent text-muted hover:text-ink'
                  )}
                >
                  {active ? `✓ ${label}` : label}
                </button>
              );
            })}
        </div>

        {isActiveCustom ? (
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] font-medium text-muted">Edited</span>
            <button
              type="button"
              onClick={handleResetActive}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] font-medium text-ink transition hover:bg-tray"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>
        ) : syncedNotice ? (
          <span className="text-[10.5px] font-medium text-muted">
            {syncedNotice}
          </span>
        ) : null}
      </div>

      {/* Editable message fields */}
      {channel === 'whatsapp' ? (
        <div className="space-y-1.5">
          <label
            htmlFor={`wa-msg-${roundId}`}
            className="sr-only"
          >
            WhatsApp message
          </label>
          <textarea
            id={`wa-msg-${roundId}`}
            value={whatsappText}
            onChange={(e) => {
              setSyncedNotice(null);
              setCustomWhatsapp(e.target.value);
            }}
            rows={8}
            className="w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-ink outline-none transition focus:border-ink/40 focus:ring-2 focus:ring-ink/10 sm:text-[12.5px]"
          />
          <div className="flex items-center justify-between text-[10.5px] text-muted">
            <span>
              {showsPlaceholderHint
                ? `Replace ${PORTAL_LINK_PLACEHOLDER} with your saved link before sending.`
                : 'Ready to paste directly into WhatsApp.'}
            </span>
            <span className="shrink-0 pl-2">{whatsappText.length} chars</span>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <label
              htmlFor={`email-subj-${roundId}`}
              className="block text-[10.5px] font-medium text-muted"
            >
              Subject
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`email-subj-${roundId}`}
                type="text"
                value={emailSubject}
                onChange={(e) => {
                  setSyncedNotice(null);
                  setCustomEmailSubject(e.target.value);
                }}
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-1.5 text-[16px] text-ink outline-none transition focus:border-ink/40 focus:ring-2 focus:ring-ink/10 sm:min-h-0 sm:text-[12.5px]"
              />
              <button
                type="button"
                onClick={() => void copyText(emailSubject, 'subject')}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-line bg-white px-3 py-1.5 text-[11px] font-medium text-ink transition hover:bg-tray sm:min-h-0"
              >
                {copiedTarget === 'subject' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`email-body-${roundId}`}
              className="block text-[10.5px] font-medium text-muted"
            >
              Body
            </label>
            <textarea
              id={`email-body-${roundId}`}
              value={emailBody}
              onChange={(e) => {
                setSyncedNotice(null);
                setCustomEmailBody(e.target.value);
              }}
              rows={9}
              className="w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-ink outline-none transition focus:border-ink/40 focus:ring-2 focus:ring-ink/10 sm:text-[12.5px]"
            />
            {showsPlaceholderHint ? (
              <p className="text-[10.5px] text-muted">
                Replace {PORTAL_LINK_PLACEHOLDER} with your saved link before sending.
              </p>
            ) : null}
          </div>
        </div>
      )}

      {copyError ? (
        <p
          role="alert"
          className="flex items-center gap-1.5 text-[11px] text-ink"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-muted" />
          <span>{copyError}</span>
        </p>
      ) : null}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <a
          href={shareHref}
          target={channel === 'whatsapp' ? '_blank' : undefined}
          rel={channel === 'whatsapp' ? 'noreferrer' : undefined}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray sm:min-h-0 sm:text-[11px]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>
            {channel === 'whatsapp' ? 'Open WhatsApp' : 'Open email app'}
          </span>
        </a>

        <button
          type="button"
          onClick={() =>
            void copyText(
              channel === 'whatsapp' ? whatsappText : emailBody,
              channel === 'whatsapp' ? 'whatsapp' : 'email'
            )
          }
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-ink px-4 py-1.5 text-[12px] font-semibold text-white transition hover:opacity-90 sm:min-h-0 sm:text-[11px]"
        >
          {(channel === 'whatsapp' && copiedTarget === 'whatsapp') ||
          (channel === 'email' && copiedTarget === 'email') ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Copied ✓</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>
                {channel === 'whatsapp' ? 'Copy message' : 'Copy email body'}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
