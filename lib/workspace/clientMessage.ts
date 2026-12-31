import type { AnswerType, RequirementCategory } from '../db/types.ts';

export type MessageChannel = 'whatsapp' | 'email';

export interface ClientMessageOptions {
  includePortalLink: boolean;
  includeOptions: boolean;
  includeContext: boolean;
}

export const DEFAULT_MESSAGE_OPTIONS: ClientMessageOptions = {
  includePortalLink: true,
  includeOptions: true,
  includeContext: false,
};

export const PORTAL_LINK_PLACEHOLDER = '[Insert client portal link]';

export interface ClientMessageQuestion {
  text: string;
  context?: string | null;
  answer_type: AnswerType;
  options?: string[] | null;
  category?: RequirementCategory | null;
}

export interface ClientMessageInput {
  projectName: string;
  clientName: string | null;
  builderName?: string | null;
  roundNo: number;
  questions: ClientMessageQuestion[];
  portalUrl?: string | null;
  options?: Partial<ClientMessageOptions>;
}

export interface GeneratedClientMessages {
  whatsapp: string;
  emailSubject: string;
  emailBody: string;
}

function getCleanName(name: string | null | undefined): string {
  return name?.trim().replace(/\s+/g, ' ') ?? '';
}

function getFirstName(name: string | null | undefined): string {
  const full = getCleanName(name);
  if (!full) return '';
  return full.split(' ')[0] ?? '';
}

function getCleanBuilderName(name: string | null | undefined): string {
  const cleaned = getCleanName(name);
  if (!cleaned) return '';
  if (cleaned.toLowerCase() === 'my workspace') return '';
  return cleaned;
}

function getCleanOptions(q: ClientMessageQuestion): string[] {
  if (q.answer_type === 'text' || !Array.isArray(q.options)) return [];
  return q.options.map((opt) => opt.trim()).filter(Boolean);
}

function resolveOptions(
  partial?: Partial<ClientMessageOptions>
): ClientMessageOptions {
  return {
    includePortalLink:
      partial?.includePortalLink ?? DEFAULT_MESSAGE_OPTIONS.includePortalLink,
    includeOptions:
      partial?.includeOptions ?? DEFAULT_MESSAGE_OPTIONS.includeOptions,
    includeContext:
      partial?.includeContext ?? DEFAULT_MESSAGE_OPTIONS.includeContext,
  };
}

function resolvePortalLink(portalUrl: string | null | undefined): string {
  const trimmed = portalUrl?.trim();
  return trimmed ? trimmed : PORTAL_LINK_PLACEHOLDER;
}

export function getQuestionsSignature(
  questions: ClientMessageQuestion[]
): string {
  return JSON.stringify(
    questions
      .filter((q) => q.text.trim().length > 0)
      .map((q) => [
        q.text.trim(),
        q.context?.trim() ?? '',
        q.answer_type,
        getCleanOptions(q),
      ])
  );
}

export function generateWhatsAppMessage(input: ClientMessageInput): string {
  const opts = resolveOptions(input.options);
  const firstName = getFirstName(input.clientName);
  const builderName = getCleanBuilderName(input.builderName);
  const projectName = getCleanName(input.projectName) || 'your project';
  const questions = input.questions.filter((q) => q.text.trim().length > 0);
  const isFollowUp = input.roundNo > 1;
  const link = resolvePortalLink(input.portalUrl);

  const greeting = firstName ? `Hey ${firstName}!` : 'Hey there!';
  const count = questions.length;

  let intro: string;
  if (count === 0) {
    intro = isFollowUp
      ? `Thanks for the updates on *${projectName}*! I've shared a quick follow-up for you to review.`
      : `I went through your request for *${projectName}* and put together a quick link for you to review.`;
  } else if (isFollowUp) {
    intro =
      count === 1
        ? `Thanks for the details so far on *${projectName}* — I have one quick follow-up question to lock everything in:`
        : `Thanks for the details so far on *${projectName}* — I have ${count} quick follow-up questions to lock everything in:`;
  } else {
    intro =
      count === 1
        ? `I went through your request for *${projectName}* and have one quick question so I can put together a clear plan for you:`
        : `I went through your request for *${projectName}* and have ${count} quick questions so I can put together a clear plan for you:`;
  }

  const parts: string[] = [greeting, intro];

  if (count === 1) {
    const q = questions[0];
    const qText = q.text.trim();
    const qOpts = opts.includeOptions ? getCleanOptions(q) : [];
    const firstLine = qOpts.length > 0 ? `${qText} (${qOpts.join(' / ')})` : qText;
    const ctx = opts.includeContext ? q.context?.trim() : '';
    parts.push(ctx ? `${firstLine}\n_Why: ${ctx}_` : firstLine);
  } else if (count > 1) {
    const lines = questions.map((q, idx) => {
      const qText = q.text.trim();
      const qOpts = opts.includeOptions ? getCleanOptions(q) : [];
      const firstLine =
        qOpts.length > 0 ? `${idx + 1}. ${qText} (${qOpts.join(' / ')})` : `${idx + 1}. ${qText}`;
      const ctx = opts.includeContext ? q.context?.trim() : '';
      return ctx ? `${firstLine}\n   _Why: ${ctx}_` : firstLine;
    });
    parts.push(lines.join('\n\n'));
  }

  if (opts.includePortalLink) {
    parts.push(
      count > 0
        ? `You can reply right here or drop your ${count === 1 ? 'answer' : 'answers'} using this link:\n${link}`
        : `Here's your link:\n${link}`
    );
  } else if (count > 0) {
    parts.push(`Feel free to reply right here with your ${count === 1 ? 'answer' : 'answers'}.`);
  }

  const closing = builderName
    ? `No rush — let me know whenever you get a chance. Thanks!\n— ${builderName}`
    : `No rush — let me know whenever you get a chance. Thanks!`;
  parts.push(closing);

  return parts.join('\n\n');
}

