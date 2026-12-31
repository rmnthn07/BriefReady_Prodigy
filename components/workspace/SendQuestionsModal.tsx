'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, Link2, RefreshCw, Send, X } from 'lucide-react';
import { ClientMessageComposer } from '@/components/workspace/ClientMessageComposer';
import type { QuestionRoundRow, QuestionRow } from '@/lib/db/types';

interface SendQuestionsModalProps {
  open: boolean;
  projectId: string;
  projectName?: string;
  clientName: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  builderName?: string | null;
  round: (QuestionRoundRow & { questions: QuestionRow[] }) | null;
  latestSentRound?: (QuestionRoundRow & { questions: QuestionRow[] }) | null;
  latestSentRoundNo?: number | null;
  onPortalLinkCreated: () => void;
  onRoundSent: (updatedRound: QuestionRoundRow) => void;
  onClose: () => void;
}

function formatCreatedDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function SendQuestionsModal({
  open,
  projectId,
  projectName = '',
  clientName,
  clientEmail = null,
  clientPhone = null,
  builderName = null,
  round,
  latestSentRound = null,
  latestSentRoundNo = null,
  onPortalLinkCreated,
  onRoundSent,
  onClose,
}: SendQuestionsModalProps) {
  const [sentRound, setSentRound] = useState<
    (QuestionRoundRow & { questions: QuestionRow[] }) | null
  >(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [existingCreatedAt, setExistingCreatedAt] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingLinkOnly, setLoadingLinkOnly] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSentRound(null);
      setLinkUrl(null);
      setExistingCreatedAt(null);
      setConfirmRotate(false);
      setBusy(false);
      setLoadingLinkOnly(false);
      setRotating(false);
      setCopied(false);
      setError(null);
      return;
    }

    // When opened in "Client link" mode (no draft round with questions), check link status.
    if (!round && !sentRound && !linkUrl && !existingCreatedAt) {
      let cancelled = false;
      setLoadingLinkOnly(true);
      setError(null);
      void (async () => {
        try {
          const res = await fetch(`/api/projects/${projectId}/portal-link`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          const data = (await res.json().catch(() => ({}))) as {
            exists?: boolean;
            url?: string | null;
            created_at?: string;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error ?? 'Unable to load client portal link.');
          }
          if (cancelled) return;
          if (data.url) setLinkUrl(data.url);
          else if (data.exists) setExistingCreatedAt(data.created_at ?? null);
          onPortalLinkCreated();
        } catch (err) {
          if (!cancelled) {
            setError(
              err instanceof Error
                ? err.message
                : 'Unable to load client portal link.'
            );
          }
        } finally {
          if (!cancelled) setLoadingLinkOnly(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [open, round, sentRound, linkUrl, existingCreatedAt, projectId, onPortalLinkCreated]);

  const activeRound = sentRound ?? round;
  if (!open) return null;

  const isSent = sentRound !== null || !activeRound;
  const messageRound = sentRound ?? latestSentRound ?? null;
  const displayRoundNo = activeRound?.round_no ?? messageRound?.round_no ?? latestSentRoundNo;
  const questionCount = activeRound?.questions.length ?? 0;
  const createdDateLabel = formatCreatedDate(existingCreatedAt);

  async function handleConfirmSend() {
    if (!activeRound || busy || rotating) return;
    setBusy(true);
    setError(null);

    try {
      // Step a: get or create the project's portal link (no rotate)
      if (!linkUrl && !existingCreatedAt) {
        const linkRes = await fetch(`/api/projects/${projectId}/portal-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const linkData = (await linkRes.json().catch(() => ({}))) as {
          exists?: boolean;
          url?: string | null;
          created_at?: string;
          error?: string;
        };

        if (!linkRes.ok) {
          throw new Error(
            linkData.error ?? 'Unable to prepare the client portal link.'
          );
        }

        if (linkData.url) {
          setLinkUrl(linkData.url);
        } else if (linkData.exists) {
          setExistingCreatedAt(linkData.created_at ?? null);
        }
        onPortalLinkCreated();
      }

      // Step b: mark the round as sent
      const sendRes = await fetch(
        `/api/projects/${projectId}/rounds/${activeRound.id}/send`,
        {
          method: 'POST',
        }
      );
      const sendData = (await sendRes.json().catch(() => ({}))) as {
        round?: QuestionRoundRow;
        error?: string;
      };

      if (!sendRes.ok || !sendData.round) {
        throw new Error(sendData.error ?? 'Unable to send this round.');
      }

      setSentRound({
        ...activeRound,
        ...sendData.round,
      });
      onRoundSent(sendData.round);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to send questions right now.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRotateLink() {
    if (rotating || busy) return;
    setRotating(true);
    setError(null);
    setCopied(false);

    try {
      const res = await fetch(`/api/projects/${projectId}/portal-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotate: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string | null;
        created_at?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? 'Unable to create a new client portal link.');
      }
      setLinkUrl(data.url);
      setExistingCreatedAt(data.created_at ?? null);
      setConfirmRotate(false);
      onPortalLinkCreated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create a new client portal link.'
      );
    } finally {
      setRotating(false);
    }
  }

  async function handleCopy() {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the link. Please copy it manually.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-ink/35 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-questions-title"
    >
      <div className="max-h-[90dvh] w-full max-w-[580px] overflow-y-auto rounded-t-[28px] border border-line bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-xl sm:rounded-[24px] sm:p-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted/40 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="send-questions-title"
              className="font-display text-[18px] font-semibold tracking-tight text-ink"
            >
              {isSent
                ? displayRoundNo
                  ? `Round ${displayRoundNo} sent`
                  : 'Client portal link'
                : 'Send questions'}
            </h2>
            {!isSent && activeRound && (
              <p className="mt-1.5 text-[13px] text-muted">
                Round {activeRound.round_no} · {questionCount}{' '}
                {questionCount === 1 ? 'question' : 'questions'} will be sent to{' '}
                {clientName?.trim() || 'your client'}.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy || rotating}
            aria-label="Close modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-white text-muted transition hover:text-ink disabled:opacity-50 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isSent && (
          <div className="mt-5 space-y-4">
            {loadingLinkOnly ? (
              <div className="rounded-2xl border border-line bg-tray/50 px-4 py-4 text-[12px] text-muted">
                Checking client portal link…
              </div>
            ) : linkUrl ? (
              <div className="space-y-2.5 rounded-2xl border border-line bg-tray/50 p-4">
                <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
                  <Link2 className="h-3.5 w-3.5 text-muted" />
                  <span>Client portal link</span>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={linkUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Client portal link"
                    className="min-h-[44px] min-w-0 flex-1 rounded-full border border-line bg-white px-3.5 py-2 text-[16px] text-ink outline-none sm:min-h-0 sm:text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    disabled={rotating}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-[13px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50 sm:min-h-0 sm:px-3.5 sm:text-[12px]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied ✓</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy link</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-muted">
                  Share this link with your client. It&apos;s their page for the whole project. Save it now; it won&apos;t be shown again.
                </p>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-line bg-tray/50 p-4">
                <p className="text-[13px] text-ink">
                  {displayRoundNo
                    ? `Round ${displayRoundNo} is live at your client's existing link${createdDateLabel ? ` (created ${createdDateLabel})` : ''}.`
                    : `Your client already has a link${createdDateLabel ? ` (created ${createdDateLabel})` : ''}. New questions will appear there.`}
                </p>
                {confirmRotate ? (
                  <div
                    role="alertdialog"
                    aria-label="Confirm new portal link"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-[12px]"
                  >
                    <span className="text-ink">The old link will stop working.</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={rotating}
                        onClick={() => setConfirmRotate(false)}
                        className="rounded-full px-3 py-1 text-[11px] font-medium text-muted hover:bg-tray disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={rotating}
                        onClick={() => void handleRotateLink()}
                        className="rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        {rotating ? 'Creating…' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRotate(true)}
                    disabled={rotating}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Create a new link</span>
                  </button>
                )}
              </div>
            )}

            {messageRound ? (
              <ClientMessageComposer
                projectId={projectId}
                roundId={messageRound.id}
                roundNo={messageRound.round_no}
                projectName={projectName}
                clientName={clientName}
                clientEmail={clientEmail}
                clientPhone={clientPhone}
                builderName={builderName}
                questions={messageRound.questions}
                portalUrl={linkUrl}
              />
            ) : null}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-tray px-3.5 py-2.5 text-[12px] text-ink"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-muted" />
              <span>{error}</span>
            </span>
            {!isSent && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSend()}
                className="shrink-0 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          {isSent ? (
            <button
              type="button"
              onClick={onClose}
              disabled={rotating}
              className="min-h-[44px] w-full rounded-full bg-ink px-5 py-2 text-[13px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:text-[12px]"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="min-h-[44px] flex-1 rounded-full border border-line bg-white px-4 py-2 text-[13px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50 sm:min-h-0 sm:flex-none sm:text-[12px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSend()}
                disabled={busy || questionCount === 0}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:flex-none sm:text-[12px]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{busy ? 'Sending…' : 'Send questions'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