export function generateEmailMessage(input: ClientMessageInput): {
  subject: string;
  body: string;
} {
  const opts = resolveOptions(input.options);
  const fullName = getCleanName(input.clientName);
  const builderName = getCleanBuilderName(input.builderName);
  const projectName = getCleanName(input.projectName) || 'your project';
  const questions = input.questions.filter((q) => q.text.trim().length > 0);
  const isFollowUp = input.roundNo > 1;
  const link = resolvePortalLink(input.portalUrl);
  const count = questions.length;

  const subjectNoun = count === 1 ? 'Question' : 'Questions';
  const subject = isFollowUp
    ? `Follow-Up Clarification ${subjectNoun} – ${projectName} (Round ${input.roundNo})`
    : `Clarification ${subjectNoun} – ${projectName}`;

  const greeting = fullName ? `Dear ${fullName},` : 'Hello,';

  let intro: string;
  if (count === 0) {
    intro = isFollowUp
      ? `Thank you for your continued collaboration on the ${projectName} project. Please find your updated project link below for review.`
      : `Thank you for sharing the details for the ${projectName} project. Please find your project clarification link below.`;
  } else if (isFollowUp) {
    intro = `Thank you for your previous responses regarding the ${projectName} project. To finalize the remaining details accurately, I would appreciate your clarification on the following ${count === 1 ? 'follow-up question' : 'follow-up questions'}:`;
  } else {
    intro = `Thank you for sharing the details for the ${projectName} project. After reviewing your initial requirements, I would appreciate your clarification on the following ${count === 1 ? 'point' : 'points'} so that we can finalize an accurate project brief:`;
  }

  const parts: string[] = [greeting, intro];

  if (count === 1) {
    const q = questions[0];
    const subLines: string[] = [q.text.trim()];
    const qOpts = opts.includeOptions ? getCleanOptions(q) : [];
    if (qOpts.length > 0) {
      subLines.push(`Options: ${qOpts.join(', ')}`);
    }
    const ctx = opts.includeContext ? q.context?.trim() : '';
    if (ctx) {
      subLines.push(`Context: ${ctx}`);
    }
    parts.push(subLines.join('\n'));
  } else if (count > 1) {
    const lines = questions.map((q, idx) => {
      const subLines: string[] = [`${idx + 1}. ${q.text.trim()}`];
      const qOpts = opts.includeOptions ? getCleanOptions(q) : [];
      if (qOpts.length > 0) {
        subLines.push(`   Options: ${qOpts.join(', ')}`);
      }
      const ctx = opts.includeContext ? q.context?.trim() : '';
      if (ctx) {
        subLines.push(`   Context: ${ctx}`);
      }
      return subLines.join('\n');
    });
    parts.push(lines.join('\n\n'));
  }

  if (opts.includePortalLink) {
    parts.push(
      count > 0
        ? `For your convenience, please submit your ${count === 1 ? 'response' : 'responses'} using the link below:\n${link}\n\nAlternatively, you may reply directly to this email with your ${count === 1 ? 'answer' : 'answers'}.`
        : `Please access your project portal using the link below:\n${link}`
    );
  } else if (count > 0) {
    parts.push(
      `Please reply directly to this email with your ${count === 1 ? 'response' : 'responses'} at your earliest convenience.`
    );
  }

  parts.push(
    count === 1
      ? 'Please let me know if you have any questions or would prefer to discuss this item briefly.'
      : 'Please let me know if you have any questions or would prefer to discuss these items briefly.'
  );

  parts.push(builderName ? `Kind regards,\n${builderName}` : 'Kind regards,');

  return { subject, body: parts.join('\n\n') };
}

export function generateClientMessages(
  input: ClientMessageInput
): GeneratedClientMessages {
  const email = generateEmailMessage(input);
  return {
    whatsapp: generateWhatsAppMessage(input),
    emailSubject: email.subject,
    emailBody: email.body,
  };
}

export function applyPortalUrl(
  text: string,
  portalUrl: string | null | undefined
): string {
  const trimmed = portalUrl?.trim();
  if (!trimmed) return text;
  return text.split(PORTAL_LINK_PLACEHOLDER).join(trimmed);
}

export function stripPortalUrl(
  text: string,
  portalUrl: string | null | undefined
): string {
  const trimmed = portalUrl?.trim();
  if (!trimmed) return text;
  return text.split(trimmed).join(PORTAL_LINK_PLACEHOLDER);
}

export function formatWhatsAppHref(input: {
  phone?: string | null;
  text: string;
}): string {
  const digits = (input.phone ?? '').replace(/\D+/g, '');
  const base = digits.length >= 7 ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(input.text)}`;
}

export function formatMailtoHref(input: {
  to?: string | null;
  subject: string;
  body: string;
}): string {
  const to = input.to?.trim() ?? '';
  return `mailto:${to ? encodeURIComponent(to) : ''}?subject=${encodeURIComponent(input.subject)}&body=${encodeURIComponent(input.body)}`;
}
